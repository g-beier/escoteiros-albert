-- 031 — Papel no módulo Ações (Programa de Grupo, `/acoes`; no código e no banco o módulo se chama `tasks`).
--
-- Mesmos cinco níveis dos outros módulos (003), numa coluna nova `memberships.tasks_role`:
--   viewer       Consulta       lê o programa, a página do mês, a linha do tempo
--   contributor  Colaborador    cria ações e eventos, marca o acompanhamento das ações em que responde, a própria
--                               presença e pede reservas de espaço
--   editor       Editor         edita tudo, marca por qualquer um, confirma reservas e mantém as configurações
--   admin        Administrador  também gerencia os usuários do módulo
--
-- Quem já existe: administrador de algum módulo vira Administrador; os demais, Consulta. O padrão da coluna é
-- "Sem acesso" (quem entra pelo /usuarios recebe o papel escolhido ali).

alter table public.memberships add column tasks_role public.module_role not null default 'none';
update public.memberships set tasks_role = case
  when 'admin' in (finance_role, inventory_role, associates_role) then 'admin' else 'viewer' end::public.module_role;

-- Papel e permissões de quem está logado ------------------------------------------------------------------------------

create function public.tasks_role_of(p_group_id uuid) returns public.module_role
  language sql stable security definer set search_path to '' as $$
  select coalesce((select tasks_role from public.memberships where group_id = p_group_id and user_id = auth.uid()), 'none');
$$;

create or replace function public.module_role_of(p_group_id uuid, p_module text) returns public.module_role
  language sql stable security definer set search_path to '' as $$
  select case p_module
    when 'finance' then public.finance_role_of(p_group_id)
    when 'inventory' then public.inventory_role_of(p_group_id)
    when 'associates' then public.associates_role_of(p_group_id)
    when 'tasks' then public.tasks_role_of(p_group_id)
  end;
$$;

-- Ações: ler (Consulta+), o dia a dia (Colaborador+), editar tudo e configurar (Editor+).
create function public.can_read_tasks(p_group_id uuid) returns boolean
  language sql stable security definer set search_path to '' as $$
  select public.tasks_role_of(p_group_id) >= 'viewer';
$$;

create function public.can_write_tasks(p_group_id uuid) returns boolean
  language sql stable security definer set search_path to '' as $$
  select public.tasks_role_of(p_group_id) >= 'contributor';
$$;

create function public.can_manage_tasks(p_group_id uuid) returns boolean
  language sql stable security definer set search_path to '' as $$
  select public.tasks_role_of(p_group_id) >= 'editor';
$$;

create or replace function public.is_any_module_admin(p_group_id uuid) returns boolean
  language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.memberships where group_id = p_group_id and user_id = auth.uid()
    and 'admin' in (finance_role, inventory_role, associates_role, tasks_role));
$$;

-- Usuários ------------------------------------------------------------------------------------------------------------

drop function public.group_users(uuid);
create function public.group_users(p_group_id uuid)
  returns table(user_id uuid, email text, last_sign_in_at timestamp with time zone, finance_role public.module_role,
    inventory_role public.module_role, associates_role public.module_role, tasks_role public.module_role, associate_id uuid)
  language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.is_any_module_admin(p_group_id) then
    raise exception 'Apenas administradores gerenciam usuários';
  end if;
  return query
  select m.user_id, u.email, u.last_sign_in_at, m.finance_role, m.inventory_role, m.associates_role, m.tasks_role,
    m.associate_id
  from public.memberships m join auth.users u on u.id = m.user_id
  where m.group_id = p_group_id
  order by m.created_at, u.email;
end;
$$;

create or replace function public.members_drop_if_empty(p_group_id uuid, p_user_id uuid) returns boolean
  language plpgsql security definer set search_path to '' as $$
begin
  delete from public.memberships
  where group_id = p_group_id and user_id = p_user_id
    and finance_role = 'none' and inventory_role = 'none' and associates_role = 'none' and tasks_role = 'none';
  if not found then return false; end if;
  if not exists (select 1 from public.memberships where user_id = p_user_id) then
    -- sem grupo: solta também a conta Google, para o recadastro aceitar outra (só aqui, nunca em admin_add_member)
    update auth.users set banned_until = 'infinity', google_sub = null where id = p_user_id;
    delete from auth.sessions where user_id = p_user_id;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.removed', 'user', p_user_id::text, '{}'::jsonb);
  return true;
end;
$$;

drop function public.admin_add_member(uuid, text, public.module_role, public.module_role, public.module_role);
/** Cadastra um e-mail no grupo. Cada papel diferente de "Sem acesso" exige administrar o módulo. */
create function public.admin_add_member(p_group_id uuid, p_email text, p_finance_role public.module_role default 'none',
  p_inventory_role public.module_role default 'none', p_associates_role public.module_role default 'none',
  p_tasks_role public.module_role default 'none') returns uuid
  language plpgsql security definer set search_path to '' as $_$
declare
  clean_email text := lower(btrim(coalesce(p_email, '')));
  target uuid;
  fin public.module_role := coalesce(p_finance_role, 'none');
  inv public.module_role := coalesce(p_inventory_role, 'none');
  ass public.module_role := coalesce(p_associates_role, 'none');
  tsk public.module_role := coalesce(p_tasks_role, 'none');
