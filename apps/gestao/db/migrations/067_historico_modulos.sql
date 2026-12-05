-- 067 — Histórico de alterações por módulo. Toda escrita auditada grava `audit_events`, mas só o histórico do
-- lançamento lia essa tabela. Agora cada módulo tem Configurações › Histórico, para o Editor (ou mais) dele.
--
-- O módulo de um registro vem da ação (`audit_module`): fee.* e debt_account.* são do Financeiro mesmo quando a
-- entidade é o associado; control_status.* é do Associados mesmo quando a entidade é um responsável. O que não é de
-- módulo nenhum (usuários, importação, criação do grupo) fica "geral" e continua só para administradores.
-- A leitura de `audit_events` passa a seguir isso (antes: qualquer administrador de qualquer módulo lia tudo).

create function public.audit_module(p_action text) returns text
  language sql immutable parallel safe set search_path to '' as $$
  select case
    when p_action like 'inventory.%' then 'inventario'
    when p_action like 'task%' then 'acoes'
    when split_part(p_action, '.', 1) in ('ledger_entry', 'account', 'category', 'debt', 'debt_account', 'fee', 'payment_method',
      'reconciliation', 'statement', 'statement_line', 'import_profile', 'donation_signature', 'donation_receipt', 'registration') then 'financeiro'
    when split_part(p_action, '.', 1) in ('associate', 'associates', 'relative', 'control_status', 'control_item', 'control_items', 'section',
      'patrol') then 'associados'
    else 'geral'
  end;
$$;

/** Quem lê o histórico de um módulo: o Editor (ou mais) dele; o geral, administradores de algum módulo. */
create function public.can_read_audit(p_group_id uuid, p_module text) returns boolean
  language sql stable security definer set search_path to '' as $$
  select case p_module
    when 'financeiro' then public.can_edit_group(p_group_id)
    when 'inventario' then public.can_manage_inventory(p_group_id)
    when 'associados' then public.can_manage_associates(p_group_id)
    when 'acoes' then public.can_manage_tasks(p_group_id)
    else public.is_any_module_admin(p_group_id)
  end;
$$;

drop policy "admins read audit" on public.audit_events;
create policy "module editors read audit" on public.audit_events for select to authenticated
  using (public.can_read_audit(group_id, public.audit_module(action)));

create index audit_events_module_idx on public.audit_events (group_id, public.audit_module(action), id desc);

/** Nome de quem fez: o associado ligado ao acesso, senão o e-mail. Só para quem lê algum histórico do grupo. */
create function public.audit_actor_label(p_group_id uuid, p_user_id uuid) returns text
  language sql stable security definer set search_path to '' as $$
  select case when p_user_id is null then 'Sistema' else coalesce(
    (select a.name from public.memberships m join public.associates a on a.id = m.associate_id
      where m.group_id = p_group_id and m.user_id = p_user_id),
    (select u.email from auth.users u where u.id = p_user_id),
    'Usuário removido') end
  where public.can_read_audit(p_group_id, 'financeiro') or public.can_read_audit(p_group_id, 'inventario')
    or public.can_read_audit(p_group_id, 'associados') or public.can_read_audit(p_group_id, 'acoes');
$$;

/**
 * Página do histórico de um módulo, do mais recente para o mais antigo (`p_before`: id do último da página anterior).
 * Security definer com a mesma regra da política (`can_read_audit`), para usar o índice por módulo (sob RLS a função
 * do módulo não entra no índice). Associados em quarentena (018) ficam de fora, como em toda tela.
 */
create function public.audit_log(p_group_id uuid, p_module text, p_entity_type text default null, p_entity_id text default null,
  p_actor uuid default null, p_from date default null, p_to date default null, p_before bigint default null, p_limit integer default 50)
  returns table (id bigint, created_at timestamptz, action text, entity_type text, entity_id text, actor_id uuid, actor_label text,
    entity_label text, entity_live boolean, item_label text, details jsonb)
  language sql stable security definer set search_path to '' as $$
  with page as (
    select e.* from public.audit_events e
    where public.can_read_audit(p_group_id, p_module)
      and e.group_id = p_group_id and public.audit_module(e.action) = p_module
      and (p_entity_type is null or e.entity_type = p_entity_type)
      and (p_entity_id is null or e.entity_id = p_entity_id)
      and (p_actor is null or e.actor_id = p_actor)
      and (p_from is null or e.created_at >= p_from::timestamptz)
      and (p_to is null or e.created_at < (p_to + 1)::timestamptz)
      and (p_before is null or e.id < p_before)
      and not (e.entity_type = 'associate' and e.entity_id ~ '^[0-9a-f-]{36}$' and public.associate_quarantined(e.entity_id::uuid))
    order by e.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  )
  select e.id, e.created_at, e.action, e.entity_type, e.entity_id, e.actor_id, public.audit_actor_label(e.group_id, e.actor_id),
    coalesce(cur.label,
      -- apagado (ou sem tabela própria): o nome gravado no próprio registro
      e.details->>'name', e.details->'after'->>'name', e.details->'before'->>'name',
      e.details->>'title', e.details->'after'->>'title', e.details->'before'->>'title'),
    cur.label is not null,
    case when e.action like 'control_status.%' then (select x.name from public.control_items x
      where x.id::text = coalesce(e.details->'after'->>'item_id', e.details->'before'->>'item_id', e.details->>'item_id')) end,
    e.details
  from page e
  left join lateral (select
      case when e.entity_id ~ '^[0-9a-f-]{36}$' then case e.entity_type
        when 'associate' then (select x.name from public.associates x where x.id = e.entity_id::uuid)
        when 'relative' then (select x.name from public.relatives x where x.id = e.entity_id::uuid)
        when 'control_item' then (select x.name from public.control_items x where x.id = e.entity_id::uuid)
        when 'section' then (select x.name from public.sections x where x.id = e.entity_id::uuid)
        when 'patrol' then (select x.name from public.patrols x where x.id = e.entity_id::uuid)
        when 'ledger_entry' then (select x.name from public.ledger_entries x where x.id = e.entity_id::uuid)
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
$$;

revoke all on function public.can_read_audit(uuid, text) from public;
grant execute on function public.can_read_audit(uuid, text) to authenticated;
revoke all on function public.audit_actor_label(uuid, uuid) from public;
grant execute on function public.audit_actor_label(uuid, uuid) to authenticated;
revoke all on function public.audit_log(uuid, text, text, text, uuid, date, date, bigint, integer) from public;
grant execute on function public.audit_log(uuid, text, text, text, uuid, date, date, bigint, integer) to authenticated;

/** Quem aparece no histórico de um módulo (para o filtro "Quem"). */
create function public.audit_actors(p_group_id uuid, p_module text)
  returns table (actor_id uuid, actor_label text)
  language sql stable security definer set search_path to '' as $$
  select a.actor_id, public.audit_actor_label(p_group_id, a.actor_id)
  from (select distinct e.actor_id from public.audit_events e
        where public.can_read_audit(p_group_id, p_module) and e.group_id = p_group_id and public.audit_module(e.action) = p_module and e.actor_id is not null) a
  order by 2;
$$;

revoke all on function public.audit_actors(uuid, text) from public;
grant execute on function public.audit_actors(uuid, text) to authenticated;
