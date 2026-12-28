-- Permissões por escopo, base (docs/permissoes.md, etapa 1): catálogo, lista por pessoa, conversão dos níveis de hoje e a
-- leitura da própria seção. Quem marca o Controle de dados passa a ser `controle:editar` (o Colaborador via o botão e
-- o banco recusava) e a importação por CSV exige `dados:importar`. Os níveis continuam valendo no resto.
begin;

-- Permissões por escopo (docs/permissoes.md): cada pessoa tem a própria lista de `escopo:ação`. Catálogo igual ao de
-- lib/permissions.ts (lib/permissions.test.ts confere). `requires`: sem elas a permissão não faz sentido.
create table if not exists public.permissions (
  code text primary key check (code ~ '^[a-z]+:[a-z]+(-[a-z]+)*$'),
  position smallint not null,
  requires text[] not null default '{}'
);
alter table public.permissions enable row level security;
drop policy if exists "signed in read permissions" on public.permissions;
create policy "signed in read permissions" on public.permissions for select using ((select auth.uid()) is not null);
revoke insert, update, delete on table public.permissions from authenticated;
grant select on table public.permissions to authenticated;

insert into public.permissions(code, position, requires) values
  ('financeiro:ver-resumo', 1, '{}'),
  ('financeiro:ver-lancamentos', 2, '{financeiro:ver-resumo}'),
  ('financeiro:lancar', 3, '{financeiro:ver-lancamentos}'),
  ('financeiro:revisar-lancamentos', 4, '{financeiro:lancar}'),
  ('financeiro:editar-em-lote', 5, '{financeiro:revisar-lancamentos}'),
  ('financeiro:configurar', 6, '{financeiro:ver-resumo}'),
  ('extrato:conciliar', 7, '{financeiro:lancar}'),
  ('recibos:ver', 8, '{financeiro:ver-resumo}'),
  ('recibos:emitir', 9, '{recibos:ver,financeiro:ver-lancamentos}'),
  ('recibos:configurar', 10, '{recibos:ver}'),
  ('mensalidades:ver', 11, '{}'),
  ('mensalidades:editar', 12, '{mensalidades:ver}'),
  ('mensalidades:configurar', 13, '{}'),
  ('dividas:ver', 14, '{}'),
  ('dividas:ver-nomes', 15, '{dividas:ver}'),
  ('dividas:editar', 16, '{dividas:ver-nomes}'),
  ('associados:ver-lista', 17, '{}'),
  ('associados:ver-fichas', 18, '{associados:ver-lista}'),
  ('associados:ver-minha-secao', 19, '{}'),
  ('associados:editar-cadastro', 20, '{associados:ver-fichas}'),
  ('associados:movimentar', 21, '{associados:ver-fichas}'),
  ('associados:inscrever', 22, '{associados:editar-cadastro}'),
  ('associados:revisar-cadastro', 23, '{associados:editar-cadastro}'),
  ('associados:editar-vida-escoteira', 24, '{associados:ver-fichas}'),
  ('associados:excluir', 25, '{associados:revisar-cadastro}'),
  ('associados:configurar', 26, '{associados:ver-lista}'),
  ('controle:ver', 27, '{associados:ver-lista}'),
  ('controle:editar', 28, '{controle:ver}'),
  ('controle:configurar', 29, '{controle:ver}'),
  ('frequencia:ver', 30, '{associados:ver-lista}'),
  ('frequencia:lancar', 31, '{frequencia:ver}'),
  ('frequencia:configurar', 32, '{frequencia:ver}'),
  ('formacao:ver', 33, '{}'),
  ('formacao:editar', 34, '{formacao:ver}'),
  ('presenca:responder-por-outros', 35, '{}'),
  ('acoes:ver', 36, '{}'),
  ('acoes:marcar-minhas', 37, '{acoes:ver}'),
  ('acoes:marcar-todas', 38, '{acoes:marcar-minhas}'),
  ('acoes:criar', 39, '{acoes:ver}'),
  ('acoes:editar-acoes', 40, '{acoes:criar}'),
  ('acoes:editar-eventos', 41, '{acoes:criar}'),
  ('acoes:revisar-acoes', 42, '{acoes:ver}'),
  ('acoes:planejar', 43, '{acoes:ver}'),
  ('acoes:configurar', 44, '{acoes:ver}'),
  ('espacos:reservar-para-todos', 45, '{}'),
  ('espacos:confirmar-reservas', 46, '{}'),
  ('espacos:configurar', 47, '{}'),
  ('inventario:ver', 48, '{}'),
  ('inventario:movimentar', 49, '{inventario:ver}'),
  ('inventario:editar-materiais', 50, '{inventario:movimentar}'),
  ('inventario:revisar-movimentacoes', 51, '{inventario:ver}'),
  ('inventario:configurar', 52, '{inventario:ver}'),
  ('lojinha:definir-precos', 53, '{inventario:ver}'),
  ('usuarios:gerenciar', 54, '{}'),
  ('historico:ver', 55, '{}'),
  ('dados:exportar', 56, '{}'),
  ('dados:importar', 57, '{dados:exportar}'),
  ('site:publicar-contas', 58, '{}'),
  ('site:publicar-contagem', 59, '{}')
