-- Etapa 7 de docs/permissoes.md: saem os níveis por módulo; os modelos de permissões ficam no banco, editados em
-- /usuarios/modelos. Vem depois de 2026-12-28-6. Aplique junto com o deploy: o app anterior ainda lê as colunas `*_role`.
begin;
set local check_function_bodies = false;

-- Ninguém fica sem quem ajuste permissões: os níveis eram a outra forma de gerenciar pessoas.
do $$
begin
  if exists (select 1 from public.groups g where exists (select 1 from public.memberships m where m.group_id = g.id)
      and not exists (select 1 from public.membership_permissions p join auth.users u on u.id = p.user_id
        where p.group_id = g.id and p.permission = 'usuarios:gerenciar' and (u.banned_until is null or u.banned_until < now()))) then
    raise exception 'Há grupo sem ninguém com usuarios:gerenciar: dê essa permissão a alguém antes de tirar os níveis.';
  end if;
  -- só a primeira vez cria os modelos iniciais: os excluídos não voltam
  perform set_config('geas.seed_presets', case when to_regclass('public.permission_presets') is null then '1' else '' end, true);
end $$;

drop trigger if exists membership_permissions_sync on public.memberships;
drop function if exists public.membership_permissions_sync();
drop function if exists public.adjustable_permissions();
drop function if exists public.members_drop_if_empty(uuid, uuid);
drop function if exists public.is_any_module_admin(uuid);
drop function if exists public.module_role_of(uuid, text);
drop function if exists public.finance_role_of(uuid);
drop function if exists public.inventory_role_of(uuid);
drop function if exists public.associates_role_of(uuid);
drop function if exists public.tasks_role_of(uuid);
drop function if exists public.admin_remove_member(uuid, uuid);
drop function if exists public.group_users(uuid);
do $$
begin
  -- as assinaturas citam o tipo, que some no fim
  if to_regtype('public.module_role') is not null then
    drop function if exists public.admin_set_module_role(uuid, uuid, text, public.module_role);
    drop function if exists public.permissions_of_roles(public.module_role, public.module_role, public.module_role, public.module_role);
    drop function if exists public.admin_add_member(uuid, text, public.module_role, public.module_role, public.module_role, public.module_role);
  end if;
end $$;
alter table public.memberships drop column if exists finance_role, drop column if exists inventory_role,
  drop column if exists associates_role, drop column if exists tasks_role;
drop type if exists public.module_role;

create or replace function public.my_group_ids(p_check text) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(m.group_id), '{}'::uuid[])
  from public.memberships m
  where m.user_id = auth.uid() and case p_check
    when 'read_finance' then public.can_read_finance(m.group_id)
    when 'read_tasks' then public.can_read_tasks(m.group_id)
    when 'read_spaces' then public.can_read_tasks(m.group_id) or public.has_permission(m.group_id, 'espacos:configurar')
      or public.has_permission(m.group_id, 'espacos:confirmar-reservas') or public.has_permission(m.group_id, 'espacos:reservar-para-todos')
    when 'read_associates' then public.can_read_associates(m.group_id)
    when 'list_associates' then public.has_permission(m.group_id, 'associados:ver-lista')
    when 'read_functions' then public.has_permission(m.group_id, 'associados:ver-lista') or public.has_permission(m.group_id, 'formacao:ver')
    when 'read_people_dates' then public.can_read_associates(m.group_id) or public.has_permission(m.group_id, 'frequencia:ver')
    when 'read_relatives' then public.can_read_associates(m.group_id) or public.has_permission(m.group_id, 'controle:ver')
    when 'read_controls' then public.has_permission(m.group_id, 'controle:ver')
    when 'read_attendance' then public.has_permission(m.group_id, 'frequencia:ver')
    when 'read_training' then public.has_permission(m.group_id, 'formacao:ver')
    when 'read_inventory' then public.can_read_inventory(m.group_id)
    when 'open_finance' then public.can_open_finance(m.group_id)
    when 'finance_summary' then public.has_permission(m.group_id, 'financeiro:ver-resumo')
    when 'finance_people' then public.can_read_finance(m.group_id) or public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'reconcile' then public.has_permission(m.group_id, 'extrato:conciliar')
    when 'read_receipts' then public.has_permission(m.group_id, 'recibos:ver')
    -- as tabelas dizem de quem é; sem os nomes, a grade vem de `fee_year_data`
    when 'read_fees' then public.has_permission(m.group_id, 'mensalidades:ver') and public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'read_debtors' then public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'publish_finance' then public.has_permission(m.group_id, 'site:publicar-contas')
    when 'manage_users' then public.has_permission(m.group_id, 'usuarios:gerenciar')
    when 'member' then true
  end;
$$;

