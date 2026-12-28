-- Histórico evento a evento (docs/permissoes.md, etapa 6): `historico:ver` abre o histórico dos módulos que a pessoa vê, sem
-- pedir revisar ou configurar, e cada evento sai inteiro, sem nome ou não sai, conforme os dados que ela pode ver.
-- Vem depois de 2026-12-28-4.
begin;
set local check_function_bodies = false;

CREATE OR REPLACE FUNCTION public.can_read_audit(p_group_id uuid, p_module text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  -- abre o histórico do módulo; o que aparece de cada evento, `audit_visibility` diz
  select public.has_permission(p_group_id, 'historico:ver') and case p_module
    when 'financeiro' then public.can_read_finance(p_group_id) or public.has_permission(p_group_id, 'mensalidades:ver')
      or public.has_permission(p_group_id, 'dividas:ver')
    when 'inventario' then public.can_read_inventory(p_group_id)
    when 'associados' then public.has_permission(p_group_id, 'associados:ver-lista') or public.can_read_associates(p_group_id)
      or public.has_permission(p_group_id, 'associados:ver-minha-secao') or public.has_permission(p_group_id, 'controle:ver')
      or public.has_permission(p_group_id, 'frequencia:ver') or public.has_permission(p_group_id, 'formacao:ver')
    when 'acoes' then public.can_read_tasks(p_group_id)
    else public.has_permission(p_group_id, 'usuarios:gerenciar')
  end;
$$;

CREATE OR REPLACE FUNCTION public.audit_permissions(p_group_id uuid) RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  -- as permissões de quem consulta, lidas uma vez por consulta
  select coalesce(array_agg(permission), '{}') from public.membership_permissions where group_id = p_group_id and user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.audit_visibility(p_permissions text[], p_associates text[], p_action text, p_entity_type text, p_entity_id text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  -- nulo: o evento não aparece; 'sem_nome': sem dizer de quem é; 'parcial': sem os dados que pedem outra permissão;
  -- 'inteiro'. `p_associates`: jovens das seções da pessoa (`my_section_associate_ids`).
  select case
    when split_part(p_action, '.', 1) = 'fee' then case
      when p_entity_type = 'group' then case when p_permissions && array['mensalidades:ver', 'mensalidades:configurar'] then 'inteiro' end
      when not 'mensalidades:ver' = any(p_permissions) then null
      when 'dividas:ver-nomes' = any(p_permissions) then 'inteiro' else 'sem_nome' end
    when split_part(p_action, '.', 1) in ('debt', 'debt_account') then case
      when not 'dividas:ver' = any(p_permissions) then null
      when 'dividas:ver-nomes' = any(p_permissions) then 'inteiro' else 'sem_nome' end
    when public.audit_module(p_action) = 'financeiro' then case
      when not 'financeiro:ver-lancamentos' = any(p_permissions) then null
      -- o CPF do extrato e o nome de quem recebe o recibo
      when p_permissions && array['extrato:conciliar', 'recibos:emitir'] and 'recibos:ver' = any(p_permissions) then 'inteiro' else 'parcial' end
    when public.audit_module(p_action) = 'inventario' then case when 'inventario:ver' = any(p_permissions) then 'inteiro' end
    when public.audit_module(p_action) = 'acoes' then case when 'acoes:ver' = any(p_permissions) then 'inteiro' end
    when split_part(p_action, '.', 1) in ('control_status', 'control_item', 'control_items') then case when 'controle:ver' = any(p_permissions) then 'inteiro' end
    when split_part(p_action, '.', 1) = 'attendance' then case when 'frequencia:ver' = any(p_permissions) then 'inteiro' end
    when split_part(p_action, '.', 1) = 'training' then case when 'formacao:ver' = any(p_permissions) then 'inteiro' end
    when split_part(p_action, '.', 1) in ('associate', 'associates', 'relative', 'enrollment') then case
      when not ('associados:ver-fichas' = any(p_permissions) or (p_entity_type = 'associate' and coalesce(p_entity_id = any(p_associates), false))) then null
      -- a inscrição anota quanto a família pagou e quanto ficou devendo
      when split_part(p_action, '.', 1) = 'enrollment' and not 'dividas:ver-nomes' = any(p_permissions) then 'parcial' else 'inteiro' end
    else 'inteiro'
  end;
$$;

CREATE OR REPLACE FUNCTION public.audit_details(p_details jsonb, p_visibility text, p_action text, p_permissions text[]) RETURNS jsonb
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select case
    when p_visibility = 'inteiro' or p_details is null or jsonb_typeof(p_details) <> 'object' then case when p_visibility = 'inteiro' then p_details end
    -- sem nome: só os campos desta lista; um campo novo fica de fora até entrar nela
    when p_visibility = 'sem_nome' then (
      select coalesce(jsonb_object_agg(d.key, case when d.key in ('before', 'after') and jsonb_typeof(d.value) = 'object'
        then (select coalesce(jsonb_object_agg(i.key, i.value), '{}') from jsonb_each(d.value) i where i.key = any(safe.keys)) else d.value end), '{}')
      from (select array['year', 'month', 'status', 'pays', 'amount_cents', 'monthly_cents', 'debt_date', 'description', 'origin', 'category_id'] as keys) safe
      cross join jsonb_each(p_details) d where d.key = any(safe.keys) or d.key in ('before', 'after'))
    when p_action like 'enrollment.%' then p_details - array['owed_cents', 'paid_cents', 'entry_id']
      - case when p_details->>'key' = 'pagamento' then array['note'] else '{}'::text[] end
    else public.mask_cpf((p_details - case when 'recibos:ver' = any(p_permissions) then '{}'::text[] else array['donor_name'] end)::text)::jsonb
  end;
$$;

CREATE OR REPLACE FUNCTION public.audit_log(p_group_id uuid, p_module text, p_entity_type text DEFAULT NULL::text, p_entity_id text DEFAULT NULL::text, p_actor uuid DEFAULT NULL::uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_before bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50) RETURNS TABLE(id bigint, created_at timestamp with time zone, action text, entity_type text, entity_id text, actor_id uuid, actor_label text, entity_label text, entity_live boolean, item_label text, details jsonb)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
  with access as materialized (
    select public.audit_permissions(p_group_id) as permissions, public.my_section_associate_ids()::text[] as associates
  ),
  page as (
    select e.*, v.visibility, access.permissions from access cross join public.audit_events e
    cross join lateral (select public.audit_visibility(access.permissions, access.associates, e.action, e.entity_type, e.entity_id) as visibility) v
    where (select public.can_read_audit(p_group_id, p_module)) and v.visibility is not null
      and e.group_id = p_group_id and public.audit_module(e.action) = p_module
      and (p_entity_type is null or e.entity_type = p_entity_type)
      -- o filtro por registro não alcança evento sem nome: diria de quem ele é
      and (p_entity_id is null or (e.entity_id = p_entity_id and v.visibility <> 'sem_nome'))
      and (p_actor is null or e.actor_id = p_actor)
      and (p_from is null or e.created_at >= p_from::timestamptz)
      and (p_to is null or e.created_at < (p_to + 1)::timestamptz)
      and (p_before is null or e.id < p_before)
      -- em quarentena: a lista sai uma vez por consulta, nunca uma busca por evento
      and not (e.entity_type = 'associate' and e.entity_id = any((select coalesce(array_agg(q.id::text), '{}') from public.associates q where q.deletion_due_on is not null)::text[]))
    order by e.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ),
  -- o nome sai uma vez por autor da página, não por linha
  actors as materialized (
    select d.actor_id, public.audit_actor_label(p_group_id, d.actor_id) as label from (select distinct actor_id from page) d
  )
  select e.id, e.created_at, e.action, e.entity_type, case when e.visibility <> 'sem_nome' then e.entity_id end, e.actor_id, act.label,
    case when e.visibility = 'sem_nome' then 'Nome oculto' else coalesce(cur.label,
      -- apagado (ou sem tabela própria): o nome gravado no próprio registro
      case when e.visibility = 'parcial' then public.mask_cpf(coalesce(e.details->>'name', e.details->'after'->>'name', e.details->'before'->>'name'))
        else coalesce(e.details->>'name', e.details->'after'->>'name', e.details->'before'->>'name') end,
      e.details->>'title', e.details->'after'->>'title', e.details->'before'->>'title') end,
    cur.label is not null and e.visibility <> 'sem_nome',
    case when e.action like 'control_status.%' then (select x.name from public.control_items x
      where x.id::text = coalesce(e.details->'after'->>'item_id', e.details->'before'->>'item_id', e.details->>'item_id')) end,
    public.audit_details(e.details, e.visibility, e.action, e.permissions)
  from page e
  left join actors act on act.actor_id is not distinct from e.actor_id
  left join lateral (select
      case when e.entity_id ~ '^[0-9a-f-]{36}$' then case e.entity_type
        when 'associate' then (select x.name from public.associates x where x.id = e.entity_id::uuid)
        when 'relative' then (select x.name from public.relatives x where x.id = e.entity_id::uuid)
        when 'control_item' then (select x.name from public.control_items x where x.id = e.entity_id::uuid)
        when 'section' then (select x.name from public.sections x where x.id = e.entity_id::uuid)
        when 'attendance_session' then (select to_char(x.day, 'DD/MM/YYYY') || coalesce(' ' || x.label, '') from public.attendance_sessions x where x.id = e.entity_id::uuid)
        when 'patrol' then (select x.name from public.patrols x where x.id = e.entity_id::uuid)
        when 'debt' then (select a.name from public.associates a where a.deletion_due_on is null and a.id = coalesce(
          (select x.associate_id from public.debts x where x.id = e.entity_id::uuid),
          (coalesce(e.details->'before', e.details->'after')->>'associate_id')::uuid))
        when 'ledger_entry' then (select case when e.visibility = 'parcial' then public.mask_cpf(x.name) else x.name end from public.ledger_entries x where x.id = e.entity_id::uuid)
        when 'category' then (select x.code || ' ' || x.name from public.categories x where x.id = e.entity_id::uuid)
        when 'account' then (select x.name from public.accounts x where x.id = e.entity_id::uuid)
        when 'payment_method' then (select x.name from public.payment_methods x where x.id = e.entity_id::uuid)
        when 'inventory_material' then (select x.name from public.inventory_materials x where x.id = e.entity_id::uuid)
        when 'inventory_lot' then (select m.name from public.inventory_lots x join public.inventory_materials m on m.id = x.material_id where x.id = e.entity_id::uuid)
        when 'inventory_unit' then (select m.name || ' ' || x.tag from public.inventory_units x join public.inventory_materials m on m.id = x.material_id where x.id = e.entity_id::uuid)
        when 'inventory_location' then (select x.name from public.inventory_locations x where x.id = e.entity_id::uuid)
        when 'inventory_family' then (select x.name from public.inventory_families x where x.id = e.entity_id::uuid)
        when 'task' then (select x.title from public.tasks x where x.id = e.entity_id::uuid)
        when 'task_event' then (select x.title from public.task_events x where x.id = e.entity_id::uuid)
        when 'task_plan' then (select x.year::text from public.task_plans x where x.id = e.entity_id::uuid)
        when 'task_area' then (select x.name from public.task_areas x where x.id = e.entity_id::uuid)
      end end as label) cur on true
  order by e.id desc;
$_$;

CREATE OR REPLACE FUNCTION public.audit_actors(p_group_id uuid, p_module text) RETURNS TABLE(actor_id uuid, actor_label text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with access as materialized (
    select public.audit_permissions(p_group_id) as permissions, public.my_section_associate_ids()::text[] as associates
  ),
  -- a visibilidade depende do registro só para quem vê apenas a própria seção: agrupar antes evita avaliar cada evento
  events as materialized (
    select distinct e.actor_id, e.action, e.entity_type,
      case when e.entity_type = 'associate' and cardinality(access.associates) > 0 then e.entity_id end as entity_id
    from access cross join public.audit_events e
    where (select public.can_read_audit(p_group_id, p_module)) and e.group_id = p_group_id and e.actor_id is not null
  )
  select a.actor_id, public.audit_actor_label(p_group_id, a.actor_id)
  from (select distinct e.actor_id from access cross join events e
        where public.audit_module(e.action) = p_module
          and public.audit_visibility(access.permissions, access.associates, e.action, e.entity_type, e.entity_id) is not null) a
  order by 2;
$$;

CREATE OR REPLACE FUNCTION public.ledger_entry_history(p_entry_id uuid) RETURNS TABLE(id bigint, created_at timestamp with time zone, action text, actor_email text, details jsonb)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid; sees_documents boolean; sees_receipts boolean;
begin
  select e.group_id into entry_group from public.ledger_entries e where e.id = p_entry_id;
  if entry_group is null then
    -- excluído ou agrupado: o grupo vem do próprio evento, e só para quem lê o Financeiro dele
    select ev.group_id into entry_group from public.audit_events ev
    where ev.entity_type = 'ledger_entry' and ev.entity_id = p_entry_id::text
      and ev.action in ('ledger_entry.deleted', 'ledger_entry.merged')
      and public.has_permission(ev.group_id, 'financeiro:ver-lancamentos')
    order by ev.created_at desc limit 1;
    if entry_group is null then return; end if;
  elsif not public.has_permission(entry_group, 'financeiro:ver-lancamentos') then
    return;
  end if;
  sees_documents := public.can_see_statement_documents(entry_group);
  sees_receipts := public.has_permission(entry_group, 'recibos:ver');
  return query
  select ev.id, ev.created_at, ev.action, u.email::text,
    case when sees_documents then d.details else public.mask_cpf(d.details::text)::jsonb end
  from public.audit_events ev
  -- de quem é o recibo, só para quem vê os recibos
  cross join lateral (select case when sees_receipts then ev.details else ev.details - 'donor_name' end as details) d
  left join auth.users u on u.id = ev.actor_id
  where ev.group_id = entry_group
    and (
      (ev.entity_type = 'ledger_entry' and ev.entity_id = p_entry_id::text)
      or (ev.entity_type = 'reconciliation' and ev.details->'ledger_entry_ids' ? p_entry_id::text)
      or (ev.action = 'reconciliation.suggestion_rejected' and ev.details->>'ledger_entry_id' = p_entry_id::text)
    )
  order by ev.created_at desc, ev.id desc
  limit 500;
end;
$$;

REVOKE ALL ON FUNCTION public.audit_permissions(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_permissions(p_group_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.audit_visibility(p_permissions text[], p_associates text[], p_action text, p_entity_type text, p_entity_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_visibility(p_permissions text[], p_associates text[], p_action text, p_entity_type text, p_entity_id text) TO authenticated;
REVOKE ALL ON FUNCTION public.audit_details(p_details jsonb, p_visibility text, p_action text, p_permissions text[]) FROM PUBLIC;

drop policy if exists "module editors read audit" on public.audit_events;
drop policy if exists "readers of the whole event" on public.audit_events;
CREATE POLICY "readers of the whole event" ON public.audit_events FOR SELECT TO authenticated USING (public.can_read_audit(group_id, public.audit_module(action))
  AND public.audit_visibility(public.audit_permissions(group_id), (SELECT public.my_section_associate_ids())::text[], action, entity_type, entity_id) = 'inteiro');

commit;