on conflict (code) do update set position = excluded.position, requires = excluded.requires;

create table if not exists public.membership_permissions (
  group_id uuid not null,
  user_id uuid not null,
  permission text not null references public.permissions(code) on update cascade on delete cascade,
  primary key (group_id, user_id, permission),
  foreign key (group_id, user_id) references public.memberships(group_id, user_id) on delete cascade
);
alter table public.membership_permissions enable row level security;
drop policy if exists "members read membership permissions" on public.membership_permissions;
create policy "members read membership permissions" on public.membership_permissions for select using (group_id = any ((select public.my_group_ids('member'::text))::uuid[]));
revoke insert, update, delete on table public.membership_permissions from authenticated;
grant select on table public.membership_permissions to authenticated;

create or replace function public.has_permission(p_group_id uuid, p_permission text) returns boolean
language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.membership_permissions
    where group_id = p_group_id and user_id = auth.uid() and permission = p_permission);
$$;
revoke all on function public.has_permission(uuid, text) from public;
grant execute on function public.has_permission(uuid, text) to authenticated;

-- O que cada nível dos módulos dá, enquanto os níveis existirem. "Minha seção" não vem de nível nenhum.
create or replace function public.permissions_of_roles(p_finance public.module_role, p_inventory public.module_role,
  p_associates public.module_role, p_tasks public.module_role) returns text[]
language sql stable set search_path to ''
as $$
  select coalesce(array_agg(distinct d.code), '{}') from (values
    ('financeiro:ver-resumo', p_finance >= 'viewer'),
    ('financeiro:ver-lancamentos', p_finance >= 'viewer'),
    ('financeiro:lancar', p_finance >= 'contributor'),
    ('financeiro:revisar-lancamentos', p_finance >= 'editor'),
    ('financeiro:editar-em-lote', p_finance >= 'admin'),
    ('financeiro:configurar', p_finance >= 'editor'),
    ('extrato:conciliar', p_finance >= 'editor'),
    ('recibos:ver', p_finance >= 'viewer'),
    ('recibos:emitir', p_finance >= 'editor'),
    ('recibos:configurar', p_finance >= 'admin'),
    ('mensalidades:ver', p_finance >= 'contributor'),
    ('mensalidades:editar', p_finance >= 'editor'),
    ('mensalidades:configurar', p_finance >= 'editor'),
    ('dividas:ver', p_finance >= 'viewer'),
    ('dividas:ver-nomes', p_finance >= 'contributor'),
    ('dividas:editar', p_finance >= 'editor'),
    ('associados:ver-lista', p_associates >= 'viewer'),
    ('associados:ver-fichas', p_associates >= 'viewer'),
    ('associados:editar-cadastro', p_associates >= 'contributor'),
    ('associados:movimentar', p_associates >= 'contributor'),
    ('associados:inscrever', p_associates >= 'contributor'),
    ('associados:revisar-cadastro', p_associates >= 'editor'),
    ('associados:editar-vida-escoteira', p_associates >= 'editor'),
    ('associados:excluir', p_associates >= 'editor'),
    ('associados:configurar', p_associates >= 'editor'),
    ('controle:ver', p_associates >= 'viewer'),
    ('controle:editar', p_associates >= 'contributor'),
    ('controle:configurar', p_associates >= 'editor'),
    ('frequencia:ver', p_associates >= 'viewer'),
    ('frequencia:lancar', p_associates >= 'editor'),
    ('frequencia:configurar', p_associates >= 'editor'),
    ('formacao:ver', p_associates >= 'viewer'),
    ('formacao:editar', p_associates >= 'editor'),
    ('presenca:responder-por-outros', p_associates >= 'admin'),
    ('presenca:responder-por-outros', p_tasks >= 'admin'),
    ('acoes:ver', p_tasks >= 'viewer'),
    ('acoes:marcar-minhas', p_tasks >= 'contributor'),
    ('acoes:marcar-todas', p_tasks >= 'editor'),
    ('acoes:criar', p_tasks >= 'contributor'),
    ('acoes:editar-acoes', p_tasks >= 'editor'),
    ('acoes:editar-eventos', p_tasks >= 'editor'),
    ('acoes:revisar-acoes', p_tasks >= 'editor'),
    ('acoes:planejar', p_tasks >= 'editor'),
    ('acoes:configurar', p_tasks >= 'editor'),
    ('espacos:reservar-para-todos', p_tasks >= 'editor'),
    ('espacos:confirmar-reservas', p_tasks >= 'editor'),
    ('espacos:configurar', p_tasks >= 'editor'),
    ('inventario:ver', p_inventory >= 'viewer'),
    ('inventario:movimentar', p_inventory >= 'contributor'),
    ('inventario:editar-materiais', p_inventory >= 'contributor'),
    ('inventario:revisar-movimentacoes', p_inventory >= 'editor'),
    ('inventario:configurar', p_inventory >= 'editor'),
    ('lojinha:definir-precos', p_inventory >= 'editor'),
    ('historico:ver', p_finance >= 'editor'),
    ('historico:ver', p_inventory >= 'editor'),
    ('historico:ver', p_associates >= 'editor'),
    ('historico:ver', p_tasks >= 'editor'),
    ('dados:exportar', p_finance >= 'editor'),
    ('dados:exportar', p_inventory >= 'editor'),
    ('dados:exportar', p_associates >= 'editor'),
    ('dados:exportar', p_tasks >= 'editor'),
    ('dados:importar', p_finance >= 'admin'),
    ('dados:importar', p_inventory >= 'editor'),
    ('dados:importar', p_associates >= 'editor'),
    ('dados:importar', p_tasks >= 'editor'),
    ('site:publicar-contas', p_finance >= 'admin'),
    ('site:publicar-contagem', p_associates >= 'admin'),
    ('usuarios:gerenciar', 'admin' = all (array[p_finance, p_inventory, p_associates, p_tasks]))
  ) d(code, granted) where d.granted;