-- Confere uma lista de permissões (modelo ou acesso novo): só as do catálogo, com as que cada uma exige. Sem repetidas.
create or replace function public.checked_permissions(p_codes text[]) returns text[]
language plpgsql stable security definer set search_path to ''
as $$
declare codes text[];
begin
  select coalesce(array_agg(distinct code order by code), '{}') into codes from unnest(p_codes) code;
  if exists (select 1 from unnest(codes) code where code is null or code <> all (array(select p.code from public.permissions p))) then
    raise exception 'permissao_desconhecida';
  end if;
  if exists (select 1 from public.permissions p where p.code = any (codes) and not p.requires <@ codes) then
    raise exception 'falta_a_permissao_que_esta_exige';
  end if;
  return codes;
end;
$$;
revoke all on function public.checked_permissions(text[]) from public;

create table if not exists public.permission_presets (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 60),
  description text not null default '' check (length(description) <= 200),
  permissions text[] not null check (cardinality(permissions) > 0),
  created_at timestamp with time zone not null default now()
);
create unique index if not exists permission_presets_group_name on public.permission_presets(group_id, lower(name));
alter table public.permission_presets enable row level security;
drop policy if exists "access managers read permission presets" on public.permission_presets;
create policy "access managers read permission presets" on public.permission_presets for select using (group_id = any ((select public.my_group_ids('manage_users'::text))::uuid[]));
revoke all on table public.permission_presets from anon;
revoke insert, update, delete on table public.permission_presets from authenticated;
grant select on table public.permission_presets to authenticated;

-- Os modelos com que um grupo começa; depois são dele, para mudar e excluir.
create or replace function public.seed_permission_presets(p_group_id uuid) returns void
language sql security definer set search_path to ''
as $$
  insert into public.permission_presets(group_id, name, description, permissions)
  select p_group_id, preset.name, preset.description,
    array(select p.code from public.permissions p where p.code = any (preset.codes)
      or (split_part(p.code, ':', 1) = any (preset.scopes) and p.code <> all (preset.except_codes)) order by p.code)
  from (values
    ('Tesouraria', 'Todo o Financeiro, com mensalidades e dívidas.', '{financeiro,extrato,recibos,mensalidades,dividas}'::text[], '{}'::text[],
      '{associados:ver-lista,acoes:ver,acoes:marcar-minhas}'::text[]),
    ('Apoio à tesouraria', 'Lança, e outra pessoa revisa.', '{}', '{}',
      '{financeiro:ver-resumo,financeiro:ver-lancamentos,financeiro:lancar,mensalidades:ver}'),
    ('Comissão Fiscal', 'Só consulta o Financeiro e o histórico, sem o nome de quem deve.', '{}', '{}',
      '{financeiro:ver-resumo,financeiro:ver-lancamentos,recibos:ver,mensalidades:ver,dividas:ver,historico:ver}'),
    ('Secretaria (DA)', 'Cuida dos cadastros e do Controle de dados.', '{associados,controle}', '{associados:excluir,associados:ver-minha-secao}',
      '{dados:exportar,espacos:confirmar-reservas,acoes:ver,acoes:marcar-minhas,acoes:criar}'),
    ('Métodos Educativos (DME)', 'Cuida da vida escoteira, da frequência, da formação e das Ações.', '{frequencia,formacao,acoes}', '{}',
      '{associados:ver-lista,associados:ver-fichas,associados:editar-vida-escoteira}'),
    ('Chefe de seção', 'Vê os jovens da própria seção e cuida das próprias ações.', '{}', '{}',
      '{associados:ver-minha-secao,acoes:ver,acoes:marcar-minhas,acoes:criar,inventario:ver}'),
    ('Almoxarifado', 'Todo o Inventário e os preços da Lojinha.', '{inventario,lojinha}', '{}', '{}'),
    ('Presidência', 'Vê tudo e revisa e planeja as Ações.', '{}', '{}',
      '{financeiro:ver-resumo,financeiro:ver-lancamentos,recibos:ver,mensalidades:ver,dividas:ver,dividas:ver-nomes,associados:ver-lista,associados:ver-fichas,controle:ver,frequencia:ver,formacao:ver,acoes:ver,acoes:revisar-acoes,acoes:planejar,inventario:ver,historico:ver}'),
    ('Tudo', 'Todas as permissões, inclusive ajustar as dos outros.',
      '{financeiro,extrato,recibos,mensalidades,dividas,associados,controle,frequencia,formacao,presenca,acoes,espacos,inventario,lojinha,usuarios,historico,dados,site}',
      '{associados:ver-minha-secao}', '{}')
  ) preset(name, description, scopes, except_codes, codes)
  on conflict do nothing;
$$;
revoke all on function public.seed_permission_presets(uuid) from public;

