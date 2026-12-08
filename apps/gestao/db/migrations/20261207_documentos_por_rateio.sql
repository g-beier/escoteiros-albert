-- Aplicar como dono do banco antes de atualizar o app. O schema inicial já inclui esta alteração.
BEGIN;

alter table public.entry_splits add column if not exists document text;

do $$
begin
  -- Só migra instalações com a coluna antiga anulável. Reexecutar não repõe documentos apagados.
  if exists (
    select 1 from pg_catalog.pg_attribute
    where attrelid = 'public.entry_splits'::regclass and attname = 'document_filed' and not attnotnull
  ) then
    update public.entry_splits s
    set document = coalesce(s.document, nullif(btrim(e.document), '')),
        document_filed = coalesce(s.document_filed, e.document_filed)
    from public.ledger_entries e
    where e.id = s.entry_id
      and (s.document_filed is null or (s.document is null and nullif(btrim(e.document), '') is not null));

    alter table public.entry_splits alter column document_filed set default false;
    alter table public.entry_splits alter column document_filed set not null;
  end if;
end;
$$;

drop trigger if exists entry_split_preserve_document_on_move on public.entry_splits;
drop function if exists public.entry_split_preserve_document_on_move();

CREATE OR REPLACE FUNCTION public.ledger_entry_snapshot(p_entry_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'entry_date', e.entry_date,
    'name', e.name,
    'account_id', e.account_id,
    'payment_method_id', e.payment_method_id,
    'document', e.document,
    'document_filed', e.document_filed,
    'total_cents', e.total_cents,
    'notes', e.notes,
    'splits', coalesce((
      select jsonb_agg(jsonb_build_object(
        'category_id', s.category_id, 'amount_cents', s.amount_cents,
        'description', s.description, 'associate_id', s.associate_id,
        'document', coalesce((select 'NF ' || i.number from public.revenue_invoices i where i.id = s.revenue_invoice_id), s.document),
        'document_filed', s.revenue_invoice_id is not null or s.document_filed) order by s.created_at, s.id)
      from public.entry_splits s where s.entry_id = e.id), '[]'::jsonb)
  )
  from public.ledger_entries e where e.id = p_entry_id;
$$;

CREATE OR REPLACE FUNCTION public.restore_split_documents(p_entry_id uuid, p_previous jsonb, p_preserve_manual boolean, p_preserve_invoice boolean) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with previous_rows as (
    select d.*, row_number() over (
      partition by category_id, amount_cents, description, associate_id, debt_id order by created_at, id
    ) as ordinal
    from jsonb_populate_recordset(null::public.entry_splits, p_previous) d
  ), next_rows as (
    select s.*, row_number() over (
      partition by category_id, amount_cents, description, associate_id, debt_id order by created_at, id
    ) as ordinal
    from public.entry_splits s where s.entry_id = p_entry_id
  )
  update public.entry_splits s set
    document = coalesce(old.document, s.document),
    document_filed = case when p_preserve_manual then coalesce(old.document_filed, s.document_filed) else s.document_filed end,
    revenue_invoice_id = case when p_preserve_invoice then old.revenue_invoice_id end
  from next_rows new join previous_rows old
    on old.category_id = new.category_id and old.amount_cents = new.amount_cents
    and old.description = new.description and old.associate_id is not distinct from new.associate_id
    and old.debt_id is not distinct from new.debt_id and old.ordinal = new.ordinal
  where s.id = new.id and (old.document is not null or old.document_filed is not null or old.revenue_invoice_id is not null);
$$;

