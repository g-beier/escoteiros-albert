-- A diferença entre extrato e lançamentos, ao conciliar, aparece em reais, não em centavos. Idempotente.
begin;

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
    raise exception '%', public.err('as_somas_nao_batem_extrato_e_lancamentos_centavos', jsonb_build_array(public.debt_money(line_sum), public.debt_money(entry_sum)));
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

commit;
