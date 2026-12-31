-- O rateio mantém o id ao editar o lançamento (antes era apagado e recriado, e perdia a ligação com a mensalidade).
-- Pré-requisito dos anexos por rateio. O app anterior continua funcionando: sem `id`, o rateio é recriado como antes.
begin;

CREATE OR REPLACE FUNCTION public.restore_split_documents(p_entry_id uuid, p_previous jsonb, p_preserve_manual boolean, p_preserve_invoice boolean) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with previous_rows as (
    select d.*, row_number() over (
      partition by category_id, amount_cents, description, associate_id, debt_id order by created_at, id
    ) as ordinal
    from jsonb_populate_recordset(null::public.entry_splits, p_previous) d
    where not exists (select 1 from public.entry_splits kept where kept.id = d.id)
  ), next_rows as (
    select s.*, row_number() over (
      partition by category_id, amount_cents, description, associate_id, debt_id order by created_at, id
    ) as ordinal
    from public.entry_splits s where s.entry_id = p_entry_id
      and not exists (select 1 from jsonb_array_elements(p_previous) p where (p->>'id')::uuid = s.id)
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
      raise exception '%', public.err('a_divida_deste_lancamento_ja_tem_pagamento_nao_sai', jsonb_build_array(line.description));
    end if;
    delete from public.debts where id = line.id;
  end loop;
  for split in select value from jsonb_array_elements(p_splits) where value->>'kind' = 'divida' loop
    split_category := nullif(split->>'category_id', '')::uuid;
    split_associate := nullif(split->>'associate_id', '')::uuid;
    split_amount := coalesce(nullif(split->>'amount_cents', '')::bigint, 0);
    split_debt := nullif(split->>'debt_id', '')::uuid;
    if not exists (select 1 from public.categories c where c.id = split_category and c.group_id = p_group_id and c.kind = 'receita') then
      raise exception 'a_linha_de_divida_precisa_de_uma_rubrica_de_receita';
    end if;
    if split_associate is null or not exists (select 1 from public.associates a where a.id = split_associate and a.group_id = p_group_id) then
      raise exception 'a_linha_de_divida_precisa_do_associado_que_fica_devendo';
    end if;
    if split_amount <= 0 then raise exception 'informe_o_valor_de_cada_linha_de_divida'; end if;
    if char_length(trim(coalesce(split->>'description', ''))) not between 2 and 200 then raise exception 'descreva_cada_linha_de_divida'; end if;
    if split_debt is null then
      insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, origin, origin_entry_id, created_by, updated_by)
      values (p_group_id, split_associate, entry_date, split_amount, trim(split->>'description'), split_category, 'lancamento', p_entry_id, auth.uid(), auth.uid());
    else
      select * into line from public.debts where id = split_debt and origin_entry_id = p_entry_id for update;
      if line.id is null then raise exception 'linha_de_divida_nao_encontrada_neste_lancamento'; end if;
      if (line.category_id <> split_category or line.associate_id <> split_associate) and exists (select 1 from public.entry_splits where debt_id = line.id) then
        raise exception '%', public.err('a_divida_ja_tem_pagamento_rubrica_e_associado_nao_mudam', jsonb_build_array(line.description));
      end if;
      if split_amount < public.debt_paid_cents(line.id) then raise exception '%', public.err('a_divida_nao_pode_ficar_abaixo_do_que_ja_foi_pago', jsonb_build_array(line.description)); end if;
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
    if not found then raise exception 'rubrica_invalida'; end if;
    if category_kind = 'receita' and split_amount < 0 then raise exception 'rubrica_de_receita_exige_valor_de_entrada'; end if;
    if category_kind = 'despesa' and split_amount > 0 then raise exception 'rubrica_de_despesa_exige_valor_de_saida'; end if;

    split_associate := nullif(split->>'associate_id', '')::uuid;
    if split_associate is not null and not exists (
      select 1 from public.associates a where a.id = split_associate and a.group_id = p_group_id
        and (a.active or current_setting('geas.import_any_associate', true) = 'on' or exists (select 1 from jsonb_array_elements(p_previous_splits) prev where nullif(prev->>'associate_id', '')::uuid = split_associate))
    ) then raise exception 'associado_invalido'; end if;

    split_debt := nullif(split->>'debt_id', '')::uuid;
    has_items := jsonb_typeof(split->'items') = 'array' and jsonb_array_length(split->'items') > 0;
    if split_debt is not null and has_items then raise exception 'rateio_que_paga_divida_nao_tem_itens_vendidos_ja_sairam_na'; end if;

    if char_length(split->>'document') > 60 then raise exception 'documento_do_rateio_no_maximo_60_caracteres'; end if;
    split_id := nullif(split->>'id', '')::uuid;
    if split_id is null then
      insert into public.entry_splits (entry_id, category_id, amount_cents, description, associate_id, debt_id, document, document_filed)
      values (p_entry_id, split_category, split_amount, trim(split->>'description'), split_associate, split_debt,
        case when split ? 'document' then nullif(btrim(split->>'document'), '') else entry_document end,
        coalesce((split->>'document_filed')::boolean, entry_filed))
      returning id into split_id;
    else
      -- A nota fiscal da receita vale para a rubrica e o valor: mudou um deles, volta a ficar pendente.
      update public.entry_splits s set
        category_id = split_category, amount_cents = split_amount, description = trim(split->>'description'),
        associate_id = split_associate, debt_id = split_debt,
        document = case when split ? 'document' then nullif(btrim(split->>'document'), '') else s.document end,
        document_filed = coalesce((split->>'document_filed')::boolean, s.document_filed),
        revenue_invoice_id = case when s.category_id = split_category and s.amount_cents = split_amount then s.revenue_invoice_id end
      where s.id = split_id and s.entry_id = p_entry_id;
      if not found then raise exception 'o_lancamento_mudou_recarregue_a_pagina'; end if;
    end if;

    if has_items then
      if not public.category_sells_items(split_category) then
        raise exception '%', public.err('a_rubrica_do_rateio_nao_vende_itens_do_inventario', jsonb_build_array(trim(split->>'description')));
      end if;
      item_position := 0;
      for item in select value from jsonb_array_elements(split->'items') loop
        item_lot := null;
        select * into item_lot from public.inventory_lots l
        where l.id = nullif(item->>'lot_id', '')::uuid and l.group_id = p_group_id
          and (l.for_sale or exists (select 1 from public.entry_sale_draws d where d.entry_id = p_entry_id and d.lot_id = l.id));
        if item_lot.id is null then raise exception 'lote_a_venda_invalido'; end if;
        item_quantity := (item->>'quantity')::integer;
        item_price := (item->>'unit_price_cents')::bigint;
        if item_quantity is null or item_quantity <= 0 then raise exception 'informe_a_quantidade_de_cada_item_vendido'; end if;
        if item_price is null or item_price < 0 then raise exception 'informe_o_preco_de_cada_item_vendido'; end if;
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
      raise exception '%', public.err('os_itens_vendidos_de_somam_r_recebido_r_a_pagar_r', jsonb_build_array(sale.category_name, public.brl(sale.items_cents), public.brl(received), public.brl(owed)));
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
  kept uuid[];
  entry_group uuid;
  old_payment_method uuid;
  old_account uuid;
  before_state jsonb;
  documents_per_split boolean;