$$;
revoke all on function public.permissions_of_roles(public.module_role, public.module_role, public.module_role, public.module_role) from public;

-- Mudou o nível, mudam as permissões que vêm dele; as que não vêm de nível nenhum ficam.
create or replace function public.membership_permissions_sync() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare
  granted text[] := public.permissions_of_roles(new.finance_role, new.inventory_role, new.associates_role, new.tasks_role);
begin
  delete from public.membership_permissions
  where group_id = new.group_id and user_id = new.user_id and permission <> all (granted)
    and permission = any (public.permissions_of_roles('admin', 'admin', 'admin', 'admin'));
  insert into public.membership_permissions(group_id, user_id, permission)
  select new.group_id, new.user_id, code from unnest(granted) code
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.membership_permissions_sync() from public;
drop trigger if exists membership_permissions_sync on public.memberships;
create trigger membership_permissions_sync
  after insert or update of finance_role, inventory_role, associates_role, tasks_role on public.memberships
  for each row execute function public.membership_permissions_sync();

-- quem já tem acesso: a lista sai dos níveis de hoje
insert into public.membership_permissions(group_id, user_id, permission)
select m.group_id, m.user_id, code
from public.memberships m
cross join lateral unnest(public.permissions_of_roles(m.finance_role, m.inventory_role, m.associates_role, m.tasks_role)) code
on conflict do nothing;

-- `associados:ver-minha-secao`: os jovens ativos das seções em que a pessoa é escotista hoje, e os familiares deles.
-- Só leitura das fichas; frequência e controle de dados têm permissão própria.
create or replace function public.my_section_associate_ids() returns uuid[]
language sql stable security definer set search_path to ''
as $$
  select coalesce(array_agg(distinct a.id), '{}')
  from public.memberships m
  join public.associates me on me.id = m.associate_id and me.active
  join public.associate_functions f on f.associate_id = me.id and f.kind = 'escotista'
    and (f.started_on is null or f.started_on <= (now() at time zone 'America/Sao_Paulo')::date)
    and (f.ended_on is null or f.ended_on >= (now() at time zone 'America/Sao_Paulo')::date)
  join public.associates a on a.section_id = f.section_id and a.group_id = m.group_id
    and a.active and a.branch <> 'adulto' and a.deletion_due_on is null
  where m.user_id = auth.uid() and public.has_permission(m.group_id, 'associados:ver-minha-secao');
