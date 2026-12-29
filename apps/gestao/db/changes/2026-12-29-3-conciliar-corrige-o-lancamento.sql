-- Conciliar corrige o lançamento pelos dados do extrato (data, conta e, se escolhido, o nome), guarda o que era antes
-- e desfazer devolve. O app anterior continua funcionando: passa a corrigir data e conta, sem trocar o nome.
-- Vínculos feitos antes disto não têm o que devolver.
begin;

alter table public.reconciliation_links add column if not exists correction jsonb;
COMMENT ON COLUMN public.reconciliation_links.correction IS 'O que o extrato corrigiu no lançamento ao conciliar: {before, after, invoices}, só os campos que mudaram. Desfazer devolve `before`. Nulo = nada mudou.';

CREATE OR REPLACE VIEW public.reconciliation_link_rows WITH (security_invoker='true') AS
 SELECT rl.id AS link_id,
    rl.link_set_id,
    l.group_id,
    l.account_id,
    rl.statement_line_id,
    l.line_date,
    l.description AS line_description,
    l.kind AS line_kind,
    l.counterparty AS line_counterparty,
    l.amount_cents AS line_amount_cents,
    l.external_id AS line_external_id,
    l.trn_type AS line_trn_type,
    rl.ledger_entry_id,
    e.entry_date,
    e.name AS entry_name,
    e.total_cents AS entry_total_cents,
    rl.amount_cents,
    rl.created_at,
    l.line_time,
    l.seq AS line_seq,
    rl.correction
   FROM ((public.reconciliation_links rl
     JOIN public.statement_lines l ON ((l.id = rl.statement_line_id)))
     JOIN public.ledger_entries e ON ((e.id = rl.ledger_entry_id)));

CREATE OR REPLACE FUNCTION public.apply_statement_data(p_entry_id uuid, p_changes jsonb, p_reason text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.ledger_entries%rowtype;
  before_state jsonb;
  old_values jsonb := '{}';
  new_values jsonb := '{}';
  invoices jsonb := '{}';
  new_date date;
begin
  -- Uso interno da conciliação (quem chama confere a permissão): grava data, conta e nome no lançamento e
  -- devolve {before, after, invoices} só com o que mudou, ou nulo.
  select * into e from public.ledger_entries where id = p_entry_id for update;
  new_date := coalesce((p_changes->>'entry_date')::date, e.entry_date);
  if new_date <> e.entry_date then
    old_values := old_values || jsonb_build_object('entry_date', e.entry_date);
    new_values := new_values || jsonb_build_object('entry_date', new_date);
  end if;
  if coalesce((p_changes->>'account_id')::uuid, e.account_id) <> e.account_id then
    old_values := old_values || jsonb_build_object('account_id', e.account_id);
    new_values := new_values || jsonb_build_object('account_id', p_changes->>'account_id');
  end if;
  if coalesce(p_changes->>'name', e.name) <> e.name then
    old_values := old_values || jsonb_build_object('name', e.name);
    new_values := new_values || jsonb_build_object('name', p_changes->>'name');
  end if;
  if new_values = '{}'::jsonb then return null; end if;

  before_state := public.ledger_entry_snapshot(e.id);
  update public.ledger_entries set
    entry_date = new_date,
    account_id = coalesce((new_values->>'account_id')::uuid, account_id),
    name = coalesce(new_values->>'name', name),
    updated_at = now()
  where id = e.id;
  if new_date <> e.entry_date then
    -- a linha de dívida criada no lançamento tem a data dele
    update public.debts set debt_date = new_date, updated_by = auth.uid(), updated_at = now()
    where origin_entry_id = e.id and debt_date = e.entry_date;
    -- a nota fiscal é do mês: em outro mês, o rateio deixa de estar coberto por ela
    select coalesce(jsonb_object_agg(sp.id, sp.revenue_invoice_id), '{}') into invoices
    from public.entry_splits sp join public.revenue_invoices i on i.id = sp.revenue_invoice_id
    where sp.entry_id = e.id and i.reference_month <> date_trunc('month', new_date)::date;
    update public.entry_splits set revenue_invoice_id = null
    where entry_id = e.id and invoices ? id::text;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.updated', 'ledger_entry', e.id::text,
    jsonb_build_object('reason', p_reason, 'before', before_state, 'after', public.ledger_entry_snapshot(e.id)));
  return jsonb_build_object('before', old_values, 'after', new_values, 'invoices', invoices);