begin
  select group_id, payment_method_id, account_id into entry_group, old_payment_method, old_account
  from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'financeiro:lancar') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  if public.entry_touches_debts(p_entry_id, p_splits) and not public.has_permission(entry_group, 'dividas:ver-nomes') then
    raise exception 'sem_permissao_para_lancar_dividas';
  end if;
  perform public.validate_entry_totals(p_total_cents, p_splits);
  if not exists (
    select 1 from public.payment_methods where id = p_payment_method_id and group_id = entry_group
      and (active or id = old_payment_method)
  ) then raise exception 'forma_de_pagamento_invalida'; end if;
  if p_account_id is not null and not exists (
    select 1 from public.accounts where id = p_account_id and group_id = entry_group and (active or id = old_account)
  ) then raise exception 'conta_invalida'; end if;

  if char_length(p_notes) > 2000 then raise exception 'observacoes_no_maximo_2_000_caracteres'; end if;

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

  -- O rateio que volta com `id` é atualizado, não recriado: o que aponta para ele (mensalidade, nota) continua valendo.
  select coalesce(array_agg(nullif(value->>'id', '')::uuid) filter (where nullif(value->>'id', '') is not null), '{}') into kept
  from jsonb_array_elements(p_splits) where coalesce(value->>'kind', 'rateio') <> 'divida';
  if (select count(*) from public.entry_splits where entry_id = p_entry_id and id = any(kept)) <> cardinality(kept) then
    raise exception 'o_lancamento_mudou_recarregue_a_pagina';
  end if;
  delete from public.entry_sale_items where entry_id = p_entry_id;
  delete from public.entry_splits where entry_id = p_entry_id and not (id = any(kept));
  -- A ligação com o mês da mensalidade cai só quando o rateio deixa de servir para ele (a regra de `set_fee_record`).
  delete from public.fee_record_splits f using public.entry_splits s, jsonb_array_elements(p_splits) split
  where f.split_id = s.id and s.entry_id = p_entry_id and s.id = nullif(split->>'id', '')::uuid
    and (s.associate_id is distinct from nullif(split->>'associate_id', '')::uuid
      or s.debt_id is distinct from nullif(split->>'debt_id', '')::uuid
      or (s.category_id <> (split->>'category_id')::uuid
        and not ((split->>'category_id')::uuid = any(public.fee_category_ids(entry_group)))));
  -- Os pagamentos de dívida saem todos antes de voltar: trocar valores entre dois rateios não pode passar do que falta.
  update public.entry_splits set debt_id = null where entry_id = p_entry_id and debt_id is not null;
  if (before_state->>'entry_date')::date <> p_entry_date then
    update public.entry_splits set revenue_invoice_id = null where entry_id = p_entry_id and revenue_invoice_id is not null;
  end if;
  perform public.write_entry_splits(p_entry_id, entry_group, p_splits, before_state->'splits');
  perform public.restore_split_documents(p_entry_id, split_documents, (before_state->>'document_filed')::boolean = coalesce(p_document_filed, false), (before_state->>'entry_date')::date = p_entry_date);
  perform public.sync_entry_sales(p_entry_id);

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.updated', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('before', before_state, 'after', public.ledger_entry_snapshot(p_entry_id)));
end;
$$;

commit;