CREATE OR REPLACE FUNCTION public.set_entry_manual_documents(p_entry_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.entry_splits s set document_filed = e.document_filed
  from public.ledger_entries e
  where e.id = p_entry_id and s.entry_id = e.id and s.revenue_invoice_id is null
    and s.document_filed is distinct from e.document_filed;
$$;

CREATE OR REPLACE FUNCTION public.set_entries_document_filed(p_group_id uuid, p_entry_ids uuid[], p_filed boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare ids uuid[] := public.bulk_ids(p_entry_ids, 'lançamento'); changed record; total integer := 0;
begin
  if p_filed is null then raise exception 'Escolha arquivado ou pendente'; end if;
  perform public.bulk_lock_entries(p_group_id, ids);
  for changed in
    update public.ledger_entries e set document_filed = p_filed, updated_at = now()
    where e.id = any(ids) and (e.document_filed <> p_filed or exists (
      select 1 from public.entry_splits s where s.entry_id = e.id and s.document_filed is distinct from p_filed
        and s.revenue_invoice_id is null
    )) returning e.id
  loop
    perform public.set_entry_manual_documents(changed.id);
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.document_filed', 'ledger_entry', changed.id::text,
      jsonb_build_object('filed', p_filed, 'reason', 'em lote'));
    total := total + 1;
  end loop;
  return total;
end;
$$;

CREATE OR REPLACE FUNCTION public.set_split_document(p_group_id uuid, p_split_ids uuid[], p_document text, p_file boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  clean_document text := nullif(btrim(p_document), '');
  changed record;
  total integer := 0;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para documentar rateios.'; end if;
  if clean_document is null or char_length(clean_document) > 60 then
    raise exception 'Informe um número de documento de até 60 caracteres.';
  end if;

  perform 1 from public.ledger_entries e
    where e.group_id = p_group_id and exists (select 1 from public.entry_splits s where s.entry_id = e.id and s.id = any(ids))
    order by e.id for update;
  if (select count(*) from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
      where e.group_id = p_group_id and s.id = any(ids)) <> cardinality(ids) then
    raise exception 'Um dos rateios selecionados mudou ou não está acessível.';
  end if;
  if exists (select 1 from public.entry_splits where id = any(ids) and revenue_invoice_id is not null) then
    raise exception 'Há rateios com nota fiscal já vinculada. Retire esses rateios da seleção.';
  end if;

  for changed in
    with previous as (
      select s.id, s.entry_id, s.document,
        s.document_filed as filed
      from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
      where e.group_id = p_group_id and s.id = any(ids)
    )
    update public.entry_splits s
    set document = clean_document, document_filed = case when p_file then true else s.document_filed end
    from previous p
    where p.id = s.id and (s.document is distinct from clean_document or (p_file and not p.filed))
    returning s.id, s.entry_id, p.document as previous_document, p.filed as previous_filed,
      (p.filed or coalesce(p_file, false)) as filed
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.split_document_changed', 'ledger_entry', changed.entry_id::text,
      jsonb_build_object('split_id', changed.id, 'before', changed.previous_document, 'after', clean_document,
        'before_filed', changed.previous_filed, 'filed', changed.filed));
    total := total + 1;
  end loop;
  return total;
end;
$$;

revoke all on function public.set_split_document(uuid, uuid[], text, boolean) from public;
grant execute on function public.set_split_document(uuid, uuid[], text, boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.set_split_documents_filed(p_group_id uuid, p_split_ids uuid[], p_filed boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  changed record;
  total integer := 0;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para documentar rateios.'; end if;
  if p_filed is null then raise exception 'Escolha arquivado ou pendente.'; end if;
  perform 1 from public.ledger_entries e
    where e.group_id = p_group_id and exists (select 1 from public.entry_splits s where s.entry_id = e.id and s.id = any(ids))
    order by e.id for update;
  if (select count(*) from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
      where e.group_id = p_group_id and s.id = any(ids)) <> cardinality(ids) then
    raise exception 'Um dos rateios selecionados mudou ou não está acessível.';
  end if;
  for changed in
    update public.entry_splits s set document_filed = p_filed
    from public.ledger_entries e
    where e.id = s.entry_id and e.group_id = p_group_id and s.id = any(ids)
      and s.revenue_invoice_id is null and s.document_filed is distinct from p_filed
    returning s.id, s.entry_id
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.document_filed', 'ledger_entry', changed.entry_id::text,
      jsonb_build_object('split_id', changed.id, 'filed', p_filed));
    total := total + 1;
  end loop;
  return total;
end;
$$;

CREATE OR REPLACE FUNCTION public.write_entry_splits(p_entry_id uuid, p_group_id uuid, p_splits jsonb, p_previous_splits jsonb DEFAULT '[]'::jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  split jsonb;
  item jsonb;
  split_id uuid;
  split_category uuid;
  split_associate uuid;
  split_amount bigint;
  split_debt uuid;
  category_kind public.category_kind;
  item_lot public.inventory_lots;
  item_quantity integer;
  item_price bigint;
  item_position integer;
  has_items boolean;
  entry_date date;
  entry_document text;
  entry_filed boolean;
  line public.debts;
  kept uuid[];
  sale record;
  received bigint;
  owed bigint;
begin
  select e.entry_date, e.document, e.document_filed into entry_date, entry_document, entry_filed
  from public.ledger_entries e where e.id = p_entry_id;

  -- 1. Linhas de dívida do lançamento (fora do caixa): as que saíram do formulário somem (sem pagamento); as outras são
  --    atualizadas ou criadas. Vêm antes dos rateios para a conferência dos itens vendidos.
  select coalesce(array_agg(nullif(value->>'debt_id', '')::uuid) filter (where nullif(value->>'debt_id', '') is not null), '{}') into kept
  from jsonb_array_elements(p_splits) where value->>'kind' = 'divida';
  for line in select * from public.debts where origin_entry_id = p_entry_id and not (id = any(kept)) loop
    if exists (select 1 from public.entry_splits where debt_id = line.id) then
      raise exception 'A dívida “%” deste lançamento já tem pagamento: não sai', line.description;
    end if;
    delete from public.debts where id = line.id;
  end loop;
  for split in select value from jsonb_array_elements(p_splits) where value->>'kind' = 'divida' loop
    split_category := nullif(split->>'category_id', '')::uuid;
    split_associate := nullif(split->>'associate_id', '')::uuid;
    split_amount := coalesce(nullif(split->>'amount_cents', '')::bigint, 0);
    split_debt := nullif(split->>'debt_id', '')::uuid;
    if not exists (select 1 from public.categories c where c.id = split_category and c.group_id = p_group_id and c.kind = 'receita') then
      raise exception 'A linha de dívida precisa de uma rubrica de receita';
    end if;
    if split_associate is null or not exists (select 1 from public.associates a where a.id = split_associate and a.group_id = p_group_id) then
      raise exception 'A linha de dívida precisa do associado que fica devendo';
    end if;
    if split_amount <= 0 then raise exception 'Informe o valor de cada linha de dívida'; end if;
    if char_length(trim(coalesce(split->>'description', ''))) not between 2 and 200 then raise exception 'Descreva cada linha de dívida'; end if;
    if split_debt is null then
      insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, origin, origin_entry_id, created_by, updated_by)
      values (p_group_id, split_associate, entry_date, split_amount, trim(split->>'description'), split_category, 'lancamento', p_entry_id, auth.uid(), auth.uid());
    else
      select * into line from public.debts where id = split_debt and origin_entry_id = p_entry_id for update;
      if line.id is null then raise exception 'Linha de dívida não encontrada neste lançamento'; end if;
      if (line.category_id <> split_category or line.associate_id <> split_associate) and exists (select 1 from public.entry_splits where debt_id = line.id) then
        raise exception 'A dívida “%” já tem pagamento: rubrica e associado não mudam', line.description;
      end if;
      if split_amount < public.debt_paid_cents(line.id) then raise exception 'A dívida “%” não pode ficar abaixo do que já foi pago', line.description; end if;
      update public.debts set category_id = split_category, associate_id = split_associate, amount_cents = split_amount,
        description = trim(split->>'description'), debt_date = entry_date, updated_by = auth.uid(), updated_at = now()
      where id = line.id;
    end if;
  end loop;

  -- 2. Rateios do caixa.
  for split in select value from jsonb_array_elements(p_splits) where coalesce(value->>'kind', 'rateio') <> 'divida'
  loop
    split_category := (split->>'category_id')::uuid;
    split_amount := (split->>'amount_cents')::bigint;
    select c.kind into category_kind from public.categories c
    where c.id = split_category and c.group_id = p_group_id
      and (c.active or exists (select 1 from jsonb_array_elements(p_previous_splits) prev where (prev->>'category_id')::uuid = split_category));
    if not found then raise exception 'Rubrica inválida'; end if;
    if category_kind = 'receita' and split_amount < 0 then raise exception 'Rubrica de receita exige valor de entrada'; end if;
    if category_kind = 'despesa' and split_amount > 0 then raise exception 'Rubrica de despesa exige valor de saída'; end if;

    split_associate := nullif(split->>'associate_id', '')::uuid;
    if split_associate is not null and not exists (
      select 1 from public.associates a where a.id = split_associate and a.group_id = p_group_id
        and (a.active or exists (select 1 from jsonb_array_elements(p_previous_splits) prev where nullif(prev->>'associate_id', '')::uuid = split_associate))
    ) then raise exception 'Associado inválido'; end if;

    split_debt := nullif(split->>'debt_id', '')::uuid;
    has_items := jsonb_typeof(split->'items') = 'array' and jsonb_array_length(split->'items') > 0;
    if split_debt is not null and has_items then raise exception 'Rateio que paga dívida não tem itens vendidos (já saíram na venda)'; end if;

    if char_length(split->>'document') > 60 then raise exception 'Documento do rateio: no máximo 60 caracteres'; end if;
    insert into public.entry_splits (entry_id, category_id, amount_cents, description, associate_id, debt_id, document, document_filed)
    values (p_entry_id, split_category, split_amount, trim(split->>'description'), split_associate, split_debt,
      case when split ? 'document' then nullif(btrim(split->>'document'), '') else entry_document end,
      coalesce((split->>'document_filed')::boolean, entry_filed))
    returning id into split_id;

    if has_items then
      if not public.category_sells_items(split_category) then
        raise exception 'A rubrica do rateio “%” não vende itens do inventário', trim(split->>'description');
      end if;
      item_position := 0;
      for item in select value from jsonb_array_elements(split->'items') loop
        item_lot := null;
        select * into item_lot from public.inventory_lots l
        where l.id = nullif(item->>'lot_id', '')::uuid and l.group_id = p_group_id
          and (l.for_sale or exists (select 1 from public.entry_sale_draws d where d.entry_id = p_entry_id and d.lot_id = l.id));
        if item_lot.id is null then raise exception 'Lote à venda inválido'; end if;
        item_quantity := (item->>'quantity')::integer;
        item_price := (item->>'unit_price_cents')::bigint;
        if item_quantity is null or item_quantity <= 0 then raise exception 'Informe a quantidade de cada item vendido'; end if;
        if item_price is null or item_price < 0 then raise exception 'Informe o preço de cada item vendido'; end if;
        insert into public.entry_sale_items(group_id, entry_id, split_id, material_id, lot_id, quantity, unit_price_cents, position)
        values (p_group_id, p_entry_id, split_id, item_lot.material_id, item_lot.id, item_quantity, item_price, item_position);
        item_position := item_position + 1;
      end loop;
    end if;
  end loop;

  -- 3. Venda por rubrica (025): os itens vendidos de cada rubrica = rateios do caixa nela + linhas de dívida nela
  --    (o associado da linha é quem deve; o rateio pode não ter associado).
  for sale in
    select s.category_id, c.name as category_name, sum(i.quantity * i.unit_price_cents)::bigint as items_cents
    from public.entry_sale_items i join public.entry_splits s on s.id = i.split_id join public.categories c on c.id = s.category_id
    where i.entry_id = p_entry_id group by s.category_id, c.name
  loop
    received := coalesce((select sum(amount_cents) from public.entry_splits where entry_id = p_entry_id and category_id = sale.category_id), 0);
    owed := coalesce((select sum(amount_cents) from public.debts where origin_entry_id = p_entry_id and category_id = sale.category_id), 0);
    if sale.items_cents <> received + owed then
      raise exception 'Os itens vendidos de % somam R$ %; recebido R$ % + a pagar R$ %', sale.category_name,
        public.brl(sale.items_cents), public.brl(received), public.brl(owed);
    end if;
  end loop;

  -- 4. Origem das linhas: venda quando a rubrica da linha tem itens vendidos no lançamento.
  update public.debts d set origin = case when exists (
      select 1 from public.entry_sale_items i join public.entry_splits s on s.id = i.split_id
      where i.entry_id = p_entry_id and s.category_id = d.category_id)
    then 'venda'::public.debt_origin else 'lancamento' end
  where d.origin_entry_id = p_entry_id;
end;
$_$;

CREATE OR REPLACE FUNCTION public.update_ledger_entry(p_entry_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare split_documents jsonb;
  entry_group uuid;
  old_payment_method uuid;
  old_account uuid;
  before_state jsonb;
  documents_per_split boolean;
begin
  select group_id, payment_method_id, account_id into entry_group, old_payment_method, old_account
  from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.can_write_finance(entry_group) then raise exception 'Lançamento não encontrado ou sem permissão'; end if;
  perform public.validate_entry_totals(p_total_cents, p_splits);
  if not exists (
    select 1 from public.payment_methods where id = p_payment_method_id and group_id = entry_group
      and (active or id = old_payment_method)
  ) then raise exception 'Forma de pagamento inválida'; end if;
  if p_account_id is not null and not exists (
    select 1 from public.accounts where id = p_account_id and group_id = entry_group and (active or id = old_account)
  ) then raise exception 'Conta inválida'; end if;

  if char_length(p_notes) > 2000 then raise exception 'Observações: no máximo 2.000 caracteres'; end if;

  before_state := public.ledger_entry_snapshot(p_entry_id);

  -- Chamadas antigas ainda podem informar um documento comum. O formulário envia os dois campos em cada rateio.
  select not exists (
    select 1 from jsonb_array_elements(p_splits) split
    where coalesce(split->>'kind', 'rateio') <> 'divida'
      and not (split ? 'document' and split ? 'document_filed')
  ) into documents_per_split;

  update public.ledger_entries set
    entry_date = p_entry_date,
    name = trim(p_name),
    account_id = coalesce(p_account_id, old_account),
    payment_method_id = p_payment_method_id,
    document = case when documents_per_split then document else nullif(trim(p_document), '') end,
    document_filed = case when documents_per_split then document_filed else coalesce(p_document_filed, false) end,
    total_cents = p_total_cents,
    notes = nullif(trim(p_notes), ''),
    updated_at = now()
  where id = p_entry_id;

  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) into split_documents from public.entry_splits s where s.entry_id = p_entry_id;
  if documents_per_split then
    select coalesce(jsonb_agg(value - 'document' - 'document_filed'), '[]'::jsonb)
    into split_documents from jsonb_array_elements(split_documents);
  end if;
  delete from public.entry_splits where entry_id = p_entry_id;
  perform public.write_entry_splits(p_entry_id, entry_group, p_splits, before_state->'splits');
  perform public.restore_split_documents(p_entry_id, split_documents, (before_state->>'document_filed')::boolean = coalesce(p_document_filed, false), (before_state->>'entry_date')::date = p_entry_date);
  perform public.sync_entry_sales(p_entry_id);

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.updated', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('before', before_state, 'after', public.ledger_entry_snapshot(p_entry_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.import_ledger_entries(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  split jsonb;
  account_id uuid;
  method_id uuid;
  associate_id uuid;
  splits jsonb;
  created integer := 0;
  new_accounts integer := 0;
  new_methods integer := 0;
begin
  perform public.import_ledger_entries_guard(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into account_id from public.accounts where group_id = p_group_id and lower(name) = lower(trim(r->>'account'));
      if account_id is null then
        account_id := public.create_account(p_group_id, trim(r->>'account'), 'corrente', null, null, null, 0, null, null);
        new_accounts := new_accounts + 1;
      end if;
      select id into method_id from public.payment_methods where group_id = p_group_id and lower(name) = lower(trim(r->>'payment_method'));
      if method_id is null then
        method_id := public.create_payment_method(p_group_id, trim(r->>'payment_method'));
        new_methods := new_methods + 1;
      end if;
      splits := '[]'::jsonb;
      for split in select value from jsonb_array_elements(r->'splits') loop
        associate_id := null;
        if nullif(split->>'associate', '') is not null then
          select min(a.id::text)::uuid into associate_id from public.associates a
          where a.group_id = p_group_id and lower(a.name) = lower(trim(split->>'associate'))
          having count(*) = 1;
        end if;
        splits := splits || jsonb_build_array(jsonb_build_object(
          'category_id', split->>'category_id', 'amount_cents', (split->>'amount_cents')::bigint,
          'description', split->>'description', 'associate_id', associate_id,
          'document', case when split ? 'document' then split->>'document' else r->>'document' end,
          'document_filed', coalesce((split->>'document_filed')::boolean, (r->>'filed')::boolean, false)));
      end loop;
      perform public.create_ledger_entry(p_group_id, (r->>'date')::date, r->>'name', method_id, nullif(r->>'document', ''),
        coalesce((r->>'filed')::boolean, false), (r->>'total_cents')::bigint, splits, account_id, nullif(r->>'notes', ''));
      created := created + 1;
    exception when others then
      raise exception 'lancamentos.csv, linha %: %', r->>'line', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('lançamentos', created, 'contas', new_accounts, 'formas', new_methods);
end;
$$;

CREATE OR REPLACE VIEW public.entry_split_rows WITH (security_invoker='true') AS
 SELECT s.id AS split_id,
    e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.name AS entry_name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    COALESCE(( SELECT ('NF '::text || i.number)
           FROM public.revenue_invoices i
          WHERE (i.id = s.revenue_invoice_id)), s.document) AS document,
    ((s.revenue_invoice_id IS NOT NULL) OR s.document_filed) AS document_filed,
    e.total_cents AS entry_total_cents,
    s.amount_cents,
    s.description,
    s.category_id,
    c.code AS category_code,
    c.name AS category_name,
    c.kind AS category_kind,
    c.ledger_code AS category_ledger_code,
    s.associate_id,
    a.name AS associate_name,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, s.description, array_to_string(x.external_ids, ' '::text), e.notes, a.name) AS search_text,
    e.review_status,
    s.revenue_invoice_id
   FROM ((((((public.entry_splits s
     JOIN public.ledger_entries e ON ((e.id = s.entry_id)))
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     JOIN public.categories c ON ((c.id = s.category_id)))
     LEFT JOIN public.associates a ON ((a.id = s.associate_id)))
     CROSS JOIN LATERAL ( SELECT public.entry_external_ids(e.id) AS external_ids) x);

CREATE OR REPLACE VIEW public.ledger_entry_rows WITH (security_invoker='true') AS
 SELECT e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.created_at,
    e.name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    CASE WHEN count(s.document) = count(s.id) AND min(s.document) = max(s.document) THEN min(s.document) END AS document,
    COALESCE(bool_and(((s.revenue_invoice_id IS NOT NULL) OR s.document_filed)) FILTER (WHERE (s.id IS NOT NULL)), e.document_filed) AS document_filed,
    e.total_cents,
    (count(s.id))::integer AS split_count,
    COALESCE(array_agg(DISTINCT s.category_id) FILTER (WHERE (s.category_id IS NOT NULL)), '{}'::uuid[]) AS category_ids,
    COALESCE(array_agg(DISTINCT s.associate_id) FILTER (WHERE (s.associate_id IS NOT NULL)), '{}'::uuid[]) AS associate_ids,
    COALESCE(bool_or((s.associate_id IS NULL)), false) AS has_split_without_associate,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, string_agg(s.description, ' '::text), array_to_string(x.external_ids, ' '::text), e.notes, string_agg(DISTINCT a.name, ' '::text)) AS search_text,
    e.review_status
   FROM (((((public.ledger_entries e
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     LEFT JOIN public.entry_splits s ON ((s.entry_id = e.id)))
     LEFT JOIN public.associates a ON ((a.id = s.associate_id)))
     CROSS JOIN LATERAL ( SELECT public.entry_external_ids(e.id) AS external_ids) x)
  GROUP BY e.id, pm.name, acc.name, acc.ledger_code, x.external_ids;

CREATE OR REPLACE VIEW public.revenue_invoice_group_totals WITH (security_invoker='true') AS
 WITH cash AS (
         SELECT e.group_id,
            m.invoice_group_id,
                CASE
                    WHEN (m.invoice_group_id IS NULL) THEN s.category_id
                    ELSE NULL::uuid
                END AS category_id,
            (date_trunc('month'::text, (e.entry_date)::timestamp without time zone))::date AS reference_month,
            (sum(s.amount_cents))::bigint AS cash_cents,
            coalesce(sum(s.amount_cents) filter (where s.revenue_invoice_id is null
              and (not s.document_filed or nullif(btrim(s.document), '') is null)), 0)::bigint as open_cents,
            coalesce(sum(s.amount_cents) filter (where s.revenue_invoice_id is null
              and s.document_filed and nullif(btrim(s.document), '') is not null), 0)::bigint as documented_cents
           FROM (((public.entry_splits s
             JOIN public.ledger_entries e ON ((e.id = s.entry_id)))
             JOIN public.revenue_invoice_eligible_categories c ON (((c.id = s.category_id) AND (c.group_id = e.group_id))))
             LEFT JOIN public.revenue_invoice_group_categories m ON ((m.category_id = c.id)))
          WHERE (s.amount_cents > 0)
          GROUP BY e.group_id, m.invoice_group_id,
                CASE
                    WHEN (m.invoice_group_id IS NULL) THEN s.category_id
                    ELSE NULL::uuid
                END, ((date_trunc('month'::text, (e.entry_date)::timestamp without time zone))::date)
        ), issued AS (
         SELECT i.group_id,
            COALESCE(i.invoice_group_id, m.invoice_group_id) AS invoice_group_id,
                CASE
                    WHEN (COALESCE(i.invoice_group_id, m.invoice_group_id) IS NULL) THEN i.category_id
                    ELSE NULL::uuid
                END AS category_id,
            i.reference_month,
            (sum(i.amount_cents))::bigint AS issued_cents
           FROM (public.revenue_invoices i
             LEFT JOIN public.revenue_invoice_group_categories m ON ((m.category_id = i.category_id)))
          GROUP BY i.group_id, COALESCE(i.invoice_group_id, m.invoice_group_id),
                CASE
                    WHEN (COALESCE(i.invoice_group_id, m.invoice_group_id) IS NULL) THEN i.category_id
                    ELSE NULL::uuid
                END, i.reference_month
        ), combined AS (
         SELECT cash.group_id,
            cash.invoice_group_id,
            cash.category_id,
            cash.reference_month,
            cash.cash_cents,
            cash.open_cents,
            cash.documented_cents AS issued_cents
           FROM cash
        UNION ALL
         SELECT issued.group_id,
            issued.invoice_group_id,
            issued.category_id,
            issued.reference_month,
            0,
            0,
            issued.issued_cents
           FROM issued
        )
 SELECT group_id,
    invoice_group_id,
    category_id,
    reference_month,
    (sum(cash_cents))::bigint AS cash_cents,
    (sum(issued_cents))::bigint AS issued_cents,
    (sum(open_cents))::bigint AS pending_cents
   FROM combined
  GROUP BY group_id, invoice_group_id, category_id, reference_month;

CREATE OR REPLACE VIEW public.revenue_invoice_totals WITH (security_invoker='true') AS
 WITH RECURSIVE donation_categories AS (
         SELECT categories.id
           FROM public.categories
          WHERE categories.donation
        UNION
         SELECT c.id
           FROM (public.categories c
             JOIN donation_categories d ON ((c.parent_id = d.id)))
        ), cash AS (
         SELECT e.group_id,
            s.category_id,
            (date_trunc('month'::text, (e.entry_date)::timestamp without time zone))::date AS reference_month,
            (sum(s.amount_cents))::bigint AS cash_cents,
            coalesce(sum(s.amount_cents) filter (where s.revenue_invoice_id is null
              and (not s.document_filed or nullif(btrim(s.document), '') is null)), 0)::bigint as open_cents,
            coalesce(sum(s.amount_cents) filter (where s.revenue_invoice_id is null
              and s.document_filed and nullif(btrim(s.document), '') is not null), 0)::bigint as documented_cents
           FROM ((public.entry_splits s
             JOIN public.ledger_entries e ON ((e.id = s.entry_id)))
             JOIN public.categories c ON ((c.id = s.category_id)))
          WHERE ((c.kind = 'receita'::public.category_kind) AND (NOT c.transfer) AND (s.amount_cents > 0) AND (NOT (EXISTS ( SELECT 1
                   FROM donation_categories d
                  WHERE (d.id = c.id)))))
          GROUP BY e.group_id, s.category_id, ((date_trunc('month'::text, (e.entry_date)::timestamp without time zone))::date)
        ), issued AS (
         SELECT revenue_invoices.group_id,
            revenue_invoices.category_id,
            revenue_invoices.reference_month,
            (sum(revenue_invoices.amount_cents))::bigint AS issued_cents
           FROM public.revenue_invoices
          WHERE (revenue_invoices.category_id IS NOT NULL)
          GROUP BY revenue_invoices.group_id, revenue_invoices.category_id, revenue_invoices.reference_month
        )
 SELECT group_id,
    category_id,
    reference_month,
    COALESCE(cash.cash_cents, (0)::bigint) AS cash_cents,
    COALESCE(issued.issued_cents, (0)::bigint) + COALESCE(cash.documented_cents, (0)::bigint) AS issued_cents,
    COALESCE(cash.open_cents, (0)::bigint) AS pending_cents
   FROM (cash
     FULL JOIN issued USING (group_id, category_id, reference_month));

COMMIT;