-- Cria (`p_preset_id` nulo) ou muda um modelo; devolve o id.
create or replace function public.admin_save_permission_preset(p_group_id uuid, p_preset_id uuid, p_name text, p_description text,
  p_permissions text[]) returns uuid
language plpgsql security definer set search_path to ''
as $$
declare
  clean_name text := btrim(coalesce(p_name, ''));
  clean_description text := btrim(coalesce(p_description, ''));
  codes text[]; old public.permission_presets%rowtype; saved uuid;
begin
  perform 1 from public.groups where id = p_group_id for no key update;
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  if clean_name = '' then raise exception 'informe_o_nome_do_modelo'; end if;
  if length(clean_name) > 60 or length(clean_description) > 200 then raise exception 'nome_ou_descricao_do_modelo_longos_demais'; end if;
  codes := public.checked_permissions(p_permissions);
  if codes = '{}' then raise exception 'escolha_ao_menos_uma_permissao'; end if;
  if exists (select 1 from public.permission_presets where group_id = p_group_id and lower(name) = lower(clean_name)
      and id is distinct from p_preset_id) then
    raise exception 'ja_existe_um_modelo_com_este_nome';
  end if;
  if p_preset_id is null then
    insert into public.permission_presets(group_id, name, description, permissions)
    values (p_group_id, clean_name, clean_description, codes) returning id into saved;
  else
    select * into old from public.permission_presets where id = p_preset_id and group_id = p_group_id for update;
    if not found then raise exception 'modelo_de_permissoes_nao_encontrado'; end if;
    update public.permission_presets set name = clean_name, description = clean_description, permissions = codes
    where id = p_preset_id returning id into saved;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'permission_preset.saved', 'permission_preset', saved::text, jsonb_build_object('name', clean_name,
    'granted', array(select unnest(codes) except select unnest(coalesce(old.permissions, '{}')) order by 1),
    'revoked', array(select unnest(coalesce(old.permissions, '{}')) except select unnest(codes) order by 1)));
  return saved;
end;
$$;
revoke all on function public.admin_save_permission_preset(uuid, uuid, text, text, text[]) from public;
grant execute on function public.admin_save_permission_preset(uuid, uuid, text, text, text[]) to authenticated;

create or replace function public.admin_delete_permission_preset(p_group_id uuid, p_preset_id uuid) returns void
language plpgsql security definer set search_path to ''
as $$
declare old public.permission_presets%rowtype;
begin
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  delete from public.permission_presets where id = p_preset_id and group_id = p_group_id returning * into old;
  if not found then raise exception 'modelo_de_permissoes_nao_encontrado'; end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'permission_preset.deleted', 'permission_preset', old.id::text,
    jsonb_build_object('name', old.name, 'revoked', old.permissions));
end;
$$;
revoke all on function public.admin_delete_permission_preset(uuid, uuid) from public;
grant execute on function public.admin_delete_permission_preset(uuid, uuid) to authenticated;

-- Adultos que podem ser ligados a um acesso: só o nome e se está ativo, para quem ajusta permissões e talvez não veja o cadastro.
create or replace function public.linkable_associates(p_group_id uuid) returns table(id uuid, name text, active boolean)
language plpgsql stable security definer set search_path to ''
as $$
begin
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  return query select a.id, a.name, a.active from public.associates a
  where a.group_id = p_group_id and a.branch = 'adulto' and a.deletion_due_on is null order by a.active desc, a.name;
end;
$$;
revoke all on function public.linkable_associates(uuid) from public;
grant execute on function public.linkable_associates(uuid) to authenticated;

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
      where code is null or code <> all (array(select p.code from public.permissions p))) then
    raise exception 'permissao_desconhecida';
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

