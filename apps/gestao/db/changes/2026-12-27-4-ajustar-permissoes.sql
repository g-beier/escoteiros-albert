-- Permissões por escopo, etapa 2 (docs/permissoes.md): a tela de Usuários ajusta, por pessoa, as permissões que já valem
-- sozinhas. Mudar o nível de um módulo passa a preservar esses ajustes. Vem depois de 2026-12-27-3.
begin;

do $$ begin
  if exists (select 1 from public.groups g where not exists (select 1 from public.membership_permissions p
      where p.group_id = g.id and p.permission = 'usuarios:gerenciar')) then
    raise exception 'Há grupo sem ninguém que administre os quatro módulos: dê Administrador em todos a uma pessoa e rode de novo.';
  end if;
end $$;

-- Mudou o nível: entra e sai só a diferença entre o nível antigo e o novo. O que foi ajustado na pessoa
-- (admin_set_permissions) fica, a não ser que falte a permissão que ele exige.
create or replace function public.membership_permissions_sync() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare
  granted text[] := public.permissions_of_roles(new.finance_role, new.inventory_role, new.associates_role, new.tasks_role);
  before_roles text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    before_roles := public.permissions_of_roles(old.finance_role, old.inventory_role, old.associates_role, old.tasks_role);
  end if;
  -- só pelo app: quem mexe direto no banco (manutenção) sabe o que faz
  if auth.uid() is not null and 'usuarios:gerenciar' = any (before_roles) and 'usuarios:gerenciar' <> all (granted) then
    perform 1 from public.groups where id = new.group_id for no key update;
    if not exists (select 1 from public.membership_permissions where group_id = new.group_id and user_id <> new.user_id
        and permission = 'usuarios:gerenciar') then
      raise exception 'o_grupo_precisa_de_alguem_que_gerencie_os_acessos';
    end if;
  end if;
  delete from public.membership_permissions
  where group_id = new.group_id and user_id = new.user_id
    and permission = any (before_roles) and permission <> all (granted);
  insert into public.membership_permissions(group_id, user_id, permission)
  select new.group_id, new.user_id, code from unnest(granted) code where code <> all (before_roles)
  on conflict do nothing;
  -- sem a permissão exigida, a que depende dela sai junto (em cadeia)
  loop
    delete from public.membership_permissions mp using public.permissions p
    where p.code = mp.permission and mp.group_id = new.group_id and mp.user_id = new.user_id
      and exists (select 1 from unnest(p.requires) needed where not exists (select 1 from public.membership_permissions o
        where o.group_id = mp.group_id and o.user_id = mp.user_id and o.permission = needed));
    exit when not found;
  end loop;
  return new;
end;
$$;

-- As que já valem por permissão e podem ser ajustadas por pessoa; as outras ainda vêm dos níveis (lib/permissions.ts,
-- ADJUSTABLE_PERMISSIONS; lib/permissions.test.ts confere).
create or replace function public.adjustable_permissions() returns text[]
language sql immutable set search_path to ''
as $$
  select array['controle:editar', 'dados:exportar', 'dados:importar', 'usuarios:gerenciar'];
$$;
revoke all on function public.adjustable_permissions() from public;

-- Dá e tira permissões de uma pessoa; devolve se algo mudou.
create or replace function public.admin_set_permissions(p_group_id uuid, p_user_id uuid, p_grant text[], p_revoke text[]) returns boolean
language plpgsql security definer set search_path to ''
as $$
declare
  granted text[]; revoked text[]; missing text;
begin
  -- uma mudança por vez no grupo: duas pessoas não tiram o acesso uma da outra ao mesmo tempo
  perform 1 from public.groups where id = p_group_id for no key update;
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  perform 1 from public.memberships where group_id = p_group_id and user_id = p_user_id for update;
  if not found then raise exception 'usuario_nao_encontrado_no_grupo'; end if;
  if exists (select 1 from unnest(coalesce(p_grant, '{}') || coalesce(p_revoke, '{}')) code
      where code is null or code <> all (public.adjustable_permissions())) then
    raise exception 'esta_permissao_nao_pode_ser_ajustada';
  end if;
  if p_user_id = auth.uid() and 'usuarios:gerenciar' = any (coalesce(p_revoke, '{}')) then
    raise exception 'voce_nao_pode_tirar_de_si_a_permissao_de_ajustar';
  end if;
  with gone as (
    delete from public.membership_permissions where group_id = p_group_id and user_id = p_user_id
      and permission = any (coalesce(p_revoke, '{}')) returning permission
  ) select coalesce(array_agg(permission order by permission), '{}') into revoked from gone;
  with added as (
    insert into public.membership_permissions(group_id, user_id, permission)
    select distinct p_group_id, p_user_id, code from unnest(coalesce(p_grant, '{}')) code
    on conflict do nothing returning permission
  ) select coalesce(array_agg(permission order by permission), '{}') into granted from added;
  select needed into missing from public.membership_permissions mp
    join public.permissions p on p.code = mp.permission, unnest(p.requires) needed
  where mp.group_id = p_group_id and mp.user_id = p_user_id and not exists (select 1 from public.membership_permissions o
    where o.group_id = mp.group_id and o.user_id = mp.user_id and o.permission = needed)
  limit 1;
  if missing is not null then raise exception 'falta_a_permissao_que_esta_exige'; end if;
  if granted = '{}' and revoked = '{}' then return false; end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.permissions_changed', 'user', p_user_id::text,
    jsonb_build_object('granted', granted, 'revoked', revoked));
  return true;
end;
$$;
revoke all on function public.admin_set_permissions(uuid, uuid, text[], text[]) from public;
grant execute on function public.admin_set_permissions(uuid, uuid, text[], text[]) to authenticated;

CREATE OR REPLACE FUNCTION public.group_users(p_group_id uuid) RETURNS TABLE(user_id uuid, email text, last_sign_in_at timestamp with time zone, finance_role public.module_role, inventory_role public.module_role, associates_role public.module_role, tasks_role public.module_role, associate_id uuid)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not (public.is_any_module_admin(p_group_id) or public.has_permission(p_group_id, 'usuarios:gerenciar')) then
    raise exception 'apenas_administradores_gerenciam_usuarios';
  end if;
  return query
  select m.user_id, u.email, u.last_sign_in_at, m.finance_role, m.inventory_role, m.associates_role, m.tasks_role,
    m.associate_id
  from public.memberships m join auth.users u on u.id = m.user_id
  where m.group_id = p_group_id
  order by m.created_at, u.email;
end;
$$;

commit;