$$;
create or replace function public.my_section_relative_ids() returns uuid[]
language sql stable security definer set search_path to ''
as $$
  select coalesce(array_agg(distinct l.relative_id), '{}')
  from public.relative_links l where l.associate_id = any (public.my_section_associate_ids());
$$;
revoke all on function public.my_section_associate_ids() from public;
revoke all on function public.my_section_relative_ids() from public;
grant execute on function public.my_section_associate_ids() to authenticated;
grant execute on function public.my_section_relative_ids() to authenticated;

drop policy if exists "own section reads associates" on public.associates;
create policy "own section reads associates" on public.associates for select using (id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads associate moves" on public.associate_moves;
create policy "own section reads associate moves" on public.associate_moves for select using (associate_id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads associate movements" on public.associate_movements;
create policy "own section reads associate movements" on public.associate_movements for select using (associate_id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads associate life periods" on public.associate_life_periods;
create policy "own section reads associate life periods" on public.associate_life_periods for select using (associate_id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads associate life events" on public.associate_life_events;
create policy "own section reads associate life events" on public.associate_life_events for select using (associate_id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads associate life exclusions" on public.associate_life_exclusions;
create policy "own section reads associate life exclusions" on public.associate_life_exclusions for select using (associate_id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads associate stars" on public.associate_stars;
create policy "own section reads associate stars" on public.associate_stars for select using (associate_id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads relative links" on public.relative_links;
create policy "own section reads relative links" on public.relative_links for select using (associate_id = any ((select public.my_section_associate_ids())::uuid[]));
drop policy if exists "own section reads relatives" on public.relatives;
create policy "own section reads relatives" on public.relatives for select using (id = any ((select public.my_section_relative_ids())::uuid[]));

CREATE OR REPLACE FUNCTION public.control_status_set(p_associate_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before_state jsonb; checked record; clean_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.has_permission(a.group_id, 'controle:editar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  select * into checked from public.control_status_check(a.group_id, p_item_id, case
    when a.branch = 'pioneiro' and not public.control_item_applies(p_item_id, 'jovem')
      then 'responsavel'::public.control_audience
    else public.associate_audience_of(a.id)
  end, 'associado', p_status, p_status_date, p_valid_until, clean_note, p_value_year);
  before_state := public.control_status_snapshot(a.id, p_item_id);
  insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, value_year, note, updated_by, updated_at)
  values (a.group_id, a.id, p_item_id, checked.o_status, p_status_date, checked.o_valid_until, p_value_year, clean_note, auth.uid(), now())
  on conflict (associate_id, item_id) do update set status = excluded.status, status_date = excluded.status_date,
    valid_until = excluded.valid_until, value_year = excluded.value_year, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'control_status.set', 'associate', a.id::text,
    jsonb_build_object('before', before_state, 'after', public.control_status_snapshot(a.id, p_item_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.control_status_clear(p_associate_id uuid, p_item_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; before_state jsonb;
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.has_permission(associate_group, 'controle:editar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  before_state := public.control_status_snapshot(p_associate_id, p_item_id);
  if before_state is null then return; end if;
  delete from public.control_statuses where associate_id = p_associate_id and item_id = p_item_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), 'control_status.cleared', 'associate', p_associate_id::text, jsonb_build_object('before', before_state));
end;
$$;

CREATE OR REPLACE FUNCTION public.control_status_set_relative(p_relative_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.relatives%rowtype; before_state jsonb; checked record; clean_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into r from public.relatives where id = p_relative_id;
  if r.id is null or not public.has_permission(r.group_id, 'controle:editar') then raise exception 'familiar_nao_encontrado_ou_sem_permissao'; end if;
  select * into checked from public.control_status_check(r.group_id, p_item_id, 'responsavel', 'responsável', p_status, p_status_date, p_valid_until, clean_note, p_value_year);
  before_state := public.control_status_snapshot_relative(r.id, p_item_id);
  insert into public.control_statuses(group_id, relative_id, item_id, status, status_date, valid_until, value_year, note, updated_by, updated_at)
  values (r.group_id, r.id, p_item_id, checked.o_status, p_status_date, checked.o_valid_until, p_value_year, clean_note, auth.uid(), now())
  on conflict (relative_id, item_id) do update set status = excluded.status, status_date = excluded.status_date,
    valid_until = excluded.valid_until, value_year = excluded.value_year, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (r.group_id, auth.uid(), 'control_status.set', 'relative', r.id::text,
    jsonb_build_object('before', before_state, 'after', public.control_status_snapshot_relative(r.id, p_item_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.control_status_clear_relative(p_relative_id uuid, p_item_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare relative_group uuid; before_state jsonb;
begin
  select group_id into relative_group from public.relatives where id = p_relative_id;
  if relative_group is null or not public.has_permission(relative_group, 'controle:editar') then raise exception 'familiar_nao_encontrado_ou_sem_permissao'; end if;
  before_state := public.control_status_snapshot_relative(p_relative_id, p_item_id);
  if before_state is null then return; end if;
  delete from public.control_statuses where relative_id = p_relative_id and item_id = p_item_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (relative_group, auth.uid(), 'control_status.cleared', 'relative', p_relative_id::text, jsonb_build_object('before', before_state));
end;
$$;

CREATE OR REPLACE FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  f jsonb;
  kind text;
  rows jsonb;
  result jsonb := '{}'::jsonb;
  done jsonb;
begin
  if not public.has_permission(p_group_id, 'dados:importar') then raise exception 'sem_permissao_para_importar_dados'; end if;
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then raise exception 'nada_para_importar'; end if;
  -- A carga do inventário limpa uma vez por envio (import_inventory_wipe).
  perform set_config('geas.inventory_wiped', '', true);
  perform set_config('geas.import_inactive', '', true);
  -- Durante o envio, regras novas não barram dados antigos que voltam como estavam (control_status_check).
  perform set_config('geas.importing', 'on', true);
  for f in select value from jsonb_array_elements(p_files) loop
    kind := f->>'kind';
    rows := coalesce(f->'rows', '[]'::jsonb);
    if jsonb_typeof(rows) <> 'array' then raise exception '%', public.err('linhas_invalidas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) > 50000 then raise exception '%', public.err('csv_no_maximo_50_000_linhas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) = 0 then continue; end if;
    if kind in ('acoes', 'acoes-responsaveis') then rows := public.import_task_new_areas(p_group_id, rows); end if;
    if kind in ('acoes-eventos', 'acoes') then perform public.import_task_plans(p_group_id, rows); end if;
    done := case kind
      when 'secoes' then public.import_sections(p_group_id, rows)
      when 'itens-controle' then public.import_control_items(p_group_id, rows)
      when 'pessoas' then public.import_people(p_group_id, rows)
      when 'movimentacoes' then public.import_movements(p_group_id, rows)
      when 'funcoes' then public.import_functions(p_group_id, rows)
      when 'responsaveis' then public.import_relatives(p_group_id, rows)
      when 'controle' then public.import_controls(p_group_id, rows)
      when 'vida-escoteira' then public.import_life(p_group_id, rows)
      when 'frequencia-jovens' then public.import_attendance_youth(p_group_id, rows)
      when 'frequencia-adultos' then public.import_attendance_adult(p_group_id, rows)
      when 'frequencia-config' then public.import_attendance_config(p_group_id, rows)
      when 'inventario-familias' then public.import_inventory_families(p_group_id, rows)
      when 'inventario-divisoes' then public.import_inventory_divisions(p_group_id, rows)
      when 'inventario-lotes' then public.import_inventory_lots(p_group_id, rows)
      when 'inventario-pecas' then public.import_inventory_units(p_group_id, rows)
      when 'rubricas' then public.import_categories(p_group_id, rows)
      when 'contas' then public.import_accounts(p_group_id, rows)
      when 'formas-pagamento' then public.import_payment_methods(p_group_id, rows)
      when 'mensalidades-config' then public.import_fee_config(p_group_id, rows)
      when 'mensalidades-associados' then public.import_fee_people(p_group_id, rows)
      when 'mensalidades' then public.import_fee_records(p_group_id, rows)
      when 'dividas' then public.import_debts(p_group_id, rows)
      when 'lancamentos' then public.import_ledger_entries(p_group_id, rows)
      when 'acoes-plano' then public.import_task_plan_rows(p_group_id, rows)
      when 'acoes-orgaos' then public.import_task_organizers(p_group_id, rows)
      when 'acoes-areas' then public.import_task_areas(p_group_id, rows)
      when 'acoes-espacos' then public.import_task_spaces(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      when 'acoes-acompanhamento' then public.import_task_checks(p_group_id, rows)
      when 'acoes-reservas' then public.import_task_bookings(p_group_id, rows)
      else null end;
    if done is null then raise exception '%', public.err('a_importacao_de_csv_nao_esta_disponivel', jsonb_build_array(kind)); end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  perform public.import_finish_inactive(p_group_id);
  perform set_config('geas.importing', '', true);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

commit;