end;
$$;

CREATE OR REPLACE FUNCTION public.undo_statement_data(p_entry_id uuid, p_correction jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  current_values jsonb;
  back jsonb;
begin
  -- Uso interno. Só volta o campo que continua como a conciliação deixou: o que alguém mudou depois fica.
  if p_correction is null then return; end if;
  select jsonb_build_object('entry_date', e.entry_date, 'account_id', e.account_id, 'name', e.name) into current_values
  from public.ledger_entries e where e.id = p_entry_id for update;
  select coalesce(jsonb_object_agg(b.key, b.value), '{}') into back
  from jsonb_each(p_correction->'before') b
  where current_values->b.key = p_correction->'after'->b.key
    and (b.key <> 'account_id' or exists (select 1 from public.accounts a where a.id = (b.value #>> '{}')::uuid));
  if back = '{}'::jsonb then return; end if;
  -- a nota volta antes, para a auditoria registrar o lançamento como ele ficou
  if back ? 'entry_date' then
    update public.entry_splits sp set revenue_invoice_id = i.id
    from jsonb_each_text(coalesce(p_correction->'invoices', '{}')) x
    join public.revenue_invoices i on i.id = x.value::uuid
    where sp.id = x.key::uuid and sp.entry_id = p_entry_id and sp.revenue_invoice_id is null
      and i.reference_month = date_trunc('month', (back->>'entry_date')::date)::date;
  end if;
  perform public.apply_statement_data(p_entry_id, back, 'conciliação desfeita');
end;
$$;

drop function if exists public.dissolve_reconciliation_sets(uuid[], text);
CREATE OR REPLACE FUNCTION public.dissolve_reconciliation_sets(p_set_ids uuid[], p_reason text, p_restore boolean DEFAULT false) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  s record;
  fixed record;
  corrections jsonb;
  dissolved int := 0;
begin
  for s in
    select rl.link_set_id, min(l.group_id::text)::uuid as group_id,
      array_agg(distinct rl.statement_line_id) as line_ids, array_agg(distinct rl.ledger_entry_id) as entry_ids,
      jsonb_agg(jsonb_build_object('statement_line_id', rl.statement_line_id, 'ledger_entry_id', rl.ledger_entry_id, 'amount_cents', rl.amount_cents)) as links
    from public.reconciliation_links rl
    join public.statement_lines l on l.id = rl.statement_line_id
    where rl.link_set_id = any(p_set_ids)
    group by rl.link_set_id
  loop
    select jsonb_object_agg(rl.ledger_entry_id, rl.correction) into corrections
    from public.reconciliation_links rl where rl.link_set_id = s.link_set_id and rl.correction is not null;
    delete from public.reconciliation_links where link_set_id = s.link_set_id;
    update public.statement_lines set status = 'aberta'
    where id = any(s.line_ids) and status = 'conciliada'
      and not exists (select 1 from public.reconciliation_links rl where rl.statement_line_id = statement_lines.id);
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (s.group_id, auth.uid(), 'reconciliation.unlinked', 'reconciliation', s.link_set_id::text,
      jsonb_build_object('reason', p_reason, 'statement_line_ids', to_jsonb(s.line_ids), 'ledger_entry_ids', to_jsonb(s.entry_ids), 'links', s.links));
    -- só quem desfaz de propósito devolve os dados de antes; editar ou excluir um lançamento não mexe nos outros
    if p_restore and corrections is not null then
      for fixed in select key::uuid as entry_id, value as correction from jsonb_each(corrections) loop
        perform public.undo_statement_data(fixed.entry_id, fixed.correction);
      end loop;
    end if;
    dissolved := dissolved + 1;
  end loop;
  return dissolved;
end;
$$;

CREATE OR REPLACE FUNCTION public.unlink_reconciliation(p_statement_line_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid; set_ids uuid[];
begin
  select group_id into line_group from public.statement_lines where id = p_statement_line_id for update;
  if line_group is null or not public.has_permission(line_group, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;
  select array_agg(distinct link_set_id) into set_ids from public.reconciliation_links where statement_line_id = p_statement_line_id;
  if set_ids is null then raise exception 'a_linha_nao_esta_conciliada'; end if;
  perform public.dissolve_reconciliation_sets(set_ids, 'desfeito', true);
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_statement_import(p_import_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  import_row public.statement_imports%rowtype;
  set_ids uuid[];
  unlinked int := 0;
  removed int;
begin
  select * into import_row from public.statement_imports where id = p_import_id for update;
  if import_row.id is null or not public.has_permission(import_row.group_id, 'extrato:conciliar') then raise exception 'importacao_nao_encontrada_ou_sem_permissao'; end if;
  select array_agg(distinct rl.link_set_id) into set_ids
  from public.reconciliation_links rl join public.statement_lines l on l.id = rl.statement_line_id
  where l.import_id = p_import_id;
  if set_ids is not null then unlinked := public.dissolve_reconciliation_sets(set_ids, 'importação desfeita', true); end if;
  delete from public.statement_lines where import_id = p_import_id;
  get diagnostics removed = row_count;
  delete from public.statement_imports where id = p_import_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (import_row.group_id, auth.uid(), 'statement.import_deleted', 'statement_import', p_import_id::text,
    jsonb_build_object('account_id', import_row.account_id, 'file_name', import_row.file_name,
      'period_from', import_row.period_from, 'period_to', import_row.period_to, 'lines', removed, 'unlinked_sets', unlinked));
  return jsonb_build_object('lines', removed, 'unlinked', unlinked);
end;
$$;

drop function if exists public.link_reconciliation(uuid[], uuid[]);
CREATE OR REPLACE FUNCTION public.link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[], p_names jsonb DEFAULT NULL::jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  line_ids uuid[];
  entry_ids uuid[];
  set_id uuid := gen_random_uuid();
  first_group uuid;
  first_account uuid;
  line_count int;
  entry_count int;
  line_sum bigint;
  entry_sum bigint;
  bank_date date;
  entry_id uuid;
  new_name text;
  corrections jsonb := '{}';
begin
  select coalesce(array_agg(distinct x), '{}') into line_ids from unnest(p_statement_line_ids) x where x is not null;
  select coalesce(array_agg(distinct x), '{}') into entry_ids from unnest(p_ledger_entry_ids) x where x is not null;
  line_count := cardinality(line_ids);
  entry_count := cardinality(entry_ids);
  if line_count = 0 or entry_count = 0 then raise exception 'selecione_ao_menos_uma_linha_do_extrato_e_um_lancamento'; end if;
  if line_count > 1 and entry_count > 1 then
    raise exception 'vincule_uma_linha_a_varios_lancamentos_ou_um_lancamento_a';
  end if;
  if line_count > 200 or entry_count > 200 then raise exception 'selecao_grande_demais'; end if;

  -- trava as linhas e os lançamentos na mesma ordem para evitar corridas
  perform 1 from public.statement_lines where id = any(line_ids) order by id for update;
  perform 1 from public.ledger_entries where id = any(entry_ids) order by id for update;

  select min(group_id::text)::uuid, min(account_id::text)::uuid into first_group, first_account
  from public.statement_lines where id = any(line_ids);
  if first_group is null or not public.has_permission(first_group, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;

  if (select count(*) from public.statement_lines where id = any(line_ids) and group_id = first_group and account_id = first_account) <> line_count then
    raise exception 'as_linhas_do_extrato_precisam_ser_da_mesma_conta';
  end if;
  if (select count(*) from public.ledger_entries where id = any(entry_ids) and group_id = first_group) <> entry_count then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao';
  end if;
  if exists (select 1 from public.ledger_entries e join public.accounts a on a.id = e.account_id
      where e.id = any(entry_ids) and e.account_id <> first_account and a.name <> 'A definir') then
    raise exception 'os_lancamentos_precisam_ser_da_mesma_conta_do_extrato';
  end if;
  if exists (select 1 from public.statement_lines where id = any(line_ids) and status <> 'aberta') then
    raise exception 'alguma_linha_do_extrato_ja_foi_conciliada_ou_ignorada';
  end if;
  if exists (select 1 from public.reconciliation_links where ledger_entry_id = any(entry_ids)) then
    raise exception 'algum_lancamento_ja_esta_conciliado';
  end if;
  if exists (select 1 from public.ledger_entries where id = any(entry_ids) and outside_statement) then
    raise exception 'algum_lancamento_esta_marcado_como_fora_do_extrato';
  end if;

  select sum(amount_cents) into line_sum from public.statement_lines where id = any(line_ids);
  select sum(total_cents) into entry_sum from public.ledger_entries where id = any(entry_ids);
  if line_sum <> entry_sum then
    raise exception '%', public.err('as_somas_nao_batem_extrato_e_lancamentos_centavos', jsonb_build_array(line_sum, entry_sum));
  end if;

  if exists (select 1 from jsonb_object_keys(coalesce(p_names, '{}')) k where not (k = any(entry_ids::text[]))) then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao';
  end if;
  if exists (select 1 from jsonb_each_text(coalesce(p_names, '{}')) n where char_length(trim(coalesce(n.value, ''))) not between 2 and 200) then
    raise exception 'informe_um_nome_de_lancamento_com_2_a_200_caracteres';
  end if;

  -- O extrato manda: o lançamento fica com a data (a da primeira linha) e a conta do banco. Quem estava em "A definir"
  -- (digitado sem conta) passa para a conta do extrato. O nome só muda se quem concilia escolher outro.
  select min(line_date) into bank_date from public.statement_lines where id = any(line_ids);
  foreach entry_id in array entry_ids loop
    new_name := trim(p_names->>entry_id::text);
    corrections := corrections || jsonb_build_object(entry_id::text, public.apply_statement_data(entry_id,
      jsonb_strip_nulls(jsonb_build_object('entry_date', bank_date, 'account_id', first_account, 'name', new_name)), 'conciliação'));
  end loop;

  -- cada lado soma o próprio valor: 1:N usa o total de cada lançamento; N:1, o valor de cada linha
  if line_count = 1 then
    insert into public.reconciliation_links(statement_line_id, ledger_entry_id, amount_cents, created_by, link_set_id, correction)
    select line_ids[1], e.id, e.total_cents, auth.uid(), set_id, nullif(corrections->e.id::text, 'null') from public.ledger_entries e where e.id = any(entry_ids);
  else
    insert into public.reconciliation_links(statement_line_id, ledger_entry_id, amount_cents, created_by, link_set_id, correction)
    select l.id, entry_ids[1], l.amount_cents, auth.uid(), set_id, nullif(corrections->entry_ids[1]::text, 'null') from public.statement_lines l where l.id = any(line_ids);
  end if;

  update public.statement_lines set status = 'conciliada' where id = any(line_ids);

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (first_group, auth.uid(), 'reconciliation.linked', 'reconciliation', set_id::text,
    jsonb_build_object('account_id', first_account, 'statement_line_ids', to_jsonb(line_ids),
      'ledger_entry_ids', to_jsonb(entry_ids), 'amount_cents', line_sum));
  return set_id;
end;
$$;

REVOKE ALL ON FUNCTION public.apply_statement_data(p_entry_id uuid, p_changes jsonb, p_reason text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.undo_statement_data(p_entry_id uuid, p_correction jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dissolve_reconciliation_sets(p_set_ids uuid[], p_reason text, p_restore boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[], p_names jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[], p_names jsonb) TO authenticated;

commit;