begin
  if not public.is_any_module_admin(p_group_id) then raise exception 'Apenas administradores podem cadastrar usuários'; end if;
  if (fin <> 'none' and public.finance_role_of(p_group_id) <> 'admin')
    or (inv <> 'none' and public.inventory_role_of(p_group_id) <> 'admin')
    or (ass <> 'none' and public.associates_role_of(p_group_id) <> 'admin')
    or (tsk <> 'none' and public.tasks_role_of(p_group_id) <> 'admin') then
    raise exception 'Você só pode dar acesso aos módulos que administra';
  end if;
  if fin = 'none' and inv = 'none' and ass = 'none' and tsk = 'none' then
    raise exception 'Dê acesso a pelo menos um módulo';
  end if;
  if clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido'; end if;
  insert into auth.users(email) values (clean_email)
  on conflict (email) do update set banned_until = null
  returning id into target;
  if exists (select 1 from public.memberships where group_id = p_group_id and user_id = target) then
    raise exception 'Este e-mail já tem acesso ao grupo: mude o papel na lista';
  end if;
  insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
  values (p_group_id, target, fin, inv, ass, tsk);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.invited', 'user', target::text, jsonb_build_object('email', clean_email,
    'finance_role', fin, 'inventory_role', inv, 'associates_role', ass, 'tasks_role', tsk));
  return target;
end;
$_$;

/** Muda o papel de alguém num módulo (`finance`, `inventory`, `associates`, `tasks`); só o administrador do módulo.
 * Cada módulo mantém pelo menos um administrador. "Sem acesso" em todos tira a pessoa do grupo. */
create or replace function public.admin_set_module_role(p_group_id uuid, p_user_id uuid, p_module text,
  p_role public.module_role) returns void
  language plpgsql security definer set search_path to '' as $$
declare old_role public.module_role; col text; last_admin boolean;
begin
  col := case p_module when 'finance' then 'finance_role' when 'inventory' then 'inventory_role'
    when 'associates' then 'associates_role' when 'tasks' then 'tasks_role' end;
  if col is null then raise exception 'Módulo inválido'; end if;
  if p_role is null then raise exception 'Escolha o papel'; end if;
  if public.module_role_of(p_group_id, p_module) <> 'admin' then
    raise exception 'Apenas o administrador do módulo pode alterar papéis nele';
  end if;
  execute format('select %I from public.memberships where group_id = $1 and user_id = $2 for update', col)
    into old_role using p_group_id, p_user_id;
  if old_role is null then raise exception 'Usuário não encontrado no grupo'; end if;
  if old_role = p_role then return; end if;
  if old_role = 'admin' then
    if p_user_id = auth.uid() then raise exception 'Você não pode tirar sua própria função de administrador'; end if;
    execute format('select count(*) <= 1 from public.memberships where group_id = $1 and %I = ''admin''', col)
      into last_admin using p_group_id;
    if last_admin then raise exception 'O módulo precisa manter pelo menos um administrador'; end if;
  end if;
  execute format('update public.memberships set %I = $3 where group_id = $1 and user_id = $2', col)
    using p_group_id, p_user_id, p_role;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.role_changed', 'user', p_user_id::text,
    jsonb_build_object('module', p_module, 'from', old_role, 'to', p_role));
  perform public.members_drop_if_empty(p_group_id, p_user_id);
end;
$$;

create or replace function public.admin_remove_member(p_group_id uuid, p_user_id uuid) returns boolean
  language plpgsql security definer set search_path to '' as $$
declare m public.memberships%rowtype; module text;
begin
  if not public.is_any_module_admin(p_group_id) then raise exception 'Apenas administradores podem remover usuários'; end if;
  if p_user_id = auth.uid() then raise exception 'Você não pode remover seu próprio acesso'; end if;
  select * into m from public.memberships where group_id = p_group_id and user_id = p_user_id;
  if not found then raise exception 'Usuário não encontrado no grupo'; end if;
  foreach module in array array['finance', 'inventory', 'associates', 'tasks'] loop
    if public.module_role_of(p_group_id, module) = 'admin' then
      -- sem a regra "último administrador" aqui: quem chama administra o módulo e continua nele
      execute format('update public.memberships set %I = ''none'' where group_id = $1 and user_id = $2', module || '_role')
        using p_group_id, p_user_id;
    end if;
  end loop;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.access_removed', 'user', p_user_id::text, jsonb_build_object(
    'finance_role', m.finance_role, 'inventory_role', m.inventory_role, 'associates_role', m.associates_role,
    'tasks_role', m.tasks_role));
  return public.members_drop_if_empty(p_group_id, p_user_id);
end;
$$;

/** Primeiro acesso de um grupo novo: administrador em todos os módulos. */
create or replace function public.admin_bootstrap_group(p_admin_email text, p_group_name text) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare admin_id uuid; new_group_id uuid;
begin
  select id into admin_id from auth.users where lower(email) = lower(trim(p_admin_email));
  if admin_id is null then raise exception 'Crie e confirme o usuário administrativo antes de iniciar o grupo'; end if;
  if exists (select 1 from public.memberships where user_id = admin_id) then raise exception 'Usuário já pertence a um grupo'; end if;
  insert into public.groups(name) values (trim(p_group_name)) returning id into new_group_id;
  insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
  values (new_group_id, admin_id, 'admin', 'admin', 'admin', 'admin');
  perform public.seed_categories(new_group_id);
  perform public.seed_payment_methods(new_group_id);
  perform public.seed_accounts(new_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (new_group_id, admin_id, 'group.bootstrapped', 'group', new_group_id::text, jsonb_build_object('name', trim(p_group_name)));
  return new_group_id;
end;
$$;

do $$
declare fn text;
begin
  foreach fn in array array['tasks_role_of(uuid)', 'can_read_tasks(uuid)', 'can_write_tasks(uuid)',
    'can_manage_tasks(uuid)', 'group_users(uuid)',
    'admin_add_member(uuid,text,public.module_role,public.module_role,public.module_role,public.module_role)'] loop
    execute format('revoke all on function public.%s from public', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end;
$$;
