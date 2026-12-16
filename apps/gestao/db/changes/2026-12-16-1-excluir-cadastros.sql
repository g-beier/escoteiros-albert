-- Excluir cadastros sem uso (2026-12-16): contas e formas de pagamento sem lançamentos, divisões do inventário sem
-- material nem histórico, famílias sem materiais e itens de controle (com as situações registradas neles). Inativar
-- continua sendo o caminho para o que tem uso. Cada exclusão grava no histórico um retrato do que saiu (o nome fica
-- legível no Histórico mesmo sem o registro). Idempotente (create or replace), para bancos já inicializados; o
-- schema.sql já traz o mesmo. Aplicar como dono: local `psql -f`, Azure `node scripts/maintenance.mjs apply <arquivo>`.
begin;

-- Conta sem lançamentos nem extratos. As formas de pagamento que a sugeriam ficam sem conta padrão (FK set null).
CREATE OR REPLACE FUNCTION public.delete_account(p_account_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account public.accounts%rowtype; cleared int := 0;
begin
  select * into account from public.accounts where id = p_account_id for update;
  if account.id is null or not public.can_edit_group(account.group_id) then raise exception 'conta_nao_encontrada_ou_sem_permissao'; end if;
  if exists (select 1 from public.ledger_entries where account_id = account.id)
    or exists (select 1 from public.statement_lines where account_id = account.id)
    or exists (select 1 from public.statement_imports where account_id = account.id) then
    raise exception 'conta_em_uso_nao_pode_ser_excluida';
  end if;
  select count(*) into cleared from public.payment_methods where default_account_id = account.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account.group_id, auth.uid(), 'account.deleted', 'account', account.id::text,
    jsonb_build_object('name', account.name, 'kind', account.kind, 'bank', account.bank, 'branch', account.branch,
      'number', account.number, 'opening_balance_cents', account.opening_balance_cents, 'opening_date', account.opening_date,
      'ledger_code', account.ledger_code, 'active', account.active, 'cleared_payment_method_defaults', cleared));
  delete from public.accounts where id = account.id;
end;
$$;

REVOKE ALL ON FUNCTION public.delete_account(p_account_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_account(p_account_id uuid) TO authenticated;

-- Forma de pagamento sem lançamentos.
CREATE OR REPLACE FUNCTION public.delete_payment_method(p_payment_method_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method public.payment_methods%rowtype;
begin
  select * into method from public.payment_methods where id = p_payment_method_id for update;
  if method.id is null or not public.can_edit_group(method.group_id) then raise exception 'forma_de_pagamento_nao_encontrada_ou_sem_permissao'; end if;
  if exists (select 1 from public.ledger_entries where payment_method_id = method.id) then
    raise exception 'forma_de_pagamento_em_uso_nao_pode_ser_excluida';
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method.group_id, auth.uid(), 'payment_method.deleted', 'payment_method', method.id::text,
    jsonb_build_object('name', method.name, 'active', method.active, 'default_account_id', method.default_account_id));
  delete from public.payment_methods where id = method.id;
end;
$$;

REVOKE ALL ON FUNCTION public.delete_payment_method(p_payment_method_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_payment_method(p_payment_method_id uuid) TO authenticated;

-- Divisão sem subdivisões e que nunca guardou material: lotes (mesmo zerados) e peças (mesmo baixadas) ficam no
-- histórico das movimentações, e as contagens da conferência são por divisão. A ordem dos materiais nela sai junto.
CREATE OR REPLACE FUNCTION public.inventory_delete_location(p_location_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare location public.inventory_locations%rowtype; location_path text;
begin
  select * into location from public.inventory_locations where id = p_location_id for update;
  if location.id is null then raise exception 'divisao_nao_encontrada'; end if;
  if not public.can_manage_inventory(location.group_id) then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if exists (select 1 from public.inventory_locations where parent_id = location.id) then
    raise exception 'divisao_com_subdivisoes_nao_pode_ser_excluida';
  end if;
  if exists (select 1 from public.inventory_lots where location_id = location.id)
    or exists (select 1 from public.inventory_units where location_id = location.id)
    or exists (select 1 from public.inventory_counts where location_id = location.id)
    or exists (select 1 from public.inventory_movements where location.id in (from_location_id, to_location_id)) then
    raise exception 'divisao_com_historico_nao_pode_ser_excluida';
  end if;
  select path into location_path from public.inventory_location_paths where id = location.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (location.group_id, auth.uid(), 'inventory.location_deleted', 'inventory_location', location.id::text,
    jsonb_build_object('name', location.name, 'path', location_path, 'parent_id', location.parent_id,
      'description', location.description, 'active', location.active));
  delete from public.inventory_locations where id = location.id;
  update public.inventory_locations l set position = o.rn
  from (select id, row_number() over (order by position, name) as rn from public.inventory_locations
        where group_id = location.group_id and parent_id is not distinct from location.parent_id) o
  where l.id = o.id and l.position <> o.rn;
end;
$$;

REVOKE ALL ON FUNCTION public.inventory_delete_location(p_location_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_delete_location(p_location_id uuid) TO authenticated;

-- Família sem materiais (ativos ou não).
CREATE OR REPLACE FUNCTION public.inventory_delete_family(p_family_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare family public.inventory_families%rowtype;
begin
  select * into family from public.inventory_families where id = p_family_id for update;
  if family.id is null then raise exception 'familia_nao_encontrada'; end if;
  if not public.can_manage_inventory(family.group_id) then raise exception 'sem_permissao_para_alterar_familias'; end if;
  if exists (select 1 from public.inventory_materials where family_id = family.id) then
    raise exception 'familia_com_materiais_nao_pode_ser_excluida';
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (family.group_id, auth.uid(), 'inventory.family_deleted', 'inventory_family', family.id::text,
    jsonb_build_object('name', family.name, 'code', family.code, 'active', family.active));
  delete from public.inventory_families where id = family.id;
end;
$$;

REVOKE ALL ON FUNCTION public.inventory_delete_family(p_family_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_delete_family(p_family_id uuid) TO authenticated;

-- Item de controle: sai da matriz com as situações registradas nele (de associados e responsáveis). O histórico
-- guarda o retrato do item e quantas situações saíram; as situações de cada pessoa ficam nos eventos já gravados.
-- Devolve quantas situações foram apagadas.
CREATE OR REPLACE FUNCTION public.control_item_delete(p_item_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare item public.control_items%rowtype; removed int := 0;
begin
  select * into item from public.control_items where id = p_item_id for update;
  if item.id is null or not public.can_manage_associates(item.group_id) then
    raise exception 'item_nao_encontrado_ou_sem_permissao';
  end if;
  select count(*) into removed from public.control_statuses where item_id = item.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (item.group_id, auth.uid(), 'control_item.deleted', 'control_item', item.id::text,
    public.control_item_snapshot(item.id) || jsonb_build_object('statuses_removed', removed));
  delete from public.control_items where id = item.id;
  perform public.control_items_renumber(item.group_id, item.directorate);
  return removed;
end;
$$;

REVOKE ALL ON FUNCTION public.control_item_delete(p_item_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_item_delete(p_item_id uuid) TO authenticated;

commit;