create or replace function public.admin_add_member(p_group_id uuid, p_email text, p_permissions text[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  clean_email text := lower(btrim(coalesce(p_email, '')));
  codes text[];
  target uuid;
begin
  perform 1 from public.groups where id = p_group_id for no key update;
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  codes := public.checked_permissions(p_permissions);
  if clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'e_mail_invalido'; end if;
  insert into auth.users(email) values (clean_email)
  on conflict (email) do update set banned_until = null
  returning id into target;
  if exists (select 1 from public.memberships where group_id = p_group_id and user_id = target) then
    raise exception 'este_e_mail_ja_tem_acesso_ao_grupo';
  end if;
  insert into public.memberships(group_id, user_id) values (p_group_id, target);
  insert into public.membership_permissions(group_id, user_id, permission) select p_group_id, target, unnest(codes);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.invited', 'user', target::text,
    jsonb_build_object('email', clean_email, 'granted', codes));
  return target;
end;
$_$;

revoke all on function public.admin_add_member(uuid, text, text[]) from public;
grant execute on function public.admin_add_member(uuid, text, text[]) to authenticated;

create or replace function public.admin_remove_member(p_group_id uuid, p_user_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare revoked text[];
begin
  -- uma mudança por vez no grupo: duas pessoas não tiram o acesso uma da outra ao mesmo tempo
  perform 1 from public.groups where id = p_group_id for no key update;
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  if p_user_id = auth.uid() then raise exception 'voce_nao_pode_remover_seu_proprio_acesso'; end if;
  select coalesce(array_agg(permission order by permission), '{}') into revoked
  from public.membership_permissions where group_id = p_group_id and user_id = p_user_id;
  delete from public.memberships where group_id = p_group_id and user_id = p_user_id;
  if not found then raise exception 'usuario_nao_encontrado_no_grupo'; end if;
  if not exists (select 1 from public.memberships where user_id = p_user_id) then
    -- sem grupo: solta também a conta Google, para o recadastro aceitar outra (só aqui, nunca em admin_add_member)
    update auth.users set banned_until = 'infinity', google_sub = null where id = p_user_id;
    delete from auth.sessions where user_id = p_user_id;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.removed', 'user', p_user_id::text, jsonb_build_object('revoked', revoked));
end;
$$;

revoke all on function public.admin_remove_member(uuid, uuid) from public;
grant execute on function public.admin_remove_member(uuid, uuid) to authenticated;

create or replace function public.group_users(p_group_id uuid) RETURNS TABLE(user_id uuid, email text, last_sign_in_at timestamp with time zone, associate_id uuid, permissions text[])
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  return query
  select m.user_id, u.email, u.last_sign_in_at, m.associate_id,
    array(select p.code from public.membership_permissions mp join public.permissions p on p.code = mp.permission
      where mp.group_id = m.group_id and mp.user_id = m.user_id order by p.position)
  from public.memberships m join auth.users u on u.id = m.user_id
  where m.group_id = p_group_id
  order by m.created_at, u.email;
end;
$$;

revoke all on function public.group_users(uuid) from public;
grant execute on function public.group_users(uuid) to authenticated;

create or replace function public.admin_link_member_associate(p_group_id uuid, p_user_id uuid, p_associate_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old_associate uuid; a record;
begin
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  select m.associate_id into old_associate from public.memberships m where m.group_id = p_group_id and m.user_id = p_user_id for update;
  if not found then raise exception 'usuario_nao_encontrado_no_grupo'; end if;
  if p_associate_id is not distinct from old_associate then return; end if;
  if p_associate_id is not null then
    select id, branch into a from public.associates where id = p_associate_id and group_id = p_group_id;
    if not found then raise exception 'associado_nao_encontrado_no_grupo'; end if;
    if a.branch <> 'adulto' then raise exception 'so_um_associado_adulto_pode_ser_ligado_a_um_acesso'; end if;
    if exists (select 1 from public.memberships where group_id = p_group_id and associate_id = p_associate_id and user_id <> p_user_id) then
      raise exception 'este_associado_ja_esta_ligado_a_outro_acesso';
    end if;
  end if;
  update public.memberships set associate_id = p_associate_id where group_id = p_group_id and user_id = p_user_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.associate_linked', 'user', p_user_id::text,
    jsonb_build_object('from', old_associate, 'to', p_associate_id));
end;
$$;

create or replace function public.admin_bootstrap_group(p_admin_email text, p_group_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare admin_id uuid; new_group_id uuid;
begin
  select id into admin_id from auth.users where lower(email) = lower(trim(p_admin_email));
  if admin_id is null then raise exception 'crie_e_confirme_o_usuario_administrativo_antes_de_iniciar_o'; end if;
  if exists (select 1 from public.memberships where user_id = admin_id) then raise exception 'usuario_ja_pertence_a_um_grupo'; end if;
  insert into public.groups(name) values (trim(p_group_name)) returning id into new_group_id;
  insert into public.memberships(group_id, user_id) values (new_group_id, admin_id);
  -- quem vê todos não precisa de "Ver só a própria seção"
  insert into public.membership_permissions(group_id, user_id, permission)
  select new_group_id, admin_id, code from public.permissions where code <> 'associados:ver-minha-secao';
  perform public.seed_permission_presets(new_group_id);
  perform public.seed_categories(new_group_id);
  perform public.seed_payment_methods(new_group_id);
  perform public.seed_accounts(new_group_id);
  perform public.tasks_seed(new_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (new_group_id, admin_id, 'group.bootstrapped', 'group', new_group_id::text, jsonb_build_object('name', trim(p_group_name)));
  return new_group_id;
end;
$$;

do $$
begin
  if current_setting('geas.seed_presets', true) = '1' then
    perform public.seed_permission_presets(id) from public.groups;
  end if;
end $$;
commit;
