--
-- PostgreSQL database dump
--


-- Dumped from database version 17.12 (Debian 17.12-1.pgdg12+1)
-- Dumped by pg_dump version 17.12 (Debian 17.12-1.pgdg12+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: auth; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA auth;


--
-- Name: pt_br; Type: COLLATION; Schema: public; Owner: -
--

CREATE COLLATION public.pt_br (provider = icu, locale = 'pt-BR');


--
-- Name: account_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.account_kind AS ENUM (
    'corrente',
    'poupanca',
    'caixa',
    'outro'
);


--
-- Name: associate_function_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.associate_function_kind AS ENUM (
    'escotista',
    'dirigente',
    'honorifico',
    'comissao_fiscal',
    'colaborador',
    'contribuinte'
);


--
-- Name: associate_movement_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.associate_movement_kind AS ENUM (
    'entrada',
    'saida'
);


--
-- Name: associate_registration; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.associate_registration AS ENUM (
    'provisorio',
    'definitivo'
);


--
-- Name: category_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.category_kind AS ENUM (
    'receita',
    'despesa'
);


--
-- Name: control_audience; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.control_audience AS ENUM (
    'jovem',
    'adulto',
    'responsavel'
);


--
-- Name: control_item_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.control_item_kind AS ENUM (
    'documento',
    'sistema',
    'canal',
    'etapa'
);


--
-- Name: control_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.control_status AS ENUM (
    'ok',
    'pendente',
    'desatualizado',
    'a_verificar',
    'convidado',
    'nao_se_aplica',
    'a_remover',
    'removido',
    'nao'
);


--
-- Name: control_value_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.control_value_kind AS ENUM (
    'situacao',
    'ano',
    'data',
    'data_registro',
    'data_etapa'
);


--
-- Name: debt_origin; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.debt_origin AS ENUM (
    'manual',
    'lancamento',
    'venda',
    'mensalidade'
);


--
-- Name: directorate; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.directorate AS ENUM (
    'metodos_educativos',
    'administrativa',
    'financeira',
    'comunicacao'
);


--
-- Name: fee_due_rule; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.fee_due_rule AS ENUM (
    'dia_fixo',
    'dia_util',
    'fim_do_mes'
);


--
-- Name: fee_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.fee_status AS ENUM (
    'pago',
    'atencao',
    'nao_pago',
    'isento'
);


--
-- Name: inventory_condition; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.inventory_condition AS ENUM (
    'novo',
    'bom',
    'regular',
    'ruim',
    'manutencao',
    'inservivel'
);


--
-- Name: inventory_movement_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.inventory_movement_kind AS ENUM (
    'entrada',
    'transferencia',
    'condicao',
    'ajuste',
    'baixa',
    'edicao'
);


--
-- Name: inventory_origin; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.inventory_origin AS ENUM (
    'compra',
    'doacao',
    'fabricacao',
    'nao_informada'
);


--
-- Name: inventory_review_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.inventory_review_status AS ENUM (
    'para_revisar',
    'revisado'
);


--
-- Name: inventory_tracking; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.inventory_tracking AS ENUM (
    'unit',
    'lot'
);


--
-- Name: inventory_write_off_reason; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.inventory_write_off_reason AS ENUM (
    'perda',
    'extravio',
    'descarte',
    'doacao',
    'consumo',
    'venda'
);


--
-- Name: ledger_code; Type: DOMAIN; Schema: public; Owner: -
--

CREATE DOMAIN public.ledger_code AS text
	CONSTRAINT ledger_code_check CHECK ((VALUE ~ '^[0-9]\.[0-9]\.[0-9]\.[0-9]\.[0-9]{4}$'::text));


--
-- Name: module_role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.module_role AS ENUM (
    'none',
    'viewer',
    'contributor',
    'editor',
    'admin'
);


--
-- Name: relative_kinship; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.relative_kinship AS ENUM (
    'mae',
    'pai',
    'outro'
);


--
-- Name: scout_branch; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.scout_branch AS ENUM (
    'filhote',
    'lobinho',
    'escoteiro',
    'senior',
    'pioneiro',
    'adulto'
);


--
-- Name: statement_line_status; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.statement_line_status AS ENUM (
    'aberta',
    'conciliada',
    'ignorada'
);


--
-- Name: task_cadence; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.task_cadence AS ENUM (
    'mensal',
    'continua',
    'etapas',
    'unica'
);


--
-- Name: task_kind; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public.task_kind AS ENUM (
    'evento',
    'continua',
    'sem_data',
    'mes'
);


--
-- Name: uid(); Type: FUNCTION; Schema: auth; Owner: -
--

CREATE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid;
$$;


--
-- Name: account_balance_before(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.account_balance_before(p_account_id uuid, p_date date) RETURNS jsonb
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
declare
  acc record;
  movements bigint;
  entry_count int;
begin
  if p_date is null then raise exception 'Informe a data'; end if;
  select id, opening_balance_cents, opening_date into acc from public.accounts where id = p_account_id;
  if acc.id is null then raise exception 'Conta não encontrada'; end if;

  -- O saldo inicial vale no começo de opening_date; antes dela o sistema não sabe o saldo.
  if acc.opening_date is not null and p_date < acc.opening_date then
    return jsonb_build_object('date', p_date, 'opening_balance_cents', acc.opening_balance_cents, 'opening_date', acc.opening_date,
      'before_opening', true, 'movements_cents', null, 'entry_count', null, 'balance_cents', null);
  end if;

  select coalesce(sum(e.total_cents), 0), count(*) into movements, entry_count
  from public.ledger_entries e
  where e.account_id = p_account_id and e.entry_date < p_date
    and (acc.opening_date is null or e.entry_date >= acc.opening_date);

  return jsonb_build_object('date', p_date, 'opening_balance_cents', acc.opening_balance_cents, 'opening_date', acc.opening_date,
    'before_opening', false, 'movements_cents', movements, 'entry_count', entry_count,
    'balance_cents', acc.opening_balance_cents + movements);
end;
$$;


--
-- Name: account_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.account_snapshot(p_account_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('name', a.name, 'kind', a.kind, 'bank', a.bank, 'branch', a.branch, 'number', a.number,
    'opening_balance_cents', a.opening_balance_cents, 'opening_date', a.opening_date, 'active', a.active,
    'ledger_code', a.ledger_code)
  from public.accounts a where a.id = p_account_id;
$$;


--
-- Name: add_associate_movement(uuid, date, public.associate_movement_kind, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_associate_movement(p_associate_id uuid, p_date date, p_kind public.associate_movement_kind, p_reason text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; new_id uuid;
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.can_edit_group(associate_group) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if p_date is null or p_kind is null then raise exception 'Informe a data e o tipo'; end if;
  if char_length(trim(p_reason)) > 120 then raise exception 'Motivo: no máximo 120 caracteres'; end if;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (associate_group, p_associate_id, p_date, p_kind, nullif(trim(p_reason), ''), auth.uid())
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), 'associate.movement_added', 'associate', p_associate_id::text,
    jsonb_build_object('date', p_date, 'kind', p_kind, 'reason', nullif(trim(p_reason), '')));
  return new_id;
end;
$$;


--
-- Name: add_entry_attachment(uuid, text, text, text, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.add_entry_attachment(p_entry_id uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  entry_group uuid;
  path_parts record;
  object_type text := lower(btrim(coalesce(p_content_type, '')));
  object_size bigint := coalesce(p_size_bytes, 0);
  clean_name text := btrim(coalesce(p_file_name, ''));
  new_id uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.can_write_finance(entry_group) then raise exception 'Lançamento não encontrado ou sem permissão'; end if;
  select * into path_parts from public.attachment_path_entry(p_storage_path);
  if path_parts.group_id is distinct from entry_group or path_parts.entry_id is distinct from p_entry_id then
    raise exception 'Caminho do anexo inválido';
  end if;
  if clean_name = '' then raise exception 'Informe o nome do arquivo'; end if;
  clean_name := left(clean_name, 200);

  if object_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif') then
    raise exception 'Tipo de arquivo não aceito: envie PDF, JPG, PNG ou HEIC';
  end if;
  if object_size < 1 or object_size > 10485760 then raise exception 'O arquivo deve ter até 10 MB'; end if;

  insert into public.entry_attachments(group_id, entry_id, storage_path, file_name, content_type, size_bytes, uploaded_by)
  values (entry_group, p_entry_id, p_storage_path, clean_name, object_type, object_size, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.attachment_added', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('attachment_id', new_id, 'file_name', clean_name, 'content_type', object_type,
      'size_bytes', object_size, 'storage_path', p_storage_path));
  return new_id;
end;
$$;


--
-- Name: admin_add_member(uuid, text, public.module_role, public.module_role, public.module_role, public.module_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_add_member(p_group_id uuid, p_email text, p_finance_role public.module_role DEFAULT 'none'::public.module_role, p_inventory_role public.module_role DEFAULT 'none'::public.module_role, p_associates_role public.module_role DEFAULT 'none'::public.module_role, p_tasks_role public.module_role DEFAULT 'none'::public.module_role) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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


--
-- Name: admin_bootstrap_group(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_bootstrap_group(p_admin_email text, p_group_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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
  perform public.tasks_seed(new_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (new_group_id, admin_id, 'group.bootstrapped', 'group', new_group_id::text, jsonb_build_object('name', trim(p_group_name)));
  return new_group_id;
end;
$$;


--
-- Name: admin_link_member_associate(uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_link_member_associate(p_group_id uuid, p_user_id uuid, p_associate_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old_associate uuid; a record;
begin
  if public.associates_role_of(p_group_id) <> 'admin' then
    raise exception 'Apenas o administrador do Associados liga o acesso ao associado';
  end if;
  select m.associate_id into old_associate from public.memberships m where m.group_id = p_group_id and m.user_id = p_user_id for update;
  if not found then raise exception 'Usuário não encontrado no grupo'; end if;
  if p_associate_id is not distinct from old_associate then return; end if;
  if p_associate_id is not null then
    select id, branch into a from public.associates where id = p_associate_id and group_id = p_group_id;
    if not found then raise exception 'Associado não encontrado no grupo'; end if;
    if a.branch <> 'adulto' then raise exception 'Só um associado adulto pode ser ligado a um acesso'; end if;
    if exists (select 1 from public.memberships where group_id = p_group_id and associate_id = p_associate_id and user_id <> p_user_id) then
      raise exception 'Este associado já está ligado a outro acesso';
    end if;
  end if;
  update public.memberships set associate_id = p_associate_id where group_id = p_group_id and user_id = p_user_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'user.associate_linked', 'user', p_user_id::text,
    jsonb_build_object('from', old_associate, 'to', p_associate_id));
end;
$$;


--
-- Name: admin_remove_member(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_remove_member(p_group_id uuid, p_user_id uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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
$_$;


--
-- Name: admin_set_module_role(uuid, uuid, text, public.module_role); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.admin_set_module_role(p_group_id uuid, p_user_id uuid, p_module text, p_role public.module_role) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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
$_$;


--
-- Name: append_entry_note(text, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.append_entry_note(p_existing text, p_line text, p_max integer) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare
  existing text := nullif(btrim(coalesce(p_existing, ''), E' \t\r\n'), '');
  line text := btrim(coalesce(p_line, ''), E' \t\r\n');
  cap integer;
  room integer;
begin
  if line = '' then return existing; end if;
  if existing is null then
    return case when char_length(line) <= p_max then line else left(line, p_max - 1) || '…' end;
  end if;
  if char_length(existing) + 1 + char_length(line) <= p_max then
    return existing || E'\n' || line;
  end if;
  cap := greatest(40, p_max / 2);
  if char_length(line) > cap then
    line := left(line, cap - 1) || '…';
  end if;
  room := p_max - char_length(line) - 2;
  if room >= 1 then
    return left(existing, room) || '…' || E'\n' || line;
  end if;
  return case when char_length(line) <= p_max then line else left(line, p_max - 1) || '…' end;
end;
$$;


--
-- Name: associate_audience_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associate_audience_of(p_associate_id uuid) RETURNS public.control_audience
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select audience from public.associate_audiences where associate_id = p_associate_id;
$$;


--
-- Name: associate_function_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associate_function_snapshot(p_function_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('associate_id', f.associate_id, 'kind', f.kind, 'section_id', f.section_id, 'title', f.title,
    'started_on', f.started_on, 'ended_on', f.ended_on, 'elected', f.elected)
  from public.associate_functions f where f.id = p_function_id;
$$;


--
-- Name: associate_quarantined(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associate_quarantined(p_associate_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.associates where id = p_associate_id and deletion_due_on is not null);
$$;


--
-- Name: associate_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associate_snapshot(p_associate_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('name', a.name, 'branch', a.branch, 'section_id', a.section_id, 'patrol_id', a.patrol_id,
    'active', a.active, 'birth_date', a.birth_date, 'promise_date', a.promise_date, 'joined_on', a.joined_on, 'notes', a.notes,
    'registration', a.registration, 'nickname', a.nickname)
  from public.associates a where a.id = p_associate_id;
$$;


--
-- Name: associate_undo_review(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associate_undo_review(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a public.associates;
  change record;
  previous jsonb;
  current_state jsonb;
begin
  select * into a from public.associates where id = p_id for update;
  if not found or not public.can_manage_associates(a.group_id) or a.review_status <> 'para_revisar' then
    raise exception 'Cadastro fora da revisão ou sem permissão.';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'Informe o motivo, com até 400 caracteres.'; end if;
  select id, details, created_at into change from public.audit_events
  where group_id = a.group_id and entity_id = a.id::text and action = 'associate.updated'
  order by id desc limit 1;
  current_state := public.associate_snapshot(a.id);
  if not found or change.created_at is distinct from a.updated_at or change.details->'after' is distinct from current_state
    or change.created_at <= a.reviewed_at then
    raise exception 'Sem versão anterior confirmada. Corrija o cadastro na ficha.';
  end if;
  previous := change.details->'before';
  if previous is null or previous->'active' is distinct from current_state->'active'
    or previous->'branch' is distinct from current_state->'branch' then
    raise exception 'Esta alteração requer correção na ficha do associado.';
  end if;
  perform public.associates_update(a.id, previous->>'name', (previous->>'birth_date')::date,
    (previous->>'promise_date')::date, (previous->>'joined_on')::date, previous->>'notes',
    (previous->>'registration')::public.associate_registration, previous->>'nickname',
    (previous->>'branch')::public.scout_branch, (previous->>'section_id')::uuid, (previous->>'patrol_id')::uuid);
  perform public.associates_review(a.group_id, array[a.id]);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.review_undone', 'associate', a.id::text,
    jsonb_build_object('reason', trim(p_reason), 'audit_id', change.id));
end;
$$;


--
-- Name: associates_add_function(uuid, public.associate_function_kind, text, date, uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_add_function(p_associate_id uuid, p_kind public.associate_function_kind, p_title text, p_started_on date, p_section_id uuid DEFAULT NULL::uuid, p_elected boolean DEFAULT false) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; new_id uuid; clean_title text := nullif(regexp_replace(trim(coalesce(p_title, '')), '\s+', ' ', 'g'), '');
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.branch <> 'adulto' then raise exception 'Só adultos têm função'; end if;
  if not a.active then raise exception 'Associado desligado: reingresse antes de adicionar função'; end if;
  if p_kind is null then raise exception 'Escolha o tipo da função'; end if;
  perform public.associates_check_function_section(a.group_id, p_kind, p_section_id, null);
  if coalesce(p_elected, false) and p_kind <> 'dirigente' then raise exception 'Só a função de dirigente é eleita'; end if;
  if char_length(clean_title) > 80 then raise exception 'Cargo: no máximo 80 caracteres'; end if;
  if p_started_on > current_date then raise exception 'O início da função não pode ser futuro'; end if;
  if public.associates_function_taken(a.id, p_kind, p_section_id, clean_title, null) then raise exception 'O associado já tem esta função ativa'; end if;
  insert into public.associate_functions(group_id, associate_id, kind, section_id, title, started_on, elected, created_by)
  values (a.group_id, a.id, p_kind, p_section_id, clean_title, p_started_on, coalesce(p_elected, false), auth.uid())
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.function_added', 'associate', a.id::text, public.associate_function_snapshot(new_id));
  return new_id;
end;
$$;


--
-- Name: associates_bulk_edit(uuid, uuid[], text, uuid, uuid, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_bulk_edit(p_group_id uuid, p_ids uuid[], p_operation text, p_section_id uuid DEFAULT NULL::uuid, p_patrol_id uuid DEFAULT NULL::uuid, p_date date DEFAULT NULL::date, p_reason text DEFAULT NULL::text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a public.associates%rowtype;
  selected_count integer := 0;
  changed_count integer := 0;
  selected_branch public.scout_branch;
begin
  if not public.can_manage_associates(p_group_id) then
    raise exception 'Só editores podem editar associados em lote';
  end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'Selecione pelo menos um associado'; end if;
  if p_operation is null or p_operation not in ('placement', 'leave') then raise exception 'Ação em lote inválida'; end if;
  if p_operation = 'placement' then
    if p_section_id is not null then
      perform 1 from public.sections where id = p_section_id and group_id = p_group_id and active for share;
      if not found then raise exception 'Escolha uma seção ativa deste grupo'; end if;
    end if;
    if p_patrol_id is not null then
      perform 1 from public.patrols where id = p_patrol_id and section_id = p_section_id and active for share;
      if not found then raise exception 'Escolha uma equipe ativa da seção'; end if;
    end if;
  end if;

  for a in
    select * from public.associates
    where group_id = p_group_id and id = any(p_ids) and deletion_due_on is null
    order by id for update
  loop
    selected_count := selected_count + 1;
    if not a.active then raise exception '% já está desligado. Revise a seleção.', a.name; end if;
    if p_operation = 'leave' then
      perform public.associates_leave(a.id, p_date, p_reason);
    else
      selected_branch := coalesce(selected_branch, a.branch);
      if a.branch = 'adulto' or a.branch <> selected_branch then
        raise exception 'Para alterar seção ou equipe, selecione jovens do mesmo ramo';
      end if;
      if a.section_id is not distinct from p_section_id and a.patrol_id is not distinct from p_patrol_id then
        continue;
      end if;
      perform public.associates_update(a.id, a.name, a.birth_date, a.promise_date, a.joined_on,
        a.notes, a.registration, a.nickname, a.branch, p_section_id, p_patrol_id);
    end if;
    changed_count := changed_count + 1;
  end loop;
  if selected_count <> cardinality(p_ids) then
    raise exception 'A seleção mudou. Atualize a página e selecione os associados novamente.';
  end if;
  return changed_count;
end;
$$;


--
-- Name: associates_cancel_deletion(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_cancel_deletion(p_associate_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_manage_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.deletion_due_on is null then raise exception 'Este associado não está na lista de exclusão'; end if;
  update public.associates set deletion_due_on = null, deletion_requested_at = null, deletion_requested_by = null, deletion_reason = null,
    updated_at = now()
  where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.deletion_canceled', 'associate', a.id::text,
    jsonb_build_object('name', a.name, 'reason', a.deletion_reason, 'due_on', a.deletion_due_on));
end;
$$;


--
-- Name: associates_check_details(text, date, date, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_check_details(p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if char_length(clean_name) not between 2 and 120 then raise exception 'Informe um nome com 2 a 120 caracteres'; end if;
  if p_birth_date > current_date then raise exception 'A data de nascimento não pode ser futura'; end if;
  if p_promise_date > current_date then raise exception 'A data da promessa não pode ser futura'; end if;
  if p_joined_on > current_date then raise exception 'A data de entrada não pode ser futura'; end if;
  if p_promise_date < p_birth_date then raise exception 'A promessa não pode ser antes do nascimento'; end if;
  if p_joined_on < p_birth_date then raise exception 'A entrada não pode ser antes do nascimento'; end if;
  if char_length(trim(p_notes)) > 500 then raise exception 'Observações: no máximo 500 caracteres'; end if;
  return clean_name;
end;
$$;


--
-- Name: associates_check_function_section(uuid, public.associate_function_kind, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_check_function_section(p_group_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_current uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_kind = 'escotista' then
    if p_section_id is null then raise exception 'Escolha a seção do escotista'; end if;
    if not exists (select 1 from public.sections where id = p_section_id and group_id = p_group_id and (active or id = p_current)) then
      raise exception 'Seção não encontrada ou inativa';
    end if;
  elsif p_section_id is not null then
    raise exception 'Só a função de escotista tem seção';
  end if;
end;
$$;


--
-- Name: associates_check_placement(uuid, public.scout_branch, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_check_placement(p_group_id uuid, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare section_row public.sections%rowtype;
begin
  if p_branch is null then raise exception 'Escolha o ramo'; end if;
  if p_branch = 'adulto' and p_section_id is not null then raise exception 'Adultos não têm seção: são só o ramo'; end if;
  if p_section_id is not null then
    select * into section_row from public.sections where id = p_section_id and group_id = p_group_id;
    if section_row.id is null then raise exception 'Seção não encontrada'; end if;
    if section_row.branch <> p_branch then raise exception 'A seção não é deste ramo'; end if;
  end if;
  if p_patrol_id is not null then
    if p_section_id is null then raise exception 'Escolha a seção da equipe'; end if;
    if not exists (select 1 from public.patrols where id = p_patrol_id and section_id = p_section_id) then
      raise exception 'A equipe não é desta seção';
    end if;
  end if;
end;
$$;


--
-- Name: associates_clear_transition(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_clear_transition() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if new.branch is distinct from old.branch or (old.active and not new.active) then new.transition_started_on := null; end if;
  return new;
end;
$$;


--
-- Name: associates_contributor_review(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_contributor_review() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.associates_role_of(new.group_id) = 'contributor' then
    new.review_status := 'para_revisar';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;


--
-- Name: associates_contributor_touch(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_contributor_touch() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r record; target_group uuid; targets uuid[];
begin
  r := coalesce(new, old);
  target_group := r.group_id;
  if public.associates_role_of(target_group) <> 'contributor' then return null; end if;
  if tg_table_name = 'relatives' then
    targets := array(select l.associate_id from public.relative_links l where l.relative_id = r.id);
  elsif tg_table_name = 'control_statuses' and r.associate_id is null then
    targets := array(select l.associate_id from public.relative_links l where l.relative_id = r.relative_id);
  else
    targets := array[r.associate_id];
  end if;
  update public.associates set review_status = 'para_revisar', reviewed_by = null, reviewed_at = null
  where id = any(targets) and review_status <> 'para_revisar';
  return null;
end;
$$;


--
-- Name: associates_correct_entry(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_correct_entry(p_associate_id uuid, p_date date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a public.associates%rowtype;
  entry public.associate_movements%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_manage_associates(a.group_id) then
    raise exception 'Associado não encontrado ou sem permissão';
  end if;
  if p_date is null then raise exception 'Informe a data de entrada'; end if;
  perform public.associates_check_details(a.name, a.birth_date, a.promise_date, p_date, a.notes);

  select * into entry from public.associate_movements
    where associate_id = a.id and kind = 'entrada'
    order by movement_date, created_at, id limit 1 for update;
  if entry.id is null then raise exception 'Entrada inicial não encontrada'; end if;
  if exists (
    select 1 from public.associate_movements
    where associate_id = a.id and id <> entry.id and movement_date < p_date
  ) then
    raise exception 'A entrada inicial precisa vir antes dos outros movimentos do associado';
  end if;
  if entry.movement_date = p_date and a.joined_on is not distinct from p_date then return; end if;

  update public.associate_movements set movement_date = p_date where id = entry.id;
  update public.associates set joined_on = p_date, updated_at = now() where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (a.group_id, auth.uid(), 'associate.entry_corrected', 'associate', a.id::text,
      jsonb_build_object('movement_id', entry.id, 'previous_movement_date', entry.movement_date,
        'previous_joined_on', a.joined_on, 'date', p_date));
end;
$$;


--
-- Name: associates_create(uuid, text, public.scout_branch, uuid, uuid, date, date, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_create(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid; clean_name text;
begin
  if not public.can_write_associates(p_group_id) then raise exception 'Sem permissão para cadastrar associados neste grupo'; end if;
  clean_name := public.associates_check_details(p_name, p_birth_date, p_promise_date, p_joined_on, p_notes);
  perform public.associates_check_placement(p_group_id, p_branch, p_section_id, p_patrol_id);
  insert into public.associates(group_id, name, branch, section_id, patrol_id, active, birth_date, promise_date, joined_on, notes)
  values (p_group_id, clean_name, p_branch, p_section_id, p_patrol_id, true, p_birth_date, p_promise_date, p_joined_on, nullif(trim(p_notes), ''))
  returning id into new_id;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (p_group_id, new_id, coalesce(p_joined_on, current_date), 'entrada', 'Cadastro', auth.uid());
  perform public.control_statuses_init(p_group_id, new_id, null, public.associate_audience_of(new_id));
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associate.created', 'associate', new_id::text, public.associate_snapshot(new_id));
  return new_id;
end;
$$;


--
-- Name: associates_create_quick(uuid, text, public.scout_branch, uuid, uuid, date, date, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_create_quick(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid;
begin
  new_id := public.associates_create(p_group_id, p_name, p_branch, p_section_id, p_patrol_id, p_birth_date, p_promise_date, p_joined_on, p_notes);
  update public.associates set review_status = 'para_revisar' where id = new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associate.quick', 'associate', new_id::text, jsonb_build_object('channel', 'rapido'));
  return new_id;
end;
$$;


--
-- Name: associates_delete_function(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_delete_function(p_function_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare f public.associate_functions%rowtype; before_state jsonb;
begin
  select * into f from public.associate_functions where id = p_function_id for update;
  if f.id is null or not public.can_write_associates(f.group_id) then raise exception 'Função não encontrada ou sem permissão'; end if;
  before_state := public.associate_function_snapshot(f.id);
  delete from public.associate_functions where id = f.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (f.group_id, auth.uid(), 'associate.function_deleted', 'associate', f.associate_id::text, before_state);
end;
$$;


--
-- Name: associates_deletion_days(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_deletion_days() RETURNS integer
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$ select 60 $$;


--
-- Name: associates_end_function(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_end_function(p_function_id uuid, p_ended_on date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare f public.associate_functions%rowtype;
begin
  select * into f from public.associate_functions where id = p_function_id for update;
  if f.id is null or not public.can_write_associates(f.group_id) then raise exception 'Função não encontrada ou sem permissão'; end if;
  if f.ended_on is not null then raise exception 'A função já está encerrada'; end if;
  if p_ended_on is null then raise exception 'Informe a data de término'; end if;
  if p_ended_on > current_date then raise exception 'O término da função não pode ser futuro'; end if;
  if p_ended_on < f.started_on then raise exception 'O término não pode ser antes do início (%)', to_char(f.started_on, 'DD/MM/YYYY'); end if;
  update public.associate_functions set ended_on = p_ended_on where id = f.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (f.group_id, auth.uid(), 'associate.function_ended', 'associate', f.associate_id::text, public.associate_function_snapshot(f.id));
end;
$$;


--
-- Name: associates_follow_audience(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_follow_audience() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.control_audience := case when new.branch = 'adulto' then 'adulto' else 'jovem' end;
begin
  if (old.branch = 'adulto') = (new.branch = 'adulto')
    and (old.branch = 'pioneiro') = (new.branch = 'pioneiro') then return null; end if;
  delete from public.control_statuses s
  where s.associate_id = new.id and s.status <> 'a_remover'
    and not exists (select 1 from public.control_item_audiences a where a.item_id = s.item_id and (a.audience = target or (new.branch = 'pioneiro' and a.audience = 'responsavel')));
  if new.active then perform public.control_statuses_init(new.group_id, new.id, null, target); end if;
  return null;
end;
$$;


--
-- Name: associates_function_taken(uuid, public.associate_function_kind, uuid, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_function_taken(p_associate_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_except uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.associate_functions where associate_id = p_associate_id and kind = p_kind
    and section_id is not distinct from p_section_id and lower(coalesce(title, '')) = lower(coalesce(p_title, ''))
    and (ended_on is null or ended_on > current_date) and id is distinct from p_except);
$$;


--
-- Name: associates_leave(uuid, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_leave(p_associate_id uuid, p_date date, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; last_entry date; to_remove int;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if not a.active then raise exception 'O associado já está desligado'; end if;
  if p_date is null then raise exception 'Informe a data do desligamento'; end if;
  if p_date > current_date then raise exception 'A data do desligamento não pode ser futura'; end if;
  if char_length(trim(p_reason)) > 120 then raise exception 'Motivo: no máximo 120 caracteres'; end if;
  select max(movement_date) into last_entry from public.associate_movements where associate_id = a.id and kind = 'entrada';
  if p_date < last_entry then raise exception 'O desligamento não pode ser antes da última entrada (%)', to_char(last_entry, 'DD/MM/YYYY'); end if;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (a.group_id, a.id, p_date, 'saida', nullif(trim(p_reason), ''), auth.uid());
  update public.associates set active = false, updated_at = now() where id = a.id;
  -- O trigger da saída já marcou "a remover"; conta o que ele marcou nesta transação.
  select count(*) into to_remove from public.control_statuses
  where (associate_id = a.id or relative_id in (select relative_id from public.relative_links where associate_id = a.id))
    and status = 'a_remover' and updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.left', 'associate', a.id::text,
    jsonb_build_object('date', p_date, 'reason', nullif(trim(p_reason), ''), 'to_remove', to_remove));
end;
$$;


--
-- Name: associates_move(uuid, date, public.scout_branch, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_move(p_associate_id uuid, p_date date, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; new_id uuid; next_branch public.scout_branch;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.branch = 'adulto' then raise exception 'Passagem é só de jovens'; end if;
  if not a.active then raise exception 'Associado desligado: reingresse antes da passagem'; end if;
  if p_date is null then raise exception 'Informe a data da passagem'; end if;
  if p_date > current_date then raise exception 'A data da passagem não pode ser futura'; end if;
  next_branch := public.associates_next_branch(a.branch);
  if p_branch is distinct from next_branch then
    raise exception 'A passagem é para o ramo seguinte (%); para corrigir ramo, seção ou equipe, edite o cadastro', next_branch;
  end if;
  perform public.associates_check_placement(a.group_id, p_branch, p_section_id, p_patrol_id);
  insert into public.associate_moves(group_id, associate_id, move_date, from_branch, to_branch, from_section_id, to_section_id, to_patrol_id, created_by)
  values (a.group_id, a.id, p_date, a.branch, p_branch, a.section_id, p_section_id, p_patrol_id, auth.uid())
  returning id into new_id;
  update public.associates set branch = p_branch, section_id = p_section_id, patrol_id = p_patrol_id, updated_at = now() where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.moved', 'associate', a.id::text,
    jsonb_build_object('date', p_date, 'from_branch', a.branch, 'to_branch', p_branch, 'from_section_id', a.section_id,
      'to_section_id', p_section_id, 'from_patrol_id', a.patrol_id, 'to_patrol_id', p_patrol_id));
  return new_id;
end;
$$;


--
-- Name: associates_my_control_directorates(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_my_control_directorates(p_group_id uuid) RETURNS public.directorate[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(distinct d.directorate order by d.directorate), '{}'::public.directorate[])
  from public.task_areas a
  cross join lateral unnest(a.control_directorates) d(directorate)
  where public.can_read_associates(p_group_id) and a.group_id = p_group_id
    and a.id = any(public.tasks_my_areas(p_group_id));
$$;


--
-- Name: associates_next_branch(public.scout_branch); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_next_branch(p_branch public.scout_branch) RETURNS public.scout_branch
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select min(b) from unnest(enum_range(null::public.scout_branch)) as b where b > p_branch;
$$;


--
-- Name: associates_purge_due(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_purge_due() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; relative_ids uuid[]; purged int := 0;
begin
  for a in select * from public.associates where deletion_due_on <= current_date order by deletion_due_on for update skip locked loop
    if exists (select 1 from public.entry_splits where associate_id = a.id) or exists (select 1 from public.debts where associate_id = a.id)
      or exists (select 1 from public.memberships where associate_id = a.id) then
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (a.group_id, null, 'associate.purge_skipped', 'associate', a.id::text,
        jsonb_build_object('name', a.name, 'why', 'lançamento, dívida ou acesso ligado'));
      continue;
    end if;
    relative_ids := array(select relative_id from public.relative_links where associate_id = a.id);
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (a.group_id, null, 'associate.deleted', 'associate', a.id::text,
      public.associate_snapshot(a.id) || jsonb_build_object('reason', a.deletion_reason, 'requested_at', a.deletion_requested_at,
        'requested_by', a.deletion_requested_by));
    delete from public.associates where id = a.id;
    delete from public.relatives r where r.id = any(relative_ids)
      and not exists (select 1 from public.relative_links l where l.relative_id = r.id);
    purged := purged + 1;
  end loop;
  return purged;
end;
$$;


--
-- Name: associates_quarantine(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_quarantine(p_group_id uuid) RETURNS TABLE(id uuid, name text, branch public.scout_branch, active boolean, deletion_due_on date, deletion_requested_at timestamp with time zone, requested_by text, deletion_reason text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão'; end if;
  return query
    select a.id, a.name, a.branch, a.active, a.deletion_due_on, a.deletion_requested_at, u.email::text, a.deletion_reason
    from public.associates a left join auth.users u on u.id = a.deletion_requested_by
    where a.group_id = p_group_id and a.deletion_due_on is not null
    order by a.deletion_due_on, a.name;
end;
$$;


--
-- Name: associates_quarantined_names(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_quarantined_names(p_group_id uuid) RETURNS SETOF text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select name from public.associates
  where group_id = p_group_id and deletion_due_on is not null and public.can_read_associates(p_group_id)
  order by name;
$$;


--
-- Name: associates_rejoin(uuid, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_rejoin(p_associate_id uuid, p_date date, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; last_exit date;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.active then raise exception 'O associado já está ativo'; end if;
  if p_date is null then raise exception 'Informe a data do reingresso'; end if;
  if p_date > current_date then raise exception 'A data do reingresso não pode ser futura'; end if;
  if char_length(trim(p_reason)) > 120 then raise exception 'Motivo: no máximo 120 caracteres'; end if;
  select max(movement_date) into last_exit from public.associate_movements where associate_id = a.id and kind = 'saida';
  if p_date < last_exit then raise exception 'O reingresso não pode ser antes do último desligamento (%)', to_char(last_exit, 'DD/MM/YYYY'); end if;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (a.group_id, a.id, p_date, 'entrada', nullif(trim(p_reason), ''), auth.uid());
  update public.associates set active = true, updated_at = now() where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.rejoined', 'associate', a.id::text,
    jsonb_build_object('date', p_date, 'reason', nullif(trim(p_reason), '')));
end;
$$;


--
-- Name: associates_request_deletion(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_request_deletion(p_associate_id uuid, p_reason text) RETURNS date
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; clean_reason text := nullif(regexp_replace(trim(coalesce(p_reason, '')), '\s+', ' ', 'g'), ''); due date;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_manage_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.deletion_due_on is not null then raise exception 'A exclusão deste associado já foi pedida'; end if;
  if clean_reason is null then raise exception 'Informe o motivo da exclusão'; end if;
  if char_length(clean_reason) > 200 then raise exception 'Motivo: no máximo 200 caracteres'; end if;
  if exists (select 1 from public.entry_splits where associate_id = a.id) or exists (select 1 from public.debts where associate_id = a.id) then
    raise exception 'Tem lançamentos ou dívidas no Financeiro: mova-os para o associado correto (Detalhamento) antes de excluir';
  end if;
  if exists (select 1 from public.memberships where associate_id = a.id) then
    raise exception 'Está ligado a um acesso: desvincule em Usuários antes de excluir';
  end if;
  due := current_date + public.associates_deletion_days();
  update public.associates set deletion_due_on = due, deletion_requested_at = now(), deletion_requested_by = auth.uid(),
    deletion_reason = clean_reason, updated_at = now()
  where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.deletion_requested', 'associate', a.id::text,
    public.associate_snapshot(a.id) || jsonb_build_object('reason', clean_reason, 'due_on', due));
  return due;
end;
$$;


--
-- Name: associates_review(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_review(p_group_id uuid, p_associate_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare done_id uuid; total integer := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para revisar associados neste grupo'; end if;
  for done_id in
    update public.associates set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
    where group_id = p_group_id and id = any(p_associate_ids) and review_status = 'para_revisar'
    returning id
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'associate.reviewed', 'associate', done_id::text, '{}'::jsonb);
    total := total + 1;
  end loop;
  return total;
end;
$$;


--
-- Name: associates_role_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_role_of(p_group_id uuid) RETURNS public.module_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select associates_role from public.memberships where group_id = p_group_id and user_id = auth.uid()), 'none');
$$;


--
-- Name: associates_section_alert_rows(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_section_alert_rows(p_group_id uuid) RETURNS TABLE(id uuid, name text, active boolean, branch public.scout_branch, birth_date date, promise_date date, transition_started_on date)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with my_sections as (
    select distinct f.section_id
    from public.memberships m
    join public.associates me on me.id = m.associate_id and me.active
    join public.associate_functions f on f.associate_id = me.id
    where m.group_id = p_group_id and m.user_id = auth.uid()
      and f.kind = 'escotista' and f.section_id is not null
      and (f.started_on is null or f.started_on <= current_date)
      and (f.ended_on is null or f.ended_on >= current_date)
  )
  select a.id, a.name, a.active, a.branch, a.birth_date, a.promise_date, a.transition_started_on
  from public.associates a
  where a.group_id = p_group_id and a.active and a.branch <> 'adulto' and a.deletion_due_on is null
    and a.section_id in (select section_id from my_sections)
  order by a.name;
$$;


--
-- Name: associates_section_star_rows(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_section_star_rows(p_group_id uuid) RETURNS TABLE(associate_id uuid, periods jsonb, stars jsonb, exclusions jsonb)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select y.id,
    coalesce((select jsonb_agg(jsonb_build_object('branch', p.branch, 'started_on', p.started_on, 'ended_on', p.ended_on)
        order by p.started_on)
      from public.associate_life_periods p where p.associate_id = y.id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('star', s.star, 'branch', s.branch, 'delivered_on', s.delivered_on)
        order by s.star)
      from public.associate_stars s where s.associate_id = y.id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('started_on', e.started_on, 'ended_on', e.ended_on) order by e.started_on)
      from public.associate_life_exclusions e where e.associate_id = y.id), '[]'::jsonb)
  from public.associates_section_alert_rows(p_group_id) y;
$$;


--
-- Name: associates_seed_control_items(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_seed_control_items(p_group_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare created int;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para alterar itens de controle neste grupo'; end if;
  created := public.control_items_seed(p_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'control_items.seeded', 'control_item', p_group_id::text, jsonb_build_object('created', created));
  return created;
end;
$$;


--
-- Name: associates_set_transition(uuid, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_set_transition(p_associate_id uuid, p_date date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.branch = 'adulto' then raise exception 'Adultos não têm transição de ramo'; end if;
  if not a.active then raise exception 'O associado está desligado'; end if;
  if p_date > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'A data de início não pode ser no futuro'; end if;
  update public.associates set transition_started_on = p_date, updated_at = now() where id = p_associate_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), case when p_date is null then 'associate.transition_cleared' else 'associate.transition_started' end,
    'associate', p_associate_id::text, jsonb_build_object('branch', a.branch, 'before', a.transition_started_on, 'after', p_date));
end;
$$;


--
-- Name: associates_sync_active(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_sync_active() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target uuid; last_kind public.associate_movement_kind;
begin
  if tg_op = 'INSERT' then
    target := new.associate_id;
    if exists (select 1 from public.associate_movements where associate_id = target and movement_date > new.movement_date) then
      select kind into last_kind from public.associate_movements where associate_id = target
      order by movement_date desc, created_at desc, (kind = 'entrada') desc limit 1;
    else
      last_kind := new.kind;
      -- Saída que deixa o associado inativo (desligamento, Financeiro ou importação): abre "a remover"
      -- nos itens ativos removidos no desligamento a que ele ainda tem acesso.
      if new.kind = 'saida' then
        update public.control_statuses s set status = 'a_remover', status_date = new.movement_date, updated_by = auth.uid(), updated_at = now()
        from public.control_items i
        where s.associate_id = target and i.id = s.item_id and i.active and i.remove_on_leave
          and s.status in ('ok', 'desatualizado', 'a_verificar', 'convidado');
        -- O mesmo para os responsáveis do jovem que não acompanham outro jovem ativo. Responsável que é
        -- associado ativo é controlado como adulto: continua no grupo.
        update public.control_statuses s set status = 'a_remover', status_date = new.movement_date, updated_by = auth.uid(), updated_at = now()
        from public.control_items i, public.relative_links l
        where l.associate_id = target and s.relative_id = l.relative_id and i.id = s.item_id and i.active and i.remove_on_leave
          and s.status in ('ok', 'desatualizado', 'a_verificar', 'convidado')
          and not exists (select 1 from public.relative_links o join public.associates a on a.id = o.associate_id
                          where o.relative_id = l.relative_id and o.associate_id <> target and a.active)
          and not exists (select 1 from public.relatives r join public.associates a on a.id = r.associate_id
                          where r.id = l.relative_id and a.active);
      end if;
    end if;
  else
    target := old.associate_id;
    select kind into last_kind from public.associate_movements where associate_id = target
    order by movement_date desc, created_at desc, (kind = 'entrada') desc limit 1;
  end if;
  if last_kind is not null then
    update public.associates set active = (last_kind = 'entrada'), updated_at = now()
    where id = target and active is distinct from (last_kind = 'entrada');
  end if;
  return null;
end;
$$;


--
-- Name: associates_update(uuid, text, date, date, date, text, public.associate_registration, text, public.scout_branch, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_update(p_associate_id uuid, p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text, p_registration public.associate_registration, p_nickname text, p_branch public.scout_branch DEFAULT NULL::public.scout_branch, p_section_id uuid DEFAULT NULL::uuid, p_patrol_id uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before_state jsonb; clean_name text; clean_nickname text := nullif(trim(coalesce(p_nickname, '')), '');
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  clean_name := public.associates_check_details(p_name, p_birth_date, p_promise_date, p_joined_on, p_notes);
  if p_registration is null then raise exception 'Escolha o registro (provisório ou definitivo)'; end if;
  if char_length(clean_nickname) > 8 then raise exception 'Apelido: no máximo 8 caracteres'; end if;
  if p_branch is not null then
    perform public.associates_check_placement(a.group_id, p_branch, p_section_id, p_patrol_id);
    if a.branch = 'adulto' and p_branch <> 'adulto' and exists (
      select 1 from public.associate_functions f where f.associate_id = a.id and (f.ended_on is null or f.ended_on > current_date)) then
      raise exception 'Adulto com função ativa: encerre as funções antes de mudar o ramo';
    end if;
  end if;
  before_state := public.associate_snapshot(p_associate_id);
  update public.associates set name = clean_name, birth_date = p_birth_date, promise_date = p_promise_date,
    joined_on = p_joined_on, notes = nullif(trim(p_notes), ''), registration = p_registration, nickname = clean_nickname,
    branch = coalesce(p_branch, branch),
    section_id = case when p_branch is null then section_id else p_section_id end,
    patrol_id = case when p_branch is null then patrol_id else p_patrol_id end,
    updated_at = now()
  where id = p_associate_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.updated', 'associate', p_associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.associate_snapshot(p_associate_id)));
end;
$$;


--
-- Name: associates_update_function(uuid, public.associate_function_kind, uuid, text, date, date, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.associates_update_function(p_function_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_started_on date, p_ended_on date, p_elected boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare f public.associate_functions%rowtype; a public.associates%rowtype; before_state jsonb;
  clean_title text := nullif(regexp_replace(trim(coalesce(p_title, '')), '\s+', ' ', 'g'), '');
begin
  select * into f from public.associate_functions where id = p_function_id for update;
  if f.id is null or not public.can_write_associates(f.group_id) then raise exception 'Função não encontrada ou sem permissão'; end if;
  select * into a from public.associates where id = f.associate_id;
  if a.branch <> 'adulto' then raise exception 'Só adultos têm função'; end if;
  if p_kind is null then raise exception 'Escolha o tipo da função'; end if;
  perform public.associates_check_function_section(f.group_id, p_kind, p_section_id, f.section_id);
  if coalesce(p_elected, false) and p_kind <> 'dirigente' then raise exception 'Só a função de dirigente é eleita'; end if;
  if char_length(clean_title) > 80 then raise exception 'Cargo: no máximo 80 caracteres'; end if;
  if p_started_on > current_date then raise exception 'O início da função não pode ser futuro'; end if;
  if p_ended_on > current_date then raise exception 'O término da função não pode ser futuro'; end if;
  if p_ended_on < p_started_on then raise exception 'O término não pode ser antes do início (%)', to_char(p_started_on, 'DD/MM/YYYY'); end if;
  if (p_ended_on is null or p_ended_on > current_date) and public.associates_function_taken(a.id, p_kind, p_section_id, clean_title, f.id) then
    raise exception 'O associado já tem esta função ativa';
  end if;
  before_state := public.associate_function_snapshot(f.id);
  update public.associate_functions set kind = p_kind, section_id = p_section_id, title = clean_title, started_on = p_started_on,
    ended_on = p_ended_on, elected = coalesce(p_elected, false)
  where id = f.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (f.group_id, auth.uid(), 'associate.function_updated', 'associate', f.associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.associate_function_snapshot(f.id)));
end;
$$;


--
-- Name: attachment_path_entry(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.attachment_path_entry(p_name text, OUT group_id uuid, OUT entry_id uuid) RETURNS record
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select (m)[1]::uuid, (m)[2]::uuid
  from (select regexp_match(p_name,
    '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/[0-9a-f-]{36}\.(pdf|jpg|png|heic|heif)$') as m) x;
$_$;


--
-- Name: audit_actor_label(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_actor_label(p_group_id uuid, p_user_id uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when p_user_id is null then 'Sistema' else coalesce(
    (select a.name from public.memberships m join public.associates a on a.id = m.associate_id
      where m.group_id = p_group_id and m.user_id = p_user_id),
    (select u.email from auth.users u where u.id = p_user_id),
    'Usuário removido') end
  where public.can_read_audit(p_group_id, 'financeiro') or public.can_read_audit(p_group_id, 'inventario')
    or public.can_read_audit(p_group_id, 'associados') or public.can_read_audit(p_group_id, 'acoes');
$$;


--
-- Name: audit_actors(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_actors(p_group_id uuid, p_module text) RETURNS TABLE(actor_id uuid, actor_label text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select a.actor_id, public.audit_actor_label(p_group_id, a.actor_id)
  from (select distinct e.actor_id from public.audit_events e
        where public.can_read_audit(p_group_id, p_module) and e.group_id = p_group_id and public.audit_module(e.action) = p_module and e.actor_id is not null) a
  order by 2;
$$;


--
-- Name: audit_ledger_entry_created(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_ledger_entry_created() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (new.group_id, auth.uid(), 'ledger_entry.created', 'ledger_entry', new.id::text,
    jsonb_build_object('entry_date', new.entry_date, 'name', new.name, 'account_id', new.account_id,
      'payment_method_id', new.payment_method_id, 'total_cents', new.total_cents));
  return new;
end;
$$;


--
-- Name: audit_log(uuid, text, text, text, uuid, date, date, bigint, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_log(p_group_id uuid, p_module text, p_entity_type text DEFAULT NULL::text, p_entity_id text DEFAULT NULL::text, p_actor uuid DEFAULT NULL::uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_before bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50) RETURNS TABLE(id bigint, created_at timestamp with time zone, action text, entity_type text, entity_id text, actor_id uuid, actor_label text, entity_label text, entity_live boolean, item_label text, details jsonb)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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
$_$;


--
-- Name: audit_module(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.audit_module(p_action text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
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


--
-- Name: brl(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.brl(p_cents bigint) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select translate(to_char(p_cents / 100.0, 'FM999,999,990.00'), ',.', '.,');
$$;


--
-- Name: bulk_audit_entries(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bulk_audit_entries(p_group_id uuid, p_before jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare item record; after jsonb; changed integer := 0;
begin
  for item in select key::uuid as id, value as snapshot from jsonb_each(p_before) loop
    after := public.ledger_entry_snapshot(item.id);
    if after = item.snapshot then continue; end if;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.updated', 'ledger_entry', item.id::text,
      jsonb_build_object('before', item.snapshot, 'after', after, 'reason', 'em lote'));
    changed := changed + 1;
  end loop;
  return changed;
end;
$$;


--
-- Name: bulk_ids(uuid[], text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bulk_ids(p_ids uuid[], p_what text) RETURNS uuid[]
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare ids uuid[];
begin
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(p_ids) x where x is not null;
  if cardinality(ids) = 0 then raise exception 'Selecione ao menos um %', p_what; end if;
  if cardinality(ids) > 500 then raise exception 'Seleção grande demais: no máximo 500 de cada vez'; end if;
  return ids;
end;
$$;


--
-- Name: bulk_lock_entries(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bulk_lock_entries(p_group_id uuid, p_entry_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  IF NOT public.can_admin_finance(p_group_id) THEN
    RAISE EXCEPTION 'ações em lote são do administrador do Financeiro';
  END IF;
  PERFORM 1 FROM public.ledger_entries WHERE id = ANY(p_entry_ids) ORDER BY id FOR UPDATE;
  IF (
    SELECT count(*) FROM public.ledger_entries
    WHERE id = ANY(p_entry_ids) AND group_id = p_group_id
  ) <> cardinality(p_entry_ids) THEN
    RAISE EXCEPTION 'Lançamento não encontrado ou sem permissão';
  END IF;
END;
$$;


--
-- Name: bulk_snapshots(uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.bulk_snapshots(p_entry_ids uuid[]) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_object_agg(id::text, public.ledger_entry_snapshot(id)), '{}'::jsonb) from unnest(p_entry_ids) id;
$$;


--
-- Name: can_admin_finance(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_admin_finance(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.finance_role_of(p_group_id) >= 'admin';
$$;


--
-- Name: can_delete_attachment_object(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_delete_attachment_object(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(public.can_write_finance((public.attachment_path_entry(p_name)).group_id), false);
$$;


--
-- Name: can_edit_group(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_edit_group(requested_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.finance_role_of(requested_group_id) >= 'editor';
$$;


--
-- Name: can_edit_inventory(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_edit_inventory(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.inventory_role_of(p_group_id) >= 'contributor';
$$;


--
-- Name: can_manage_associates(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_manage_associates(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.associates_role_of(p_group_id) >= 'editor';
$$;


--
-- Name: can_manage_inventory(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_manage_inventory(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.inventory_role_of(p_group_id) >= 'editor';
$$;


--
-- Name: can_manage_tasks(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_manage_tasks(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.tasks_role_of(p_group_id) >= 'editor';
$$;


--
-- Name: can_read_associates(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_read_associates(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.associates_role_of(p_group_id) >= 'viewer';
$$;


--
-- Name: can_read_attachment_object(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_read_attachment_object(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(public.can_read_finance((public.attachment_path_entry(p_name)).group_id), false);
$$;


--
-- Name: can_read_audit(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_read_audit(p_group_id uuid, p_module text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_module
    when 'financeiro' then public.can_edit_group(p_group_id)
    when 'inventario' then public.can_manage_inventory(p_group_id)
    when 'associados' then public.can_manage_associates(p_group_id)
    when 'acoes' then public.can_manage_tasks(p_group_id)
    else public.is_any_module_admin(p_group_id)
  end;
$$;


--
-- Name: can_read_finance(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_read_finance(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.finance_role_of(p_group_id) >= 'viewer';
$$;


--
-- Name: can_read_inventory(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_read_inventory(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.inventory_role_of(p_group_id) >= 'viewer';
$$;


--
-- Name: can_read_tasks(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_read_tasks(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.tasks_role_of(p_group_id) >= 'viewer';
$$;


--
-- Name: can_write_associates(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_write_associates(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.associates_role_of(p_group_id) >= 'contributor';
$$;


--
-- Name: can_write_attachment_object(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_write_attachment_object(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.ledger_entries e
    where e.id = (public.attachment_path_entry(p_name)).entry_id
      and e.group_id = (public.attachment_path_entry(p_name)).group_id
      and public.can_write_finance(e.group_id));
$$;


--
-- Name: can_write_finance(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_write_finance(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.finance_role_of(p_group_id) >= 'contributor';
$$;


--
-- Name: can_write_tasks(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.can_write_tasks(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.tasks_role_of(p_group_id) >= 'contributor';
$$;


--
-- Name: categories_transfer_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.categories_transfer_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if new.transfer and not exists (
    select 1 from public.categories p where p.id = new.parent_id and p.parent_id is null and p.code is not null
  ) then
    raise exception 'A rubrica % (simples transferência) fica direto abaixo de 1 Receitas ou 2 Despesas', new.name;
  end if;
  return new;
end;
$$;


--
-- Name: category_code_key(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.category_code_key(p_code text) RETURNS integer[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case when p_code is null then null else string_to_array(p_code, '.')::int[] end;
$$;


--
-- Name: category_sells_items(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.category_sells_items(p_category_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with recursive up as (
    select id, parent_id, sells_items, 0 as depth from public.categories where id = p_category_id
    union all
    select c.id, c.parent_id, c.sells_items, up.depth + 1 from public.categories c join up on c.id = up.parent_id where up.depth < 10
  )
  select coalesce(bool_or(sells_items), false) from up;
$$;


--
-- Name: category_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.category_snapshot(p_category_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('code', c.code, 'name', c.name, 'ledger_code', c.ledger_code, 'active', c.active, 'parent_id', c.parent_id,
    'sells_items', c.sells_items, 'transfer', c.transfer, 'donation', c.donation)
  from public.categories c where c.id = p_category_id;
$$;


--
-- Name: category_subtree(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.category_subtree(p_category_id uuid) RETURNS TABLE(id uuid, depth integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with recursive tree as (
    select c.id, 0 as depth from public.categories c where c.id = p_category_id
    union all
    select c.id, tree.depth + 1 from public.categories c join tree on c.parent_id = tree.id
  )
  select id, depth from tree;
$$;


--
-- Name: check_category_kind_fits(uuid[], public.category_kind); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_category_kind_fits(p_ids uuid[], p_kind public.category_kind) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_kind = 'receita' and exists (select 1 from public.entry_splits where category_id = any(p_ids) and amount_cents < 0) then
    raise exception 'Há rateios de despesa (saída) nesta rubrica ou nas de baixo: ela não pode ir para Receitas';
  end if;
  if p_kind = 'despesa' and exists (select 1 from public.entry_splits where category_id = any(p_ids) and amount_cents > 0) then
    raise exception 'Há rateios de receita (entrada) nesta rubrica ou nas de baixo: ela não pode ir para Despesas';
  end if;
end;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    code text,
    kind public.category_kind,
    parent_id uuid,
    ledger_code public.ledger_code,
    "position" integer DEFAULT 0 NOT NULL,
    sells_items boolean DEFAULT false NOT NULL,
    transfer boolean DEFAULT false NOT NULL,
    donation boolean DEFAULT false NOT NULL,
    CONSTRAINT categories_code_check CHECK ((code ~ '^[12](\.[0-9]{1,3}){0,4}$'::text)),
    CONSTRAINT categories_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 100)))
);


--
-- Name: check_category_parent(uuid, uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.check_category_parent(p_group_id uuid, p_parent_id uuid, p_height integer) RETURNS public.categories
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare parent public.categories;
begin
  select * into parent from public.categories where id = p_parent_id and group_id = p_group_id;
  if parent.id is null then raise exception 'Rubrica pai não encontrada'; end if;
  if parent.code is null then raise exception 'A rubrica pai precisa estar na árvore (ter código)'; end if;
  if array_length(public.category_code_key(parent.code), 1) + 1 + p_height > 5 then
    raise exception 'A árvore de rubricas tem no máximo 5 níveis (ex.: 2.1.1.1.1)';
  end if;
  return parent;
end;
$$;


--
-- Name: client_submission_allowed(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.client_submission_allowed(p_group_id uuid, p_kind text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_kind
    when 'lancamento' then public.can_write_finance(p_group_id)
    when 'retirada' then public.can_edit_inventory(p_group_id)
    when 'material' then public.can_edit_inventory(p_group_id)
    when 'associado' then public.can_write_associates(p_group_id)
    else false end;
$$;


--
-- Name: client_submission_record(uuid, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.client_submission_record(p_group_id uuid, p_client_key uuid, p_kind text, p_result_id text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.client_submission_allowed(p_group_id, p_kind) then
    raise exception 'Sem permissão para registrar.' using errcode = '42501';
  end if;
  insert into public.client_submissions (group_id, client_key, kind, result_id)
  values (p_group_id, p_client_key, p_kind, p_result_id)
  on conflict (group_id, client_key) do nothing;
end;
$$;


--
-- Name: client_submission_result(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.client_submission_result(p_group_id uuid, p_client_key uuid, p_kind text) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select s.result_id from public.client_submissions s
  where s.group_id = p_group_id and s.client_key = p_client_key and s.kind = p_kind
    and public.client_submission_allowed(p_group_id, p_kind);
$$;


--
-- Name: cnpj_valid(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cnpj_valid(p text) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $_$
declare d int[]; w int[] := array[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; s int; r int; i int;
begin
  if p is null or p !~ '^[0-9]{14}$' or p ~ '^(.)\1{13}$' then return false; end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 14) g);
  s := 0;
  for i in 1..12 loop s := s + d[i] * w[i + 1]; end loop;
  r := s % 11;
  if (case when r < 2 then 0 else 11 - r end) <> d[13] then return false; end if;
  s := 0;
  for i in 1..13 loop s := s + d[i] * w[i]; end loop;
  r := s % 11;
  return (case when r < 2 then 0 else 11 - r end) = d[14];
end;
$_$;


--
-- Name: confirm_fee_suggestions(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.confirm_fee_suggestions(p_items jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  item jsonb;
  idx bigint;
  existing_splits uuid[];
  item_status public.fee_status;
  done int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Nenhuma sugestão'; end if;
  if jsonb_array_length(p_items) > 5000 then raise exception 'Sugestões demais de uma vez'; end if;
  for item, idx in select value, ordinality from jsonb_array_elements(p_items) with ordinality
  loop
    if coalesce(item->>'status', 'pago') not in ('pago', 'atencao') then raise exception 'Sugestão %: status inválido', idx; end if;
    item_status := coalesce(item->>'status', 'pago')::public.fee_status;
    select coalesce(array_agg(rs.split_id), '{}') into existing_splits
    from public.fee_records r join public.fee_record_splits rs on rs.fee_record_id = r.id
    where r.associate_id = (item->>'associateId')::uuid and r.year = (item->>'year')::int and r.month = (item->>'month')::int;
    begin
      perform public.set_fee_record((item->>'associateId')::uuid, (item->>'year')::int, (item->>'month')::int, item_status,
        left(item->>'note', 200), existing_splits || (item->>'splitId')::uuid);
    exception when others then
      raise exception 'Sugestão %: %', idx, sqlerrm;
    end;
    done := done + 1;
  end loop;
  return done;
end;
$$;


--
-- Name: control_item_applies(uuid, public.control_audience); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_applies(p_item_id uuid, p_audience public.control_audience) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.control_item_audiences where item_id = p_item_id and audience = p_audience);
$$;


--
-- Name: control_item_check(uuid, uuid, text, public.control_item_kind, public.directorate, jsonb, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_check(p_group_id uuid, p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); x jsonb; seen text[] := '{}';
begin
  if char_length(clean_name) not between 2 and 80 then raise exception 'Informe um nome com 2 a 80 caracteres'; end if;
  if p_kind is null then raise exception 'Escolha o tipo do item'; end if;
  if p_directorate is null then raise exception 'Escolha a diretoria'; end if;
  if p_audiences is null or jsonb_typeof(p_audiences) <> 'array' or jsonb_array_length(p_audiences) = 0 then raise exception 'Escolha a quem o item se aplica'; end if;
  for x in select value from jsonb_array_elements(p_audiences) loop
    if jsonb_typeof(x) <> 'object' or not pg_input_is_valid(coalesce(x->>'audience', ''), 'public.control_audience') then
      raise exception 'Público inválido';
    end if;
    if (x->>'audience') = any(seen) then raise exception 'Público repetido: %', x->>'audience'; end if;
    seen := seen || (x->>'audience');
    if nullif(x->>'initial_status', '') is not null and not pg_input_is_valid(x->>'initial_status', 'public.control_status') then
      raise exception 'Valor inicial inválido';
    end if;
  end loop;
  if p_validity_months is not null and p_validity_months not between 1 and 120 then raise exception 'Validade: de 1 a 120 meses'; end if;
  if exists (select 1 from public.control_items where group_id = p_group_id and lower(name) = lower(clean_name) and id is distinct from p_item_id) then
    raise exception 'Já existe o item %', clean_name;
  end if;
  return clean_name;
end;
$$;


--
-- Name: control_item_create(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, public.control_value_kind, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_create(p_group_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_value_kind public.control_value_kind DEFAULT 'situacao'::public.control_value_kind, p_allow_no boolean DEFAULT false) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  new_id uuid;
  clean_name text;
BEGIN
  IF NOT public.can_manage_associates(p_group_id) THEN
    RAISE EXCEPTION 'Sem permissão para alterar itens de controle neste grupo';
  END IF;
  clean_name := public.control_item_check(p_group_id, NULL, p_name, p_kind, p_directorate, p_audiences, p_validity_months);
  INSERT INTO public.control_items(group_id, name, kind, value_kind, allow_no, directorate, validity_months, remove_on_leave, position)
  VALUES (
    p_group_id, clean_name, p_kind, COALESCE(p_value_kind, 'situacao'), COALESCE(p_allow_no, false), p_directorate,
    p_validity_months, COALESCE(p_remove_on_leave, false),
    (SELECT COALESCE(max(position), 0) + 1 FROM public.control_items WHERE group_id = p_group_id AND directorate = p_directorate)
  )
  RETURNING id INTO new_id;
  PERFORM public.control_item_save_audiences(new_id, p_group_id, p_audiences);
  INSERT INTO public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  VALUES (p_group_id, auth.uid(), 'control_item.created', 'control_item', new_id::text, public.control_item_snapshot(new_id));
  RETURN new_id;
END;
$$;


--
-- Name: control_item_initial_no_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_initial_no_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  IF NEW.initial_status = 'nao' AND NOT EXISTS (
    SELECT 1 FROM public.control_items WHERE id = NEW.item_id AND allow_no
  ) THEN
    RAISE EXCEPTION 'O item não permite o valor inicial Não';
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: control_item_place(uuid, integer, public.directorate); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_place(p_item_id uuid, p_position integer, p_directorate public.directorate DEFAULT NULL::public.directorate) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare item public.control_items%rowtype; target_dir public.directorate; total int; target int; old_position int;
begin
  select * into item from public.control_items where id = p_item_id for update;
  if item.id is null or not public.can_manage_associates(item.group_id) then raise exception 'Item não encontrado ou sem permissão'; end if;
  if p_position is null then raise exception 'Informe a posição'; end if;
  target_dir := coalesce(p_directorate, item.directorate);
  perform public.control_items_renumber(item.group_id, item.directorate);
  select position into old_position from public.control_items where id = item.id;
  if target_dir = item.directorate then
    select count(*) into total from public.control_items where group_id = item.group_id and directorate = item.directorate;
    target := least(greatest(p_position, 1), total);
    if target = old_position then return; end if;
    if target < old_position then
      update public.control_items set position = position + 1
      where group_id = item.group_id and directorate = item.directorate and position >= target and position < old_position;
    else
      update public.control_items set position = position - 1
      where group_id = item.group_id and directorate = item.directorate and position > old_position and position <= target;
    end if;
    update public.control_items set position = target, updated_at = now() where id = item.id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (item.group_id, auth.uid(), 'control_item.placed', 'control_item', item.id::text,
      jsonb_build_object('from', old_position, 'to', target));
    return;
  end if;
  -- outra diretoria: sai da antiga (que se renumera) e abre espaço na nova
  perform public.control_items_renumber(item.group_id, target_dir);
  select count(*) into total from public.control_items where group_id = item.group_id and directorate = target_dir;
  target := least(greatest(p_position, 1), total + 1);
  update public.control_items set position = position + 1
  where group_id = item.group_id and directorate = target_dir and position >= target;
  update public.control_items set directorate = target_dir, position = target, updated_at = now() where id = item.id;
  perform public.control_items_renumber(item.group_id, item.directorate);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (item.group_id, auth.uid(), 'control_item.placed', 'control_item', item.id::text,
    jsonb_build_object('from', old_position, 'to', target,
      'from_directorate', item.directorate, 'to_directorate', target_dir));
end;
$$;


--
-- Name: control_item_save_audiences(uuid, uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_save_audiences(p_item_id uuid, p_group_id uuid, p_audiences jsonb) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  delete from public.control_item_audiences where item_id = p_item_id;
  insert into public.control_item_audiences(item_id, group_id, audience, initial_status)
  select p_item_id, p_group_id, (x->>'audience')::public.control_audience, nullif(x->>'initial_status', '')::public.control_status
  from jsonb_array_elements(p_audiences) x;
$$;


--
-- Name: control_item_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_snapshot(p_item_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT jsonb_build_object(
    'name', i.name,
    'value_kind', i.value_kind,
    'allow_no', i.allow_no,
    'kind', i.kind,
    'directorate', i.directorate,
    'audiences', (
      SELECT COALESCE(
        jsonb_agg(jsonb_build_object('audience', a.audience, 'initial_status', a.initial_status) ORDER BY a.audience),
        '[]'::jsonb
      )
      FROM public.control_item_audiences a
      WHERE a.item_id = i.id
    ),
    'validity_months', i.validity_months,
    'remove_on_leave', i.remove_on_leave,
    'active', i.active,
    'position', i.position
  )
  FROM public.control_items i
  WHERE i.id = p_item_id;
$$;


--
-- Name: control_item_update(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, boolean, public.control_value_kind, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_item_update(p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_active boolean, p_value_kind public.control_value_kind DEFAULT NULL::public.control_value_kind, p_allow_no boolean DEFAULT NULL::boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  item public.control_items%rowtype;
  before_state jsonb;
  clean_name text;
  old_audiences public.control_audience[];
  new_audiences public.control_audience[];
  aud public.control_audience;
  dropped int := 0;
  created int := 0;
BEGIN
  SELECT * INTO item FROM public.control_items WHERE id = p_item_id FOR UPDATE;
  IF item.id IS NULL OR NOT public.can_manage_associates(item.group_id) THEN
    RAISE EXCEPTION 'Item não encontrado ou sem permissão';
  END IF;
  clean_name := public.control_item_check(
    item.group_id, item.id, p_name, p_kind, p_directorate, p_audiences, p_validity_months
  );
  before_state := public.control_item_snapshot(item.id);
  old_audiences := array(SELECT audience FROM public.control_item_audiences WHERE item_id = item.id);
  UPDATE public.control_items
  SET name = clean_name,
      kind = p_kind,
      value_kind = COALESCE(p_value_kind, value_kind),
      allow_no = true,
      directorate = p_directorate,
      validity_months = p_validity_months,
      remove_on_leave = COALESCE(p_remove_on_leave, remove_on_leave),
      active = COALESCE(p_active, active),
      position = CASE
        WHEN p_directorate = item.directorate THEN position
        ELSE (
          SELECT COALESCE(max(position), 0) + 1
          FROM public.control_items
          WHERE group_id = item.group_id AND directorate = p_directorate
        )
      END,
      updated_at = now()
  WHERE id = item.id;
  PERFORM public.control_item_save_audiences(item.id, item.group_id, p_audiences);
  new_audiences := array(SELECT audience FROM public.control_item_audiences WHERE item_id = item.id);
  FOREACH aud IN ARRAY old_audiences LOOP
    IF NOT aud = ANY(new_audiences) THEN
      dropped := dropped + public.control_statuses_drop_audience(item.id, aud);
    END IF;
  END LOOP;
  FOREACH aud IN ARRAY new_audiences LOOP
    IF NOT aud = ANY(old_audiences) THEN
      created := created + public.control_statuses_init_audience(item.id, aud);
    END IF;
  END LOOP;
  IF p_directorate <> item.directorate THEN
    PERFORM public.control_items_renumber(item.group_id, item.directorate);
  END IF;
  INSERT INTO public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  VALUES (
    item.group_id, auth.uid(), 'control_item.updated', 'control_item', item.id::text,
    jsonb_build_object('before', before_state, 'after', public.control_item_snapshot(item.id))
      || CASE WHEN dropped + created > 0
        THEN jsonb_build_object('statuses_dropped', dropped, 'statuses_created', created)
        ELSE '{}'::jsonb END
  );
END;
$$;


--
-- Name: control_items_allow_no_standard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_items_allow_no_standard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  NEW.allow_no := true;
  RETURN NEW;
END;
$$;


--
-- Name: control_items_renumber(uuid, public.directorate); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_items_renumber(p_group_id uuid, p_directorate public.directorate) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.control_items i set position = o.rn
  from (select id, row_number() over (order by position, name) as rn from public.control_items
        where group_id = p_group_id and directorate = p_directorate) o
  where i.id = o.id and i.position <> o.rn;
$$;


--
-- Name: control_items_seed(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_items_seed(p_group_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  created int;
BEGIN
  WITH seed(directorate, ord, name, kind, audiences, validity_months, remove_on_leave) AS (
    VALUES
      ('metodos_educativos'::public.directorate, 1, 'Ficha de associação', 'documento'::public.control_item_kind, '{jovem,adulto}'::public.control_audience[], NULL::int, false),
      ('metodos_educativos', 2, 'Certificado de eleição/nomeação', 'documento', '{adulto}', NULL, false),
      ('metodos_educativos', 3, 'ATV', 'documento', '{adulto}', NULL, false),
      ('metodos_educativos', 4, 'PPF', 'documento', '{adulto}', 12, false),
      ('metodos_educativos', 5, 'Seções no Paxtu', 'sistema', '{adulto}', NULL, false),
      ('metodos_educativos', 6, 'Equipes no Paxtu', 'sistema', '{jovem}', NULL, false),
      ('metodos_educativos', 7, 'Ficha de aptidão', 'documento', '{adulto,responsavel}', NULL, false),
      ('metodos_educativos', 8, 'Google Drive', 'sistema', '{adulto}', NULL, true),
      ('metodos_educativos', 9, 'Calendário', 'sistema', '{adulto}', NULL, true),
      ('metodos_educativos', 10, 'Curso de brigadista', 'documento', '{adulto}', 24, false),
      ('metodos_educativos', 11, 'Promessa de adulto', 'etapa', '{adulto}', NULL, false),
      ('metodos_educativos', 12, 'Início do estágio', 'etapa', '{adulto}', NULL, false),
      ('metodos_educativos', 13, 'Integração', 'etapa', '{jovem,adulto}', NULL, false),
      ('metodos_educativos', 14, 'Palestra Vamos Falar de Escotismo', 'etapa', '{jovem,adulto}', NULL, false),
      ('administrativa', 1, 'Dados individuais no Paxtu', 'sistema', '{jovem,adulto,responsavel}', NULL, false),
      ('administrativa', 2, 'Ficha médica impressa', 'documento', '{jovem,adulto}', 12, false),
      ('administrativa', 3, 'Autorização de viagem (cartório)', 'documento', '{jovem}', NULL, false),
      ('administrativa', 4, 'Termo de consentimento', 'documento', '{jovem}', NULL, false),
      ('administrativa', 5, 'Login no Paxtu', 'sistema', '{adulto}', NULL, true),
      ('administrativa', 6, 'Ano-base do registro', 'documento', '{jovem,adulto}', NULL, false),
      ('administrativa', 7, 'Validade do registro', 'documento', '{jovem,adulto}', NULL, false),
      ('comunicacao', 1, 'Contatos no e-mail do GEAS', 'canal', '{jovem,adulto,responsavel}', NULL, true),
      ('comunicacao', 2, 'Lista de e-mails Adultos GEAS', 'canal', '{adulto}', NULL, true),
      ('comunicacao', 3, 'Instagram do GEAS', 'canal', '{jovem,adulto,responsavel}', NULL, true),
      ('comunicacao', 4, 'Twitter do GEAS', 'canal', '{jovem,adulto,responsavel}', NULL, true),
      ('comunicacao', 5, 'WhatsApp GEAS Brothers', 'canal', '{adulto}', NULL, true),
      ('comunicacao', 6, 'WhatsApp Só Avisos', 'canal', '{adulto,responsavel}', NULL, true),
      ('comunicacao', 7, 'Site', 'canal', '{adulto}', NULL, true)
  ),
  value_kinds(name, value_kind, allow_no, initial_status) AS (
    VALUES
      ('Ano-base do registro', 'ano'::public.control_value_kind, false, NULL::public.control_status),
      ('Validade do registro', 'data', false, NULL),
      ('Curso de brigadista', 'data_registro', true, 'nao'::public.control_status),
      ('Início do estágio', 'data_etapa', false, 'pendente'::public.control_status)
  ),
  missing AS (
    SELECT s.*,
      COALESCE(v.value_kind, 'situacao') AS value_kind,
      COALESCE(v.allow_no, false) AS allow_no,
      v.initial_status
    FROM seed s
    LEFT JOIN value_kinds v ON v.name = s.name
    WHERE NOT EXISTS (
      SELECT 1 FROM public.control_items i
      WHERE i.group_id = p_group_id AND lower(i.name) = lower(s.name)
    )
  ),
  ins AS (
    INSERT INTO public.control_items(
      group_id, name, kind, value_kind, allow_no, directorate, validity_months, remove_on_leave, position
    )
    SELECT p_group_id, m.name, m.kind, m.value_kind, m.allow_no, m.directorate, m.validity_months, m.remove_on_leave,
      COALESCE((
        SELECT max(position) FROM public.control_items i
        WHERE i.group_id = p_group_id AND i.directorate = m.directorate
      ), 0) + row_number() OVER (PARTITION BY m.directorate ORDER BY m.ord)
    FROM missing m
    RETURNING id, name, value_kind
  ),
  aud AS (
    INSERT INTO public.control_item_audiences(item_id, group_id, audience, initial_status)
    SELECT ins.id, p_group_id, audience,
      COALESCE(v.initial_status, CASE WHEN ins.value_kind IN ('situacao', 'data_etapa') THEN 'pendente'::public.control_status END)
    FROM ins
    JOIN seed s ON s.name = ins.name
    LEFT JOIN value_kinds v ON v.name = ins.name
    CROSS JOIN unnest(s.audiences) audience
    RETURNING 1
  )
  SELECT count(*) INTO created FROM ins;
  RETURN created;
END;
$$;


--
-- Name: control_status_check(uuid, uuid, public.control_audience, text, public.control_status, date, date, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_check(p_group_id uuid, p_item_id uuid, p_audience public.control_audience, p_who text, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer, OUT o_status public.control_status, OUT o_valid_until date) RETURNS record
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  item public.control_items%rowtype;
BEGIN
  SELECT * INTO item FROM public.control_items WHERE id = p_item_id AND group_id = p_group_id;
  IF item.id IS NULL THEN RAISE EXCEPTION 'Item de controle não encontrado'; END IF;
  IF NOT item.active THEN RAISE EXCEPTION 'O item % está desativado', item.name; END IF;
  IF p_audience IS NULL OR NOT public.control_item_applies(item.id, p_audience) THEN
    RAISE EXCEPTION 'O item % não se aplica a este %', item.name, p_who;
  END IF;
  IF p_status = 'nao' AND NOT item.allow_no THEN
    RAISE EXCEPTION 'O item % não permite o valor Não', item.name;
  END IF;
  IF p_value_year IS NOT NULL AND item.value_kind <> 'ano' THEN
    RAISE EXCEPTION 'O item % não guarda ano', item.name;
  END IF;
  IF p_value_year NOT BETWEEN 1900 AND 2100 THEN RAISE EXCEPTION 'Ano: de 1900 a 2100'; END IF;

  o_status := COALESCE(
    p_status,
    CASE
      WHEN item.value_kind = 'ano' AND p_value_year IS NOT NULL THEN 'ok'::public.control_status
      WHEN item.value_kind = 'data' AND p_valid_until IS NOT NULL THEN 'ok'::public.control_status
      WHEN item.value_kind = 'data_registro' AND p_status_date IS NOT NULL THEN 'ok'::public.control_status
      WHEN item.value_kind = 'data_etapa' AND p_status_date IS NOT NULL THEN 'pendente'::public.control_status
    END
  );
  IF o_status IS NULL THEN
    RAISE EXCEPTION '%', CASE item.value_kind
      WHEN 'ano' THEN 'Informe o ano ou escolha a situação'
      WHEN 'data' THEN 'Informe a data ou escolha a situação'
      WHEN 'data_registro' THEN 'Informe a data ou escolha a situação'
      WHEN 'data_etapa' THEN 'Informe a data de início ou escolha a situação'
      ELSE 'Escolha a situação'
    END;
  END IF;
  IF p_status_date > CURRENT_DATE THEN RAISE EXCEPTION 'A data da situação não pode ser futura'; END IF;
  IF item.value_kind = 'data_registro' AND o_status = 'ok' AND p_status_date IS NULL THEN
    RAISE EXCEPTION 'Informe a data do registro';
  END IF;
  IF item.value_kind = 'data' AND o_status = 'ok' AND p_valid_until IS NULL THEN
    RAISE EXCEPTION 'Informe a data';
  END IF;
  IF item.value_kind = 'data_etapa' AND o_status = 'ok' AND p_status_date IS NULL THEN
    RAISE EXCEPTION 'Informe a data de início do estágio';
  END IF;
  IF char_length(p_note) > 200 THEN RAISE EXCEPTION 'Observação: no máximo 200 caracteres'; END IF;

  o_valid_until := p_valid_until;
  IF o_status = 'ok' AND o_valid_until IS NULL AND item.validity_months IS NOT NULL THEN
    o_valid_until := (COALESCE(p_status_date, CURRENT_DATE) + make_interval(months => item.validity_months))::date;
  END IF;
  IF item.value_kind NOT IN ('data', 'data_registro') AND o_valid_until < p_status_date THEN
    RAISE EXCEPTION 'A validade não pode ser antes da data';
  END IF;
END;
$$;


--
-- Name: control_status_clear(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_clear(p_associate_id uuid, p_item_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; before_state jsonb;
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.can_write_associates(associate_group) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  before_state := public.control_status_snapshot(p_associate_id, p_item_id);
  if before_state is null then return; end if;
  delete from public.control_statuses where associate_id = p_associate_id and item_id = p_item_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), 'control_status.cleared', 'associate', p_associate_id::text, jsonb_build_object('before', before_state));
end;
$$;


--
-- Name: control_status_clear_relative(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_clear_relative(p_relative_id uuid, p_item_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare relative_group uuid; before_state jsonb;
begin
  select group_id into relative_group from public.relatives where id = p_relative_id;
  if relative_group is null or not public.can_write_associates(relative_group) then raise exception 'Responsável não encontrado ou sem permissão'; end if;
  before_state := public.control_status_snapshot_relative(p_relative_id, p_item_id);
  if before_state is null then return; end if;
  delete from public.control_statuses where relative_id = p_relative_id and item_id = p_item_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (relative_group, auth.uid(), 'control_status.cleared', 'relative', p_relative_id::text, jsonb_build_object('before', before_state));
end;
$$;


--
-- Name: control_status_set(uuid, uuid, public.control_status, date, date, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_set(p_associate_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before_state jsonb; checked record; clean_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.can_manage_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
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


--
-- Name: control_status_set_relative(uuid, uuid, public.control_status, date, date, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_set_relative(p_relative_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.relatives%rowtype; before_state jsonb; checked record; clean_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into r from public.relatives where id = p_relative_id;
  if r.id is null or not public.can_write_associates(r.group_id) then raise exception 'Responsável não encontrado ou sem permissão'; end if;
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


--
-- Name: control_status_snapshot(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_snapshot(p_associate_id uuid, p_item_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('item_id', s.item_id, 'status', s.status, 'status_date', s.status_date, 'valid_until', s.valid_until, 'value_year', s.value_year, 'note', s.note)
  from public.control_statuses s where s.associate_id = p_associate_id and s.item_id = p_item_id;
$$;


--
-- Name: control_status_snapshot_relative(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_snapshot_relative(p_relative_id uuid, p_item_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('item_id', s.item_id, 'status', s.status, 'status_date', s.status_date, 'valid_until', s.valid_until, 'value_year', s.value_year, 'note', s.note)
  from public.control_statuses s where s.relative_id = p_relative_id and s.item_id = p_item_id;
$$;


--
-- Name: control_status_standardize(uuid, jsonb, public.control_status, date, date, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_status_standardize(p_item_id uuid, p_people jsonb, p_status public.control_status, p_status_date date, p_valid_until date, p_value_year integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
DECLARE
  item public.control_items%rowtype;
  person jsonb;
  person_id uuid;
  is_relative boolean;
  changed integer := 0;
BEGIN
  IF p_people IS NULL OR jsonb_typeof(p_people) <> 'array' OR jsonb_array_length(p_people) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'A lista de pessoas é inválida.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_people) x(value)
    WHERE jsonb_typeof(value) <> 'object'
      OR COALESCE(jsonb_typeof(value->'id'), '') <> 'string'
      OR COALESCE(value->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR COALESCE(jsonb_typeof(value->'relative'), '') <> 'boolean'
  ) THEN RAISE EXCEPTION 'A lista de pessoas é inválida.'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_people) x(value)
    GROUP BY value->>'id', value->>'relative' HAVING count(*) > 1
  ) THEN RAISE EXCEPTION 'Pessoa repetida na lista.'; END IF;

  SELECT * INTO item FROM public.control_items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND OR NOT item.active THEN RAISE EXCEPTION 'Item de controle não encontrado ou inativo.'; END IF;
  IF NOT public.can_manage_associates(item.group_id) THEN
    RAISE EXCEPTION 'Sem permissão para padronizar o controle.';
  END IF;
  IF p_status = 'nao' AND NOT item.allow_no THEN
    RAISE EXCEPTION 'O item não permite o valor Não.';
  END IF;
  IF p_value_year IS NOT NULL AND item.value_kind <> 'ano' THEN
    RAISE EXCEPTION 'O item não guarda ano.';
  END IF;

  CASE item.value_kind
    WHEN 'situacao' THEN
      IF p_status IS NULL OR p_valid_until IS NOT NULL OR p_value_year IS NOT NULL THEN
        RAISE EXCEPTION 'Informe uma situação compatível com a coluna.';
      END IF;
    WHEN 'ano' THEN
      IF p_valid_until IS NOT NULL OR
        (p_status = 'nao' AND p_value_year IS NOT NULL) OR
        (p_status IS NULL OR p_status = 'ok') AND (p_value_year IS NULL OR p_value_year NOT BETWEEN 1900 AND 2100) OR
        p_status NOT IN ('nao', 'ok') AND p_value_year IS NOT NULL THEN
        RAISE EXCEPTION 'Informe um ano compatível com a coluna.';
      END IF;
    WHEN 'data' THEN
      IF p_value_year IS NOT NULL OR
        (p_status = 'nao' AND p_valid_until IS NOT NULL) OR
        (p_status IS NULL OR p_status = 'ok') AND p_valid_until IS NULL OR
        p_status NOT IN ('nao', 'ok') AND p_valid_until IS NOT NULL THEN
        RAISE EXCEPTION 'Informe uma data compatível com a coluna.';
      END IF;
    WHEN 'data_registro' THEN
      IF p_value_year IS NOT NULL OR p_valid_until IS NOT NULL OR
        (p_status = 'nao' AND p_status_date IS NOT NULL) OR
        (p_status IS NULL OR p_status = 'ok') AND p_status_date IS NULL OR
        p_status NOT IN ('nao', 'ok') AND p_status_date IS NOT NULL THEN
        RAISE EXCEPTION 'Informe uma data ou situação compatível com a coluna.';
      END IF;
    WHEN 'data_etapa' THEN
      IF p_value_year IS NOT NULL OR p_valid_until IS NOT NULL OR
        p_status IN ('pendente', 'ok') AND p_status_date IS NULL OR
        p_status NOT IN ('pendente', 'ok') AND p_status_date IS NOT NULL OR
        p_status IS NULL AND p_status_date IS NULL THEN
        RAISE EXCEPTION 'Informe a data de início ou uma situação compatível com a coluna.';
      END IF;
  END CASE;

  FOR person IN SELECT value FROM jsonb_array_elements(p_people) LOOP
    person_id := (person->>'id')::uuid;
    is_relative := (person->>'relative')::boolean;
    IF is_relative THEN
      PERFORM public.control_status_set_relative(person_id, p_item_id, p_status, p_status_date, p_valid_until, NULL, p_value_year);
    ELSE
      PERFORM public.control_status_set(person_id, p_item_id, p_status, p_status_date, p_valid_until, NULL, p_value_year);
    END IF;
    changed := changed + 1;
  END LOOP;
  RETURN changed;
END;
$_$;


--
-- Name: control_statuses_drop_audience(uuid, public.control_audience); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_statuses_drop_audience(p_item_id uuid, p_audience public.control_audience) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare dropped int;
begin
  if p_audience = 'responsavel' then
    delete from public.control_statuses s
    where s.item_id = p_item_id and s.status <> 'a_remover' and (
      s.relative_id is not null or exists (
        select 1 from public.associates a where a.id = s.associate_id and a.branch = 'pioneiro'
          and not public.control_item_applies(p_item_id, 'jovem')
      )
    );
  else
    delete from public.control_statuses s
    using public.associates a
    where s.item_id = p_item_id and s.status <> 'a_remover' and a.id = s.associate_id
      and (a.branch = 'adulto') = (p_audience = 'adulto')
      and not (a.branch = 'pioneiro' and public.control_item_applies(p_item_id, 'responsavel'));
  end if;
  get diagnostics dropped = row_count;
  return dropped;
end;
$$;


--
-- Name: control_statuses_init(uuid, uuid, uuid, public.control_audience); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_statuses_init(p_group_id uuid, p_associate_id uuid, p_relative_id uuid, p_audience public.control_audience) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  created int;
BEGIN
  INSERT INTO public.control_statuses(
    group_id, associate_id, relative_id, item_id, status, status_date, valid_until, updated_by, updated_at
  )
  SELECT p_group_id, p_associate_id, p_relative_id, i.id, a.initial_status,
    CASE WHEN a.initial_status = 'nao' OR i.value_kind = 'data_etapa' THEN NULL ELSE current_date END,
    CASE WHEN a.initial_status = 'ok' AND i.validity_months IS NOT NULL
      THEN (current_date + make_interval(months => i.validity_months))::date END,
    auth.uid(), now()
  FROM public.control_items i
  JOIN public.control_item_audiences a ON a.item_id = i.id AND a.audience = p_audience
  WHERE i.group_id = p_group_id AND i.active AND a.initial_status IS NOT NULL
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS created = ROW_COUNT;
  RETURN created;
END;
$$;


--
-- Name: control_statuses_init_audience(uuid, public.control_audience); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.control_statuses_init_audience(p_item_id uuid, p_audience public.control_audience) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  i public.control_items%rowtype;
  initial public.control_status;
  created int;
BEGIN
  SELECT * INTO i FROM public.control_items WHERE id = p_item_id;
  SELECT initial_status INTO initial FROM public.control_item_audiences WHERE item_id = p_item_id AND audience = p_audience;
  IF i.id IS NULL OR NOT i.active OR initial IS NULL THEN RETURN 0; END IF;
  IF p_audience = 'responsavel' THEN
    INSERT INTO public.control_statuses(group_id, associate_id, relative_id, item_id, status, status_date, valid_until, updated_by, updated_at)
    SELECT i.group_id, NULL, r.id, i.id, initial,
      CASE WHEN initial = 'nao' OR i.value_kind = 'data_etapa' THEN NULL ELSE current_date END,
      CASE WHEN initial = 'ok' AND i.validity_months IS NOT NULL
        THEN (current_date + make_interval(months => i.validity_months))::date END,
      auth.uid(), now()
    FROM public.relatives r
    WHERE r.group_id = i.group_id
      AND NOT EXISTS (SELECT 1 FROM public.associates a WHERE a.id = r.associate_id AND a.active)
      AND EXISTS (
        SELECT 1 FROM public.relative_links l JOIN public.associates y ON y.id = l.associate_id
        WHERE l.relative_id = r.id AND y.active
      )
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.control_statuses(group_id, associate_id, relative_id, item_id, status, status_date, valid_until, updated_by, updated_at)
    SELECT i.group_id, a.id, NULL, i.id, initial,
      CASE WHEN initial = 'nao' OR i.value_kind = 'data_etapa' THEN NULL ELSE current_date END,
      CASE WHEN initial = 'ok' AND i.validity_months IS NOT NULL
        THEN (current_date + make_interval(months => i.validity_months))::date END,
      auth.uid(), now()
    FROM public.associates a
    WHERE a.group_id = i.group_id AND a.active AND (a.branch = 'adulto') = (p_audience = 'adulto')
    ON CONFLICT DO NOTHING;
  END IF;
  GET DIAGNOSTICS created = ROW_COUNT;
  RETURN created;
END;
$$;


--
-- Name: cpf_valid(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cpf_valid(p text) RETURNS boolean
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $_$
declare d int[]; s int; r int; i int;
begin
  if p is null or p !~ '^[0-9]{11}$' or p ~ '^(.)\1{10}$' then return false; end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 11) g);
  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  return r = d[11];
end;
$_$;


--
-- Name: create_account(uuid, text, public.account_kind, text, text, text, bigint, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_account(p_group_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar contas neste grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Informe o nome da conta'; end if;
  if exists (select 1 from public.accounts where group_id = p_group_id and lower(name) = lower(trim(p_name))) then
    raise exception 'Já existe uma conta com esse nome';
  end if;
  insert into public.accounts(group_id, name, kind, bank, branch, number, opening_balance_cents, opening_date, ledger_code)
  values (p_group_id, trim(p_name), coalesce(p_kind, 'corrente'), nullif(trim(p_bank), ''), nullif(trim(p_branch), ''),
    nullif(trim(p_number), ''), coalesce(p_opening_balance_cents, 0), p_opening_date, nullif(trim(p_ledger_code), ''))
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'account.created', 'account', new_id::text, public.account_snapshot(new_id));
  return new_id;
end;
$$;


--
-- Name: create_category(uuid, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_category(p_group_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid; parent public.categories;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar rubricas neste grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 then raise exception 'Informe um nome com 2 a 100 caracteres'; end if;
  parent := public.check_category_parent(p_group_id, p_parent_id, 0);
  insert into public.categories(group_id, parent_id, position, name, ledger_code, kind)
  values (p_group_id, parent.id, public.next_category_position(parent.id), trim(p_name), nullif(trim(p_ledger_code), ''), parent.kind)
  returning id into new_id;
  perform public.renumber_categories(p_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'category.created', 'category', new_id::text, public.category_snapshot(new_id));
  return new_id;
end;
$$;


--
-- Name: create_debt_lines(uuid, date, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_debt_lines(p_group_id uuid, p_debt_date date, p_lines jsonb) RETURNS uuid[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  line jsonb;
  item jsonb;
  item_lot public.inventory_lots;
  line_id uuid;
  line_associate uuid;
  line_category uuid;
  line_description text;
  line_amount bigint;
  has_items boolean;
  total bigint;
  position_ integer;
  result uuid[] := '{}';
begin
  if not public.can_write_finance(p_group_id) then raise exception 'Sem permissão para lançar no Financeiro'; end if;
  if p_debt_date is null then raise exception 'Informe a data'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Informe ao menos uma linha de dívida'; end if;
  for line in select value from jsonb_array_elements(p_lines) loop
    line_associate := nullif(line->>'associate_id', '')::uuid;
    line_category := nullif(line->>'category_id', '')::uuid;
    line_description := nullif(trim(line->>'description'), '');
    has_items := jsonb_typeof(line->'items') = 'array' and jsonb_array_length(line->'items') > 0;
    if not exists (select 1 from public.associates where id = line_associate and group_id = p_group_id and active) then
      raise exception 'Escolha o associado de cada linha de dívida';
    end if;
    if not exists (select 1 from public.categories where id = line_category and group_id = p_group_id and active and kind = 'receita') then
      raise exception 'Escolha a rubrica de receita de cada linha de dívida';
    end if;
    if line_description is null or char_length(line_description) not between 2 and 200 then raise exception 'Descrição: de 2 a 200 caracteres'; end if;
    if has_items and not public.category_sells_items(line_category) then raise exception 'A rubrica da linha “%” não vende itens do inventário', line_description; end if;
    line_amount := coalesce(nullif(line->>'amount_cents', '')::bigint, 0);
    if not has_items and line_amount <= 0 then raise exception 'Informe o valor da linha “%”', line_description; end if;

    perform 1 from public.debts where associate_id = line_associate for update;
    insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, origin, created_by, updated_by)
    values (p_group_id, line_associate, p_debt_date, greatest(line_amount, 1), line_description, line_category,
      case when has_items then 'venda'::public.debt_origin else 'manual' end, auth.uid(), auth.uid())
    returning id into line_id;
    if has_items then
      total := 0;
      position_ := 0;
      for item in select value from jsonb_array_elements(line->'items') loop
        item_lot := null;
        select * into item_lot from public.inventory_lots where id = nullif(item->>'lot_id', '')::uuid and group_id = p_group_id and for_sale;
        if item_lot.id is null then raise exception 'Lote à venda inválido'; end if;
        if coalesce((item->>'quantity')::integer, 0) <= 0 then raise exception 'Informe a quantidade de cada item vendido'; end if;
        if (item->>'unit_price_cents')::bigint is null or (item->>'unit_price_cents')::bigint < 0 then raise exception 'Informe o preço de cada item vendido'; end if;
        insert into public.entry_sale_items(group_id, debt_id, material_id, lot_id, quantity, unit_price_cents, position)
        values (p_group_id, line_id, item_lot.material_id, item_lot.id, (item->>'quantity')::integer, (item->>'unit_price_cents')::bigint, position_);
        total := total + (item->>'quantity')::integer * (item->>'unit_price_cents')::bigint;
        position_ := position_ + 1;
      end loop;
      if total <= 0 then raise exception 'A venda precisa de valor maior que zero'; end if;
      update public.debts set amount_cents = total where id = line_id;
      perform public.sync_sales(null, line_id);
    end if;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'debt.created', 'debt', line_id::text, jsonb_build_object('after', public.debt_snapshot(line_id)));
    result := result || line_id;
  end loop;
  return result;
end;
$$;


--
-- Name: create_entries_from_statement_lines(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_entries_from_statement_lines(p_items jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  item jsonb;
  idx bigint;
  line public.statement_lines%rowtype;
  category uuid;
  entry_name text;
  split_description text;
  created int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Nenhuma linha selecionada'; end if;
  if jsonb_array_length(p_items) > 500 then raise exception 'Crie no máximo 500 lançamentos por vez'; end if;
  for item, idx in select value, ordinality from jsonb_array_elements(p_items) with ordinality
  loop
    select * into line from public.statement_lines where id = (item->>'lineId')::uuid;
    if line.id is null then raise exception 'Item %: linha do extrato não encontrada', idx; end if;
    category := nullif(item->>'categoryId', '')::uuid;
    if category is null then
      select id into category from public.categories
      where group_id = line.group_id and active and code = case when line.amount_cents > 0 then '1' else '2' end;
      if category is null then raise exception 'Cadastre (ou reative) as rubricas raiz 1 Receitas e 2 Despesas'; end if;
    end if;
    entry_name := left(coalesce(nullif(trim(item->>'name'), ''), line.counterparty, line.description), 200);
    if char_length(entry_name) < 2 then entry_name := 'Extrato ' || to_char(line.line_date, 'DD/MM'); end if;
    split_description := left(coalesce(nullif(trim(item->>'description'), ''), line.kind, line.description), 200);
    if char_length(split_description) < 2 then split_description := 'Importado do extrato'; end if;
    begin
      perform public.create_entry_from_statement_line(line.id, line.line_date, entry_name,
        nullif(item->>'paymentMethodId', '')::uuid, null, false, line.amount_cents,
        jsonb_build_array(jsonb_build_object('category_id', category, 'amount_cents', line.amount_cents, 'description', split_description)));
    exception when others then
      raise exception 'Linha de % (%): %', to_char(line.line_date, 'DD/MM/YYYY'), left(coalesce(line.counterparty, line.description), 40), sqlerrm;
    end;
    created := created + 1;
  end loop;
  return created;
end;
$$;


--
-- Name: create_entry_from_statement_line(uuid, date, text, uuid, text, boolean, bigint, jsonb, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_entry_from_statement_line(p_statement_line_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_notes text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  line public.statement_lines%rowtype;
  new_entry_id uuid;
begin
  select * into line from public.statement_lines where id = p_statement_line_id for update;
  if line.id is null or not public.can_edit_group(line.group_id) then raise exception 'Linha do extrato não encontrada ou sem permissão'; end if;
  if line.status <> 'aberta' then raise exception 'A linha do extrato já foi conciliada ou ignorada'; end if;
  if p_total_cents is distinct from line.amount_cents then raise exception 'O total do lançamento precisa ser igual ao valor da linha do extrato'; end if;

  new_entry_id := public.create_ledger_entry(line.group_id, coalesce(p_entry_date, line.line_date), p_name, p_payment_method_id,
    p_document, p_document_filed, p_total_cents, p_splits, line.account_id, p_notes);
  perform public.link_reconciliation(array[line.id], array[new_entry_id]);
  return new_entry_id;
end;
$$;


--
-- Name: create_ledger_entry(uuid, date, text, uuid, text, boolean, bigint, jsonb, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_entry_id uuid; entry_account uuid;
begin
  if not public.can_write_finance(p_group_id) then raise exception 'Sem permissão para lançar neste grupo'; end if;
  perform public.validate_entry_totals(p_total_cents, p_splits);
  if not exists (select 1 from public.payment_methods where id = p_payment_method_id and group_id = p_group_id and active) then
    raise exception 'Forma de pagamento inválida';
  end if;
  if p_account_id is not null and not exists (select 1 from public.accounts where id = p_account_id and group_id = p_group_id and active) then
    raise exception 'Conta inválida';
  end if;
  if char_length(p_notes) > 2000 then raise exception 'Observações: no máximo 2.000 caracteres'; end if;
  entry_account := public.resolve_entry_account(p_group_id, p_payment_method_id, p_account_id);

  insert into public.ledger_entries (group_id, entry_date, name, account_id, payment_method_id, document, document_filed, total_cents, created_by, notes)
  values (p_group_id, p_entry_date, trim(p_name), entry_account, p_payment_method_id, nullif(trim(p_document), ''), coalesce(p_document_filed, false), p_total_cents, auth.uid(), nullif(trim(p_notes), ''))
  returning id into new_entry_id;

  perform public.write_entry_splits(new_entry_id, p_group_id, p_splits);
  perform public.sync_entry_sales(new_entry_id);
  return new_entry_id;
end;
$$;


--
-- Name: create_patrol(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_patrol(p_section_id uuid, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare section_group uuid; section_branch public.scout_branch; new_id uuid;
  clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select group_id, branch into section_group, section_branch from public.sections where id = p_section_id;
  if section_group is null or not public.can_manage_associates(section_group) then raise exception 'Seção não encontrada ou sem permissão'; end if;
  if section_branch not in ('lobinho', 'escoteiro', 'senior') then raise exception 'Esta seção não se divide em equipes'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'Informe um nome de equipe com 2 a 60 caracteres'; end if;
  if exists (select 1 from public.patrols where section_id = p_section_id and lower(name) = lower(clean_name)) then
    raise exception 'Já existe a equipe % nesta seção', clean_name;
  end if;
  insert into public.patrols(group_id, section_id, name) values (section_group, p_section_id, clean_name) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (section_group, auth.uid(), 'patrol.created', 'patrol', new_id::text, public.patrol_snapshot(new_id));
  return new_id;
end;
$$;


--
-- Name: create_payment_method(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_payment_method(p_group_id uuid, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar formas de pagamento neste grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'Informe um nome com 2 a 60 caracteres'; end if;
  if exists (select 1 from public.payment_methods where group_id = p_group_id and lower(name) = lower(trim(p_name))) then
    raise exception 'Já existe uma forma de pagamento com esse nome';
  end if;
  insert into public.payment_methods(group_id, name) values (p_group_id, trim(p_name)) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'payment_method.created', 'payment_method', new_id::text, jsonb_build_object('name', trim(p_name)));
  return new_id;
end;
$$;


--
-- Name: create_quick_ledger_entry(uuid, date, text, uuid, bigint, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_quick_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_total_cents bigint, p_category_id uuid, p_description text DEFAULT NULL::text, p_notes text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid;
begin
  new_id := public.create_ledger_entry(p_group_id, p_entry_date, p_name, p_payment_method_id, null, false, p_total_cents,
    jsonb_build_array(jsonb_build_object('category_id', p_category_id, 'amount_cents', p_total_cents, 'description', coalesce(nullif(trim(p_description), ''), trim(p_name)))),
    null, p_notes);
  update public.ledger_entries set review_status = 'para_revisar' where id = new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'ledger_entry.quick', 'ledger_entry', new_id::text, jsonb_build_object('channel', 'rapido'));
  return new_id;
end;
$$;


--
-- Name: create_section(uuid, public.scout_branch, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_section(p_group_id uuid, p_branch public.scout_branch, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid; clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para alterar seções neste grupo'; end if;
  if p_branch is null then raise exception 'Escolha o ramo da seção'; end if;
  if p_branch = 'adulto' then raise exception 'Adultos não têm seção: são só o ramo'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'Informe um nome de seção com 2 a 60 caracteres'; end if;
  if exists (select 1 from public.sections where group_id = p_group_id and lower(name) = lower(clean_name)) then
    raise exception 'Já existe a seção %', clean_name;
  end if;
  insert into public.sections(group_id, branch, name) values (p_group_id, p_branch, clean_name) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'section.created', 'section', new_id::text, public.section_snapshot(new_id));
  return new_id;
end;
$$;


--
-- Name: debt_money(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.debt_money(p_cents bigint) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select 'R$ ' || (p_cents / 100)::text || ',' || lpad((abs(p_cents) % 100)::text, 2, '0');
$_$;


--
-- Name: debt_paid_cents(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.debt_paid_cents(p_debt_id uuid) RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(sum(amount_cents), 0)::bigint from public.entry_splits where debt_id = p_debt_id;
$$;


--
-- Name: debt_rows(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.debt_rows(p_group_id uuid) RETURNS TABLE(id uuid, debt_date date, amount_cents bigint, paid_cents bigint, description text, agreement text, associate_id uuid, associate_name text, debtor_number integer, payments jsonb, category_id uuid, category_label text, origin public.debt_origin, origin_entry_id uuid, fee_year integer, fee_month integer, updated_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with access as (select public.can_read_finance(p_group_id) as member, public.can_edit_group(p_group_id) as editor),
  debtors as (
    select associate_id, dense_rank() over (order by min(created_at), min(debt_date), associate_id)::integer as debtor_number
    from public.debts where group_id = p_group_id group by associate_id
  )
  select d.id, d.debt_date, d.amount_cents, public.debt_paid_cents(d.id), d.description, acc.agreement,
    case when access.editor then d.associate_id end,
    case when access.editor then a.name end,
    debtors.debtor_number,
    case when access.editor then coalesce((
      select jsonb_agg(jsonb_build_object('entryId', e.id, 'entryDate', e.entry_date, 'entryName', e.name, 'splitId', s.id, 'amountCents', s.amount_cents)
        order by e.entry_date, e.id)
      from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id where s.debt_id = d.id), '[]'::jsonb) end,
    d.category_id, concat_ws(' ', c.code, c.name), d.origin,
    case when access.editor then d.origin_entry_id end,
    r.year, r.month, d.updated_at
  from public.debts d
  cross join access
  join public.associates a on a.id = d.associate_id
  join debtors on debtors.associate_id = d.associate_id
  join public.categories c on c.id = d.category_id
  left join public.fee_records r on r.id = d.fee_record_id
  left join public.debt_accounts acc on acc.associate_id = d.associate_id
  where d.group_id = p_group_id and access.member
  order by d.debt_date desc, d.created_at desc;
$$;


--
-- Name: debt_sale_delete_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.debt_sale_delete_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.entry_sale_draws where debt_id = old.id) then
    raise exception 'A dívida tem itens vendidos: exclua em Devedores, que devolve os itens ao estoque';
  end if;
  return old;
end;
$$;


--
-- Name: debt_settle_fee(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.debt_settle_fee(p_debt_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare debt public.debts; record_ public.fee_records;
begin
  select * into debt from public.debts where id = p_debt_id;
  if debt.fee_record_id is null then return; end if;
  select * into record_ from public.fee_records where id = debt.fee_record_id for update;
  if record_.id is null then return; end if;
  if public.debt_paid_cents(debt.id) >= debt.amount_cents then
    update public.fee_records set status = 'pago', updated_by = auth.uid(), updated_at = now() where id = record_.id;
    delete from public.fee_record_splits where fee_record_id = record_.id;
    insert into public.fee_record_splits(fee_record_id, split_id) select record_.id, id from public.entry_splits where debt_id = debt.id;
  elsif record_.status = 'pago' then
    update public.fee_records set status = 'nao_pago', updated_by = auth.uid(), updated_at = now() where id = record_.id;
    delete from public.fee_record_splits where fee_record_id = record_.id;
  end if;
end;
$$;


--
-- Name: debt_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.debt_snapshot(p_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('associate_id', d.associate_id, 'debt_date', d.debt_date, 'amount_cents', d.amount_cents,
    'description', d.description, 'category_id', d.category_id, 'origin', d.origin,
    'origin_entry_id', d.origin_entry_id, 'fee_record_id', d.fee_record_id,
    'payments', coalesce((select jsonb_agg(jsonb_build_object('split_id', s.id, 'entry_id', s.entry_id, 'amount_cents', s.amount_cents) order by s.id)
      from public.entry_splits s where s.debt_id = d.id), '[]'::jsonb))
  from public.debts d where d.id = p_id;
$$;


--
-- Name: delete_associate_movement(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_associate_movement(p_movement_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare movement public.associate_movements%rowtype;
begin
  select * into movement from public.associate_movements where id = p_movement_id for update;
  if movement.id is null or not public.can_edit_group(movement.group_id) then raise exception 'Movimentação não encontrada ou sem permissão'; end if;
  delete from public.associate_movements where id = p_movement_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (movement.group_id, auth.uid(), 'associate.movement_removed', 'associate', movement.associate_id::text,
    jsonb_build_object('date', movement.movement_date, 'kind', movement.kind, 'reason', movement.reason));
end;
$$;


--
-- Name: delete_debt(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_debt(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare debt_group uuid; before_state jsonb;
begin
  select group_id into debt_group from public.debts where id = p_id;
  if debt_group is null or not public.can_edit_group(debt_group) then raise exception 'Dívida não encontrada ou sem permissão'; end if;
  if exists (select 1 from public.entry_splits where debt_id = p_id) then
    raise exception 'A dívida tem pagamento: exclua ou troque os rateios que a pagam antes';
  end if;
  if exists (select 1 from public.debts where id = p_id and fee_record_id is not null) then
    raise exception 'Dívida de mensalidade: mude o mês na grade de Mensalidades';
  end if;
  before_state := public.debt_snapshot(p_id);
  -- itens vendidos voltam ao estoque (022)
  delete from public.entry_sale_items where debt_id = p_id;
  perform public.sync_sales(null, p_id);
  delete from public.debts where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (debt_group, auth.uid(), 'debt.deleted', 'debt', p_id::text, jsonb_build_object('before', before_state));
end;
$$;


--
-- Name: delete_entry_attachment(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_entry_attachment(p_attachment_id uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare attachment public.entry_attachments;
begin
  select * into attachment from public.entry_attachments where id = p_attachment_id for update;
  if attachment.id is null or not public.can_write_finance(attachment.group_id) then raise exception 'Anexo não encontrado ou sem permissão'; end if;
  delete from public.entry_attachments where id = p_attachment_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (attachment.group_id, auth.uid(), 'ledger_entry.attachment_removed', 'ledger_entry', attachment.entry_id::text,
    jsonb_build_object('attachment_id', attachment.id, 'file_name', attachment.file_name, 'content_type', attachment.content_type,
      'size_bytes', attachment.size_bytes, 'storage_path', attachment.storage_path));
  return attachment.storage_path;
end;
$$;


--
-- Name: delete_import_profile(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_import_profile(p_profile_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  profile public.import_profiles;
  used_by int;
begin
  select * into profile from public.import_profiles where id = p_profile_id for update;
  if profile.id is null or not public.can_edit_group(profile.group_id) then raise exception 'Perfil não encontrado'; end if;
  select count(*) into used_by from public.statement_imports where profile_id = profile.id;

  delete from public.import_profiles where id = profile.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (profile.group_id, auth.uid(), 'import_profile.deleted', 'import_profile', profile.id::text,
    jsonb_build_object('before', jsonb_build_object('name', profile.name, 'format', profile.format,
      'header_signature', profile.header_signature, 'settings', profile.settings), 'imports', used_by));
  return jsonb_build_object('imports', used_by);
end;
$$;


--
-- Name: delete_ledger_entries(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_entry_ids, 'lançamento');
  v_id uuid;
  deleted_ids uuid[] := '{}';
  failed_items jsonb := '[]'::jsonb;
  err_msg text;
  attempt_line text;
  entry_row public.ledger_entries%rowtype;
  has_review_note boolean;
  target_field text;
  new_note text;
begin
  perform public.bulk_lock_entries(p_group_id, ids);

  foreach v_id in array ids loop
    begin
      perform public.delete_ledger_entry(v_id);
      deleted_ids := array_append(deleted_ids, v_id);
    exception when others then
      err_msg := coalesce(nullif(btrim(sqlerrm), ''), 'Erro ao excluir lançamento');
      attempt_line := 'Tentativa de exclusão em lote: ' ||
        case when char_length(err_msg) > 220 then left(err_msg, 219) || '…' else err_msg end;

      select * into entry_row from public.ledger_entries where id = v_id;
      has_review_note := nullif(btrim(coalesce(entry_row.review_note, ''), E' \t\r\n'), '') is not null;

      if has_review_note then
        target_field := 'review_note';
        new_note := public.append_entry_note(entry_row.review_note, attempt_line, 500);
        update public.ledger_entries
        set review_status = 'para_revisar',
            review_note = new_note,
            updated_at = now()
        where id = v_id;
      else
        target_field := 'notes';
        new_note := public.append_entry_note(entry_row.notes, attempt_line, 2000);
        update public.ledger_entries
        set review_status = 'para_revisar',
            notes = new_note,
            updated_at = now()
        where id = v_id;
      end if;

      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (
        p_group_id,
        auth.uid(),
        'ledger_entry.delete_failed',
        'ledger_entry',
        v_id::text,
        jsonb_build_object(
          'error', err_msg,
          'field', target_field,
          'note', attempt_line,
          'was_reviewed', entry_row.review_status = 'revisado',
          'bulk', true
        )
      );

      failed_items := failed_items || jsonb_build_array(
        jsonb_build_object('id', v_id, 'reason', err_msg, 'field', target_field)
      );
    end;
  end loop;

  return jsonb_build_object(
    'deleted_ids', to_jsonb(deleted_ids),
    'deleted', cardinality(deleted_ids),
    'failed', failed_items
  );
end;
$$;


--
-- Name: delete_ledger_entry(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_ledger_entry(p_entry_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.can_write_finance(entry_group) then raise exception 'Lançamento não encontrado ou sem permissão'; end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.deleted', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('before', public.ledger_entry_snapshot(p_entry_id)));
  -- dívidas geradas pela diferença (023): saem junto se não tiverem pagamento
  if exists (select 1 from public.debts d join public.entry_splits s on s.debt_id = d.id where d.origin_entry_id = p_entry_id and s.entry_id <> p_entry_id) then
    raise exception 'Este lançamento gerou dívida que já tem pagamento: exclua ou troque os pagamentos antes';
  end if;
  delete from public.debts where origin_entry_id = p_entry_id;
  -- itens vendidos voltam ao estoque (019)
  delete from public.entry_sale_items where entry_id = p_entry_id;
  perform public.sync_entry_sales(p_entry_id);
  delete from public.ledger_entries where id = p_entry_id;
end;
$$;


--
-- Name: delete_statement_import(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.delete_statement_import(p_import_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  import_row public.statement_imports%rowtype;
  set_ids uuid[];
  unlinked int := 0;
  removed int;
begin
  select * into import_row from public.statement_imports where id = p_import_id for update;
  if import_row.id is null or not public.can_edit_group(import_row.group_id) then raise exception 'Importação não encontrada ou sem permissão'; end if;
  select array_agg(distinct rl.link_set_id) into set_ids
  from public.reconciliation_links rl join public.statement_lines l on l.id = rl.statement_line_id
  where l.import_id = p_import_id;
  if set_ids is not null then unlinked := public.dissolve_reconciliation_sets(set_ids, 'importação desfeita'); end if;
  delete from public.statement_lines where import_id = p_import_id;
  get diagnostics removed = row_count;
  delete from public.statement_imports where id = p_import_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (import_row.group_id, auth.uid(), 'statement.import_deleted', 'statement_import', p_import_id::text,
    jsonb_build_object('account_id', import_row.account_id, 'file_name', import_row.file_name,
      'period_from', import_row.period_from, 'period_to', import_row.period_to, 'lines', removed, 'unlinked_sets', unlinked));
  return jsonb_build_object('lines', removed, 'unlinked', unlinked);
end;
$$;


--
-- Name: dissolve_reconciliation_sets(uuid[], text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.dissolve_reconciliation_sets(p_set_ids uuid[], p_reason text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  s record;
  dissolved int := 0;
begin
  for s in
    select rl.link_set_id, min(l.group_id::text)::uuid as group_id,
      array_agg(distinct rl.statement_line_id) as line_ids, array_agg(distinct rl.ledger_entry_id) as entry_ids,
      jsonb_agg(jsonb_build_object('statement_line_id', rl.statement_line_id, 'ledger_entry_id', rl.ledger_entry_id, 'amount_cents', rl.amount_cents)) as links
    from public.reconciliation_links rl
    join public.statement_lines l on l.id = rl.statement_line_id
    where rl.link_set_id = any(p_set_ids)
    group by rl.link_set_id
  loop
    delete from public.reconciliation_links where link_set_id = s.link_set_id;
    update public.statement_lines set status = 'aberta'
    where id = any(s.line_ids) and status = 'conciliada'
      and not exists (select 1 from public.reconciliation_links rl where rl.statement_line_id = statement_lines.id);
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (s.group_id, auth.uid(), 'reconciliation.unlinked', 'reconciliation', s.link_set_id::text,
      jsonb_build_object('reason', p_reason, 'statement_line_ids', to_jsonb(s.line_ids), 'ledger_entry_ids', to_jsonb(s.entry_ids), 'links', s.links));
    dissolved := dissolved + 1;
  end loop;
  return dissolved;
end;
$$;


--
-- Name: donation_receipt_cancel(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.donation_receipt_cancel(p_receipt_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.donation_receipts%rowtype; line text;
begin
  select * into r from public.donation_receipts where id = p_receipt_id for update;
  if r.id is null or not public.can_edit_group(r.group_id) then
    raise exception 'Recibo não encontrado ou sem permissão para cancelar';
  end if;
  if r.canceled_at is not null then raise exception 'Recibo já cancelado'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Informe o motivo do cancelamento'; end if;
  update public.donation_receipts set canceled_at = now(), canceled_by = auth.uid(), cancel_reason = btrim(p_reason)
    where id = r.id;
  if r.kind = 'pagamento' and r.entry_id is not null then
    line := public.receipt_notes_line(r.number, r.year);
    -- só a linha exata do recibo; se alguém a apagou ou mudou, a observação fica como está
    update public.ledger_entries e
    set notes = array_to_string(array(
          select case when l = line and char_length(e.notes) + 12 <= 2000 then l || ' (cancelado)' else l end
          from unnest(string_to_array(e.notes, E'\n')) with ordinality as u(l, i) order by i), E'\n'),
        updated_at = now()
    where e.id = r.entry_id and line = any(string_to_array(e.notes, E'\n'));
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (r.group_id, auth.uid(), 'ledger_entry.receipt_canceled', 'ledger_entry', coalesce(r.entry_id::text, ''),
    jsonb_build_object('receipt_id', r.id, 'kind', r.kind, 'number', r.number, 'year', r.year,
      'reason', btrim(p_reason)));
end;
$$;


--
-- Name: donation_receipt_issue(uuid, text, text, bigint, date, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_document text, p_amount_cents bigint, p_received_on date, p_payment_kind text, p_payment_other text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare e public.ledger_entries%rowtype; signature uuid; used bigint; y int; n int; new_id uuid;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.can_edit_group(e.group_id) then
    raise exception 'Lançamento não encontrado ou sem permissão para emitir recibos';
  end if;
  if e.total_cents <= 0 then raise exception 'Recibo de doação só para lançamento de receita'; end if;
  if exists (select 1 from public.donation_receipt_waivers where entry_id = e.id) then
    raise exception 'Este lançamento está dispensado de recibo (doação de empresa): desfaça a dispensa antes';
  end if;
  if char_length(btrim(coalesce(p_donor_name, ''))) < 3 then raise exception 'Informe o nome completo do doador'; end if;
  if not (public.cpf_valid(p_donor_document) or public.cnpj_valid(p_donor_document)) then
    raise exception 'CPF ou CNPJ do doador inválido';
  end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'Informe o valor da doação'; end if;
  if p_received_on is null then raise exception 'Informe a data do recebimento'; end if;
  if p_payment_kind is null or p_payment_kind not in ('pix', 'transferencia', 'dinheiro', 'outra') then
    raise exception 'Escolha a forma de pagamento';
  end if;
  if p_payment_kind = 'outra' and char_length(btrim(coalesce(p_payment_other, ''))) < 2 then
    raise exception 'Especifique a outra forma de pagamento';
  end if;
  select coalesce(sum(amount_cents), 0) into used from public.donation_receipts
    where entry_id = e.id and canceled_at is null;
  if used + p_amount_cents > e.total_cents then
    raise exception 'O valor passa do total do lançamento (R$ % já em outros recibos)', public.brl(used);
  end if;
  select id into signature from public.donation_signatures where group_id = e.group_id
    order by created_at desc, id desc limit 1;
  if signature is null then
    raise exception 'Cadastre a assinatura do presidente em Configurações › Recibos antes de emitir';
  end if;

  y := extract(year from p_received_on)::int;
  -- numeração sem buracos nem repetição: uma emissão por vez por grupo e ano
  perform pg_advisory_xact_lock(hashtextextended('donation_receipt:' || e.group_id || ':' || y, 0));
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts
    where group_id = e.group_id and kind = 'doacao' and year = y;

  insert into public.donation_receipts(group_id, kind, year, number, entry_id, signature_id, donor_name, donor_document,
    amount_cents, received_on, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, 'doacao', y, n, e.id, signature, btrim(p_donor_name), p_donor_document, p_amount_cents,
    p_received_on, p_payment_kind, case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'kind', 'doacao', 'number', n, 'year', y,
      'donor_name', btrim(p_donor_name), 'amount_cents', p_amount_cents));
  return new_id;
end;
$_$;


--
-- Name: donation_signature_set(uuid, text, text, bytea); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.donation_signature_set(p_group_id uuid, p_president_name text, p_president_cpf text, p_png bytea DEFAULT NULL::bytea) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare image bytea := p_png; previous public.donation_signatures%rowtype; new_id uuid;
begin
  if not public.can_admin_finance(p_group_id) then
    raise exception 'Sem permissão: a assinatura dos recibos é do administrador do Financeiro';
  end if;
  if char_length(btrim(coalesce(p_president_name, ''))) < 3 then raise exception 'Informe o nome do presidente'; end if;
  if not public.cpf_valid(p_president_cpf) then raise exception 'CPF do presidente inválido'; end if;
  select * into previous from public.donation_signatures where group_id = p_group_id
    order by created_at desc, id desc limit 1;
  if image is null then
    if previous.id is null then raise exception 'Envie a imagem da assinatura (PNG)'; end if;
    image := previous.png;
  end if;
  if substring(image from 1 for 8) <> '\x89504e470d0a1a0a'::bytea then raise exception 'A assinatura precisa ser um PNG'; end if;
  if octet_length(image) > 1048576 then raise exception 'Assinatura: no máximo 1 MB'; end if;
  insert into public.donation_signatures(group_id, president_name, president_cpf, png, created_by)
    values (p_group_id, btrim(p_president_name), p_president_cpf, image, auth.uid()) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'donation_signature.updated', 'group', p_group_id::text,
    jsonb_build_object('signature_id', new_id,
      'before', case when previous.id is null then null else jsonb_build_object('president_name', previous.president_name) end,
      'after', jsonb_build_object('president_name', btrim(p_president_name)),
      'image_changed', p_png is not null));
  return new_id;
end;
$$;


--
-- Name: donation_waiver_remove(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.donation_waiver_remove(p_entry_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare w public.donation_receipt_waivers%rowtype;
begin
  select * into w from public.donation_receipt_waivers where entry_id = p_entry_id for update;
  if w.entry_id is null or not public.can_edit_group(w.group_id) then
    raise exception 'Dispensa não encontrada ou sem permissão';
  end if;
  delete from public.donation_receipt_waivers where entry_id = w.entry_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (w.group_id, auth.uid(), 'ledger_entry.receipt_waiver_removed', 'ledger_entry', w.entry_id::text,
    jsonb_build_object('donor_name', w.donor_name));
end;
$$;


--
-- Name: donation_waiver_set(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.donation_waiver_set(p_entry_id uuid, p_donor_name text, p_donor_cnpj text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.ledger_entries%rowtype;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.can_edit_group(e.group_id) then
    raise exception 'Lançamento não encontrado ou sem permissão para dispensar o recibo';
  end if;
  if e.total_cents <= 0 then raise exception 'Dispensa de recibo só para lançamento de receita'; end if;
  if exists (select 1 from public.donation_receipts where entry_id = e.id and canceled_at is null) then
    raise exception 'O lançamento já tem recibo emitido: cancele o recibo antes de dispensar';
  end if;
  if char_length(btrim(coalesce(p_donor_name, ''))) < 3 then raise exception 'Informe o nome da empresa doadora'; end if;
  if not public.cnpj_valid(p_donor_cnpj) then raise exception 'CNPJ da empresa inválido'; end if;
  insert into public.donation_receipt_waivers(entry_id, group_id, donor_name, donor_cnpj, created_by)
    values (e.id, e.group_id, btrim(p_donor_name), p_donor_cnpj, auth.uid())
  on conflict (entry_id) do update set donor_name = excluded.donor_name, donor_cnpj = excluded.donor_cnpj,
    created_by = excluded.created_by, created_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_waived', 'ledger_entry', e.id::text,
    jsonb_build_object('donor_name', btrim(p_donor_name)));
end;
$$;


--
-- Name: entry_debt_lines(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.entry_debt_lines(p_entry_id uuid) RETURNS TABLE(id uuid, category_id uuid, description text, associate_id uuid, amount_cents bigint, paid_cents bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select d.id, d.category_id, d.description, d.associate_id, d.amount_cents, public.debt_paid_cents(d.id)
  from public.debts d join public.ledger_entries e on e.id = d.origin_entry_id
  where d.origin_entry_id = p_entry_id and public.can_read_finance(e.group_id)
  order by d.created_at, d.id;
$$;


--
-- Name: entry_external_ids(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.entry_external_ids(p_entry_id uuid) RETURNS text[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(distinct l.external_id order by l.external_id) filter (where l.external_id is not null), '{}')
  from public.reconciliation_links rl
  join public.statement_lines l on l.id = rl.statement_line_id
  where rl.ledger_entry_id = p_entry_id;
$$;


--
-- Name: entry_sale_delete_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.entry_sale_delete_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.entry_sale_draws where entry_id = old.id) then
    raise exception 'O lançamento “%” tem itens vendidos: exclua pelo formulário do lançamento, que devolve os itens ao estoque', old.name;
  end if;
  return old;
end;
$$;


--
-- Name: entry_sale_split_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.entry_sale_split_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.entry_sale_items where split_id = old.id)
    and (new.entry_id <> old.entry_id or (new.category_id <> old.category_id and not public.category_sells_items(new.category_id))) then
    raise exception 'O rateio “%” tem itens vendidos: altere pelo formulário do lançamento', old.description;
  end if;
  return new;
end;
$$;


--
-- Name: entry_split_debt_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.entry_split_debt_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare debt public.debts; entry_group uuid;
begin
  if tg_op <> 'DELETE' and new.debt_id is not null then
    select * into debt from public.debts where id = new.debt_id;
    select group_id into entry_group from public.ledger_entries where id = new.entry_id;
    if debt.id is null or debt.group_id <> entry_group then raise exception 'Dívida não encontrada'; end if;
    if new.category_id <> debt.category_id then raise exception 'O rateio que paga “%” tem de ser na rubrica da dívida', debt.description; end if;
    if new.associate_id is distinct from debt.associate_id then raise exception 'O rateio que paga “%” tem de ser do associado da dívida', debt.description; end if;
    if new.amount_cents <= 0 then raise exception 'O rateio que paga “%” tem de ser uma entrada', debt.description; end if;
    if public.debt_paid_cents(debt.id) > debt.amount_cents then
      raise exception 'O pagamento passa do que falta de “%” (R$ %)', debt.description,
        to_char((debt.amount_cents - (public.debt_paid_cents(debt.id) - new.amount_cents)) / 100.0, 'FM999G990D00');
    end if;
  end if;
  if tg_op <> 'INSERT' and old.debt_id is not null then perform public.debt_settle_fee(old.debt_id); end if;
  if tg_op <> 'DELETE' and new.debt_id is not null and (tg_op = 'INSERT' or new.debt_id is distinct from old.debt_id or new.amount_cents <> old.amount_cents) then
    perform public.debt_settle_fee(new.debt_id);
  end if;
  return null;
end;
$_$;


--
-- Name: entry_split_preserve_document_on_move(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.entry_split_preserve_document_on_move() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.entry_id is distinct from old.entry_id and new.document_filed is null then
    select document_filed into new.document_filed from public.ledger_entries where id = old.entry_id;
  end if;
  return new;
end;
$$;


--
-- Name: fallback_account(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fallback_account(p_group_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare found_id uuid;
begin
  select id into found_id from public.accounts where group_id = p_group_id and name = 'A definir';
  if found_id is null then
    insert into public.accounts(group_id, name, kind) values (p_group_id, 'A definir', 'outro')
    on conflict (group_id, name) do nothing returning id into found_id;
    if found_id is null then
      select id into found_id from public.accounts where group_id = p_group_id and name = 'A definir';
    end if;
  end if;
  return found_id;
end;
$$;


--
-- Name: fee_category_ids(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fee_category_ids(p_group_id uuid) RETURNS uuid[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  with recursive tree as (
    select s.category_id as id from public.fee_settings s where s.group_id = p_group_id and s.category_id is not null
    union
    select c.id from public.categories c join tree t on c.parent_id = t.id
  )
  select coalesce(array_agg(id), '{}') from tree;
$$;


--
-- Name: fee_month_cents(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fee_month_cents(p_associate_id uuid, p_year integer) RETURNS bigint
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  individual bigint;
  settings public.fee_year_settings;
  rank integer;
begin
  select monthly_cents into individual from public.fee_associate_prices p
  where p.associate_id = p_associate_id and p.year = p_year and public.can_read_finance(p.group_id);
  if individual is not null then return individual; end if;
  select s.* into settings from public.fee_year_settings s join public.associates a on a.group_id = s.group_id
  where a.id = p_associate_id and s.year = p_year;
  if settings.group_id is null or not public.can_read_finance(settings.group_id) then return null; end if;
  if settings.monthly_cents is null then return null; end if;
  if settings.sibling_discount_pct > 0 then
    rank := public.fee_sibling_rank(p_associate_id, p_year);
    if rank >= settings.sibling_discount_from then
      return round(settings.monthly_cents * (100 - settings.sibling_discount_pct) / 100);
    end if;
  end if;
  return settings.monthly_cents;
end;
$$;


--
-- Name: fee_record_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fee_record_snapshot(p_record_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('status', r.status, 'note', r.note,
    'split_ids', coalesce((select jsonb_agg(rs.split_id order by rs.split_id) from public.fee_record_splits rs where rs.fee_record_id = r.id), '[]'::jsonb))
  from public.fee_records r where r.id = p_record_id;
$$;


--
-- Name: fee_sibling_rank(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fee_sibling_rank(p_associate_id uuid, p_year integer) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with family as (
    select l.associate_id, a.birth_date, a.name
    from public.relative_links l
    join public.associates a on a.id = l.associate_id
    where l.financial and a.active and a.branch <> 'adulto'
      and l.relative_id = (select relative_id from public.relative_links where associate_id = p_associate_id and financial)
      and not exists (select 1 from public.fee_exemptions e where e.associate_id = l.associate_id and e.year = p_year)
  ), ranked as (
    select associate_id, row_number() over (order by birth_date nulls last, name, associate_id) as n from family
  )
  select n::integer from ranked where associate_id = p_associate_id;
$$;


--
-- Name: finance_role_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.finance_role_of(p_group_id uuid) RETURNS public.module_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select finance_role from public.memberships where group_id = p_group_id and user_id = auth.uid()), 'none');
$$;


--
-- Name: finance_sale_lots(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.finance_sale_lots(p_group_id uuid) RETURNS TABLE(id uuid, material_id uuid, material_name text, variant text, location_path text, condition public.inventory_condition, expires_on date, for_sale boolean, sale_price_cents bigint, quantity integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select l.id, l.material_id, m.name, l.variant, p.path, l.condition, l.expires_on, l.for_sale, l.sale_price_cents, l.quantity
  from public.inventory_lots l
  join public.inventory_materials m on m.id = l.material_id
  left join public.inventory_location_paths p on p.id = l.location_id
  where l.group_id = p_group_id and public.can_read_finance(p_group_id)
    and ((l.for_sale and l.quantity > 0) or exists (select 1 from public.entry_sale_items i where i.lot_id = l.id))
  order by m.name, l.variant nulls first, p.path, l.sale_price_cents;
$$;


--
-- Name: flag_ledger_entries_for_review(uuid, uuid[], text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.flag_ledger_entries_for_review(p_group_id uuid, p_entry_ids uuid[], p_reason text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  reason text := nullif(trim(p_reason), '');
  flagged record;
  total integer := 0;
begin
  if not public.can_write_finance(p_group_id) then
    raise exception 'Sem permissão para sinalizar lançamentos neste grupo';
  end if;
  if (select count(distinct x) from unnest(p_entry_ids) x) > 1 and not public.can_admin_finance(p_group_id) then
    raise exception 'Sinalizar em lote é do administrador do Financeiro: sinalize cada lançamento no próprio lançamento';
  end if;
  if reason is null then raise exception 'Escreva o motivo: o que precisa ser conferido'; end if;
  if char_length(reason) > 500 then raise exception 'Motivo longo demais (até 500 caracteres)'; end if;
  if exists (select 1 from unnest(p_entry_ids) x
             where not exists (select 1 from public.ledger_entries e where e.id = x and e.group_id = p_group_id)) then
    raise exception 'Lançamento não encontrado neste grupo';
  end if;

  for flagged in
    with before as (
      select id, review_status, review_note from public.ledger_entries
      where group_id = p_group_id and id = any(p_entry_ids)
      for update
    )
    update public.ledger_entries e set review_status = 'para_revisar', review_note = reason
    from before b
    where e.id = b.id and (b.review_status <> 'para_revisar' or b.review_note is distinct from reason)
    returning e.id, b.review_status as previous_status, b.review_note as previous_note
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.flagged', 'ledger_entry', flagged.id::text,
      jsonb_strip_nulls(jsonb_build_object(
        'reason', reason,
        'previous_note', flagged.previous_note,
        'was_reviewed', flagged.previous_status = 'revisado',
        'bulk', case when cardinality(p_entry_ids) > 1 then true end)));
    total := total + 1;
  end loop;
  return total;
end;
$$;


--
-- Name: group_users(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.group_users(p_group_id uuid) RETURNS TABLE(user_id uuid, email text, last_sign_in_at timestamp with time zone, finance_role public.module_role, inventory_role public.module_role, associates_role public.module_role, tasks_role public.module_role, associate_id uuid)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: groups_seed_control_items(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.groups_seed_control_items() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.control_items_seed(new.id);
  return null;
end;
$$;


--
-- Name: ignore_statement_line(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ignore_statement_line(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid; line_status public.statement_line_status;
begin
  select group_id, status into line_group, line_status from public.statement_lines where id = p_id for update;
  if line_group is null or not public.can_edit_group(line_group) then raise exception 'Linha do extrato não encontrada ou sem permissão'; end if;
  if line_status <> 'aberta' then raise exception 'Só linhas abertas podem ser ignoradas'; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 2 and 200 then raise exception 'Informe o motivo (até 200 caracteres)'; end if;
  update public.statement_lines set status = 'ignorada', ignored_reason = trim(p_reason) where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (line_group, auth.uid(), 'statement_line.ignored', 'statement_line', p_id::text, jsonb_build_object('reason', trim(p_reason)));
end;
$$;


--
-- Name: ignore_statement_lines(uuid[], text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ignore_statement_lines(p_ids uuid[], p_reason text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_id uuid; done int := 0;
begin
  if p_ids is null or cardinality(p_ids) = 0 then raise exception 'Nenhuma linha selecionada'; end if;
  if cardinality(p_ids) > 1000 then raise exception 'Seleção grande demais'; end if;
  foreach line_id in array p_ids loop
    perform public.ignore_statement_line(line_id, p_reason);
    done := done + 1;
  end loop;
  return done;
end;
$$;


--
-- Name: import_batch(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) RETURNS jsonb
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
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then raise exception 'Nada para importar'; end if;
  for f in select value from jsonb_array_elements(p_files) loop
    kind := f->>'kind';
    rows := coalesce(f->'rows', '[]'::jsonb);
    if jsonb_typeof(rows) <> 'array' then raise exception '%: linhas inválidas', kind; end if;
    if jsonb_array_length(rows) > 5000 then raise exception '%.csv: no máximo 5.000 linhas', kind; end if;
    if jsonb_array_length(rows) = 0 then continue; end if;
    if kind in ('acoes', 'acoes-responsaveis') then rows := public.import_task_new_areas(p_group_id, rows); end if;
    if kind in ('acoes-eventos', 'acoes') then perform public.import_task_plans(p_group_id, rows); end if;
    done := case kind
      when 'secoes' then public.import_sections(p_group_id, rows)
      when 'itens-controle' then public.import_control_items(p_group_id, rows)
      when 'pessoas' then public.import_people(p_group_id, rows)
      when 'funcoes' then public.import_functions(p_group_id, rows)
      when 'responsaveis' then public.import_relatives(p_group_id, rows)
      when 'controle' then public.import_controls(p_group_id, rows)
      when 'vida-escoteira' then public.import_life(p_group_id, rows)
      when 'inventario-lotes' then public.import_inventory_lots(p_group_id, rows)
      when 'inventario-pecas' then public.import_inventory_units(p_group_id, rows)
      when 'lancamentos' then public.import_ledger_entries(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      else null end;
    if done is null then raise exception 'A importação de %.csv não está disponível', kind; end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;


--
-- Name: import_cited_associate(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_cited_associate(p_group_id uuid, p_row jsonb) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare found uuid;
begin
  found := public.import_find_associate(p_group_id, (p_row->>'personId')::uuid, p_row->>'person', public.import_date(p_row, 'personBirth'));
  if found is null then raise exception '"%" não encontrada (cadastre em pessoas.csv)', p_row->>'person'; end if;
  return found;
end;
$$;


--
-- Name: import_control_items(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_control_items(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  r jsonb;
  line int;
  item public.control_items%rowtype;
  created int := 0;
  updated int := 0;
BEGIN
  IF NOT public.can_manage_associates(p_group_id) THEN RAISE EXCEPTION 'Sem permissão para importar no Associados'; END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    line := (r->>'line')::int;
    BEGIN
      item := NULL;
      IF r ? 'itemId' THEN
        SELECT * INTO item FROM public.control_items WHERE id = (r->>'itemId')::uuid AND group_id = p_group_id;
        IF item.id IS NULL THEN RAISE EXCEPTION 'item não encontrado'; END IF;
      ELSE
        SELECT * INTO item FROM public.control_items
        WHERE group_id = p_group_id AND public.import_name_key(name) = public.import_name_key(r->>'name');
      END IF;
      IF item.id IS NULL THEN
        PERFORM public.control_item_create(
          p_group_id, r->>'name', (r->>'kind')::public.control_item_kind,
          (r->>'directorate')::public.directorate, r->'audiences', (r->>'validityMonths')::int,
          COALESCE((r->>'removeOnLeave')::boolean, false),
          COALESCE((r->>'valueKind')::public.control_value_kind, 'situacao'),
          COALESCE((r->>'allowNo')::boolean, false)
        );
        created := created + 1;
      ELSE
        PERFORM public.control_item_update(
          item.id, item.name, COALESCE((r->>'kind')::public.control_item_kind, item.kind),
          COALESCE((r->>'directorate')::public.directorate, item.directorate), r->'audiences',
          COALESCE((r->>'validityMonths')::int, item.validity_months),
          COALESCE((r->>'removeOnLeave')::boolean, item.remove_on_leave), item.active,
          COALESCE((r->>'valueKind')::public.control_value_kind, item.value_kind),
          COALESCE((r->>'allowNo')::boolean, item.allow_no)
        );
        updated := updated + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'itens-controle.csv, linha %: %', line, SQLERRM;
    END;
  END LOOP;
  RETURN jsonb_build_object('created', created, 'updated', updated);
END;
$$;


--
-- Name: import_control_relative(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_control_relative(p_group_id uuid, p_row jsonb) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare youth uuid; found uuid; total int;
begin
  if p_row ? 'relativeId' then
    select id into found from public.relatives where id = (p_row->>'relativeId')::uuid and group_id = p_group_id;
    if found is null then raise exception 'responsável não encontrado'; end if;
    return found;
  end if;
  if public.import_text(p_row, 'youth') is not null then
    youth := public.import_find_associate(p_group_id, null, public.import_text(p_row, 'youth'), public.import_date(p_row, 'youthBirth'));
    if youth is null then raise exception 'jovem "%" não encontrado', public.import_text(p_row, 'youth'); end if;
  end if;
  select count(*), min(r.id::text)::uuid into total, found from public.relatives r
  where r.group_id = p_group_id and public.import_name_key(r.name) = public.import_name_key(p_row->>'relative')
    and (youth is null or exists (select 1 from public.relative_links l where l.relative_id = r.id and l.associate_id = youth));
  if total = 0 then raise exception 'responsável "%" não encontrado', p_row->>'relative'; end if;
  if total > 1 then raise exception 'há % responsáveis "%": informe o jovem', total, p_row->>'relative'; end if;
  return found;
end;
$$;


--
-- Name: import_controls(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_controls(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  r jsonb;
  c jsonb;
  line int;
  person uuid;
  relative uuid;
  item public.control_items%rowtype;
  cur public.control_statuses%rowtype;
  status public.control_status;
  keeps boolean;
  cells int := 0;
  people int := 0;
BEGIN
  IF NOT public.can_manage_associates(p_group_id) THEN RAISE EXCEPTION 'Sem permissão para importar no Associados'; END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    line := (r->>'line')::int;
    BEGIN
      person := NULL;
      relative := NULL;
      IF r->>'audience' = 'responsavel' THEN relative := public.import_control_relative(p_group_id, r);
      ELSE person := public.import_cited_associate(p_group_id, r);
      END IF;
      FOR c IN SELECT value FROM jsonb_array_elements(COALESCE(r->'cells', '[]'::jsonb)) LOOP
        item := NULL;
        IF c ? 'itemId' THEN
          SELECT * INTO item FROM public.control_items WHERE id = (c->>'itemId')::uuid AND group_id = p_group_id;
        ELSE
          SELECT * INTO item FROM public.control_items
          WHERE group_id = p_group_id AND public.import_name_key(name) = public.import_name_key(c->>'item');
        END IF;
        IF item.id IS NULL THEN RAISE EXCEPTION 'item "%" não encontrado', c->>'item'; END IF;
        cur := NULL;
        SELECT * INTO cur FROM public.control_statuses
        WHERE item_id = item.id AND (associate_id = person OR relative_id = relative);
        status := (c->>'status')::public.control_status;
        keeps := status IS NULL OR status = 'ok';
        BEGIN
          IF person IS NOT NULL THEN
            PERFORM public.control_status_set(person, item.id, status,
              COALESCE(
                public.import_date(c, 'statusDate'),
                CASE
                  WHEN item.value_kind = 'data_etapa' AND status = 'ok' THEN cur.status_date
                  WHEN status IS NOT DISTINCT FROM cur.status THEN cur.status_date
                END
              ),
              CASE WHEN c ? 'validUntil' THEN public.import_date(c, 'validUntil')
                WHEN item.value_kind = 'data' AND keeps THEN cur.valid_until END,
              COALESCE(public.import_text(c, 'note'), cur.note),
              COALESCE((c->>'year')::int, CASE WHEN keeps THEN cur.value_year END));
          ELSE
            PERFORM public.control_status_set_relative(relative, item.id, status,
              COALESCE(
                public.import_date(c, 'statusDate'),
                CASE
                  WHEN item.value_kind = 'data_etapa' AND status = 'ok' THEN cur.status_date
                  WHEN status IS NOT DISTINCT FROM cur.status THEN cur.status_date
                END
              ),
              CASE WHEN c ? 'validUntil' THEN public.import_date(c, 'validUntil')
                WHEN item.value_kind = 'data' AND keeps THEN cur.valid_until END,
              COALESCE(public.import_text(c, 'note'), cur.note),
              COALESCE((c->>'year')::int, CASE WHEN keeps THEN cur.value_year END));
          END IF;
        EXCEPTION WHEN OTHERS THEN
          RAISE EXCEPTION '%: %', item.name, SQLERRM;
        END;
        cells := cells + 1;
      END LOOP;
      people := people + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'controle.csv, linha %: %', line, SQLERRM;
    END;
  END LOOP;
  RETURN jsonb_build_object('updated', people, 'cells', cells);
END;
$$;


--
-- Name: import_date(jsonb, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_date(p_row jsonb, p_key text) RETURNS date
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select (public.import_text(p_row, p_key))::date;
$$;


--
-- Name: import_find_associate(uuid, uuid, text, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_find_associate(p_group_id uuid, p_id uuid, p_name text, p_birth date) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  key text := public.import_name_key(p_name);
  found uuid;
  candidates int;
  exact int;
  undated int;
begin
  if p_id is not null then
    select id into found from public.associates where id = p_id and group_id = p_group_id;
    if found is null then raise exception 'id % não encontrado no app', p_id; end if;
    return found;
  end if;
  if key = '' then return null; end if;
  select count(*), count(*) filter (where birth_date = p_birth), count(*) filter (where birth_date is null)
  into candidates, exact, undated
  from public.associates where group_id = p_group_id and public.import_name_key(name) = key;
  if p_birth is not null then
    if exact > 1 then raise exception 'há % pessoas "%" com o mesmo nascimento', exact, p_name; end if;
    if exact = 1 then
      select id into found from public.associates where group_id = p_group_id and public.import_name_key(name) = key and birth_date = p_birth;
      return found;
    end if;
    if undated > 1 then raise exception 'há % pessoas "%" sem nascimento no app: informe o id', undated, p_name; end if;
    if undated = 1 and candidates = 1 then
      select id into found from public.associates where group_id = p_group_id and public.import_name_key(name) = key;
      return found;
    end if;
    return null;
  end if;
  if candidates > 1 then raise exception 'há % pessoas "%": informe o nascimento ou o id', candidates, p_name; end if;
  select id into found from public.associates where group_id = p_group_id and public.import_name_key(name) = key;
  return found;
end;
$$;


--
-- Name: import_functions(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_functions(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  person uuid;
  section_id uuid;
  kind public.associate_function_kind;
  f public.associate_functions%rowtype;
  new_id uuid;
  created int := 0;
  updated int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para importar no Associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person := public.import_cited_associate(p_group_id, r);
      kind := (r->>'kind')::public.associate_function_kind;
      section_id := case when public.import_text(r, 'section') is not null then public.import_section_by_name(p_group_id, public.import_text(r, 'section')) end;
      if r ? 'functionId' then
        select * into f from public.associate_functions where id = (r->>'functionId')::uuid and associate_id = person;
        if f.id is null then raise exception 'função não encontrada'; end if;
        perform public.associates_update_function(f.id, f.kind, f.section_id, coalesce(public.import_text(r, 'title'), f.title),
          coalesce(public.import_date(r, 'started'), f.started_on), coalesce(public.import_date(r, 'ended'), f.ended_on),
          coalesce((r->>'elected')::boolean, f.elected));
        updated := updated + 1;
      else
        new_id := public.associates_add_function(person, kind, public.import_text(r, 'title'), public.import_date(r, 'started'),
          section_id, coalesce((r->>'elected')::boolean, false));
        if public.import_date(r, 'ended') is not null then
          perform public.associates_update_function(new_id, kind, section_id, public.import_text(r, 'title'), public.import_date(r, 'started'),
            public.import_date(r, 'ended'), coalesce((r->>'elected')::boolean, false));
        end if;
        created := created + 1;
      end if;
    exception when others then
      raise exception 'funcoes.csv, linha %: %', line, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;


--
-- Name: import_inventory_family(uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_inventory_family(p_group_id uuid, p_code text, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare found uuid;
begin
  if p_name is null then return null; end if;
  select id into found from public.inventory_families where group_id = p_group_id and public.import_name_key(name) = public.import_name_key(p_name);
  return coalesce(found, public.inventory_save_family(p_group_id, null, p_name, p_code));
end;
$$;


--
-- Name: import_inventory_location(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_inventory_location(p_group_id uuid, p_path text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare part text; parent uuid; found uuid;
begin
  for part in select btrim(value) from regexp_split_to_table(p_path, '\s*[›>]\s*') value where btrim(value) <> '' loop
    select id into found from public.inventory_locations
    where group_id = p_group_id and parent_id is not distinct from parent and public.import_name_key(name) = public.import_name_key(part);
    parent := coalesce(found, public.inventory_save_location(p_group_id, null, parent, part, null));
  end loop;
  if parent is null then raise exception 'divisão vazia'; end if;
  return parent;
end;
$$;


--
-- Name: import_inventory_lots(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_inventory_lots(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  material uuid;
  location uuid;
  y record;
  lots int := 0;
  counts int := 0;
begin
  if not public.can_manage_inventory(p_group_id) then raise exception 'Sem permissão para importar no Inventário'; end if;
  perform public.import_inventory_wipe(p_group_id);
  perform set_config('inventory.channel', 'importacao', true);
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      location := public.import_inventory_location(p_group_id, r->>'location');
      material := public.import_inventory_material(p_group_id, r, 'lot');
      if coalesce((r->>'quantity')::int, 0) > 0 then
        perform public.inventory_add_lot(material, location, (r->>'quantity')::int, (r->>'condition')::public.inventory_condition,
          (r->>'unitValue')::bigint, public.import_date(r, 'expires'), null, 'nao_informada', null, null, public.import_text(r, 'notes'),
          public.import_text(r, 'variant'));
        lots := lots + 1;
      end if;
      for y in select key, value from jsonb_each_text(coalesce(r->'counts', '{}'::jsonb)) loop
        perform public.inventory_record_count(material, location, y.key::int, y.value::int, 'Importação CSV');
        counts := counts + 1;
      end loop;
    exception when others then
      raise exception 'inventario-lotes.csv, linha %: %', line, sqlerrm;
    end;
  end loop;
  perform set_config('inventory.channel', '', true);
  return jsonb_build_object('lots', lots, 'counts', counts);
end;
$$;


--
-- Name: import_inventory_material(uuid, jsonb, public.inventory_tracking); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_inventory_material(p_group_id uuid, p_row jsonb, p_tracking public.inventory_tracking) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.inventory_materials%rowtype;
begin
  select * into m from public.inventory_materials where group_id = p_group_id and public.import_name_key(name) = public.import_name_key(p_row->>'material');
  if m.id is not null then
    if m.tracking <> p_tracking then raise exception '% já é material %', m.name, case m.tracking when 'lot' then 'por quantidade' else 'por peça' end; end if;
    return m.id;
  end if;
  return public.inventory_save_material(p_group_id, null,
    public.import_inventory_family(p_group_id, public.import_text(p_row, 'familyCode'), public.import_text(p_row, 'family')),
    p_row->>'material', p_tracking, coalesce((p_row->>'consumable')::boolean, false), (p_row->>'minimum')::int,
    public.import_text(p_row, 'materialDescription'));
end;
$$;


--
-- Name: import_inventory_units(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_inventory_units(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  units int := 0;
begin
  if not public.can_manage_inventory(p_group_id) then raise exception 'Sem permissão para importar no Inventário'; end if;
  perform set_config('inventory.channel', 'importacao', true);
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      perform public.inventory_add_unit(public.import_inventory_material(p_group_id, r, 'unit'),
        public.import_inventory_location(p_group_id, r->>'location'), public.import_text(r, 'tag'), public.import_text(r, 'legacyCode'),
        public.import_text(r, 'description'), (r->>'condition')::public.inventory_condition, (r->>'unitValue')::bigint, null,
        'nao_informada', null, null, public.import_text(r, 'notes'));
      units := units + 1;
    exception when others then
      raise exception 'inventario-pecas.csv, linha %: %', line, sqlerrm;
    end;
  end loop;
  perform set_config('inventory.channel', '', true);
  return jsonb_build_object('units', units);
end;
$$;


--
-- Name: import_inventory_wipe(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_inventory_wipe(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare app int;
begin
  select count(*) into app from public.inventory_movements where group_id = p_group_id and channel <> 'importacao';
  if app > 0 then
    raise exception 'O inventário já tem % registros feitos no app: a carga por CSV só substitui um inventário vazio ou carregado por CSV', app;
  end if;
  delete from public.inventory_movements where group_id = p_group_id;
  delete from public.inventory_counts where group_id = p_group_id;
  delete from public.inventory_lots where group_id = p_group_id;
  delete from public.inventory_units where group_id = p_group_id;
  delete from public.inventory_materials where group_id = p_group_id;
  delete from public.inventory_families where group_id = p_group_id;
  while exists (select 1 from public.inventory_locations where group_id = p_group_id) loop
    delete from public.inventory_locations l where l.group_id = p_group_id
      and not exists (select 1 from public.inventory_locations c where c.parent_id = l.id);
  end loop;
end;
$$;


--
-- Name: import_ledger_entries(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_ledger_entries(p_group_id uuid, p_rows jsonb) RETURNS jsonb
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
          'description', split->>'description', 'associate_id', associate_id));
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


--
-- Name: import_ledger_entries_guard(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_ledger_entries_guard(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.can_admin_finance(p_group_id) then raise exception 'Importar lançamentos é do administrador do Financeiro'; end if;
end;
$$;


--
-- Name: import_life(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_life(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  x jsonb;
  line int;
  person uuid;
  old record;
  people int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para importar no Associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person := public.import_cited_associate(p_group_id, r);

      if r ? 'periods' then
        for old in select id from public.associate_life_periods where associate_id = person loop
          perform public.life_period_delete(old.id);
        end loop;
        if jsonb_array_length(r->'periods') > 0 then perform public.life_periods_add(person, r->'periods', 'planilha'); end if;
      end if;

      if r ? 'exclusions' then
        for old in select id from public.associate_life_exclusions where associate_id = person loop
          perform public.life_exclusion_delete(old.id);
        end loop;
        for x in select value from jsonb_array_elements(r->'exclusions') loop
          perform public.life_exclusion_save(person, null, (x->>'started_on')::date, (x->>'ended_on')::date, x->>'reason', x->>'note');
        end loop;
      end if;

      if r ? 'events' then
        for old in select id from public.associate_life_events where associate_id = person loop
          perform public.life_event_delete(old.id);
        end loop;
        for x in select value from jsonb_array_elements(r->'events') loop
          perform public.life_event_save(person, null, (x->>'date')::date, x->>'title', x->>'description');
        end loop;
      end if;

      if r ? 'stars' then
        for old in select star from public.associate_stars where associate_id = person loop
          perform public.life_star_deliver(person, old.star, null);
          perform public.life_star_set_branch(person, old.star, null);
        end loop;
        for x in select value from jsonb_array_elements(r->'stars') loop
          if public.import_text(x, 'branch') is not null then
            perform public.life_star_set_branch(person, (x->>'star')::int, (x->>'branch')::public.scout_branch);
          end if;
          if public.import_text(x, 'delivered') is not null then
            perform public.life_star_deliver(person, (x->>'star')::int, (x->>'delivered')::date);
          end if;
        end loop;
      end if;

      if r ? 'notes' then perform public.life_notes_set(person, r->>'notes'); end if;
      people := people + 1;
    exception when others then
      raise exception 'vida-escoteira.csv, linha %: %', line, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('people', people);
end;
$$;


--
-- Name: import_name_key(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_name_key(p_text text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select regexp_replace(trim(public.inventory_search_normalize(p_text)), '\s+', ' ', 'g');
$$;


--
-- Name: import_patrol(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_patrol(p_section_id uuid, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare found uuid;
begin
  select id into found from public.patrols
  where section_id = p_section_id and public.import_name_key(name) = public.import_name_key(p_name);
  return coalesce(found, public.create_patrol(p_section_id, p_name));
end;
$$;


--
-- Name: import_people(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_people(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  a public.associates%rowtype;
  person_id uuid;
  branch public.scout_branch;
  section_id uuid;
  patrol_id uuid;
  created int := 0;
  updated int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para importar no Associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person_id := public.import_find_associate(p_group_id, (r->>'id')::uuid, r->>'name', public.import_date(r, 'birth'));

      if person_id is null then
        branch := (r->>'branch')::public.scout_branch;
        if branch is null then raise exception 'ramo é obrigatório para cadastrar'; end if;
        section_id := case when public.import_text(r, 'section') is not null then public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
        patrol_id := case when section_id is not null and public.import_text(r, 'patrol') is not null then public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
        person_id := public.associates_create(p_group_id, r->>'name', branch, section_id, patrol_id,
          public.import_date(r, 'birth'), public.import_date(r, 'promise'), public.import_date(r, 'joined'), public.import_text(r, 'notes'));
        if public.import_text(r, 'nickname') is not null or r ? 'registration' then
          select * into a from public.associates where id = person_id;
          perform public.associates_update(person_id, a.name, a.birth_date, a.promise_date, a.joined_on, a.notes,
            coalesce((r->>'registration')::public.associate_registration, a.registration), public.import_text(r, 'nickname'));
        end if;
        if r->>'situation' = 'desligado' then
          perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
        end if;
        created := created + 1;
        continue;
      end if;

      select * into a from public.associates where id = person_id;
      branch := coalesce((r->>'branch')::public.scout_branch, a.branch);
      -- Seção e patrulha: a pré-visualização sempre manda as duas chaves (null = sem); sem a chave, ficam as atuais.
      section_id := case
        when not r ? 'section' then a.section_id
        when public.import_text(r, 'section') is null then null
        else public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
      patrol_id := case
        when not r ? 'patrol' then a.patrol_id
        when public.import_text(r, 'patrol') is null or section_id is null then null
        else public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
      perform public.associates_update(person_id,
        coalesce(public.import_text(r, 'name'), a.name),
        coalesce(public.import_date(r, 'birth'), a.birth_date),
        coalesce(public.import_date(r, 'promise'), a.promise_date),
        coalesce(public.import_date(r, 'joined'), a.joined_on),
        coalesce(public.import_text(r, 'notes'), a.notes),
        coalesce((r->>'registration')::public.associate_registration, a.registration),
        coalesce(public.import_text(r, 'nickname'), a.nickname),
        branch, section_id, patrol_id);
      -- Com uma única movimentação (a entrada do cadastro), ela acompanha a data de entrada corrigida.
      if public.import_date(r, 'joined') is not null
        and (select count(*) from public.associate_movements where associate_id = person_id) = 1 then
        update public.associate_movements set movement_date = public.import_date(r, 'joined')
        where associate_id = person_id and kind = 'entrada' and movement_date <> public.import_date(r, 'joined');
      end if;
      if r->>'situation' = 'desligado' and a.active then
        perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
      end if;
      updated := updated + 1;
    exception when others then
      raise exception 'pessoas.csv, linha %: %', line, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;


--
-- Name: import_relatives(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_relatives(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  youth uuid;
  rel_assoc uuid;
  rel public.relatives%rowtype;
  link public.relative_links%rowtype;
  total int;
  kinship public.relative_kinship;
  note text;
  created int := 0;
  updated int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para importar no Associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      youth := public.import_cited_associate(p_group_id, r);
      kinship := (r->>'kinship')::public.relative_kinship;
      note := public.import_text(r, 'kinshipNote');
      rel_assoc := null;
      if r ? 'relativeAssociateId' then
        select id into rel_assoc from public.associates where id = (r->>'relativeAssociateId')::uuid and group_id = p_group_id;
        if rel_assoc is null then raise exception 'associado do responsável não encontrado'; end if;
      elsif public.import_text(r, 'relativeAssociate') is not null then
        rel_assoc := public.import_find_associate(p_group_id, null, public.import_text(r, 'relativeAssociate'), null);
        if rel_assoc is null then raise exception 'associado "%" não encontrado', public.import_text(r, 'relativeAssociate'); end if;
      end if;

      rel := null;
      if r ? 'relativeId' then
        select * into rel from public.relatives where id = (r->>'relativeId')::uuid and group_id = p_group_id;
        if rel.id is null then raise exception 'responsável não encontrado'; end if;
      else
        select count(*) into total from public.relatives
        where group_id = p_group_id and public.import_name_key(name) = public.import_name_key(r->>'relative');
        if total > 1 then raise exception 'há % responsáveis "%" no app', total, r->>'relative'; end if;
        select * into rel from public.relatives
        where group_id = p_group_id and public.import_name_key(name) = public.import_name_key(r->>'relative');
        if rel.id is null and rel_assoc is not null then
          select * into rel from public.relatives where group_id = p_group_id and associate_id = rel_assoc order by created_at limit 1;
        end if;
      end if;

      if rel.id is null then
        rel.id := public.relatives_create(youth, r->>'relative', kinship, note, coalesce((r->>'legal')::boolean, false),
          coalesce((r->>'financial')::boolean, false), rel_assoc);
        if public.import_text(r, 'notes') is not null then
          perform public.relatives_rename(rel.id, r->>'relative', rel_assoc, public.import_text(r, 'notes'));
        end if;
        created := created + 1;
        continue;
      end if;

      select * into link from public.relative_links where associate_id = youth and relative_id = rel.id;
      if link.id is null then
        perform public.relatives_link(youth, rel.id, kinship, note, coalesce((r->>'legal')::boolean, false), coalesce((r->>'financial')::boolean, false));
        created := created + 1;
      else
        perform public.relatives_update_link(link.id, kinship,
          coalesce(note, case when kinship = link.kinship then link.kinship_note end),
          coalesce((r->>'legal')::boolean, link.legal), coalesce((r->>'financial')::boolean, link.financial));
        updated := updated + 1;
      end if;
      if (rel_assoc is not null and rel_assoc is distinct from rel.associate_id)
        or (public.import_text(r, 'notes') is not null and public.import_text(r, 'notes') is distinct from rel.notes) then
        perform public.relatives_rename(rel.id, rel.name, coalesce(rel_assoc, rel.associate_id), coalesce(public.import_text(r, 'notes'), rel.notes));
      end if;
    exception when others then
      raise exception 'responsaveis.csv, linha %: %', line, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;


--
-- Name: import_section(uuid, public.scout_branch, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_section(p_group_id uuid, p_branch public.scout_branch, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare found uuid;
begin
  select id into found from public.sections
  where group_id = p_group_id and branch = p_branch and public.import_name_key(name) = public.import_name_key(p_name);
  return coalesce(found, public.create_section(p_group_id, p_branch, p_name));
end;
$$;


--
-- Name: import_section_by_name(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_section_by_name(p_group_id uuid, p_name text) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare found uuid; total int;
begin
  select count(*), min(id::text)::uuid into total, found from public.sections
  where group_id = p_group_id and branch <> 'adulto' and public.import_name_key(name) = public.import_name_key(p_name);
  if total = 0 then raise exception 'seção "%" não cadastrada', p_name; end if;
  if total > 1 then raise exception 'há % seções "%" em ramos diferentes', total, p_name; end if;
  return found;
end;
$$;


--
-- Name: import_sections(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_sections(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  branch public.scout_branch;
  section_id uuid;
  patrol_id uuid;
  current_active boolean;
  current_name text;
  changed int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para importar no Associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      branch := (r->>'branch')::public.scout_branch;
      section_id := public.import_section(p_group_id, branch, public.import_text(r, 'section'));
      if public.import_text(r, 'patrol') is not null then
        patrol_id := public.import_patrol(section_id, public.import_text(r, 'patrol'));
        if r ? 'active' then
          select active, name into current_active, current_name from public.patrols where id = patrol_id;
          if current_active is distinct from (r->>'active')::boolean then
            perform public.update_patrol(patrol_id, current_name, (r->>'active')::boolean);
          end if;
        end if;
      elsif r ? 'active' then
        select active, name into current_active, current_name from public.sections where id = section_id;
        if current_active is distinct from (r->>'active')::boolean then
          perform public.update_section(section_id, current_name, (r->>'active')::boolean);
        end if;
      end if;
      changed := changed + 1;
    exception when others then
      raise exception 'secoes.csv, linha %: %', line, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('rows', changed);
end;
$$;


--
-- Name: import_statement_lines(uuid, uuid, jsonb, text, date, date, bigint, bigint, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_statement_lines(p_account_id uuid, p_profile_id uuid, p_profile_settings jsonb, p_file_name text, p_period_from date, p_period_to date, p_opening_balance_cents bigint, p_closing_balance_cents bigint, p_lines jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  account_group uuid;
  account_active boolean;
  used_settings jsonb := p_profile_settings;
  line jsonb;
  idx bigint;
  total int;
  inserted int;
  skipped int;
  first_date date;
  last_date date;
  new_import_id uuid;
begin
  select group_id, active into account_group, account_active from public.accounts where id = p_account_id;
  if account_group is null or not public.can_edit_group(account_group) then raise exception 'Conta não encontrada ou sem permissão'; end if;
  if not account_active then raise exception 'A conta está inativa'; end if;

  if p_profile_id is not null then
    select coalesce(used_settings, p.settings) into used_settings from public.import_profiles p where p.id = p_profile_id and p.group_id = account_group;
    if not found then raise exception 'Perfil de importação inválido'; end if;
  end if;
  if used_settings is not null and jsonb_typeof(used_settings) <> 'object' then raise exception 'Configurações do perfil inválidas'; end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Nenhuma linha para importar'; end if;
  total := jsonb_array_length(p_lines);
  if total > 10000 then raise exception 'Arquivo grande demais: importe no máximo 10.000 linhas por vez'; end if;

  for line, idx in select value, ordinality from jsonb_array_elements(p_lines) with ordinality
  loop
    if jsonb_typeof(line) <> 'object' then raise exception 'Linha %: formato inválido', idx; end if;
    if jsonb_typeof(line->'date') is distinct from 'string' or (line->>'date') !~ '^\d{4}-\d{2}-\d{2}$'
      or not pg_input_is_valid(line->>'date', 'date') then
      raise exception 'Linha %: data inválida', idx;
    end if;
    if (case when jsonb_typeof(line->'amountCents') = 'number' and pg_input_is_valid(line->>'amountCents', 'bigint')
      then (line->>'amountCents')::bigint = 0 else true end) then
      raise exception 'Linha %: valor inválido (centavos inteiros, diferente de zero)', idx;
    end if;
    if jsonb_typeof(line->'description') is distinct from 'string' or char_length(trim(line->>'description')) not between 1 and 500 then
      raise exception 'Linha %: histórico obrigatório (até 500 caracteres)', idx;
    end if;
    if exists (select 1 from unnest(array['kind', 'counterparty', 'externalId', 'payee']) k
      where line ? k and jsonb_typeof(line->k) <> 'null' and (jsonb_typeof(line->k) <> 'string' or char_length(line->>k) > 200)) then
      raise exception 'Linha %: tipo, favorecido ou identificador inválido (texto de até 200 caracteres)', idx;
    end if;
    if exists (select 1 from unnest(array['trnType', 'checkNumber', 'reference']) k
      where line ? k and jsonb_typeof(line->k) <> 'null' and (jsonb_typeof(line->k) <> 'string' or char_length(line->>k) > case k when 'trnType' then 20 else 60 end)) then
      raise exception 'Linha %: TRNTYPE, CHECKNUM ou REFNUM inválido', idx;
    end if;
    if line ? 'skip' and jsonb_typeof(line->'skip') not in ('boolean', 'null') then raise exception 'Linha %: skip inválido', idx; end if;
    if line ? 'balanceCents' and jsonb_typeof(line->'balanceCents') <> 'null'
      and (jsonb_typeof(line->'balanceCents') <> 'number' or not pg_input_is_valid(line->>'balanceCents', 'bigint')) then
      raise exception 'Linha %: saldo inválido (centavos inteiros)', idx;
    end if;
  end loop;

  select min((value->>'date')::date), max((value->>'date')::date) into first_date, last_date from jsonb_array_elements(p_lines);
  if coalesce(p_period_from, first_date) > coalesce(p_period_to, last_date) then raise exception 'Período inválido'; end if;

  insert into public.statement_imports(group_id, account_id, profile_id, profile_settings, file_name, imported_by,
    period_from, period_to, opening_balance_cents, closing_balance_cents)
  values (account_group, p_account_id, p_profile_id, used_settings, coalesce(nullif(trim(p_file_name), ''), 'extrato'), auth.uid(),
    coalesce(p_period_from, first_date), coalesce(p_period_to, last_date), p_opening_balance_cents, p_closing_balance_cents)
  returning id into new_import_id;

  with input as (
    select t.ord,
      (t.v->>'date')::date as line_date,
      (t.v->>'amountCents')::bigint as amount_cents,
      trim(t.v->>'description') as description,
      nullif(trim(t.v->>'kind'), '') as kind,
      nullif(trim(t.v->>'counterparty'), '') as counterparty,
      nullif(trim(t.v->>'externalId'), '') as external_id,
      (t.v->>'balanceCents')::bigint as balance_cents,
      upper(nullif(trim(t.v->>'trnType'), '')) as trn_type,
      nullif(trim(t.v->>'checkNumber'), '') as check_number,
      nullif(trim(t.v->>'reference'), '') as reference,
      nullif(trim(t.v->>'payee'), '') as payee,
      coalesce((t.v->>'skip')::boolean, false) as skip
    from jsonb_array_elements(p_lines) with ordinality as t(v, ord)
  ), numbered as (
    select input.*, row_number() over (
      partition by line_date, amount_cents, public.statement_description_key(description) order by ord) as occurrence
    from input
  )
  insert into public.statement_lines(group_id, account_id, import_id, line_date, description, kind, counterparty,
    external_id, amount_cents, balance_cents, fingerprint, trn_type, check_number, reference, payee)
  select account_group, p_account_id, new_import_id, line_date, description, kind, counterparty,
    external_id, amount_cents, balance_cents,
    public.statement_line_fingerprint(p_account_id, line_date, amount_cents, description, occurrence::int),
    trn_type, check_number, reference, payee
  from numbered where not skip order by ord
  on conflict do nothing;
  get diagnostics inserted = row_count;
  select count(*) into skipped from jsonb_array_elements(p_lines) v where coalesce((v->>'skip')::boolean, false);

  update public.statement_imports set line_count = inserted, duplicate_count = total - skipped - inserted where id = new_import_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account_group, auth.uid(), 'statement.imported', 'statement_import', new_import_id::text,
    jsonb_build_object('account_id', p_account_id, 'profile_id', p_profile_id, 'file_name', p_file_name,
      'period_from', coalesce(p_period_from, first_date), 'period_to', coalesce(p_period_to, last_date),
      'inserted', inserted, 'skipped_duplicates', total - skipped - inserted, 'skipped_by_user', skipped));

  return jsonb_build_object('import_id', new_import_id, 'inserted', inserted, 'skipped_duplicates', total - skipped - inserted,
    'skipped_by_user', skipped);
end;
$_$;


--
-- Name: import_task_events(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_task_events(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_organizer uuid;
  v_event uuid;
  v_saved uuid;
  v_code text;
  created integer := 0;
  updated integer := 0;
  organizers integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam eventos'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception 'não há Programa de Grupo de %', r->>'year'; end if;
      select id into v_organizer from public.task_organizers
      where group_id = p_group_id and lower(name) = lower(trim(r->>'organizer'));
      if v_organizer is null then
        v_organizer := public.task_organizer_save(p_group_id, null, trim(r->>'organizer'), null, true, false);
        organizers := organizers + 1;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_event := nullif(r->>'id', '')::uuid;
      if v_event is null and v_code is not null then
        select e.id into v_event from public.task_events e where e.plan_id = v_plan and lower(e.import_code) = lower(v_code);
      end if;
      if v_event is null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(trim(r->>'title')) and e.starts_on = (r->>'starts_on')::date
          and (v_code is null or e.import_code is null);
      end if;
      v_saved := public.task_event_save(p_group_id, v_event, v_plan, v_organizer, r->>'title', r->>'short',
        (r->>'starts_on')::date, nullif(r->>'ends_on', '')::date, r->>'time_text', r->>'location', r->>'theme',
        coalesce((r->>'highlight')::boolean, false), nullif(r->>'registration_until', '')::date, r->>'link',
        coalesce((r->>'attendance')::boolean, false), r->>'notes',
        coalesce(array(select jsonb_array_elements_text(r->'section_ids'))::uuid[], '{}'));
      if v_code is not null then
        update public.task_events set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      if v_event is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception 'acoes-eventos.csv, linha %: %', r->>'line', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
end;
$$;


--
-- Name: import_task_new_areas(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_task_new_areas(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  field text;
  ref jsonb;
  refs jsonb;
  v_name text;
  area uuid;
  out jsonb := '[]'::jsonb;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam ações'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    field := case when r ? 'refs' then 'refs' when r ? 'responsibles' then 'responsibles' end;
    if field is null or jsonb_typeof(r->field) <> 'array'
      or not exists (select 1 from jsonb_array_elements(r->field) e where e.value ? 'new_area') then
      out := out || jsonb_build_array(r);
      continue;
    end if;
    refs := '[]'::jsonb;
    for ref in select value from jsonb_array_elements(r->field) loop
      if ref ? 'new_area' then
        v_name := public.tasks_clean(ref->>'new_area');
        if v_name is null or length(v_name) > 40 then raise exception 'área nova sem sigla válida'; end if;
        select a.id into area from public.task_areas a
        where a.group_id = p_group_id and (lower(a.short) = lower(v_name) or lower(a.name) = lower(v_name))
        order by lower(a.short) = lower(v_name) desc limit 1;
        if area is null then
          insert into public.task_areas(group_id, name, short, position)
          values (p_group_id, v_name, v_name,
            (select coalesce(max(position), -1) + 1 from public.task_areas where group_id = p_group_id))
          returning id into area;
          perform public.tasks_audit(p_group_id, 'task_area.saved', 'task_area', area,
            jsonb_build_object('name', v_name, 'short', v_name, 'members', '[]'::jsonb, 'reason', 'importação'));
        end if;
        ref := jsonb_build_object('area_id', area);
      end if;
      if not refs @> jsonb_build_array(ref) then refs := refs || jsonb_build_array(ref); end if;
    end loop;
    out := out || jsonb_build_array(jsonb_set(r, array[field], refs));
  end loop;
  return out;
end;
$$;


--
-- Name: import_task_plans(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_task_plans(p_group_id uuid, p_rows jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  y integer;
  created integer := 0;
begin
  for y in select distinct (r->>'year')::integer from jsonb_array_elements(p_rows) r
    where nullif(r->>'year', '') is not null loop
    if not exists (select 1 from public.task_plans where group_id = p_group_id and year = y) then
      perform public.task_plan_save(p_group_id, null, y, null, make_date(y - 1, 11, 1), 'rascunho', null);
      created := created + 1;
    end if;
  end loop;
  return created;
end;
$$;


--
-- Name: import_task_responsible_aliases(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_task_responsible_aliases(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  ref jsonb;
  saved integer := 0;
  before jsonb;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam ações'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    if nullif(trim(r->>'source_key'), '') is null or nullif(trim(r->>'source'), '') is null then
      raise exception 'acoes-responsaveis: texto do responsável vazio';
    end if;
    if jsonb_typeof(coalesce(r->'refs', '[]')) <> 'array' then
      raise exception 'acoes-responsaveis: vínculo inválido de "%"', r->>'source';
    end if;
    for ref in select value from jsonb_array_elements(coalesce(r->'refs', '[]')) loop
      if ref ? 'area_id' then
        if not exists (select 1 from public.task_areas where id = (ref->>'area_id')::uuid and group_id = p_group_id) then
          raise exception 'acoes-responsaveis: área não encontrada em "%"', r->>'source';
        end if;
      elsif ref ? 'associate_id' then
        if not exists (select 1 from public.associates where id = (ref->>'associate_id')::uuid and group_id = p_group_id
          and branch = 'adulto') then
          raise exception 'acoes-responsaveis: só adultos do grupo podem ser responsáveis ("%")', r->>'source';
        end if;
      elsif not coalesce((ref->>'service')::boolean, false) then
        raise exception 'acoes-responsaveis: vínculo inválido de "%"', r->>'source';
      end if;
    end loop;
    select to_jsonb(a) into before from public.task_responsible_aliases a
    where a.group_id = p_group_id and a.source_key = trim(r->>'source_key');
    insert into public.task_responsible_aliases(group_id, source_key, source, refs, pending, updated_at)
    values (p_group_id, trim(r->>'source_key'), trim(r->>'source'), coalesce(r->'refs', '[]'),
      coalesce((r->>'pending')::boolean, false), now())
    on conflict (group_id, source_key) do update
      set source = excluded.source, refs = excluded.refs, pending = excluded.pending, updated_at = now();
    perform public.tasks_audit(p_group_id, 'task_responsible_alias.saved', 'task_responsible_alias', null,
      jsonb_build_object('source', trim(r->>'source'), 'before', before, 'refs', coalesce(r->'refs', '[]'),
        'pending', coalesce((r->>'pending')::boolean, false)));
    saved := saved + 1;
  end loop;
  return jsonb_build_object('vínculos de responsáveis', saved);
end;
$$;


--
-- Name: import_tasks(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_tasks(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_event uuid;
  v_task uuid;
  v_saved uuid;
  v_code text;
  v_pending text[];
  created integer := 0;
  updated integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam ações'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception 'não há Programa de Grupo de %', r->>'year'; end if;
      v_event := nullif(r->>'event_id', '')::uuid;
      if v_event is null and nullif(r->>'event_title', '') is not null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(r->>'event_title') and e.starts_on = (r->>'event_starts_on')::date;
        if v_event is null then raise exception 'evento "%" não encontrado', r->>'event_title'; end if;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_task := nullif(r->>'id', '')::uuid;
      if v_task is null and v_code is not null then
        select t.id into v_task from public.tasks t where t.plan_id = v_plan and lower(t.import_code) = lower(v_code);
      end if;
      if v_task is null then
        select t.id into v_task from public.tasks t
        where t.plan_id = v_plan and t.kind = (r->>'kind')::public.task_kind and lower(t.title) = lower(trim(r->>'title'))
          and t.event_id is not distinct from v_event and (v_code is null or t.import_code is null)
        limit 1;
      end if;
      v_pending := null;
      if r ? 'responsible_pending' then
        select coalesce(pending_fields, '{}') into v_pending from public.tasks where id = v_task;
        v_pending := array(select f from unnest(coalesce(v_pending, '{}')) f where f <> 'responsavel');
        if (r->>'responsible_pending')::boolean then v_pending := v_pending || 'responsavel'::text; end if;
      end if;
      v_saved := public.task_save(p_group_id, v_task, v_plan, (r->>'kind')::public.task_kind,
        (r->>'cadence')::public.task_cadence, r->>'title', r->>'short', v_event, nullif(r->>'starts_on', '')::date,
        nullif(r->>'due_on', '')::date, r->>'date_text',
        coalesce(array(select jsonb_array_elements_text(r->'months'))::smallint[], '{}'),
        coalesce(array(select jsonb_array_elements_text(r->'section_ids'))::uuid[], '{}'),
        nullif(r->>'remind_days', '')::int, r->>'notes', r->'responsibles', coalesce(r->'origins', '[]'),
        coalesce(nullif(r->>'unit', ''), 'grupo'), coalesce((r->>'group_line')::boolean, false),
        coalesce(array(select jsonb_array_elements_text(r->'people'))::uuid[], '{}'),
        coalesce(nullif(r->>'due_kind', ''), 'dia'), coalesce(r->'stages', '[]'), v_pending);
      if v_code is not null then
        update public.tasks set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      if v_task is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception 'acoes.csv, linha %: %', r->>'line', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('ações novas', created, 'ações atualizadas', updated);
end;
$$;


--
-- Name: import_text(jsonb, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.import_text(p_row jsonb, p_key text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select nullif(regexp_replace(trim(coalesce(p_row->>p_key, '')), '\s+', ' ', 'g'), '');
$$;


--
-- Name: inventory_add_lot(uuid, uuid, integer, public.inventory_condition, bigint, date, date, public.inventory_origin, text, text, text, text, boolean, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_add_lot(p_material_id uuid, p_location_id uuid, p_quantity integer, p_condition public.inventory_condition, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text DEFAULT NULL::text, p_for_sale boolean DEFAULT false, p_sale_price_cents bigint DEFAULT NULL::bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.inventory_materials; target public.inventory_lots; result uuid; merged boolean := false;
  sale boolean := coalesce(p_for_sale, false); price bigint := case when coalesce(p_for_sale, false) then p_sale_price_cents end;
begin
  select * into m from public.inventory_materials where id = p_material_id;
  if m.id is null or not public.can_edit_inventory(m.group_id) then raise exception 'Material não encontrado ou sem permissão'; end if;
  if m.tracking <> 'lot' then raise exception 'Este material é controlado por peça: cadastre as peças'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'A quantidade deve ser positiva'; end if;
  if p_unit_value_cents is not null and p_unit_value_cents < 0 then raise exception 'O valor não pode ser negativo'; end if;
  if sale and not public.can_manage_inventory(m.group_id) then raise exception 'Só o Editor do Inventário põe lotes à venda'; end if;
  if price is not null and price < 0 then raise exception 'O preço de venda não pode ser negativo'; end if;
  perform public.inventory_check_location(m.group_id, p_location_id);
  target := public.inventory_matching_lot(m.id, p_location_id, p_condition, p_expires_on, p_variant, null, sale, price);
  if target.id is not null then
    update public.inventory_lots set quantity = quantity + p_quantity,
      unit_value_cents = public.inventory_merged_value(unit_value_cents, quantity, p_unit_value_cents, p_quantity), updated_at = now()
    where id = target.id;
    result := target.id; merged := true;
  else
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition, unit_value_cents, expires_on, acquired_on, origin, supplier,
      invoice, notes, variant, for_sale, sale_price_cents)
    values (m.group_id, m.id, p_location_id, p_quantity, p_condition, p_unit_value_cents, p_expires_on, p_acquired_on, coalesce(p_origin, 'nao_informada'),
      public.inventory_clean(p_supplier), public.inventory_clean(p_invoice), public.inventory_clean(p_notes), public.inventory_clean(p_variant), sale, price)
    returning id into result;
  end if;
  perform public.inventory_log(m.group_id, 'entrada', m.id, result, null, p_quantity, null, p_location_id, null, p_condition, null, p_notes,
    jsonb_strip_nulls(jsonb_build_object('origin', coalesce(p_origin, 'nao_informada'), 'unit_value_cents', p_unit_value_cents, 'expires_on', p_expires_on,
      'acquired_on', p_acquired_on, 'supplier', public.inventory_clean(p_supplier), 'invoice', public.inventory_clean(p_invoice),
      'variant', public.inventory_clean(p_variant), 'merged', merged, 'for_sale', case when sale then true end, 'sale_price_cents', price,
      'from', case when merged then target.quantity end, 'to', case when merged then target.quantity + p_quantity end)));
  return result;
end;
$$;


--
-- Name: inventory_add_unit(uuid, uuid, text, text, text, public.inventory_condition, bigint, date, public.inventory_origin, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_add_unit(p_material_id uuid, p_location_id uuid, p_tag text, p_legacy_code text, p_description text, p_condition public.inventory_condition, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.inventory_materials; new_id uuid; clean_tag text;
begin
  select * into m from public.inventory_materials where id = p_material_id;
  if m.id is null or not public.can_edit_inventory(m.group_id) then raise exception 'Material não encontrado ou sem permissão'; end if;
  if m.tracking <> 'unit' then raise exception 'Este material é controlado por quantidade: cadastre um lote'; end if;
  if p_unit_value_cents is not null and p_unit_value_cents < 0 then raise exception 'O valor não pode ser negativo'; end if;
  perform public.inventory_check_location(m.group_id, p_location_id);
  clean_tag := public.inventory_check_tag(m.group_id, m.id, null, p_tag);
  insert into public.inventory_units(group_id, material_id, location_id, tag, legacy_code, description, condition, unit_value_cents, acquired_on, origin, supplier, invoice, notes)
  values (m.group_id, m.id, p_location_id, clean_tag, public.inventory_clean(p_legacy_code), public.inventory_clean(p_description), p_condition, p_unit_value_cents,
    p_acquired_on, coalesce(p_origin, 'nao_informada'), public.inventory_clean(p_supplier), public.inventory_clean(p_invoice), public.inventory_clean(p_notes))
  returning id into new_id;
  perform public.inventory_log(m.group_id, 'entrada', m.id, null, new_id, 1, null, p_location_id, null, p_condition, null, p_notes,
    jsonb_build_object('tag', clean_tag, 'origin', coalesce(p_origin, 'nao_informada'), 'unit_value_cents', p_unit_value_cents));
  return new_id;
end;
$$;


--
-- Name: inventory_adjust_lot(uuid, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_adjust_lot(p_lot_id uuid, p_quantity integer, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare lot public.inventory_lots := public.inventory_lock_lot(p_lot_id);
begin
  if p_quantity is null or p_quantity < 0 then raise exception 'Informe a quantidade contada'; end if;
  if p_quantity = lot.quantity then raise exception 'A quantidade não mudou'; end if;
  if public.inventory_clean(p_notes) is null then raise exception 'Explique o ajuste na observação'; end if;
  update public.inventory_lots set quantity = p_quantity, updated_at = now() where id = lot.id;
  perform public.inventory_log(lot.group_id, 'ajuste', lot.material_id, lot.id, null, abs(p_quantity - lot.quantity), null, null, null, null, null, p_notes,
    jsonb_build_object('from', lot.quantity, 'to', p_quantity));
end;
$$;


--
-- Name: inventory_bulk(uuid, text, jsonb, jsonb, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_bulk(p_group_id uuid, p_action text, p_targets jsonb, p_args jsonb, p_notes text DEFAULT NULL::text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  target jsonb;
  material public.inventory_materials;
  lot record;
  unit record;
  changed integer := 0;
  to_location uuid := nullif(p_args->>'to_location_id', '')::uuid;
  new_condition public.inventory_condition := nullif(p_args->>'condition', '')::public.inventory_condition;
  reason public.inventory_write_off_reason := nullif(p_args->>'reason', '')::public.inventory_write_off_reason;
  family public.inventory_families;
  done uuid[] := '{}';
begin
  if not public.can_edit_inventory(p_group_id) then raise exception 'Sem permissão para alterar o inventário'; end if;
  if p_action not in ('transferir', 'condicao', 'baixa', 'familia', 'consumivel', 'venda') then raise exception 'Ação desconhecida: %', p_action; end if;
  if jsonb_typeof(p_targets) <> 'array' or jsonb_array_length(p_targets) = 0 then raise exception 'Selecione pelo menos um material'; end if;
  if jsonb_array_length(p_targets) > 1000 then raise exception 'Selecione até 1000 linhas de cada vez'; end if;
  if p_action = 'transferir' then perform public.inventory_check_location(p_group_id, to_location); end if;
  if p_action = 'baixa' and reason is null then raise exception 'Escolha o motivo da baixa'; end if;
  if p_action = 'familia' and p_args ? 'family_id' and nullif(p_args->>'family_id', '') is not null then
    select * into family from public.inventory_families where id = (p_args->>'family_id')::uuid and group_id = p_group_id;
    if family.id is null then raise exception 'Família não encontrada'; end if;
  end if;
  if p_action = 'consumivel' and jsonb_typeof(p_args->'value') <> 'boolean' then raise exception 'Informe se é consumível'; end if;
  if p_action = 'venda' and jsonb_typeof(p_args->'value') <> 'boolean' then raise exception 'Informe se fica à venda'; end if;

  for target in select * from jsonb_array_elements(p_targets) loop
    select * into material from public.inventory_materials
    where id = (target->>'material_id')::uuid and group_id = p_group_id for update;
    if material.id is null then raise exception 'Material não encontrado'; end if;

    if p_action in ('familia', 'consumivel') then
      if material.id = any(done) then continue; end if;
      done := done || material.id;
      if p_action = 'familia' then
        if material.family_id is not distinct from family.id then continue; end if;
        if exists (select 1 from public.inventory_units u where u.material_id = material.id and u.tag is not null
                   and substr(u.tag, 6, 3) is distinct from family.code) then
          raise exception 'O material % tem peças com etiqueta de outra família: troque a família no cadastro dele', material.name;
        end if;
        perform public.inventory_save_material(p_group_id, material.id, family.id, material.name, material.tracking, material.consumable,
          material.minimum_quantity, material.description, material.active);
      else
        if material.consumable = (p_args->>'value')::boolean then continue; end if;
        if material.tracking <> 'lot' and (p_args->>'value')::boolean then
          raise exception 'O material % é controlado por peça: consumível é só por quantidade', material.name;
        end if;
        perform public.inventory_save_material(p_group_id, material.id, material.family_id, material.name, material.tracking,
          (p_args->>'value')::boolean, material.minimum_quantity, material.description, material.active);
      end if;
      changed := changed + 1;
      continue;
    end if;

    -- Ações de estoque: tudo o que o material tem naquela divisão.
    if nullif(target->>'location_id', '') is null then continue; end if;
    for lot in select id, condition, for_sale, sale_price_cents from public.inventory_lots
               where material_id = material.id and location_id = (target->>'location_id')::uuid and quantity > 0 order by id loop
      if p_action = 'venda' then
        -- Lojinha (021): cada lote da linha, com o preço que já tem
        if lot.for_sale = (p_args->>'value')::boolean then continue; end if;
        perform public.inventory_set_lot_sale(lot.id, (p_args->>'value')::boolean, lot.sale_price_cents, null);
      elsif p_action = 'transferir' then
        if to_location = (target->>'location_id')::uuid then continue; end if;
        perform public.inventory_transfer_lot(lot.id, to_location, null, p_notes);
      elsif p_action = 'condicao' then
        if lot.condition is not distinct from new_condition then continue; end if;
        perform public.inventory_set_lot_condition(lot.id, new_condition, null, p_notes);
      else
        perform public.inventory_write_off_lot(lot.id, null, reason, p_notes);
      end if;
      changed := changed + 1;
    end loop;
    if p_action = 'venda' then continue; end if;
    for unit in select id, condition from public.inventory_units
                where material_id = material.id and location_id = (target->>'location_id')::uuid and written_off_at is null order by id loop
      if p_action = 'transferir' then
        if to_location = (target->>'location_id')::uuid then continue; end if;
        perform public.inventory_transfer_unit(unit.id, to_location, p_notes);
      elsif p_action = 'condicao' then
        if unit.condition is not distinct from new_condition then continue; end if;
        perform public.inventory_set_unit_condition(unit.id, new_condition, p_notes);
      else
        perform public.inventory_write_off_unit(unit.id, reason, p_notes);
      end if;
      changed := changed + 1;
    end loop;
  end loop;
  return changed;
end;
$$;


--
-- Name: inventory_check_location(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_check_location(p_group_id uuid, p_location_id uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_location_id is null or not exists (select 1 from public.inventory_locations where id = p_location_id and group_id = p_group_id and active) then
    raise exception 'Escolha uma divisão ativa';
  end if;
end;
$$;


--
-- Name: inventory_check_tag(uuid, uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_check_tag(p_group_id uuid, p_material_id uuid, p_unit_id uuid, p_tag text) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare clean_tag text := upper(public.inventory_clean(p_tag)); family_code text;
begin
  if clean_tag is null then return null; end if;
  if clean_tag !~ '^GEAS-[0-9]{3}-[0-9]{4}$' then raise exception 'A etiqueta segue o formato GEAS-000-0000'; end if;
  select f.code into family_code from public.inventory_materials m left join public.inventory_families f on f.id = m.family_id where m.id = p_material_id;
  if family_code is null then raise exception 'Defina a família do material, com código, antes de etiquetar'; end if;
  if substr(clean_tag, 6, 3) <> family_code then raise exception 'A etiqueta deve começar com GEAS-%- (código da família)', family_code; end if;
  if exists (select 1 from public.inventory_units where group_id = p_group_id and tag = clean_tag and id is distinct from p_unit_id) then
    raise exception 'A etiqueta % já está em uso', clean_tag;
  end if;
  return clean_tag;
end;
$_$;


--
-- Name: inventory_clean(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_clean(p_text text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select nullif(regexp_replace(trim(coalesce(p_text, '')), '\s+', ' ', 'g'), '');
$$;


--
-- Name: inventory_condition_rank(public.inventory_condition); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_condition_rank(c public.inventory_condition) RETURNS integer
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case c when 'novo' then 1 when 'bom' then 2 when 'regular' then 3 when 'manutencao' then 4 when 'ruim' then 5 when 'inservivel' then 6 end
$$;


--
-- Name: inventory_lots; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_lots (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    material_id uuid NOT NULL,
    location_id uuid NOT NULL,
    quantity integer NOT NULL,
    condition public.inventory_condition,
    unit_value_cents bigint,
    expires_on date,
    acquired_on date,
    origin public.inventory_origin DEFAULT 'nao_informada'::public.inventory_origin NOT NULL,
    supplier text,
    invoice text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    variant text,
    for_sale boolean DEFAULT false NOT NULL,
    sale_price_cents bigint,
    CONSTRAINT inventory_lots_invoice_check CHECK ((char_length(invoice) <= 60)),
    CONSTRAINT inventory_lots_notes_check CHECK ((char_length(notes) <= 500)),
    CONSTRAINT inventory_lots_quantity_check CHECK ((quantity >= 0)),
    CONSTRAINT inventory_lots_sale_price_cents_check CHECK ((sale_price_cents >= 0)),
    CONSTRAINT inventory_lots_supplier_check CHECK ((char_length(supplier) <= 120)),
    CONSTRAINT inventory_lots_unit_value_cents_check CHECK ((unit_value_cents >= 0)),
    CONSTRAINT inventory_lots_variant_check CHECK ((char_length(variant) <= 80))
);


--
-- Name: inventory_lock_lot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_lock_lot(p_lot_id uuid) RETURNS public.inventory_lots
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare lot public.inventory_lots;
begin
  select * into lot from public.inventory_lots where id = p_lot_id for update;
  if lot.id is null or not public.can_edit_inventory(lot.group_id) then raise exception 'Lote não encontrado ou sem permissão'; end if;
  return lot;
end;
$$;


--
-- Name: inventory_units; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_units (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    material_id uuid NOT NULL,
    location_id uuid NOT NULL,
    tag text,
    legacy_code text,
    description text,
    condition public.inventory_condition,
    unit_value_cents bigint,
    acquired_on date,
    origin public.inventory_origin DEFAULT 'nao_informada'::public.inventory_origin NOT NULL,
    supplier text,
    invoice text,
    notes text,
    written_off_at timestamp with time zone,
    write_off_reason public.inventory_write_off_reason,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_units_check CHECK (((written_off_at IS NULL) = (write_off_reason IS NULL))),
    CONSTRAINT inventory_units_description_check CHECK ((char_length(description) <= 500)),
    CONSTRAINT inventory_units_invoice_check CHECK ((char_length(invoice) <= 60)),
    CONSTRAINT inventory_units_legacy_code_check CHECK ((char_length(legacy_code) <= 30)),
    CONSTRAINT inventory_units_notes_check CHECK ((char_length(notes) <= 500)),
    CONSTRAINT inventory_units_supplier_check CHECK ((char_length(supplier) <= 120)),
    CONSTRAINT inventory_units_tag_check CHECK ((tag ~ '^GEAS-[0-9]{3}-[0-9]{4}$'::text)),
    CONSTRAINT inventory_units_unit_value_cents_check CHECK ((unit_value_cents >= 0))
);


--
-- Name: inventory_lock_unit(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_lock_unit(p_unit_id uuid) RETURNS public.inventory_units
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare unit public.inventory_units;
begin
  select * into unit from public.inventory_units where id = p_unit_id for update;
  if unit.id is null or not public.can_edit_inventory(unit.group_id) then raise exception 'Peça não encontrada ou sem permissão'; end if;
  if unit.written_off_at is not null then raise exception 'Esta peça já foi baixada'; end if;
  return unit;
end;
$$;


--
-- Name: inventory_log(uuid, public.inventory_movement_kind, uuid, uuid, uuid, integer, uuid, uuid, public.inventory_condition, public.inventory_condition, public.inventory_write_off_reason, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_log(p_group_id uuid, p_kind public.inventory_movement_kind, p_material_id uuid, p_lot_id uuid, p_unit_id uuid, p_quantity integer, p_from_location uuid, p_to_location uuid, p_from_condition public.inventory_condition, p_to_condition public.inventory_condition, p_reason public.inventory_write_off_reason, p_notes text, p_details jsonb) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  new_id bigint;
  source text := case current_setting('inventory.channel', true)
    when 'rapido' then 'rapido' when 'importacao' then 'importacao' when 'financeiro' then 'financeiro' else 'web' end;
  reviewed boolean := source <> 'rapido' and public.can_manage_inventory(p_group_id);
begin
  insert into public.inventory_movements(group_id, kind, material_id, lot_id, unit_id, quantity, from_location_id, to_location_id,
    from_condition, to_condition, write_off_reason, notes, details, review_status, reviewed_by, reviewed_at, created_by, channel)
  values (p_group_id, p_kind, p_material_id, p_lot_id, p_unit_id, p_quantity, p_from_location, p_to_location,
    p_from_condition, p_to_condition, p_reason, public.inventory_clean(p_notes), coalesce(p_details, '{}'::jsonb),
    case when reviewed then 'revisado'::public.inventory_review_status else 'para_revisar' end,
    case when reviewed then auth.uid() end, case when reviewed then now() end, auth.uid(), source)
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'inventory.' || p_kind, case when p_unit_id is not null then 'inventory_unit' when p_lot_id is not null then 'inventory_lot' else 'inventory_material' end,
    coalesce(p_unit_id, p_lot_id, p_material_id)::text, jsonb_build_object('movement_id', new_id, 'channel', source) || coalesce(p_details, '{}'::jsonb));
  return new_id;
end;
$$;


--
-- Name: inventory_matching_lot(uuid, uuid, public.inventory_condition, date, text, uuid, boolean, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_matching_lot(p_material_id uuid, p_location_id uuid, p_condition public.inventory_condition, p_expires_on date, p_variant text, p_except uuid, p_for_sale boolean, p_sale_price_cents bigint) RETURNS public.inventory_lots
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select * from public.inventory_lots
  where material_id = p_material_id and location_id = p_location_id and condition is not distinct from p_condition
    and expires_on is not distinct from p_expires_on and variant is not distinct from public.inventory_clean(p_variant)
    and for_sale = coalesce(p_for_sale, false)
    and (not coalesce(p_for_sale, false) or sale_price_cents is not distinct from p_sale_price_cents)
    and id is distinct from p_except
  order by quantity desc, created_at
  limit 1
  for update;
$$;


--
-- Name: inventory_merged_value(bigint, integer, bigint, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_merged_value(p_value bigint, p_quantity integer, p_added_value bigint, p_added integer) RETURNS bigint
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case
    when p_added_value is null then p_value
    when p_value is null or p_quantity <= 0 then p_added_value
    else round((p_value * p_quantity + p_added_value * p_added)::numeric / (p_quantity + p_added))::bigint
  end;
$$;


--
-- Name: inventory_next_location_position(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_next_location_position(p_group_id uuid, p_parent_id uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(max(position) + 1, 0) from public.inventory_locations where group_id = p_group_id and parent_id is not distinct from p_parent_id;
$$;


--
-- Name: inventory_next_tag(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_next_tag(p_family_id uuid) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare fam public.inventory_families; last_number integer;
begin
  select * into fam from public.inventory_families where id = p_family_id;
  if fam.id is null or not public.is_group_member(fam.group_id) then raise exception 'Família não encontrada'; end if;
  if fam.code is null then return null; end if;
  select max(substr(tag, 10, 4)::integer) into last_number from public.inventory_units where group_id = fam.group_id and tag like 'GEAS-' || fam.code || '-%';
  return 'GEAS-' || fam.code || '-' || lpad((coalesce(last_number, 0) + 1)::text, 4, '0');
end;
$$;


--
-- Name: inventory_order_materials(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_order_materials(p_location_id uuid, p_material_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare loc public.inventory_locations; ids uuid[] := coalesce(p_material_ids, '{}'); before_ids uuid[];
begin
  select * into loc from public.inventory_locations where id = p_location_id;
  if loc.id is null or not public.can_manage_inventory(loc.group_id) then raise exception 'Divisão não encontrada ou sem permissão'; end if;
  if cardinality(ids) > 1000 then raise exception 'No máximo 1000 materiais por divisão'; end if;
  if array_position(ids, null) is not null then raise exception 'Material inválido'; end if;
  if (select count(distinct x) from unnest(ids) x) <> cardinality(ids) then raise exception 'Material repetido na ordem'; end if;
  if (select count(*) from public.inventory_materials where id = any(ids) and group_id = loc.group_id) <> cardinality(ids) then
    raise exception 'Material não encontrado';
  end if;
  perform 1 from public.inventory_locations where id = loc.id for update;
  select coalesce(array_agg(material_id order by position), '{}') into before_ids
  from public.inventory_material_positions where location_id = loc.id;
  if before_ids = ids then return cardinality(ids); end if;
  delete from public.inventory_material_positions where location_id = loc.id and not (material_id = any(ids));
  insert into public.inventory_material_positions(group_id, material_id, location_id, position)
  select loc.group_id, o.id, loc.id, o.ord - 1 from unnest(ids) with ordinality as o(id, ord)
  on conflict (location_id, material_id) do update set position = excluded.position;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.materials_ordered', 'inventory_location', loc.id::text,
    jsonb_build_object('name', loc.name, 'before', to_jsonb(before_ids), 'after', to_jsonb(ids)));
  return cardinality(ids);
end;
$$;


--
-- Name: inventory_place_location(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_place_location(p_id uuid, p_target uuid, p_place text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare loc public.inventory_locations; target public.inventory_locations; new_parent uuid; ids uuid[]; idx integer;
begin
  select * into loc from public.inventory_locations where id = p_id;
  if loc.id is null or not public.can_manage_inventory(loc.group_id) then raise exception 'Divisão não encontrada ou sem permissão'; end if;
  select * into target from public.inventory_locations where id = p_target and group_id = loc.group_id;
  if target.id is null then raise exception 'Divisão de destino não encontrada'; end if;
  if p_place not in ('before', 'after', 'inside') then raise exception 'Solte antes, depois ou dentro de uma divisão'; end if;
  if p_id = p_target then raise exception 'Uma divisão não pode ficar dentro dela mesma'; end if;
  new_parent := case when p_place = 'inside' then target.id else target.parent_id end;
  if new_parent is not null and p_id = any(coalesce((select ancestors from public.inventory_location_paths where id = new_parent), '{}'::uuid[])) then
    raise exception 'Uma divisão não pode ficar dentro dela mesma';
  end if;
  if new_parent is distinct from loc.parent_id then
    if new_parent is not null and not (select active from public.inventory_locations where id = new_parent) then
      raise exception 'Reative a divisão de destino antes de pôr outra dentro dela';
    end if;
    if exists (select 1 from public.inventory_locations where group_id = loc.group_id and parent_id is not distinct from new_parent
      and lower(name) = lower(loc.name) and id <> p_id) then
      raise exception 'Já existe a divisão % neste nível', loc.name;
    end if;
  end if;
  -- Trava as irmãs de destino durante a renumeração.
  perform 1 from public.inventory_locations where group_id = loc.group_id and parent_id is not distinct from new_parent for update;
  select coalesce(array_agg(id order by position, lower(name)), '{}') into ids
  from public.inventory_locations where group_id = loc.group_id and parent_id is not distinct from new_parent and id <> p_id;
  idx := case when p_place = 'inside' then cardinality(ids) + 1 else array_position(ids, p_target) + (p_place = 'after')::int end;
  ids := ids[1:idx - 1] || p_id || ids[idx:];
  update public.inventory_locations set parent_id = new_parent where id = p_id;
  update public.inventory_locations l set position = o.ord - 1 from unnest(ids) with ordinality as o(id, ord) where l.id = o.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.location_moved', 'inventory_location', p_id::text,
    jsonb_build_object('name', loc.name, 'from_parent_id', loc.parent_id, 'parent_id', new_parent, 'from', loc.position, 'to', idx - 1));
end;
$$;


--
-- Name: inventory_quick(text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_quick(p_action text, p_args jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a jsonb := coalesce(p_args, '{}'::jsonb);
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  result uuid;
begin
  perform set_config('inventory.channel', 'rapido', true);
  case p_action
    when 'add_lot' then
      result := public.inventory_add_lot((a->>'material_id')::uuid, (a->>'location_id')::uuid, (a->>'quantity')::integer,
        (a->>'condition')::public.inventory_condition, (a->>'unit_value_cents')::bigint, (a->>'expires_on')::date, today,
        coalesce((a->>'origin')::public.inventory_origin, 'nao_informada'), null, null, a->>'notes', a->>'variant');
    when 'add_unit' then
      result := public.inventory_add_unit((a->>'material_id')::uuid, (a->>'location_id')::uuid, a->>'tag', null, null,
        (a->>'condition')::public.inventory_condition, (a->>'unit_value_cents')::bigint, today,
        coalesce((a->>'origin')::public.inventory_origin, 'nao_informada'), null, null, a->>'notes');
    when 'new_material' then
      result := public.inventory_save_material((a->>'group_id')::uuid, null, (a->>'family_id')::uuid, a->>'name',
        (a->>'tracking')::public.inventory_tracking, coalesce((a->>'consumable')::boolean, false), null, null, true);
      if (a->>'tracking') = 'lot' then
        perform public.inventory_add_lot(result, (a->>'location_id')::uuid, (a->>'quantity')::integer,
          (a->>'condition')::public.inventory_condition, (a->>'unit_value_cents')::bigint, (a->>'expires_on')::date, today,
          coalesce((a->>'origin')::public.inventory_origin, 'nao_informada'), null, null, a->>'notes', a->>'variant');
      else
        perform public.inventory_add_unit(result, (a->>'location_id')::uuid, a->>'tag', null, null,
          (a->>'condition')::public.inventory_condition, (a->>'unit_value_cents')::bigint, today,
          coalesce((a->>'origin')::public.inventory_origin, 'nao_informada'), null, null, a->>'notes');
      end if;
    when 'write_off_lot' then
      perform public.inventory_write_off_lot((a->>'lot_id')::uuid, (a->>'quantity')::integer, (a->>'reason')::public.inventory_write_off_reason, a->>'notes');
    when 'write_off_unit' then
      perform public.inventory_write_off_unit((a->>'unit_id')::uuid, (a->>'reason')::public.inventory_write_off_reason, a->>'notes');
    when 'set_lot_condition' then
      result := public.inventory_set_lot_condition((a->>'lot_id')::uuid, (a->>'condition')::public.inventory_condition, (a->>'quantity')::integer, a->>'notes');
    when 'set_unit_condition' then
      perform public.inventory_set_unit_condition((a->>'unit_id')::uuid, (a->>'condition')::public.inventory_condition, a->>'notes');
    when 'transfer_lot' then
      result := public.inventory_transfer_lot((a->>'lot_id')::uuid, (a->>'to_location_id')::uuid, (a->>'quantity')::integer, a->>'notes');
    when 'transfer_unit' then
      perform public.inventory_transfer_unit((a->>'unit_id')::uuid, (a->>'to_location_id')::uuid, a->>'notes');
    when 'adjust_lot' then
      perform public.inventory_adjust_lot((a->>'lot_id')::uuid, (a->>'quantity')::integer, a->>'notes');
    else
      raise exception 'Ação de registro rápido desconhecida: %', p_action;
  end case;
  -- O setting vale até o fim da transação: desliga para não marcar o que vier depois nela.
  perform set_config('inventory.channel', '', true);
  return jsonb_build_object('id', result);
end;
$$;


--
-- Name: inventory_record_count(uuid, uuid, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_record_count(p_material_id uuid, p_location_id uuid, p_year integer, p_quantity integer, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.inventory_materials; result uuid; previous integer;
begin
  select * into m from public.inventory_materials where id = p_material_id;
  if m.id is null or not public.can_manage_inventory(m.group_id) then raise exception 'Material não encontrado ou sem permissão'; end if;
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if p_quantity is null or p_quantity < 0 then raise exception 'Informe a quantidade contada'; end if;
  if not exists (select 1 from public.inventory_locations where id = p_location_id and group_id = m.group_id) then raise exception 'Divisão não encontrada'; end if;
  select quantity into previous from public.inventory_counts where group_id = m.group_id and year = p_year and material_id = m.id and location_id = p_location_id;
  insert into public.inventory_counts(group_id, year, material_id, location_id, quantity, notes, recorded_by)
  values (m.group_id, p_year, m.id, p_location_id, p_quantity, public.inventory_clean(p_notes), auth.uid())
  on conflict (group_id, year, material_id, location_id) do update
    set quantity = excluded.quantity, notes = excluded.notes, recorded_by = excluded.recorded_by, recorded_at = now()
  returning id into result;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (m.group_id, auth.uid(), 'inventory.count_recorded', 'inventory_count', result::text,
    jsonb_build_object('year', p_year, 'material_id', m.id, 'location_id', p_location_id, 'from', previous, 'to', p_quantity));
  return result;
end;
$$;


--
-- Name: inventory_review_movements(uuid, bigint[], text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_review_movements(p_group_id uuid, p_ids bigint[], p_notes text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare note text := public.inventory_clean(p_notes); marked integer;
begin
  if not public.can_manage_inventory(p_group_id) then raise exception 'Apenas o gestor do inventário revisa movimentos'; end if;
  if p_ids is null or cardinality(p_ids) = 0 then raise exception 'Escolha os movimentos a revisar'; end if;
  if char_length(note) > 500 then raise exception 'Nota muito longa (máximo 500 caracteres)'; end if;
  with done as (
    update public.inventory_movements set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now(), review_notes = note
    where group_id = p_group_id and id = any(p_ids) and review_status = 'para_revisar'
    returning id, kind, material_id, created_by, channel
  ), logged as (
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    select p_group_id, auth.uid(), 'inventory.reviewed', 'inventory_movement', done.id::text,
      jsonb_build_object('kind', done.kind, 'material_id', done.material_id, 'created_by', done.created_by, 'channel', done.channel, 'notes', note)
    from done
    returning 1
  )
  select count(*)::int into marked from logged;
  return marked;
end;
$$;


--
-- Name: inventory_role_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_role_of(p_group_id uuid) RETURNS public.module_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select inventory_role from public.memberships where group_id = p_group_id and user_id = auth.uid()), 'none');
$$;


--
-- Name: inventory_save_family(uuid, uuid, text, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_save_family(p_group_id uuid, p_id uuid, p_name text, p_code text, p_active boolean DEFAULT true) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare clean_name text := public.inventory_clean(p_name); clean_code text := public.inventory_clean(p_code); result uuid := p_id;
begin
  if not public.can_manage_inventory(p_group_id) then raise exception 'Sem permissão para alterar famílias'; end if;
  if clean_name is null or char_length(clean_name) not between 2 and 80 then raise exception 'Informe um nome de família com 2 a 80 caracteres'; end if;
  if clean_code is not null and clean_code !~ '^[0-9]{3}$' then raise exception 'O código da família tem 3 dígitos (ex.: 001)'; end if;
  if exists (select 1 from public.inventory_families where group_id = p_group_id and lower(name) = lower(clean_name) and id is distinct from p_id) then
    raise exception 'Já existe a família %', clean_name;
  end if;
  if clean_code is not null and exists (select 1 from public.inventory_families where group_id = p_group_id and code = clean_code and id is distinct from p_id) then
    raise exception 'O código % já é de outra família', clean_code;
  end if;
  if p_id is null then
    insert into public.inventory_families(group_id, name, code, active) values (p_group_id, clean_name, clean_code, coalesce(p_active, true)) returning id into result;
  else
    if exists (select 1 from public.inventory_units u join public.inventory_materials m on m.id = u.material_id
      where m.family_id = p_id and u.tag is not null and substr(u.tag, 6, 3) is distinct from clean_code) then
      raise exception 'Há peças etiquetadas com o código atual desta família';
    end if;
    update public.inventory_families set name = clean_name, code = clean_code, active = coalesce(p_active, true) where id = p_id and group_id = p_group_id;
    if not found then raise exception 'Família não encontrada'; end if;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), case when p_id is null then 'inventory.family_created' else 'inventory.family_updated' end, 'inventory_family', result::text,
    jsonb_build_object('name', clean_name, 'code', clean_code, 'active', coalesce(p_active, true)));
  return result;
end;
$_$;


--
-- Name: inventory_save_location(uuid, uuid, uuid, text, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_save_location(p_group_id uuid, p_id uuid, p_parent_id uuid, p_name text, p_description text, p_active boolean DEFAULT true) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean_name text := public.inventory_clean(p_name); result uuid := p_id; old_parent uuid;
begin
  if not public.can_manage_inventory(p_group_id) then raise exception 'Sem permissão para alterar divisões'; end if;
  if clean_name is null or char_length(clean_name) > 80 then raise exception 'Informe um nome de divisão com até 80 caracteres'; end if;
  if p_parent_id is not null and not exists (select 1 from public.inventory_locations where id = p_parent_id and group_id = p_group_id) then
    raise exception 'Divisão superior não encontrada';
  end if;
  if exists (select 1 from public.inventory_locations where group_id = p_group_id and parent_id is not distinct from p_parent_id
    and lower(name) = lower(clean_name) and id is distinct from p_id) then
    raise exception 'Já existe a divisão % neste nível', clean_name;
  end if;
  if p_id is null then
    insert into public.inventory_locations(group_id, parent_id, name, description, active, position)
    values (p_group_id, p_parent_id, clean_name, public.inventory_clean(p_description), coalesce(p_active, true), public.inventory_next_location_position(p_group_id, p_parent_id))
    returning id into result;
  else
    select parent_id into old_parent from public.inventory_locations where id = p_id and group_id = p_group_id;
    if not found then raise exception 'Divisão não encontrada'; end if;
    if p_parent_id is not null and p_id = any(coalesce((select ancestors from public.inventory_location_paths where id = p_parent_id), '{}'::uuid[])) then
      raise exception 'Uma divisão não pode ficar dentro dela mesma';
    end if;
    if not coalesce(p_active, true) and (
      exists (select 1 from public.inventory_lots where location_id = p_id and quantity > 0)
      or exists (select 1 from public.inventory_units where location_id = p_id and written_off_at is null)
      or exists (select 1 from public.inventory_locations where parent_id = p_id and active)
    ) then raise exception 'Esvazie a divisão (materiais e subdivisões ativas) antes de inativá-la'; end if;
    update public.inventory_locations set parent_id = p_parent_id, name = clean_name, description = public.inventory_clean(p_description), active = coalesce(p_active, true),
      position = case when p_parent_id is distinct from old_parent then public.inventory_next_location_position(p_group_id, p_parent_id) else position end
    where id = p_id;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), case when p_id is null then 'inventory.location_created' else 'inventory.location_updated' end, 'inventory_location', result::text,
    jsonb_build_object('name', clean_name, 'parent_id', p_parent_id, 'active', coalesce(p_active, true)));
  return result;
end;
$$;


--
-- Name: inventory_save_material(uuid, uuid, uuid, text, public.inventory_tracking, boolean, integer, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_save_material(p_group_id uuid, p_id uuid, p_family_id uuid, p_name text, p_tracking public.inventory_tracking, p_consumable boolean, p_minimum_quantity integer, p_description text, p_active boolean DEFAULT true) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean_name text := public.inventory_clean(p_name); result uuid := p_id; old public.inventory_materials;
begin
  if not public.can_edit_inventory(p_group_id) then raise exception 'Sem permissão para alterar materiais'; end if;
  if clean_name is null or char_length(clean_name) not between 2 and 120 then raise exception 'Informe um nome de material com 2 a 120 caracteres'; end if;
  if p_tracking is null then raise exception 'Escolha se o material é controlado por peça ou por quantidade'; end if;
  if coalesce(p_consumable, false) and p_tracking <> 'lot' then raise exception 'Consumível é controlado por quantidade'; end if;
  if p_minimum_quantity is not null and p_minimum_quantity < 0 then raise exception 'O estoque mínimo não pode ser negativo'; end if;
  if p_family_id is not null and not exists (select 1 from public.inventory_families where id = p_family_id and group_id = p_group_id) then
    raise exception 'Família não encontrada';
  end if;
  if exists (select 1 from public.inventory_materials where group_id = p_group_id and lower(name) = lower(clean_name) and id is distinct from p_id) then
    raise exception 'Já existe o material %', clean_name;
  end if;
  if p_id is null then
    insert into public.inventory_materials(group_id, family_id, name, tracking, consumable, minimum_quantity, description, active, created_by)
    values (p_group_id, p_family_id, clean_name, p_tracking, coalesce(p_consumable, false), p_minimum_quantity, public.inventory_clean(p_description), coalesce(p_active, true), auth.uid())
    returning id into result;
    perform public.inventory_log(p_group_id, 'edicao', result, null, null, null, null, null, null, null, null, null,
      jsonb_build_object('action', 'material_created', 'name', clean_name, 'tracking', p_tracking));
  else
    select * into old from public.inventory_materials where id = p_id and group_id = p_group_id for update;
    if old.id is null then raise exception 'Material não encontrado'; end if;
    if old.tracking <> p_tracking and (exists (select 1 from public.inventory_lots where material_id = p_id) or exists (select 1 from public.inventory_units where material_id = p_id)) then
      raise exception 'Não é possível trocar o controle (peça/quantidade) de um material que já tem estoque';
    end if;
    update public.inventory_materials set family_id = p_family_id, name = clean_name, tracking = p_tracking, consumable = coalesce(p_consumable, false),
      minimum_quantity = p_minimum_quantity, description = public.inventory_clean(p_description), active = coalesce(p_active, true), updated_at = now()
    where id = p_id;
    perform public.inventory_log(p_group_id, 'edicao', p_id, null, null, null, null, null, null, null, null, null,
      jsonb_build_object('action', 'material_updated', 'before', to_jsonb(old) - 'group_id' - 'created_by' - 'created_at' - 'updated_at',
        'after', jsonb_build_object('name', clean_name, 'family_id', p_family_id, 'tracking', p_tracking, 'consumable', coalesce(p_consumable, false),
          'minimum_quantity', p_minimum_quantity, 'active', coalesce(p_active, true))));
  end if;
  return result;
end;
$$;


--
-- Name: inventory_search_normalize(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_search_normalize(p_text text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select lower(translate(coalesce(p_text, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'));
$$;


--
-- Name: inventory_set_lot_condition(uuid, public.inventory_condition, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_set_lot_condition(p_lot_id uuid, p_condition public.inventory_condition, p_quantity integer, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare lot public.inventory_lots := public.inventory_lock_lot(p_lot_id); qty integer := coalesce(p_quantity, lot.quantity); target uuid;
begin
  if p_condition is not distinct from lot.condition then raise exception 'O lote já está nesta condição'; end if;
  if qty <= 0 or qty > lot.quantity then raise exception 'Quantidade inválida: o lote tem %', lot.quantity; end if;
  target := public.inventory_split_lot(lot, qty, lot.location_id, p_condition);
  perform public.inventory_log(lot.group_id, 'condicao', lot.material_id, target, null, qty, null, null, lot.condition, p_condition, null, p_notes,
    jsonb_build_object('source_lot_id', lot.id));
  return target;
end;
$$;


--
-- Name: inventory_set_lot_sale(uuid, boolean, bigint, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_set_lot_sale(p_lot_id uuid, p_for_sale boolean, p_sale_price_cents bigint, p_quantity integer DEFAULT NULL::integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  lot public.inventory_lots := public.inventory_lock_lot(p_lot_id);
  qty integer := coalesce(p_quantity, lot.quantity);
  sale boolean := coalesce(p_for_sale, false);
  price bigint := case when coalesce(p_for_sale, false) then p_sale_price_cents end;
  target uuid;
begin
  if not public.can_manage_inventory(lot.group_id) then raise exception 'Só o Editor do Inventário põe lotes à venda'; end if;
  if price is not null and price < 0 then raise exception 'O preço de venda não pode ser negativo'; end if;
  if lot.for_sale = sale and lot.sale_price_cents is not distinct from price then raise exception 'O lote já está assim'; end if;
  if qty <= 0 or qty > lot.quantity then raise exception 'Quantidade inválida: o lote tem %', lot.quantity; end if;
  target := public.inventory_split_lot(lot, qty, lot.location_id, lot.condition, sale, price);
  perform public.inventory_log(lot.group_id, 'edicao', lot.material_id, target, null, qty, null, null, null, null, null, null,
    jsonb_build_object('action', 'lot_sale', 'source_lot_id', lot.id,
      'before', jsonb_build_object('for_sale', lot.for_sale, 'sale_price_cents', lot.sale_price_cents),
      'after', jsonb_build_object('for_sale', sale, 'sale_price_cents', price)));
  return target;
end;
$$;


--
-- Name: inventory_set_unit_condition(uuid, public.inventory_condition, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_set_unit_condition(p_unit_id uuid, p_condition public.inventory_condition, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare unit public.inventory_units := public.inventory_lock_unit(p_unit_id);
begin
  if p_condition is not distinct from unit.condition then raise exception 'A peça já está nesta condição'; end if;
  update public.inventory_units set condition = p_condition, updated_at = now() where id = unit.id;
  perform public.inventory_log(unit.group_id, 'condicao', unit.material_id, null, unit.id, 1, null, null, unit.condition, p_condition, null, p_notes, '{}'::jsonb);
end;
$$;


--
-- Name: inventory_split_lot(public.inventory_lots, integer, uuid, public.inventory_condition); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_split_lot(p_lot public.inventory_lots, p_quantity integer, p_location_id uuid, p_condition public.inventory_condition) RETURNS uuid
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.inventory_split_lot(p_lot, p_quantity, p_location_id, p_condition, p_lot.for_sale, p_lot.sale_price_cents);
$$;


--
-- Name: inventory_split_lot(public.inventory_lots, integer, uuid, public.inventory_condition, boolean, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_split_lot(p_lot public.inventory_lots, p_quantity integer, p_location_id uuid, p_condition public.inventory_condition, p_for_sale boolean, p_sale_price_cents bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare target public.inventory_lots; new_id uuid; price bigint := case when p_for_sale then p_sale_price_cents end;
begin
  target := public.inventory_matching_lot(p_lot.material_id, p_location_id, p_condition, p_lot.expires_on, p_lot.variant, p_lot.id, p_for_sale, price);
  if target.id is not null then
    update public.inventory_lots set quantity = quantity - p_quantity, updated_at = now() where id = p_lot.id;
    update public.inventory_lots set quantity = quantity + p_quantity,
      unit_value_cents = public.inventory_merged_value(unit_value_cents, quantity, p_lot.unit_value_cents, p_quantity), updated_at = now()
    where id = target.id;
    return target.id;
  end if;
  if p_quantity = p_lot.quantity then
    update public.inventory_lots set location_id = p_location_id, condition = p_condition, for_sale = p_for_sale, sale_price_cents = price, updated_at = now()
    where id = p_lot.id;
    return p_lot.id;
  end if;
  update public.inventory_lots set quantity = quantity - p_quantity, updated_at = now() where id = p_lot.id;
  insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition, unit_value_cents, expires_on, acquired_on, origin, supplier,
    invoice, notes, variant, for_sale, sale_price_cents)
  values (p_lot.group_id, p_lot.material_id, p_location_id, p_quantity, p_condition, p_lot.unit_value_cents, p_lot.expires_on, p_lot.acquired_on, p_lot.origin,
    p_lot.supplier, p_lot.invoice, p_lot.notes, p_lot.variant, p_for_sale, price)
  returning id into new_id;
  return new_id;
end;
$$;


--
-- Name: inventory_transfer_lot(uuid, uuid, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_transfer_lot(p_lot_id uuid, p_to_location_id uuid, p_quantity integer, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare lot public.inventory_lots := public.inventory_lock_lot(p_lot_id); qty integer := coalesce(p_quantity, lot.quantity); target uuid;
begin
  perform public.inventory_check_location(lot.group_id, p_to_location_id);
  if p_to_location_id = lot.location_id then raise exception 'O lote já está nesta divisão'; end if;
  if qty <= 0 or qty > lot.quantity then raise exception 'Quantidade inválida: o lote tem %', lot.quantity; end if;
  target := public.inventory_split_lot(lot, qty, p_to_location_id, lot.condition);
  perform public.inventory_log(lot.group_id, 'transferencia', lot.material_id, target, null, qty, lot.location_id, p_to_location_id, null, null, null, p_notes,
    jsonb_build_object('source_lot_id', lot.id));
  return target;
end;
$$;


--
-- Name: inventory_transfer_unit(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_transfer_unit(p_unit_id uuid, p_to_location_id uuid, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare unit public.inventory_units := public.inventory_lock_unit(p_unit_id);
begin
  perform public.inventory_check_location(unit.group_id, p_to_location_id);
  if p_to_location_id = unit.location_id then raise exception 'A peça já está nesta divisão'; end if;
  update public.inventory_units set location_id = p_to_location_id, updated_at = now() where id = unit.id;
  perform public.inventory_log(unit.group_id, 'transferencia', unit.material_id, null, unit.id, 1, unit.location_id, p_to_location_id, null, null, null, p_notes, '{}'::jsonb);
end;
$$;


--
-- Name: inventory_undo_review(bigint, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_undo_review(p_id bigint, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  m public.inventory_movements;
  reason text := nullif(trim(p_reason), '');
  unit public.inventory_units;
  lot public.inventory_lots;
begin
  select * into m from public.inventory_movements where id = p_id for update;
  if not found or not public.can_manage_inventory(m.group_id) or m.review_status <> 'para_revisar' then
    raise exception 'Movimentação fora da revisão ou sem permissão.';
  end if;
  if reason is null or char_length(reason) > 400 then raise exception 'Informe o motivo, com até 400 caracteres.'; end if;
  if m.kind = 'ajuste' and m.lot_id is not null and m.details ? 'from' and m.details ? 'to' then
    lot := public.inventory_lock_lot(m.lot_id);
    if lot.quantity is distinct from (m.details->>'to')::int
      or exists (select 1 from public.inventory_movements where material_id = m.material_id and id > m.id) then
      raise exception 'O material teve movimentações posteriores. Faça a correção na ficha.';
    end if;
    perform public.inventory_adjust_lot(lot.id, (m.details->>'from')::int, reason);
  elsif m.unit_id is not null and m.kind in ('condicao', 'transferencia') then
    unit := public.inventory_lock_unit(m.unit_id);
    if exists (select 1 from public.inventory_movements where unit_id = unit.id and id > m.id) then
      raise exception 'A peça teve movimentações posteriores. Faça a correção na ficha.';
    end if;
    if m.kind = 'condicao' and unit.condition = m.to_condition and m.from_condition is not null then
      perform public.inventory_set_unit_condition(unit.id, m.from_condition, reason);
    elsif m.kind = 'transferencia' and unit.location_id = m.to_location_id and m.from_location_id is not null then
      perform public.inventory_transfer_unit(unit.id, m.from_location_id, reason);
    else
      raise exception 'A peça mudou desde a movimentação. Faça a correção na ficha.';
    end if;
  else
    raise exception 'Esta movimentação requer correção na ficha do material.';
  end if;
  perform public.inventory_review_movements(m.group_id, array[m.id], 'Desfeito. ' || reason);
end;
$$;


--
-- Name: inventory_update_lot(uuid, bigint, date, date, public.inventory_origin, text, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_update_lot(p_lot_id uuid, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare lot public.inventory_lots := public.inventory_lock_lot(p_lot_id);
begin
  if p_unit_value_cents is not null and p_unit_value_cents < 0 then raise exception 'O valor não pode ser negativo'; end if;
  update public.inventory_lots set unit_value_cents = p_unit_value_cents, expires_on = p_expires_on, acquired_on = p_acquired_on,
    origin = coalesce(p_origin, 'nao_informada'), supplier = public.inventory_clean(p_supplier), invoice = public.inventory_clean(p_invoice),
    notes = public.inventory_clean(p_notes), variant = public.inventory_clean(p_variant), updated_at = now()
  where id = lot.id;
  perform public.inventory_log(lot.group_id, 'edicao', lot.material_id, lot.id, null, null, null, null, null, null, null, null,
    jsonb_build_object('action', 'lot_updated', 'before', to_jsonb(lot) - 'group_id' - 'created_at' - 'updated_at'));
end;
$$;


--
-- Name: inventory_update_unit(uuid, text, text, text, bigint, date, public.inventory_origin, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_update_unit(p_unit_id uuid, p_tag text, p_legacy_code text, p_description text, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare unit public.inventory_units := public.inventory_lock_unit(p_unit_id); clean_tag text;
begin
  if p_unit_value_cents is not null and p_unit_value_cents < 0 then raise exception 'O valor não pode ser negativo'; end if;
  clean_tag := public.inventory_check_tag(unit.group_id, unit.material_id, unit.id, p_tag);
  update public.inventory_units set tag = clean_tag, legacy_code = public.inventory_clean(p_legacy_code), description = public.inventory_clean(p_description),
    unit_value_cents = p_unit_value_cents, acquired_on = p_acquired_on, origin = coalesce(p_origin, 'nao_informada'),
    supplier = public.inventory_clean(p_supplier), invoice = public.inventory_clean(p_invoice), notes = public.inventory_clean(p_notes), updated_at = now()
  where id = unit.id;
  perform public.inventory_log(unit.group_id, 'edicao', unit.material_id, null, unit.id, null, null, null, null, null, null, null,
    jsonb_build_object('action', 'unit_updated', 'before', to_jsonb(unit) - 'group_id' - 'created_at' - 'updated_at'));
end;
$$;


--
-- Name: inventory_write_off_lot(uuid, integer, public.inventory_write_off_reason, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_write_off_lot(p_lot_id uuid, p_quantity integer, p_reason public.inventory_write_off_reason, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare lot public.inventory_lots := public.inventory_lock_lot(p_lot_id); qty integer := coalesce(p_quantity, lot.quantity);
begin
  if p_reason is null then raise exception 'Escolha o motivo da baixa'; end if;
  if qty <= 0 or qty > lot.quantity then raise exception 'Quantidade inválida: o lote tem %', lot.quantity; end if;
  update public.inventory_lots set quantity = quantity - qty, updated_at = now() where id = lot.id;
  perform public.inventory_log(lot.group_id, 'baixa', lot.material_id, lot.id, null, qty, lot.location_id, null, null, null, p_reason, p_notes,
    jsonb_build_object('from', lot.quantity, 'to', lot.quantity - qty));
end;
$$;


--
-- Name: inventory_write_off_unit(uuid, public.inventory_write_off_reason, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.inventory_write_off_unit(p_unit_id uuid, p_reason public.inventory_write_off_reason, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare unit public.inventory_units := public.inventory_lock_unit(p_unit_id);
begin
  if p_reason is null then raise exception 'Escolha o motivo da baixa'; end if;
  update public.inventory_units set written_off_at = now(), write_off_reason = p_reason, updated_at = now() where id = unit.id;
  perform public.inventory_log(unit.group_id, 'baixa', unit.material_id, null, unit.id, 1, unit.location_id, null, null, null, p_reason, p_notes, '{}'::jsonb);
end;
$$;


--
-- Name: is_any_module_admin(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_any_module_admin(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.memberships where group_id = p_group_id and user_id = auth.uid()
    and 'admin' in (finance_role, inventory_role, associates_role, tasks_role));
$$;


--
-- Name: is_group_member(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_group_member(requested_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.memberships where group_id = requested_group_id and user_id = auth.uid());
$$;


--
-- Name: ledger_entries_contributor_review(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ledger_entries_contributor_review() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.finance_role_of(coalesce(new.group_id, old.group_id)) <> 'contributor' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.review_status = 'revisado' or exists (
      select 1 from public.audit_events a
      where a.entity_type = 'ledger_entry' and a.entity_id = old.id::text and a.action in ('ledger_entry.reviewed', 'ledger_entry.flagged')
    ) then
      raise exception 'Lançamento já revisado: peça a um editor do Financeiro para apagar';
    end if;
    return old;
  end if;
  new.review_status := 'para_revisar';
  new.reviewed_by := null;
  new.reviewed_at := null;
  return new;
end;
$$;


--
-- Name: ledger_entry_history(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ledger_entry_history(p_entry_id uuid) RETURNS TABLE(id bigint, created_at timestamp with time zone, action text, actor_email text, details jsonb)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid;
begin
  select e.group_id into entry_group from public.ledger_entries e where e.id = p_entry_id;
  if entry_group is null then
    -- excluído ou agrupado: o grupo vem do próprio evento, e só para quem lê o Financeiro dele
    select ev.group_id into entry_group from public.audit_events ev
    where ev.entity_type = 'ledger_entry' and ev.entity_id = p_entry_id::text
      and ev.action in ('ledger_entry.deleted', 'ledger_entry.merged')
      and public.can_read_finance(ev.group_id)
    order by ev.created_at desc limit 1;
    if entry_group is null then return; end if;
  elsif not public.can_read_finance(entry_group) then
    return;
  end if;
  return query
  select ev.id, ev.created_at, ev.action, u.email::text, ev.details
  from public.audit_events ev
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


--
-- Name: ledger_entry_receipt_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ledger_entry_receipt_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.donation_receipts%rowtype;
begin
  select * into r from public.donation_receipts where entry_id = old.id and canceled_at is null
    order by year, number limit 1;
  if r.id is not null then
    raise exception 'Lançamento com recibo de % nº % emitido: cancele o recibo antes',
      case r.kind when 'pagamento' then 'pagamento' else 'doação' end, public.receipt_number(r.number, r.year);
  end if;
  return old;
end;
$$;


--
-- Name: ledger_entry_reconciliation_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ledger_entry_reconciliation_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare set_ids uuid[];
begin
  select array_agg(distinct link_set_id) into set_ids from public.reconciliation_links where ledger_entry_id = old.id;
  if set_ids is not null then
    perform public.dissolve_reconciliation_sets(set_ids,
      case when tg_op = 'DELETE' then 'lançamento excluído' else 'lançamento alterado (valor ou conta)' end);
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;


--
-- Name: ledger_entry_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ledger_entry_snapshot(p_entry_id uuid) RETURNS jsonb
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
        'description', s.description, 'associate_id', s.associate_id) order by s.created_at, s.id)
      from public.entry_splits s where s.entry_id = e.id), '[]'::jsonb)
  )
  from public.ledger_entries e where e.id = p_entry_id;
$$;


--
-- Name: ledger_entry_undo_review(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ledger_entry_undo_review(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.ledger_entries;
  change record;
  previous jsonb;
  current_state jsonb;
begin
  select * into e from public.ledger_entries where id = p_id for update;
  if not found or not public.can_edit_group(e.group_id) or e.review_status <> 'para_revisar' then
    raise exception 'Lançamento fora da revisão ou sem permissão.';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'Informe o motivo, com até 400 caracteres.'; end if;
  select id, details, created_at into change from public.audit_events
  where group_id = e.group_id and entity_id = e.id::text and action = 'ledger_entry.updated'
  order by id desc limit 1;
  current_state := public.ledger_entry_snapshot(e.id);
  if not found or change.details->'after' is distinct from current_state or change.created_at <= e.reviewed_at then
    raise exception 'Sem versão anterior confirmada. Corrija o lançamento pelo formulário.';
  end if;
  previous := change.details->'before';
  if previous is null or previous - array['name', 'notes'] is distinct from current_state - array['name', 'notes'] then
    raise exception 'Esta alteração requer correção no lançamento.';
  end if;
  update public.ledger_entries set name = previous->>'name', notes = previous->>'notes', updated_at = now()
  where id = e.id;
  perform public.review_ledger_entries(e.group_id, array[e.id]);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.review_undone', 'ledger_entry', e.id::text,
    jsonb_build_object('reason', trim(p_reason), 'audit_id', change.id, 'before', current_state, 'after', previous));
end;
$$;


--
-- Name: associates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL COLLATE public.pt_br,
    branch public.scout_branch NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    section_id uuid,
    patrol_id uuid,
    birth_date date,
    promise_date date,
    joined_on date,
    notes text,
    review_status text DEFAULT 'revisado'::text NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    transition_started_on date,
    registration public.associate_registration DEFAULT 'provisorio'::public.associate_registration NOT NULL,
    nickname text,
    life_notes text,
    deletion_due_on date,
    deletion_requested_at timestamp with time zone,
    deletion_requested_by uuid,
    deletion_reason text,
    CONSTRAINT associates_deletion_complete CHECK (((deletion_due_on IS NULL) = (deletion_requested_at IS NULL))),
    CONSTRAINT associates_deletion_reason_check CHECK ((char_length(deletion_reason) <= 200)),
    CONSTRAINT associates_life_notes_check CHECK ((char_length(life_notes) <= 4000)),
    CONSTRAINT associates_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 120))),
    CONSTRAINT associates_nickname_check CHECK (((char_length(nickname) >= 1) AND (char_length(nickname) <= 8))),
    CONSTRAINT associates_notes_check CHECK ((char_length(notes) <= 500)),
    CONSTRAINT associates_patrol_needs_section CHECK (((patrol_id IS NULL) OR (section_id IS NOT NULL))),
    CONSTRAINT associates_review_status_check CHECK ((review_status = ANY (ARRAY['para_revisar'::text, 'revisado'::text])))
);


--
-- Name: life_associate_for_edit(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_associate_for_edit(p_associate_id uuid) RETURNS public.associates
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_manage_associates(a.group_id) then
    raise exception 'Associado não encontrado ou sem permissão';
  end if;
  return a;
end;
$$;


--
-- Name: life_event_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_event_delete(p_event_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_life_events%rowtype; a public.associates%rowtype;
begin
  select * into e from public.associate_life_events where id = p_event_id;
  if e.id is null then raise exception 'Evento não encontrado'; end if;
  a := public.life_associate_for_edit(e.associate_id);
  delete from public.associate_life_events where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.life_event_deleted', 'associate', a.id::text,
    jsonb_build_object('event_id', e.id, 'date', e.event_date, 'title', e.title));
end;
$$;


--
-- Name: life_event_save(uuid, uuid, date, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_event_save(p_associate_id uuid, p_event_id uuid, p_date date, p_title text, p_description text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; saved uuid;
  clean_title text := nullif(regexp_replace(btrim(coalesce(p_title, '')), '\s+', ' ', 'g'), '');
  clean_description text := nullif(btrim(coalesce(p_description, '')), '');
begin
  a := public.life_associate_for_edit(p_associate_id);
  if p_date is null then raise exception 'Informe a data do evento'; end if;
  if p_date > public.life_today() then raise exception 'A data do evento não pode ser futura'; end if;
  if clean_title is null then raise exception 'Informe o título do evento'; end if;
  if char_length(clean_title) > 80 then raise exception 'Título: no máximo 80 caracteres'; end if;
  if char_length(clean_description) > 1000 then raise exception 'Descrição: no máximo 1000 caracteres'; end if;
  if p_event_id is null then
    insert into public.associate_life_events(group_id, associate_id, event_date, title, description, created_by)
    values (a.group_id, a.id, p_date, clean_title, clean_description, auth.uid())
    returning id into saved;
  else
    update public.associate_life_events set event_date = p_date, title = clean_title, description = clean_description
    where id = p_event_id and associate_id = a.id returning id into saved;
    if saved is null then raise exception 'Evento não encontrado'; end if;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), case when p_event_id is null then 'associate.life_event_added' else 'associate.life_event_updated' end,
    'associate', a.id::text, jsonb_build_object('event_id', saved, 'date', p_date, 'title', clean_title));
  return saved;
end;
$$;


--
-- Name: life_exclusion_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_exclusion_delete(p_exclusion_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_life_exclusions%rowtype; a public.associates%rowtype;
begin
  select * into e from public.associate_life_exclusions where id = p_exclusion_id;
  if e.id is null then raise exception 'Período não encontrado'; end if;
  a := public.life_associate_for_edit(e.associate_id);
  delete from public.associate_life_exclusions where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.life_exclusion_deleted', 'associate', a.id::text,
    jsonb_build_object('exclusion_id', e.id, 'started_on', e.started_on, 'ended_on', e.ended_on, 'reason', e.reason));
end;
$$;


--
-- Name: life_exclusion_save(uuid, uuid, date, date, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_exclusion_save(p_associate_id uuid, p_exclusion_id uuid, p_started_on date, p_ended_on date, p_reason text, p_note text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; saved uuid; clash record; clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  a := public.life_associate_for_edit(p_associate_id);
  if p_started_on is null or p_ended_on is null then raise exception 'Informe o início e o fim'; end if;
  if p_ended_on <= p_started_on then raise exception 'O fim deve ser depois do início'; end if;
  if p_started_on > public.life_today() then raise exception 'O início não pode ser futuro'; end if;
  if p_reason is null or p_reason not in ('frequencia', 'licenca', 'suspensao', 'outro') then raise exception 'Escolha o motivo'; end if;
  if p_reason = 'licenca' and p_ended_on - p_started_on <= 60 then
    raise exception 'Licença de até 60 dias conta como atividade (POR, Regra 173): não precisa ser lançada';
  end if;
  if p_reason = 'outro' and clean_note is null then raise exception 'Descreva o motivo na observação'; end if;
  if char_length(clean_note) > 500 then raise exception 'Observação: no máximo 500 caracteres'; end if;
  select started_on, ended_on into clash from public.associate_life_exclusions
  where associate_id = a.id and id is distinct from p_exclusion_id
    and daterange(started_on, ended_on, '[)') && daterange(p_started_on, p_ended_on, '[)')
  order by started_on limit 1;
  if found then
    raise exception 'Sobrepõe outro período não contabilizado (% a %)', to_char(clash.started_on, 'DD/MM/YYYY'), to_char(clash.ended_on, 'DD/MM/YYYY');
  end if;
  if p_exclusion_id is null then
    insert into public.associate_life_exclusions(group_id, associate_id, started_on, ended_on, reason, note, created_by)
    values (a.group_id, a.id, p_started_on, p_ended_on, p_reason, clean_note, auth.uid())
    returning id into saved;
  else
    update public.associate_life_exclusions set started_on = p_started_on, ended_on = p_ended_on, reason = p_reason, note = clean_note
    where id = p_exclusion_id and associate_id = a.id returning id into saved;
    if saved is null then raise exception 'Período não encontrado'; end if;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), case when p_exclusion_id is null then 'associate.life_exclusion_added' else 'associate.life_exclusion_updated' end,
    'associate', a.id::text, jsonb_build_object('exclusion_id', saved, 'started_on', p_started_on, 'ended_on', p_ended_on, 'reason', p_reason));
  return saved;
end;
$$;


--
-- Name: life_expected_branch(uuid, public.scout_branch, boolean, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_expected_branch(p_associate_id uuid, p_branch public.scout_branch, p_active boolean, p_on date) RETURNS public.scout_branch
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case
    when not p_active then null
    when p_branch <> 'adulto' then p_branch
    when exists (select 1 from public.associate_functions f where f.associate_id = p_associate_id
      and f.kind in ('escotista', 'dirigente') and coalesce(f.started_on, '-infinity') <= p_on
      and (f.ended_on is null or f.ended_on > p_on)) then 'adulto'::public.scout_branch
  end;
$$;


--
-- Name: life_follow(uuid, date, public.scout_branch); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_follow(p_associate_id uuid, p_on date, p_expected public.scout_branch) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; open_period public.associate_life_periods%rowtype;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or p_on is null or p_on > public.life_today() then return; end if;
  select * into open_period from public.associate_life_periods where associate_id = a.id and ended_on is null for update;
  if open_period.branch is not distinct from p_expected then return; end if;
  if exists (select 1 from public.associate_life_periods where associate_id = a.id and ended_on > p_on) then return; end if;
  if open_period.id is not null then
    if p_on < open_period.started_on then return; end if;
    if p_on = open_period.started_on then
      if p_expected is null then
        delete from public.associate_life_periods where id = open_period.id;
      else
        update public.associate_life_periods set branch = p_expected, source = 'automatico', updated_at = now() where id = open_period.id;
      end if;
      return;
    end if;
    update public.associate_life_periods set ended_on = p_on, updated_at = now() where id = open_period.id;
  end if;
  if p_expected is not null then
    -- Volta no mesmo dia em que saiu, no mesmo ramo: reabre o período em vez de criar outro colado.
    update public.associate_life_periods set ended_on = null, updated_at = now()
    where associate_id = a.id and ended_on = p_on and branch = p_expected;
    if not found then
      insert into public.associate_life_periods(group_id, associate_id, branch, started_on, source, created_by)
      values (a.group_id, a.id, p_expected, p_on, 'automatico', auth.uid());
    end if;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.life_period_followed', 'associate', a.id::text,
    jsonb_build_object('date', p_on, 'from', open_period.branch, 'to', p_expected));
end;
$$;


--
-- Name: life_follow_function(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_follow_function() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; on_date date;
begin
  if new.kind not in ('escotista', 'dirigente') and (tg_op = 'INSERT' or old.kind not in ('escotista', 'dirigente')) then
    return null;
  end if;
  select * into a from public.associates where id = new.associate_id;
  if a.branch <> 'adulto' or not a.active then return null; end if;
  on_date := case
    when new.ended_on is not null and (tg_op = 'INSERT' or old.ended_on is distinct from new.ended_on) then new.ended_on
    else coalesce(new.started_on, public.life_today()) end;
  perform public.life_follow(a.id, on_date, public.life_expected_branch(a.id, a.branch, true, on_date));
  return null;
end;
$$;


--
-- Name: life_follow_move(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_follow_move() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.life_follow(new.associate_id, new.move_date,
    public.life_expected_branch(new.associate_id, new.to_branch, true, new.move_date));
  return null;
end;
$$;


--
-- Name: life_follow_movement(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_follow_movement() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  if exists (select 1 from public.associate_movements where associate_id = new.associate_id and movement_date > new.movement_date) then
    return null;
  end if;
  select * into a from public.associates where id = new.associate_id;
  perform public.life_follow(a.id, new.movement_date,
    public.life_expected_branch(a.id, a.branch, new.kind = 'entrada', new.movement_date));
  return null;
end;
$$;


--
-- Name: life_notes_set(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_notes_set(p_associate_id uuid, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; clean text := nullif(btrim(coalesce(p_notes, '')), '');
begin
  a := public.life_associate_for_edit(p_associate_id);
  if char_length(clean) > 4000 then raise exception 'Anotações: no máximo 4000 caracteres'; end if;
  update public.associates set life_notes = clean, updated_at = now() where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.life_notes_set', 'associate', a.id::text, jsonb_build_object('length', char_length(clean)));
end;
$$;


--
-- Name: life_period_check(uuid, public.scout_branch, date, date, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_period_check(p_associate_id uuid, p_branch public.scout_branch, p_started_on date, p_ended_on date, p_place text, p_except uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clash record;
begin
  if p_branch is null then raise exception 'Escolha o ramo do período'; end if;
  if p_started_on is null then raise exception 'Informe o início do período'; end if;
  if p_started_on > public.life_today() then raise exception 'O início do período não pode ser futuro'; end if;
  if p_ended_on is not null and p_ended_on <= p_started_on then raise exception 'O fim do período deve ser depois do início'; end if;
  if p_ended_on > public.life_today() then raise exception 'O fim do período não pode ser futuro: deixe vazio enquanto vigente'; end if;
  if char_length(p_place) > 80 then raise exception 'Outro grupo: no máximo 80 caracteres'; end if;
  select started_on, ended_on into clash from public.associate_life_periods
  where associate_id = p_associate_id and id is distinct from p_except
    and daterange(started_on, ended_on, '[)') && daterange(p_started_on, p_ended_on, '[)')
  order by started_on limit 1;
  if found then
    raise exception 'O período se sobrepõe a outro (% a %)', to_char(clash.started_on, 'DD/MM/YYYY'),
      coalesce(to_char(clash.ended_on, 'DD/MM/YYYY'), 'hoje');
  end if;
end;
$$;


--
-- Name: life_period_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_period_delete(p_period_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.associate_life_periods%rowtype; a public.associates%rowtype;
begin
  select * into p from public.associate_life_periods where id = p_period_id;
  if p.id is null then raise exception 'Período não encontrado'; end if;
  a := public.life_associate_for_edit(p.associate_id);
  delete from public.associate_life_periods where id = p.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.life_period_deleted', 'associate', a.id::text,
    jsonb_build_object('period_id', p.id, 'branch', p.branch, 'started_on', p.started_on, 'ended_on', p.ended_on, 'place', p.place));
end;
$$;


--
-- Name: life_period_save(uuid, uuid, public.scout_branch, date, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_period_save(p_associate_id uuid, p_period_id uuid, p_branch public.scout_branch, p_started_on date, p_ended_on date, p_place text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; saved uuid; before jsonb; clean_place text := nullif(btrim(coalesce(p_place, '')), '');
begin
  a := public.life_associate_for_edit(p_associate_id);
  if p_period_id is not null then
    before := public.life_period_snapshot(p_period_id);
    if not exists (select 1 from public.associate_life_periods where id = p_period_id and associate_id = a.id) then
      raise exception 'Período não encontrado';
    end if;
  end if;
  perform public.life_period_check(a.id, p_branch, p_started_on, p_ended_on, clean_place, p_period_id);
  if p_period_id is null then
    insert into public.associate_life_periods(group_id, associate_id, branch, started_on, ended_on, place, created_by)
    values (a.group_id, a.id, p_branch, p_started_on, p_ended_on, clean_place, auth.uid())
    returning id into saved;
  else
    update public.associate_life_periods set branch = p_branch, started_on = p_started_on, ended_on = p_ended_on,
      place = clean_place, source = 'manual', updated_at = now()
    where id = p_period_id returning id into saved;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), case when p_period_id is null then 'associate.life_period_added' else 'associate.life_period_updated' end,
    'associate', a.id::text, jsonb_build_object('period_id', saved, 'before', before, 'after', public.life_period_snapshot(saved)));
  return saved;
end;
$$;


--
-- Name: life_period_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_period_snapshot(p_period_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('branch', branch, 'started_on', started_on, 'ended_on', ended_on, 'place', place, 'source', source)
  from public.associate_life_periods where id = p_period_id;
$$;


--
-- Name: life_period_switch(uuid, date, public.scout_branch); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_period_switch(p_associate_id uuid, p_date date, p_branch public.scout_branch) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; open_period public.associate_life_periods%rowtype;
begin
  a := public.life_associate_for_edit(p_associate_id);
  if p_date is null then raise exception 'Informe a data'; end if;
  if p_date > public.life_today() then raise exception 'A data não pode ser futura'; end if;
  select * into open_period from public.associate_life_periods where associate_id = a.id and ended_on is null;
  if open_period.id is null and p_branch is null then raise exception 'Não há período vigente para encerrar'; end if;
  if open_period.id is not null then
    if p_date < open_period.started_on then
      raise exception 'O período vigente começou em %: escolha uma data depois', to_char(open_period.started_on, 'DD/MM/YYYY');
    elsif p_date = open_period.started_on then
      delete from public.associate_life_periods where id = open_period.id;
    else
      update public.associate_life_periods set ended_on = p_date, updated_at = now() where id = open_period.id;
    end if;
  end if;
  if p_branch is not null then
    perform public.life_period_check(a.id, p_branch, p_date, null, null, null);
    insert into public.associate_life_periods(group_id, associate_id, branch, started_on, source, created_by)
    values (a.group_id, a.id, p_branch, p_date, 'manual', auth.uid());
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.life_period_switched', 'associate', a.id::text,
    jsonb_build_object('date', p_date, 'closed', open_period.id, 'from', open_period.branch, 'to', p_branch));
end;
$$;


--
-- Name: life_periods_add(uuid, jsonb, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_periods_add(p_associate_id uuid, p_periods jsonb, p_source text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; item jsonb; total int := 0; p_branch public.scout_branch; p_start date; p_end date; clean_place text;
begin
  a := public.life_associate_for_edit(p_associate_id);
  if p_source not in ('cadastro', 'planilha') then raise exception 'Origem inválida'; end if;
  if jsonb_typeof(p_periods) <> 'array' or jsonb_array_length(p_periods) = 0 then raise exception 'Nenhum período para incluir'; end if;
  for item in select value from jsonb_array_elements(p_periods) loop
    p_branch := (item->>'branch')::public.scout_branch;
    p_start := (item->>'started_on')::date;
    p_end := nullif(item->>'ended_on', '')::date;
    clean_place := nullif(btrim(coalesce(item->>'place', '')), '');
    perform public.life_period_check(a.id, p_branch, p_start, p_end, clean_place, null);
    insert into public.associate_life_periods(group_id, associate_id, branch, started_on, ended_on, place, source, created_by)
    values (a.group_id, a.id, p_branch, p_start, p_end, clean_place, p_source, auth.uid());
    total := total + 1;
  end loop;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.life_periods_added', 'associate', a.id::text,
    jsonb_build_object('source', p_source, 'periods', p_periods));
  return total;
end;
$$;


--
-- Name: life_star_deliver(uuid, integer, date); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_star_deliver(p_associate_id uuid, p_star integer, p_date date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  a := public.life_associate_for_edit(p_associate_id);
  if p_star is null or p_star < 1 or p_star > 99 then raise exception 'Estrela inválida'; end if;
  if p_date > public.life_today() then raise exception 'A data da entrega não pode ser futura'; end if;
  insert into public.associate_stars(associate_id, star, group_id, delivered_on, updated_by)
  values (a.id, p_star, a.group_id, p_date, auth.uid())
  on conflict (associate_id, star) do update set delivered_on = excluded.delivered_on, updated_by = auth.uid(), updated_at = now();
  delete from public.associate_stars where associate_id = a.id and star = p_star and branch is null and delivered_on is null;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), case when p_date is null then 'associate.star_undelivered' else 'associate.star_delivered' end,
    'associate', a.id::text, jsonb_build_object('star', p_star, 'date', p_date));
end;
$$;


--
-- Name: life_star_set_branch(uuid, integer, public.scout_branch); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_star_set_branch(p_associate_id uuid, p_star integer, p_branch public.scout_branch) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  a := public.life_associate_for_edit(p_associate_id);
  if p_star is null or p_star < 1 or p_star > 99 then raise exception 'Estrela inválida'; end if;
  insert into public.associate_stars(associate_id, star, group_id, branch, updated_by)
  values (a.id, p_star, a.group_id, p_branch, auth.uid())
  on conflict (associate_id, star) do update set branch = excluded.branch, updated_by = auth.uid(), updated_at = now();
  delete from public.associate_stars where associate_id = a.id and star = p_star and branch is null and delivered_on is null;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.star_branch_set', 'associate', a.id::text, jsonb_build_object('star', p_star, 'branch', p_branch));
end;
$$;


--
-- Name: life_today(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.life_today() RETURNS date
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;


--
-- Name: link_reconciliation(uuid[], uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[]) RETURNS uuid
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
  moved record;
begin
  select coalesce(array_agg(distinct x), '{}') into line_ids from unnest(p_statement_line_ids) x where x is not null;
  select coalesce(array_agg(distinct x), '{}') into entry_ids from unnest(p_ledger_entry_ids) x where x is not null;
  line_count := cardinality(line_ids);
  entry_count := cardinality(entry_ids);
  if line_count = 0 or entry_count = 0 then raise exception 'Selecione ao menos uma linha do extrato e um lançamento'; end if;
  if line_count > 1 and entry_count > 1 then
    raise exception 'Vincule uma linha a vários lançamentos ou um lançamento a várias linhas, não vários com vários';
  end if;
  if line_count > 200 or entry_count > 200 then raise exception 'Seleção grande demais'; end if;

  -- trava as linhas e os lançamentos na mesma ordem para evitar corridas
  perform 1 from public.statement_lines where id = any(line_ids) order by id for update;
  perform 1 from public.ledger_entries where id = any(entry_ids) order by id for update;

  select min(group_id::text)::uuid, min(account_id::text)::uuid into first_group, first_account
  from public.statement_lines where id = any(line_ids);
  if first_group is null or not public.can_edit_group(first_group) then raise exception 'Linha do extrato não encontrada ou sem permissão'; end if;

  if (select count(*) from public.statement_lines where id = any(line_ids) and group_id = first_group and account_id = first_account) <> line_count then
    raise exception 'As linhas do extrato precisam ser da mesma conta';
  end if;
  if (select count(*) from public.ledger_entries where id = any(entry_ids) and group_id = first_group) <> entry_count then
    raise exception 'Lançamento não encontrado ou sem permissão';
  end if;
  -- Lançamentos ainda em "A definir" (digitados sem conta) passam para a conta do extrato ao vincular.
  for moved in
    update public.ledger_entries e set account_id = first_account, updated_at = now()
    from public.accounts a
    where e.id = any(entry_ids) and a.id = e.account_id and a.name = 'A definir' and a.group_id = first_group
    returning e.id, a.id as from_account
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (first_group, auth.uid(), 'ledger_entry.account_changed', 'ledger_entry', moved.id::text,
      jsonb_build_object('from', moved.from_account, 'to', first_account, 'reason', 'conciliação'));
  end loop;
  if exists (select 1 from public.ledger_entries where id = any(entry_ids) and account_id <> first_account) then
    raise exception 'Os lançamentos precisam ser da mesma conta do extrato';
  end if;
  if exists (select 1 from public.statement_lines where id = any(line_ids) and status <> 'aberta') then
    raise exception 'Alguma linha do extrato já foi conciliada ou ignorada';
  end if;
  if exists (select 1 from public.reconciliation_links where ledger_entry_id = any(entry_ids)) then
    raise exception 'Algum lançamento já está conciliado';
  end if;
  if exists (select 1 from public.ledger_entries where id = any(entry_ids) and outside_statement) then
    raise exception 'Algum lançamento está marcado como fora do extrato';
  end if;

  select sum(amount_cents) into line_sum from public.statement_lines where id = any(line_ids);
  select sum(total_cents) into entry_sum from public.ledger_entries where id = any(entry_ids);
  if line_sum <> entry_sum then
    raise exception 'As somas não batem: extrato % e lançamentos % (centavos)', line_sum, entry_sum;
  end if;

  -- cada lado soma o próprio valor: 1:N usa o total de cada lançamento; N:1, o valor de cada linha
  if line_count = 1 then
    insert into public.reconciliation_links(statement_line_id, ledger_entry_id, amount_cents, created_by, link_set_id)
    select line_ids[1], e.id, e.total_cents, auth.uid(), set_id from public.ledger_entries e where e.id = any(entry_ids);
  else
    insert into public.reconciliation_links(statement_line_id, ledger_entry_id, amount_cents, created_by, link_set_id)
    select l.id, entry_ids[1], l.amount_cents, auth.uid(), set_id from public.statement_lines l where l.id = any(line_ids);
  end if;

  update public.statement_lines set status = 'conciliada' where id = any(line_ids);

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (first_group, auth.uid(), 'reconciliation.linked', 'reconciliation', set_id::text,
    jsonb_build_object('account_id', first_account, 'statement_line_ids', to_jsonb(line_ids),
      'ledger_entry_ids', to_jsonb(entry_ids), 'amount_cents', line_sum));
  return set_id;
end;
$$;


--
-- Name: members_drop_if_empty(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.members_drop_if_empty(p_group_id uuid, p_user_id uuid) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: merge_ledger_entries(uuid, uuid[], jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.merge_ledger_entries(p_group_id uuid, p_split_ids uuid[], p_entry jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  entry_ids uuid[];
  target_id uuid;
  sources uuid[];
  before jsonb;
  source uuid;
  any_to_review boolean;
  new_date date := nullif(p_entry->>'date', '')::date;
  new_name text := trim(coalesce(p_entry->>'name', ''));
  new_account uuid := nullif(p_entry->>'account_id', '')::uuid;
  new_method uuid := nullif(p_entry->>'payment_method_id', '')::uuid;
  new_notes text := nullif(trim(coalesce(p_entry->>'notes', '')), '');
begin
  select coalesce(array_agg(distinct entry_id), '{}') into entry_ids from public.entry_splits where id = any(ids);
  perform public.bulk_lock_entries(p_group_id, entry_ids);
  if cardinality(entry_ids) < 2 then raise exception 'Marque rateios de pelo menos dois lançamentos para agrupar'; end if;
  if new_date is null then raise exception 'Informe a data do lançamento'; end if;
  if char_length(new_name) not between 2 and 200 then raise exception 'Informe um histórico com 2 a 200 caracteres'; end if;
  if not exists (select 1 from public.accounts where id = new_account and group_id = p_group_id and active) then raise exception 'Escolha uma conta ativa'; end if;
  if not exists (select 1 from public.payment_methods where id = new_method and group_id = p_group_id and active) then raise exception 'Escolha uma forma de pagamento ativa'; end if;
  if char_length(p_entry->>'document') > 60 then raise exception 'Documento: no máximo 60 caracteres'; end if;
  if char_length(new_notes) > 2000 then raise exception 'Observações: no máximo 2.000 caracteres'; end if;
  if exists (select 1 from public.reconciliation_links where ledger_entry_id = any(entry_ids)) then
    raise exception 'Há lançamento conciliado com o extrato: desfaça a conciliação antes de agrupar';
  end if;

  -- continua o registro do primeiro rateio marcado (ordem de `p_split_ids`)
  select s.entry_id into target_id from public.entry_splits s where s.id = any(ids) order by array_position(p_split_ids, s.id) limit 1;
  sources := array_remove(entry_ids, target_id);
  if exists (select 1 from public.entry_attachments where entry_id = any(sources)) then
    raise exception 'Há comprovante num lançamento que seria agrupado: marque primeiro um rateio do lançamento que tem o comprovante';
  end if;

  before := public.ledger_entry_snapshot(target_id);
  select bool_or(review_status = 'para_revisar') into any_to_review from public.ledger_entries where id = any(entry_ids);
  update public.entry_splits set entry_id = target_id where entry_id = any(sources);
  foreach source in array sources loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.merged', 'ledger_entry', source::text,
      jsonb_build_object('into', target_id, 'snapshot', public.ledger_entry_snapshot(source)));
  end loop;
  delete from public.ledger_entries where id = any(sources);
  update public.ledger_entries set
    entry_date = new_date, name = new_name, account_id = new_account, payment_method_id = new_method,
    document = nullif(trim(coalesce(p_entry->>'document', '')), ''), document_filed = coalesce((p_entry->>'filed')::boolean, false), notes = new_notes,
    total_cents = (select sum(amount_cents) from public.entry_splits where entry_id = target_id),
    review_status = case when any_to_review then 'para_revisar' else review_status end,
    updated_at = now()
  where id = target_id;
  if (select total_cents from public.ledger_entries where id = target_id) = 0 then
    raise exception 'Agrupados, os rateios somam zero: um lançamento não pode ter total zero';
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'ledger_entry.updated', 'ledger_entry', target_id::text,
    jsonb_build_object('before', before, 'after', public.ledger_entry_snapshot(target_id), 'reason', 'agrupado', 'merged', to_jsonb(sources)));
  return target_id;
end;
$$;


--
-- Name: module_role_of(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.module_role_of(p_group_id uuid, p_module text) RETURNS public.module_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_module
    when 'finance' then public.finance_role_of(p_group_id)
    when 'inventory' then public.inventory_role_of(p_group_id)
    when 'associates' then public.associates_role_of(p_group_id)
    when 'tasks' then public.tasks_role_of(p_group_id)
  end;
$$;


--
-- Name: move_ledger_entries_account(uuid[], uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.move_ledger_entries_account(p_entry_ids uuid[], p_account_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  entry_ids uuid[];
  entry_count int;
  target_group uuid;
  moved record;
  moved_count int := 0;
  unlinked_count int;
begin
  select coalesce(array_agg(distinct x), '{}') into entry_ids from unnest(p_entry_ids) x where x is not null;
  entry_count := cardinality(entry_ids);
  if entry_count = 0 then raise exception 'Selecione ao menos um lançamento'; end if;
  if entry_count > 500 then raise exception 'Seleção grande demais: no máximo 500 lançamentos por vez'; end if;

  select group_id into target_group from public.accounts where id = p_account_id and active;
  if target_group is null then raise exception 'Conta inválida'; end if;
  if not public.can_admin_finance(target_group) then raise exception 'Sem permissão: ações em lote são do administrador do Financeiro'; end if;

  perform 1 from public.ledger_entries where id = any(entry_ids) order by id for update;
  if (select count(*) from public.ledger_entries where id = any(entry_ids) and group_id = target_group) <> entry_count then
    raise exception 'Lançamento não encontrado ou sem permissão';
  end if;

  select count(distinct rl.link_set_id) into unlinked_count
  from public.reconciliation_links rl
  join public.ledger_entries e on e.id = rl.ledger_entry_id
  where e.id = any(entry_ids) and e.account_id <> p_account_id;

  for moved in
    update public.ledger_entries e set account_id = p_account_id, updated_at = now()
    from (select id, account_id from public.ledger_entries where id = any(entry_ids) and account_id <> p_account_id) old
    where e.id = old.id
    returning e.id, old.account_id as from_account
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (target_group, auth.uid(), 'ledger_entry.account_changed', 'ledger_entry', moved.id::text,
      jsonb_build_object('from', moved.from_account, 'to', p_account_id, 'reason', 'em lote'));
    moved_count := moved_count + 1;
  end loop;

  return jsonb_build_object('moved', moved_count, 'unchanged', entry_count - moved_count, 'unlinked', unlinked_count);
end;
$$;


--
-- Name: next_category_position(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.next_category_position(p_parent_id uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(max(position) + 1, 0) from public.categories where parent_id = p_parent_id;
$$;


--
-- Name: open_debts(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.open_debts(p_group_id uuid) RETURNS TABLE(id uuid, associate_id uuid, category_id uuid, description text, debt_date date, amount_cents bigint, open_cents bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select d.id, d.associate_id, d.category_id, d.description, d.debt_date, d.amount_cents, d.amount_cents - public.debt_paid_cents(d.id)
  from public.debts d
  where d.group_id = p_group_id and public.can_write_finance(p_group_id) and d.amount_cents > public.debt_paid_cents(d.id)
  order by d.debt_date, d.created_at;
$$;


--
-- Name: patrol_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.patrol_snapshot(p_patrol_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('section_id', p.section_id, 'name', p.name, 'active', p.active) from public.patrols p where p.id = p_patrol_id;
$$;


--
-- Name: payment_receipt_issue(uuid, text, text, bigint, date, text, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.payment_receipt_issue(p_entry_id uuid, p_payee_name text, p_payee_document text, p_amount_cents bigint, p_received_on date, p_description text, p_payment_kind text, p_payment_other text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare e public.ledger_entries%rowtype; used bigint; y int; n int; new_id uuid; line text; new_notes text;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.can_edit_group(e.group_id) then
    raise exception 'Lançamento não encontrado ou sem permissão para emitir recibos';
  end if;
  if e.total_cents >= 0 then raise exception 'Recibo de pagamento só para lançamento de despesa'; end if;
  if char_length(btrim(coalesce(p_payee_name, ''))) < 3 then raise exception 'Informe o nome completo de quem recebeu'; end if;
  if not (public.cpf_valid(p_payee_document) or public.cnpj_valid(p_payee_document)) then
    raise exception 'CPF ou CNPJ de quem recebeu inválido';
  end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'Informe o valor pago'; end if;
  if p_received_on is null then raise exception 'Informe a data do recebimento'; end if;
  if char_length(btrim(coalesce(p_description, ''))) < 3 then raise exception 'Informe a que se refere o pagamento'; end if;
  if char_length(btrim(p_description)) > 300 then raise exception 'Descrição: no máximo 300 caracteres'; end if;
  if p_payment_kind is null or p_payment_kind not in ('pix', 'transferencia', 'dinheiro', 'outra') then
    raise exception 'Escolha a forma de pagamento';
  end if;
  if p_payment_kind = 'outra' and char_length(btrim(coalesce(p_payment_other, ''))) < 2 then
    raise exception 'Especifique a outra forma de pagamento';
  end if;
  select coalesce(sum(amount_cents), 0) into used from public.donation_receipts
    where entry_id = e.id and canceled_at is null;
  if used + p_amount_cents > -e.total_cents then
    raise exception 'O valor passa do total do lançamento (R$ % já em outros recibos)', public.brl(used);
  end if;

  y := extract(year from p_received_on)::int;
  -- numeração própria dos recibos de pagamento, sem buracos nem repetição
  perform pg_advisory_xact_lock(hashtextextended('payment_receipt:' || e.group_id || ':' || y, 0));
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts
    where group_id = e.group_id and kind = 'pagamento' and year = y;

  line := public.receipt_notes_line(n, y);
  new_notes := case when coalesce(btrim(e.notes), '') = '' then line else rtrim(e.notes, E'\n ') || E'\n' || line end;
  if char_length(new_notes) > 2000 then
    raise exception 'A observação do lançamento está cheia: encurte-a para caber o número do recibo';
  end if;

  insert into public.donation_receipts(group_id, kind, year, number, entry_id, donor_name, donor_document,
    amount_cents, received_on, description, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, 'pagamento', y, n, e.id, btrim(p_payee_name), p_payee_document, p_amount_cents, p_received_on,
    btrim(p_description), p_payment_kind, case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  update public.ledger_entries set notes = new_notes, updated_at = now() where id = e.id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'kind', 'pagamento', 'number', n, 'year', y,
      'donor_name', btrim(p_payee_name), 'amount_cents', p_amount_cents, 'notes_line', line));
  return new_id;
end;
$_$;


--
-- Name: pioneer_init_controls(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pioneer_init_controls(p_associate_id uuid, p_group_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  INSERT INTO public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, updated_by)
  SELECT p_group_id, p_associate_id, i.id, a.initial_status,
    CASE WHEN a.initial_status = 'nao' OR i.value_kind = 'data_etapa' THEN NULL ELSE current_date END,
    CASE WHEN a.initial_status = 'ok' AND i.validity_months IS NOT NULL
      THEN (current_date + make_interval(months => i.validity_months))::date END,
    auth.uid()
  FROM public.control_items i
  JOIN public.control_item_audiences a ON a.item_id = i.id AND a.audience = 'responsavel'
  WHERE i.group_id = p_group_id AND i.active AND a.initial_status IS NOT NULL
    AND NOT public.control_item_applies(i.id, 'jovem')
  ON CONFLICT DO NOTHING;
$$;


--
-- Name: pioneer_init_controls_trigger(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.pioneer_init_controls_trigger() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.branch = 'pioneiro' and (tg_op = 'INSERT' or old.branch is distinct from new.branch) then
    perform public.pioneer_init_controls(new.id, new.group_id);
  end if;
  return new;
end;
$$;


--
-- Name: preview_statement_lines(uuid, date, date, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.preview_statement_lines(p_account_id uuid, p_period_from date, p_period_to date, p_lines jsonb) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account_group uuid; result jsonb;
begin
  select group_id into account_group from public.accounts where id = p_account_id;
  if account_group is null or not public.can_edit_group(account_group) then raise exception 'Conta não encontrada ou sem permissão'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then raise exception 'Linhas inválidas'; end if;
  if jsonb_array_length(p_lines) > 10000 then raise exception 'Arquivo grande demais: no máximo 10.000 linhas por vez'; end if;

  with input as (
    select t.ord,
      (t.v->>'date')::date as line_date,
      (t.v->>'amountCents')::bigint as amount_cents,
      trim(t.v->>'description') as description,
      nullif(trim(t.v->>'externalId'), '') as external_id
    from jsonb_array_elements(p_lines) with ordinality as t(v, ord)
  ), numbered as (
    select input.*, public.statement_line_fingerprint(p_account_id, line_date, amount_cents, description,
      (row_number() over (partition by line_date, amount_cents, public.statement_description_key(description) order by ord))::int) as fingerprint
    from input
  ), exact as (
    select n.ord, coalesce(
      (select l.id from public.statement_lines l where l.account_id = p_account_id and l.fingerprint = n.fingerprint),
      (select l.id from public.statement_lines l where l.account_id = p_account_id and n.external_id is not null
        and l.external_id = n.external_id and l.line_date = n.line_date and l.amount_cents = n.amount_cents)
    ) as match_id
    from numbered n
  ), unexplained as (
    -- linhas já gravadas na conta que nenhuma linha do arquivo repete exatamente
    select l.* from public.statement_lines l
    where l.account_id = p_account_id and l.status <> 'ignorada'
      and l.line_date between coalesce(p_period_from, (select min(line_date) from input)) and coalesce(p_period_to, (select max(line_date) from input))
      and not exists (select 1 from exact e where e.match_id = l.id)
  ), classified as (
    select n.ord, n.line_date, n.amount_cents, e.match_id,
      case when e.match_id is not null then null else (
        select u.id from unexplained u where u.line_date = n.line_date and u.amount_cents = n.amount_cents order by u.id limit 1
      ) end as suspect_id
    from numbered n join exact e on e.ord = n.ord
  )
  select jsonb_build_object(
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
        'index', c.ord,
        'status', case when c.match_id is not null then 'importada' when c.suspect_id is not null then 'suspeita' else 'nova' end,
        'matchDescription', (select l.description from public.statement_lines l where l.id = coalesce(c.match_id, c.suspect_id)),
        'matchStatus', (select l.status from public.statement_lines l where l.id = coalesce(c.match_id, c.suspect_id))
      ) order by c.ord) from classified c), '[]'::jsonb),
    'orphans', coalesce((select jsonb_agg(jsonb_build_object(
        'id', u.id, 'date', u.line_date, 'description', u.description, 'amountCents', u.amount_cents, 'status', u.status
      ) order by u.line_date, u.amount_cents)
      from unexplained u where not exists (select 1 from classified c where c.suspect_id = u.id)), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;


--
-- Name: realized_by_month(uuid, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.realized_by_month(p_group_id uuid, p_year integer) RETURNS TABLE(category_id uuid, month integer, amount_cents bigint)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select s.category_id, extract(month from e.entry_date)::int as month, sum(s.amount_cents)::bigint as amount_cents
  from public.entry_splits s
  join public.ledger_entries e on e.id = s.entry_id
  where e.group_id = p_group_id
    and e.entry_date >= make_date(p_year, 1, 1)
    and e.entry_date < make_date(p_year + 1, 1, 1)
  group by s.category_id, extract(month from e.entry_date);
$$;


--
-- Name: receipt_notes_line(integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.receipt_notes_line(p_number integer, p_year integer) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select 'Recibo de pagamento nº ' || public.receipt_number(p_number, p_year);
$$;


--
-- Name: receipt_number(integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.receipt_number(p_number integer, p_year integer) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select lpad(p_number::text, greatest(3, char_length(p_number::text)), '0') || '/' || p_year;
$$;


--
-- Name: registration_renew(uuid, uuid, uuid, date, text, uuid, text, boolean, bigint, jsonb, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.registration_renew(p_request_id uuid, p_group_id uuid, p_associate_id uuid, p_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  person public.associates;
  validity_id uuid;
  year_id uuid;
  old_validity jsonb;
  old_year jsonb;
  new_date date;
  new_year integer := extract(year from now() at time zone 'America/Sao_Paulo');
  new_entry uuid;
  previous_request public.registration_renewal_reviews;
begin
  if not public.can_write_finance(p_group_id) then raise exception 'Sem permissão para registrar a renovação.'; end if;
  select * into person from public.associates where id = p_associate_id and group_id = p_group_id and active for update;
  if not found then raise exception 'Associado ativo não encontrado.'; end if;
  select * into previous_request from public.registration_renewal_reviews where id = p_request_id;
  if found then
    if previous_request.associate_id <> person.id or previous_request.created_by is distinct from auth.uid()
      or previous_request.entry_id is null then raise exception 'Esta renovação já foi registrada.'; end if;
    return previous_request.entry_id;
  end if;
  if exists (select 1 from public.registration_renewal_reviews where associate_id = person.id and decision is null) then
    raise exception 'Já existe uma renovação para revisar na ficha do associado.';
  end if;
  if p_total_cents >= 0 or not exists (
    select 1 from jsonb_array_elements(p_splits) s
    join public.categories c on c.id = (s->>'category_id')::uuid
    where c.group_id = p_group_id and c.kind = 'despesa'
      and not exists (
        select 1 from public.registration_settings r where r.group_id = p_group_id
          and r.expense_category_id is not null and r.expense_category_id <> c.id
      )
      and (s->>'associate_id')::uuid = person.id and (s->>'amount_cents')::bigint < 0
  ) then raise exception 'Vincule ao associado um rateio de despesa da renovação.'; end if;

  select id into validity_id from public.control_items
  where group_id = p_group_id and active and directorate = 'administrativa'
    and value_kind = 'data' and lower(trim(name)) = 'validade do registro' order by position, id limit 1;
  select id into year_id from public.control_items
  where group_id = p_group_id and active and directorate = 'administrativa'
    and value_kind = 'ano' and lower(trim(name)) = 'ano-base do registro' order by position, id limit 1;
  if validity_id is null or year_id is null
    or not public.control_item_applies(validity_id, public.associate_audience_of(person.id))
    or not public.control_item_applies(year_id, public.associate_audience_of(person.id))
  then raise exception 'Configure a validade e o ano-base do registro no Controle de Dados.'; end if;

  perform 1 from public.control_statuses where associate_id = person.id and item_id in (validity_id, year_id)
    order by item_id for update;
  old_validity := public.control_status_snapshot(person.id, validity_id);
  old_year := public.control_status_snapshot(person.id, year_id);
  new_date := ((old_validity->>'valid_until')::date + interval '12 months')::date;
  if new_date is null then raise exception 'Informe a validade anterior no Controle de Dados antes de renovar.'; end if;

  new_entry := public.create_ledger_entry(p_group_id, p_date, p_name, p_payment_method_id, p_document,
    p_document_filed, p_total_cents, p_splits, p_account_id, p_notes);

  insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, value_year, updated_by)
  values (p_group_id, person.id, validity_id, 'ok', p_date, new_date, null, auth.uid()),
    (p_group_id, person.id, year_id, 'ok', p_date, null, new_year, auth.uid())
  on conflict (associate_id, item_id) do update set status = excluded.status, status_date = excluded.status_date,
    valid_until = excluded.valid_until, value_year = excluded.value_year, updated_by = excluded.updated_by, updated_at = now();

  insert into public.registration_renewal_reviews(id, group_id, associate_id, entry_id, validity_item_id, year_item_id,
    previous_validity, previous_year, next_validity, next_year)
  values (p_request_id, p_group_id, person.id, new_entry, validity_id, year_id, old_validity, old_year,
    public.control_status_snapshot(person.id, validity_id), public.control_status_snapshot(person.id, year_id));

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associate.registration_renewed', 'associate', person.id::text,
    jsonb_build_object('entry_id', new_entry, 'valid_until', new_date, 'value_year', new_year, 'review_id', p_request_id));
  return new_entry;
end;
$$;


--
-- Name: registration_renewal_review(uuid, text, date, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.registration_renewal_review(p_id uuid, p_decision text, p_validity date, p_year integer, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare review public.registration_renewal_reviews;
declare snapshot jsonb;
begin
  select * into review from public.registration_renewal_reviews where id = p_id for update;
  if not found or not public.can_manage_associates(review.group_id) then
    raise exception 'Renovação não encontrada ou sem permissão.';
  end if;
  if review.decision is not null then raise exception 'Esta renovação já foi revisada.'; end if;
  if p_decision is null or p_decision not in ('accept', 'correct', 'undo') then raise exception 'Escolha a decisão.'; end if;

  perform 1 from public.control_statuses
  where associate_id = review.associate_id and item_id in (review.validity_item_id, review.year_item_id)
  order by item_id for update;
  if p_decision = 'undo' then
    if public.control_status_snapshot(review.associate_id, review.validity_item_id) is distinct from review.next_validity
      or public.control_status_snapshot(review.associate_id, review.year_item_id) is distinct from review.next_year then
      raise exception 'A ficha mudou depois da renovação. Confira os valores atuais antes de corrigir.';
    end if;
    if nullif(trim(p_reason), '') is null then raise exception 'Informe o motivo para desfazer.'; end if;
    for snapshot in select review.previous_validity union all select review.previous_year loop
      if snapshot is null then
        delete from public.control_statuses where associate_id = review.associate_id and item_id = review.year_item_id;
      else
        update public.control_statuses set status = (snapshot->>'status')::public.control_status,
          status_date = (snapshot->>'status_date')::date, valid_until = (snapshot->>'valid_until')::date,
          value_year = (snapshot->>'value_year')::integer, note = snapshot->>'note', updated_at = now(), updated_by = auth.uid()
        where associate_id = review.associate_id and item_id = (snapshot->>'item_id')::uuid;
      end if;
    end loop;
  elsif p_decision = 'correct' then
    if p_validity is null or p_year is null or p_year not between 1900 and 2100 then
      raise exception 'Informe a validade e o ano-base.';
    end if;
    perform public.control_status_set(review.associate_id, review.validity_item_id, 'ok', current_date, p_validity, null, null);
    perform public.control_status_set(review.associate_id, review.year_item_id, 'ok', current_date, null, null, p_year);
  end if;

  update public.registration_renewal_reviews set decision = p_decision, reviewed_at = now(), reviewed_by = auth.uid()
  where id = review.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (review.group_id, auth.uid(), 'associate.registration_reviewed', 'associate', review.associate_id::text,
    jsonb_build_object('entry_id', review.entry_id, 'review_id', review.id, 'decision', p_decision, 'reason', p_reason,
      'validity', public.control_status_snapshot(review.associate_id, review.validity_item_id),
      'base_year', public.control_status_snapshot(review.associate_id, review.year_item_id)));
end;
$$;


--
-- Name: reject_reconciliation_suggestion(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reject_reconciliation_suggestion(p_statement_line_id uuid, p_ledger_entry_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid;
begin
  select group_id into line_group from public.statement_lines where id = p_statement_line_id;
  if line_group is null or not public.can_edit_group(line_group) then raise exception 'Linha do extrato não encontrada ou sem permissão'; end if;
  if not exists (select 1 from public.ledger_entries where id = p_ledger_entry_id and group_id = line_group) then
    raise exception 'Lançamento não encontrado ou sem permissão';
  end if;
  insert into public.reconciliation_rejections(statement_line_id, ledger_entry_id, rejected_by)
  values (p_statement_line_id, p_ledger_entry_id, auth.uid())
  on conflict do nothing;
  if found then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (line_group, auth.uid(), 'reconciliation.suggestion_rejected', 'statement_line', p_statement_line_id::text,
      jsonb_build_object('ledger_entry_id', p_ledger_entry_id));
  end if;
end;
$$;


--
-- Name: relative_financial_candidate(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relative_financial_candidate(p_associate_id uuid, p_except uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select id from public.relative_links
  where associate_id = p_associate_id and id is distinct from p_except
  order by legal desc, (kinship in ('mae', 'pai')) desc, position, created_at
  limit 1;
$$;


--
-- Name: relative_link_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relative_link_snapshot(p_link_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('associate_id', l.associate_id, 'relative_id', l.relative_id, 'relative_name', r.name,
    'relative_associate_id', r.associate_id, 'kinship', l.kinship, 'kinship_note', l.kinship_note, 'legal', l.legal, 'financial', l.financial)
  from public.relative_links l join public.relatives r on r.id = l.relative_id where l.id = p_link_id;
$$;


--
-- Name: relative_links_financial(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relative_links_financial() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare pioneer boolean;
begin
  -- os ajustes feitos aqui (desmarcar o anterior, promover o próximo) não passam de novo pela regra
  if pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select branch = 'pioneiro' into pioneer from public.associates
  where id = case when tg_op = 'DELETE' then old.associate_id else new.associate_id end;
  if tg_when = 'BEFORE' then
    if new.financial and (tg_op = 'INSERT' or not old.financial) then
      -- marcar este desmarca o anterior (antes de gravar, por causa do índice único)
      update public.relative_links set financial = false
      where associate_id = new.associate_id and financial and id is distinct from new.id;
    elsif tg_op = 'INSERT' and not pioneer then
      -- o primeiro responsável do jovem já entra como financeiro
      new.financial := not exists (select 1 from public.relative_links where associate_id = new.associate_id and financial);
    elsif not pioneer and old.financial and not new.financial and public.relative_financial_candidate(new.associate_id, new.id) is null then
      -- único responsável: continua financeiro
      new.financial := true;
    end if;
    return new;
  end if;
  -- depois de desmarcar ou desvincular o financeiro, a marca passa para o próximo responsável do jovem
  if pioneer then return null; end if;
  if tg_op = 'DELETE' and old.financial then
    update public.relative_links set financial = true where id = public.relative_financial_candidate(old.associate_id, old.id);
  elsif tg_op = 'UPDATE' and old.financial and not new.financial then
    update public.relative_links set financial = true where id = public.relative_financial_candidate(new.associate_id, new.id);
  end if;
  return null;
end;
$$;


--
-- Name: relatives_check_associate(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_check_associate(p_associate_id uuid) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.branch = 'adulto' then raise exception 'Só jovens têm responsáveis'; end if;
  return a.group_id;
end;
$$;


--
-- Name: relatives_check_details(uuid, text, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_check_details(p_group_id uuid, p_name text, p_relative_associate_id uuid, p_notes text) RETURNS text
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if char_length(clean_name) not between 2 and 120 then raise exception 'Informe um nome com 2 a 120 caracteres'; end if;
  if p_relative_associate_id is not null and not exists (select 1 from public.associates where id = p_relative_associate_id and group_id = p_group_id) then
    raise exception 'Associado do responsável não encontrado';
  end if;
  if char_length(trim(p_notes)) > 200 then raise exception 'Observações: no máximo 200 caracteres'; end if;
  return clean_name;
end;
$$;


--
-- Name: relatives_check_kinship(public.relative_kinship, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_check_kinship(p_kinship public.relative_kinship, p_kinship_note text) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare clean_note text := nullif(regexp_replace(trim(coalesce(p_kinship_note, '')), '\s+', ' ', 'g'), '');
begin
  if p_kinship is null then raise exception 'Escolha o parentesco'; end if;
  if p_kinship = 'outro' and clean_note is null then raise exception 'Descreva o parentesco (ex.: irmã, avó)'; end if;
  if char_length(clean_note) > 40 then raise exception 'Parentesco: no máximo 40 caracteres'; end if;
  return clean_note;
end;
$$;


--
-- Name: relatives_create(uuid, text, public.relative_kinship, text, boolean, boolean, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_create(p_associate_id uuid, p_name text, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean, p_relative_associate_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare gid uuid; clean_name text; clean_note text; new_id uuid; link_id uuid;
begin
  gid := public.relatives_check_associate(p_associate_id);
  clean_name := public.relatives_check_details(gid, p_name, p_relative_associate_id, null);
  clean_note := public.relatives_check_kinship(p_kinship, p_kinship_note);
  if p_relative_associate_id = p_associate_id then raise exception 'O jovem não pode ser responsável por si mesmo'; end if;
  insert into public.relatives(group_id, name, associate_id) values (gid, clean_name, p_relative_associate_id) returning id into new_id;
  link_id := public.relatives_insert_link(gid, p_associate_id, new_id, p_kinship, clean_note, p_legal, p_financial);
  if not exists (select 1 from public.associates where id = p_relative_associate_id and active) then
    perform public.control_statuses_init(gid, null, new_id, 'responsavel');
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (gid, auth.uid(), 'relative.created', 'associate', p_associate_id::text, public.relative_link_snapshot(link_id));
  return new_id;
end;
$$;


--
-- Name: relatives_insert_link(uuid, uuid, uuid, public.relative_kinship, text, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_insert_link(p_group_id uuid, p_associate_id uuid, p_relative_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid;
begin
  if p_relative_id in (select id from public.relatives where associate_id = p_associate_id) then
    raise exception 'O jovem não pode ser responsável por si mesmo';
  end if;
  if exists (select 1 from public.relative_links where associate_id = p_associate_id and relative_id = p_relative_id) then
    raise exception 'Este responsável já está vinculado ao jovem';
  end if;
  insert into public.relative_links(group_id, associate_id, relative_id, kinship, kinship_note, legal, financial, position)
  values (p_group_id, p_associate_id, p_relative_id, p_kinship, p_kinship_note, coalesce(p_legal, false), coalesce(p_financial, false),
    (select coalesce(max(position), 0) + 1 from public.relative_links where associate_id = p_associate_id))
  returning id into new_id;
  return new_id;
end;
$$;


--
-- Name: relatives_link(uuid, uuid, public.relative_kinship, text, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_link(p_associate_id uuid, p_relative_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare gid uuid; clean_note text; link_id uuid;
begin
  gid := public.relatives_check_associate(p_associate_id);
  if not exists (select 1 from public.relatives where id = p_relative_id and group_id = gid) then raise exception 'Responsável não encontrado'; end if;
  clean_note := public.relatives_check_kinship(p_kinship, p_kinship_note);
  link_id := public.relatives_insert_link(gid, p_associate_id, p_relative_id, p_kinship, clean_note, p_legal, p_financial);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (gid, auth.uid(), 'relative.linked', 'associate', p_associate_id::text, public.relative_link_snapshot(link_id));
  return link_id;
end;
$$;


--
-- Name: relatives_rename(uuid, text, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_rename(p_relative_id uuid, p_name text, p_relative_associate_id uuid, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.relatives%rowtype; clean_name text;
begin
  select * into r from public.relatives where id = p_relative_id for update;
  if r.id is null or not public.can_write_associates(r.group_id) then raise exception 'Responsável não encontrado ou sem permissão'; end if;
  clean_name := public.relatives_check_details(r.group_id, p_name, p_relative_associate_id, p_notes);
  if exists (select 1 from public.relative_links where relative_id = r.id and associate_id = p_relative_associate_id) then
    raise exception 'O jovem não pode ser responsável por si mesmo';
  end if;
  update public.relatives set name = clean_name, associate_id = p_relative_associate_id, notes = nullif(trim(p_notes), ''), updated_at = now()
  where id = r.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (r.group_id, auth.uid(), 'relative.updated', 'relative', r.id::text,
    jsonb_build_object('before', jsonb_build_object('name', r.name, 'associate_id', r.associate_id, 'notes', r.notes),
      'after', jsonb_build_object('name', clean_name, 'associate_id', p_relative_associate_id, 'notes', nullif(trim(p_notes), ''))));
end;
$$;


--
-- Name: relatives_set_financial(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_set_financial(p_link_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  l public.relative_links;
  previous uuid;
  before_state jsonb;
begin
  select * into l from public.relative_links where id = p_link_id for update;
  if l.id is null or not public.can_write_associates(l.group_id) then raise exception 'Vínculo não encontrado ou sem permissão'; end if;
  if l.financial and not exists (
    select 1 from public.associates where id = l.associate_id and branch = 'pioneiro'
  ) then return; end if;
  select id into previous from public.relative_links where associate_id = l.associate_id and financial;
  before_state := public.relative_link_snapshot(l.id);
  update public.relative_links set financial = not l.financial where id = l.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (l.group_id, auth.uid(), 'relative.link_updated', 'associate', l.associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.relative_link_snapshot(l.id),
      'previous_financial', case when previous is null then null
        else (select r.name from public.relative_links x join public.relatives r on r.id = x.relative_id where x.id = previous) end));
end;
$$;


--
-- Name: relatives_unlink(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_unlink(p_link_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare l public.relative_links%rowtype; before_state jsonb; removed boolean := false;
begin
  select * into l from public.relative_links where id = p_link_id for update;
  if l.id is null or not public.can_write_associates(l.group_id) then raise exception 'Vínculo não encontrado ou sem permissão'; end if;
  before_state := public.relative_link_snapshot(l.id);
  delete from public.relative_links where id = l.id;
  if not exists (select 1 from public.relative_links where relative_id = l.relative_id)
     and not exists (select 1 from public.control_statuses s
                     left join public.control_item_audiences a on a.item_id = s.item_id and a.audience = 'responsavel'
                     where s.relative_id = l.relative_id and (s.note is not null or a.initial_status is distinct from s.status)) then
    delete from public.relatives where id = l.relative_id;
    removed := true;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (l.group_id, auth.uid(), 'relative.unlinked', 'associate', l.associate_id::text, before_state || jsonb_build_object('relative_deleted', removed));
end;
$$;


--
-- Name: relatives_update_link(uuid, public.relative_kinship, text, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.relatives_update_link(p_link_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare l public.relative_links%rowtype; clean_note text; before_state jsonb;
begin
  select * into l from public.relative_links where id = p_link_id for update;
  if l.id is null or not public.can_write_associates(l.group_id) then raise exception 'Vínculo não encontrado ou sem permissão'; end if;
  clean_note := public.relatives_check_kinship(p_kinship, p_kinship_note);
  before_state := public.relative_link_snapshot(l.id);
  update public.relative_links set kinship = p_kinship, kinship_note = clean_note, legal = coalesce(p_legal, false), financial = coalesce(p_financial, false)
  where id = l.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (l.group_id, auth.uid(), 'relative.link_updated', 'associate', l.associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.relative_link_snapshot(l.id)));
end;
$$;


--
-- Name: rename_import_profile(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.rename_import_profile(p_profile_id uuid, p_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  profile public.import_profiles;
  new_name text := trim(coalesce(p_name, ''));
begin
  select * into profile from public.import_profiles where id = p_profile_id for update;
  if profile.id is null or not public.can_edit_group(profile.group_id) then raise exception 'Perfil não encontrado'; end if;
  if char_length(new_name) not between 2 and 80 then raise exception 'Informe um nome de perfil com 2 a 80 caracteres'; end if;
  if exists (select 1 from public.import_profiles where group_id = profile.group_id and lower(name) = lower(new_name) and id <> profile.id) then
    raise exception 'Já existe um perfil com esse nome';
  end if;
  if new_name = profile.name then return; end if;

  update public.import_profiles set name = new_name, updated_by = auth.uid(), updated_at = now() where id = profile.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (profile.group_id, auth.uid(), 'import_profile.renamed', 'import_profile', profile.id::text,
    jsonb_build_object('before', jsonb_build_object('name', profile.name), 'after', jsonb_build_object('name', new_name)));
end;
$$;


--
-- Name: renumber_categories(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.renumber_categories(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  with recursive ranked as (
    select id, parent_id,
      row_number() over (partition by parent_id order by transfer desc, position, public.category_code_key(code) nulls last, lower(name), id) as n,
      bool_or(transfer) over (partition by parent_id) as has_transfer
    from public.categories where group_id = p_group_id and parent_id is not null
  ), tree as (
    select c.id, c.code as new_code, c.position as new_position, c.kind as new_kind
    from public.categories c where c.group_id = p_group_id and c.parent_id is null and c.code is not null
    union all
    select r.id, tree.new_code || '.' || (r.n - case when r.has_transfer then 1 else 0 end), (r.n - 1)::int, tree.new_kind
    from ranked r join tree on tree.id = r.parent_id
  )
  update public.categories c set code = t.new_code, position = t.new_position, kind = t.new_kind
  from tree t
  where t.id = c.id and (c.code, c.position, c.kind) is distinct from (t.new_code, t.new_position, t.new_kind);
end;
$$;


--
-- Name: reopen_statement_line(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reopen_statement_line(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid; line_status public.statement_line_status; previous_reason text;
begin
  select group_id, status, ignored_reason into line_group, line_status, previous_reason from public.statement_lines where id = p_id for update;
  if line_group is null or not public.can_edit_group(line_group) then raise exception 'Linha do extrato não encontrada ou sem permissão'; end if;
  if line_status <> 'ignorada' then raise exception 'Só linhas ignoradas podem ser reabertas (para conciliadas, desfaça o vínculo)'; end if;
  update public.statement_lines set status = 'aberta', ignored_reason = null where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (line_group, auth.uid(), 'statement_line.reopened', 'statement_line', p_id::text, jsonb_build_object('previous_reason', previous_reason));
end;
$$;


--
-- Name: resolve_entry_account(uuid, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.resolve_entry_account(p_group_id uuid, p_payment_method_id uuid, p_account_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare chosen uuid;
begin
  if p_account_id is not null then return p_account_id; end if;
  select a.id into chosen from public.payment_methods pm join public.accounts a on a.id = pm.default_account_id
  where pm.id = p_payment_method_id and pm.group_id = p_group_id and a.group_id = p_group_id and a.active;
  return coalesce(chosen, public.fallback_account(p_group_id));
end;
$$;


--
-- Name: restore_split_documents(uuid, jsonb, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.restore_split_documents(p_entry_id uuid, p_previous jsonb, p_preserve_manual boolean, p_preserve_invoice boolean) RETURNS void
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
    document_filed = case when p_preserve_manual then old.document_filed end,
    revenue_invoice_id = case when p_preserve_invoice then old.revenue_invoice_id end
  from next_rows new join previous_rows old
    on old.category_id = new.category_id and old.amount_cents = new.amount_cents
    and old.description = new.description and old.associate_id is not distinct from new.associate_id
    and old.debt_id is not distinct from new.debt_id and old.ordinal = new.ordinal
  where s.id = new.id and (old.document_filed is not null or old.revenue_invoice_id is not null);
$$;


--
-- Name: revenue_invoice_file_splits(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revenue_invoice_file_splits(p_invoice_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform 1 from public.ledger_entries e join public.revenue_invoices i on i.group_id = e.group_id
    and e.entry_date >= i.reference_month and e.entry_date < i.reference_month + interval '1 month'
  where i.id = p_invoice_id order by e.id for update of e;

  update public.entry_splits s set revenue_invoice_id = i.id
  from public.revenue_invoices i
  join public.ledger_entries e on e.group_id = i.group_id
    and e.entry_date >= i.reference_month and e.entry_date < i.reference_month + interval '1 month'
  join public.revenue_invoice_eligible_categories c on c.group_id = e.group_id
  left join public.revenue_invoice_group_categories m on m.category_id = c.id
  where i.id = p_invoice_id and s.entry_id = e.id and s.category_id = c.id and s.amount_cents > 0
    and s.revenue_invoice_id is null
    and ((i.invoice_group_id is not null and m.invoice_group_id = i.invoice_group_id)
      or i.category_id = c.id);
end;
$$;


--
-- Name: revenue_invoice_file_splits_trigger(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revenue_invoice_file_splits_trigger() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.revenue_invoice_file_splits(new.id);
  return new;
end;
$$;


--
-- Name: revenue_invoice_group_save(uuid, uuid, text, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revenue_invoice_group_save(p_group_id uuid, p_id uuid, p_name text, p_categories uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved_id uuid := p_id;
  clean_name text := trim(p_name);
  chosen uuid[] := coalesce(p_categories, '{}');
  previous jsonb;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para configurar os grupos de notas.'; end if;
  if clean_name is null or char_length(clean_name) not between 2 and 100 then
    raise exception 'Informe um nome de 2 a 100 caracteres.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('revenue_invoice_groups:' || p_group_id, 0));
  if exists (
    select 1 from unnest(chosen) as selected(id)
    left join public.revenue_invoice_eligible_categories c on c.id = selected.id and c.group_id = p_group_id
    where c.id is null
  ) then raise exception 'Escolha apenas rubricas de receita elegíveis deste grupo.'; end if;
  if exists (
    select 1 from public.revenue_invoice_group_categories c
    where c.category_id = any(chosen) and c.invoice_group_id is distinct from saved_id
  ) then raise exception 'Uma das rubricas selecionadas já pertence a outro grupo de notas.'; end if;
  if saved_id is null then
    if cardinality(chosen) = 0 then raise exception 'Escolha pelo menos uma rubrica.'; end if;
    insert into public.revenue_invoice_groups(group_id, name) values (p_group_id, clean_name) returning id into saved_id;
  else
    select jsonb_build_object('name', g.name, 'categories', array(
      select c.category_id from public.revenue_invoice_group_categories c where c.invoice_group_id = g.id order by c.category_id
    )) into previous
    from public.revenue_invoice_groups g where g.id = saved_id and g.group_id = p_group_id;
    if not found then raise exception 'Grupo de notas não encontrado.'; end if;
    update public.revenue_invoice_groups set name = clean_name where id = saved_id;
  end if;
  delete from public.revenue_invoice_group_categories where invoice_group_id = saved_id and not (category_id = any(chosen));
  insert into public.revenue_invoice_group_categories(category_id, invoice_group_id)
  select distinct id, saved_id from unnest(chosen) as selected(id)
  on conflict (category_id) do nothing;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'finance.revenue_invoice_group_saved', 'revenue_invoice_group', saved_id::text,
    jsonb_build_object('before', previous, 'after', jsonb_build_object('name', clean_name, 'categories', chosen)));
exception when unique_violation then
  raise exception 'Já existe um grupo de notas com esse nome.';
end;
$$;


--
-- Name: revenue_invoice_register(uuid, uuid, date, text, date, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revenue_invoice_register(p_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.revenue_invoice_register_for_scope(p_group_id, null, p_category_id, p_month, p_number, p_issued_on, p_amount_cents);
$$;


--
-- Name: revenue_invoice_register_for_scope(uuid, uuid, uuid, date, text, date, bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.revenue_invoice_register_for_scope(p_group_id uuid, p_invoice_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare invoice_id uuid;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para registrar notas fiscais.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('revenue_invoice_groups:' || p_group_id, 0));
  if num_nonnulls(p_invoice_group_id, p_category_id) <> 1 or not exists (
    select 1 from public.revenue_invoice_group_totals t
    where t.group_id = p_group_id and t.reference_month = p_month and t.cash_cents > 0
      and t.invoice_group_id is not distinct from p_invoice_group_id
      and t.category_id is not distinct from p_category_id
  ) then raise exception 'Não há receitas neste agrupamento e mês. Atualize a página para conferir a configuração.'; end if;
  if exists (
    select 1 from public.revenue_invoices i
    left join public.revenue_invoice_group_categories m on m.category_id = i.category_id
    where i.group_id = p_group_id and i.reference_month = p_month and i.number = trim(p_number)
      and coalesce(i.invoice_group_id, m.invoice_group_id) is not distinct from p_invoice_group_id
      and (p_invoice_group_id is not null or i.category_id = p_category_id)
  ) then raise exception 'Esta nota já está registrada para o mês e agrupamento.'; end if;
  insert into public.revenue_invoices(group_id, invoice_group_id, category_id, reference_month, number, issued_on, amount_cents)
  values (p_group_id, p_invoice_group_id, p_category_id, p_month, trim(p_number), p_issued_on, p_amount_cents)
  returning id into invoice_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'finance.revenue_invoice_registered', 'revenue_invoice', invoice_id::text,
    jsonb_build_object('number', trim(p_number), 'invoice_group_id', p_invoice_group_id, 'category_id', p_category_id,
      'reference_month', p_month, 'issued_on', p_issued_on, 'amount_cents', p_amount_cents));
end;
$$;


--
-- Name: review_ledger_entries(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.review_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare done record; total integer := 0;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para revisar lançamentos neste grupo'; end if;
  if (select count(distinct x) from unnest(p_entry_ids) x) > 1 and not public.can_admin_finance(p_group_id) then
    raise exception 'Revisar em lote é do administrador do Financeiro: marque cada lançamento no próprio lançamento';
  end if;
  for done in
    with before as (
      select id, review_note from public.ledger_entries
      where group_id = p_group_id and id = any(p_entry_ids) and review_status = 'para_revisar'
      for update
    )
    update public.ledger_entries e
    set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now(), review_note = null
    from before b where e.id = b.id
    returning e.id, b.review_note
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.reviewed', 'ledger_entry', done.id::text,
      jsonb_strip_nulls(jsonb_build_object('note', done.review_note)));
    total := total + 1;
  end loop;
  return total;
end;
$$;


--
-- Name: save_category_tree(uuid, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_category_tree(p_group_id uuid, p_nodes jsonb, p_deleted jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  node jsonb;
  del jsonb;
  keys jsonb := '{}';
  new_id uuid;
  node_id uuid;
  new_parent uuid;
  target public.categories;
  deleted_ids uuid[];
  before jsonb;
  after jsonb;
  item record;
  bad record;
  created int := 0;
  updated int := 0;
  split_count int := 0;
  moved int;
  entry_count int := 0;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar rubricas neste grupo'; end if;
  if jsonb_typeof(p_nodes) <> 'array' or jsonb_typeof(p_deleted) <> 'array' then raise exception 'Dados inválidos'; end if;
  perform 1 from public.categories where group_id = p_group_id for update;
  select jsonb_object_agg(id, public.category_snapshot(id)) into before from public.categories where group_id = p_group_id;

  select coalesce(array_agg((value->>'id')::uuid), '{}') into deleted_ids from jsonb_array_elements(p_deleted);
  if exists (
    select 1 from unnest(deleted_ids) d
    where not exists (select 1 from public.categories c where c.id = d and c.group_id = p_group_id and not (c.parent_id is null and c.code is not null))
  ) then raise exception 'Rubrica excluída inválida (as raízes 1 e 2 não saem)'; end if;

  -- 1. chaves: rubricas existentes conferidas; novas inseridas fora da árvore (pai e código vêm depois)
  for node in select value from jsonb_array_elements(p_nodes) loop
    if char_length(trim(coalesce(node->>'name', ''))) not between 2 and 100 then
      raise exception 'Rubrica “%”: informe um nome com 2 a 100 caracteres', coalesce(trim(node->>'name'), '');
    end if;
    if nullif(node->>'id', '') is null then
      insert into public.categories(group_id, name) values (p_group_id, trim(node->>'name')) returning id into new_id;
      keys := keys || jsonb_build_object(node->>'key', new_id);
      created := created + 1;
    else
      node_id := (node->>'id')::uuid;
      if node_id = any(deleted_ids) or not exists (
        select 1 from public.categories where id = node_id and group_id = p_group_id and not (parent_id is null and code is not null)
      ) then raise exception 'Rubrica “%” não encontrada', node->>'name'; end if;
      keys := keys || jsonb_build_object(node->>'key', node_id);
    end if;
  end loop;

  -- 2. pai, posição, nome, conta contábil e ativa
  for node in select value from jsonb_array_elements(p_nodes) loop
    node_id := (keys->>(node->>'key'))::uuid;
    new_parent := coalesce(keys->>(node->>'parent'), case when node->>'parent' ~ '^[0-9a-f-]{36}$' then node->>'parent' end)::uuid;
    if new_parent is null or new_parent = any(deleted_ids)
      or not exists (select 1 from public.categories where id = new_parent and group_id = p_group_id) then
      raise exception 'Rubrica “%”: rubrica pai inválida ou excluída', node->>'name';
    end if;
    update public.categories set
      parent_id = new_parent,
      position = coalesce((node->>'position')::int, 0),
      name = trim(node->>'name'),
      ledger_code = nullif(trim(node->>'ledgerCode'), ''),
      active = coalesce((node->>'active')::boolean, true),
      sells_items = coalesce((node->>'sellsItems')::boolean, false),
      donation = coalesce((node->>'donation')::boolean, false)
    where id = node_id;
  end loop;

  -- 3. árvore sem ciclos e com até 5 níveis: todas as rubricas com pai precisam ser alcançadas a partir das raízes
  with recursive tree as (
    select id, 0 as depth from public.categories where group_id = p_group_id and parent_id is null and code is not null
    union all
    select c.id, tree.depth + 1 from public.categories c join tree on c.parent_id = tree.id
    where tree.depth < 10 and not c.id = any(deleted_ids)
  )
  select
    (select count(*) from public.categories c where c.group_id = p_group_id and c.parent_id is not null and not c.id = any(deleted_ids)
       and not exists (select 1 from tree where tree.id = c.id)) as orphans,
    (select max(depth) from tree) as depth
  into bad;
  if bad.orphans > 0 then raise exception 'A árvore ficou com uma rubrica dentro dela mesma'; end if;
  if bad.depth > 4 then raise exception 'A árvore de rubricas tem no máximo 5 níveis (ex.: 2.1.1.1.1)'; end if;

  -- 4. exclusões: rateios para o destino (com evento no histórico de cada lançamento), depois as rubricas
  for del in select value from jsonb_array_elements(p_deleted) loop
    node_id := (del->>'id')::uuid;
    target := null;
    select * into target from public.categories
    where id = coalesce(keys->>(del->>'target'), case when del->>'target' ~ '^[0-9a-f-]{36}$' then del->>'target' end)::uuid
      and group_id = p_group_id and not id = any(deleted_ids);
    if target.id is null then
      if exists (select 1 from public.entry_splits where category_id = node_id) then
        raise exception 'Escolha a rubrica que recebe os rateios de “%”', before->(node_id::text)->>'name';
      end if;
      continue;
    end if;
    for item in
      select s.entry_id, count(*) as splits from public.entry_splits s where s.category_id = node_id group by s.entry_id
    loop
      entry_count := entry_count + 1;
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'ledger_entry.category_merged', 'ledger_entry', item.entry_id::text,
        jsonb_build_object('from', jsonb_build_array(jsonb_build_object('code', before->(node_id::text)->>'code', 'name', before->(node_id::text)->>'name')),
          'to', jsonb_build_object('id', target.id, 'name', target.name), 'splits', item.splits));
    end loop;
    update public.entry_splits set category_id = target.id where category_id = node_id;
    get diagnostics moved = row_count;
    split_count := split_count + moved;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'category.deleted', 'category', node_id::text,
      jsonb_build_object('before', before->(node_id::text), 'target_id', target.id, 'splits', moved));
  end loop;
  -- exclusões sem destino (sem rateios) também ficam na auditoria
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  select p_group_id, auth.uid(), 'category.deleted', 'category', d::text, jsonb_build_object('before', before->(d::text), 'splits', 0)
  from unnest(deleted_ids) d
  where not exists (select 1 from public.audit_events a where a.entity_type = 'category' and a.entity_id = d::text and a.action = 'category.deleted');
  update public.fee_settings set category_id = null where category_id = any(deleted_ids);
  update public.categories set parent_id = null where id = any(deleted_ids);
  delete from public.categories where id = any(deleted_ids);

  -- 5. códigos e tipos; rateio com o sinal errado para o novo ramo recusa tudo
  perform public.renumber_categories(p_group_id);
  select c.code, c.name, c.kind into bad
  from public.entry_splits s join public.categories c on c.id = s.category_id
  where c.group_id = p_group_id and ((c.kind = 'receita' and s.amount_cents < 0) or (c.kind = 'despesa' and s.amount_cents > 0))
  limit 1;
  if found then
    raise exception 'A rubrica % % ficou em %, mas tem rateios de %', bad.code, bad.name,
      case bad.kind when 'receita' then 'Receitas' else 'Despesas' end, case bad.kind when 'receita' then 'despesa (saída)' else 'receita (entrada)' end;
  end if;

  -- 5b. Lojinha (019): só receitas vendem itens; rubrica com itens vendidos continua vendendo
  select c.code, c.name into bad from public.categories c
  where c.group_id = p_group_id and c.sells_items and c.kind is distinct from 'receita' limit 1;
  if found then raise exception 'A rubrica % % é de despesa: só receitas vendem itens do inventário', bad.code, bad.name; end if;
  select c.code, c.name into bad from public.entry_sale_items i join public.entry_splits s on s.id = i.split_id
    join public.categories c on c.id = s.category_id
  where i.group_id = p_group_id and not public.category_sells_items(c.id) limit 1;
  if found then raise exception 'A rubrica % % tem lançamentos com itens vendidos: continue marcando "venda de itens"', bad.code, bad.name; end if;

  -- 5c. Doações (048): só receitas
  select c.code, c.name into bad from public.categories c
  where c.group_id = p_group_id and c.donation and c.kind is distinct from 'receita' limit 1;
  if found then raise exception 'A rubrica % % é de despesa: só receitas são doação', bad.code, bad.name; end if;

  -- 6. auditoria das criadas e alteradas (inclusive código renumerado)
  for item in select id from public.categories where group_id = p_group_id loop
    after := public.category_snapshot(item.id);
    if not before ? item.id::text then
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'category.created', 'category', item.id::text, after);
    elsif before->(item.id::text) is distinct from after then
      updated := updated + 1;
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'category.updated', 'category', item.id::text, jsonb_build_object('before', before->(item.id::text), 'after', after));
    end if;
  end loop;

  return jsonb_build_object('created', created, 'updated', updated, 'deleted', coalesce(array_length(deleted_ids, 1), 0),
    'splits', split_count, 'entries', entry_count);
end;
$_$;


--
-- Name: save_import_profile(uuid, uuid, text, text, text, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.save_import_profile(p_group_id uuid, p_profile_id uuid, p_name text, p_format text, p_header_signature text, p_settings jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  profile_id uuid := p_profile_id;
  before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar perfis de importação neste grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'Informe um nome de perfil com 2 a 80 caracteres'; end if;
  if p_format is null or p_format not in ('csv', 'ofx') then raise exception 'Formato de arquivo inválido'; end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then raise exception 'Configurações do perfil inválidas'; end if;
  if exists (select 1 from public.import_profiles where group_id = p_group_id and lower(name) = lower(trim(p_name))
    and id is distinct from p_profile_id) then
    raise exception 'Já existe um perfil com esse nome';
  end if;

  if profile_id is null then
    insert into public.import_profiles(group_id, name, format, header_signature, settings, created_by, updated_by)
    values (p_group_id, trim(p_name), p_format, nullif(trim(p_header_signature), ''), p_settings, auth.uid(), auth.uid())
    returning id into profile_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'import_profile.created', 'import_profile', profile_id::text,
      jsonb_build_object('name', trim(p_name), 'format', p_format, 'settings', p_settings));
  else
    select jsonb_build_object('name', name, 'format', format, 'header_signature', header_signature, 'settings', settings)
    into before_state from public.import_profiles where id = profile_id and group_id = p_group_id for update;
    if before_state is null then raise exception 'Perfil não encontrado'; end if;
    update public.import_profiles set
      name = trim(p_name), format = p_format, header_signature = nullif(trim(p_header_signature), ''),
      settings = p_settings, updated_by = auth.uid(), updated_at = now()
    where id = profile_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'import_profile.updated', 'import_profile', profile_id::text,
      jsonb_build_object('before', before_state, 'after',
        jsonb_build_object('name', trim(p_name), 'format', p_format, 'header_signature', nullif(trim(p_header_signature), ''), 'settings', p_settings)));
  end if;
  return profile_id;
end;
$$;


--
-- Name: section_check_conflicts(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.section_check_conflicts(p_section_id uuid, p_target_id uuid) RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select count(*) from public.task_checks o
  where o.section_id = p_section_id and exists (
    select 1 from public.task_checks t
    where t.section_id = p_target_id and t.task_id = o.task_id and t.period is not distinct from o.period
      and t.stage_id is not distinct from o.stage_id and t.associate_id is not distinct from o.associate_id);
$$;


--
-- Name: section_delete(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.section_delete(p_section_id uuid, p_target_id uuid DEFAULT NULL::uuid, p_functions text DEFAULT 'ambas'::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  origin public.sections%rowtype;
  target public.sections%rowtype;
  links jsonb;
  has_links boolean;
  discarded bigint := 0;
  origin_area uuid;
  target_area uuid;
  patrol_map jsonb := '{}'::jsonb;
  assoc_patrols jsonb;
  p record;
  same_name uuid;
  dropped_functions jsonb := '[]'::jsonb;
begin
  if p_functions not in ('ambas', 'anterior') then raise exception 'Escolha o que fazer com as funções repetidas'; end if;
  select * into origin from public.sections where id = p_section_id;
  if origin.id is null or not public.can_manage_associates(origin.group_id) then
    raise exception 'Seção não encontrada ou sem permissão';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('section_delete:' || origin.group_id::text, 0));

  links := public.section_link_counts(origin.id);
  select exists (select 1 from jsonb_each_text(links) where value::bigint > 0) into has_links;

  if p_target_id is not null then
    select * into target from public.sections where id = p_target_id;
    if target.id is null or target.group_id <> origin.group_id then raise exception 'Seção de destino não encontrada'; end if;
    if target.id = origin.id then raise exception 'Escolha outra seção como destino'; end if;
    if target.branch <> origin.branch then raise exception 'O destino precisa ser do mesmo ramo (%)', origin.branch; end if;
    if not target.active then raise exception 'A seção de destino está inativa; reative-a antes'; end if;
  elsif has_links then
    raise exception 'A seção “%” tem vínculos: escolha a seção que vai recebê-los', origin.name;
  end if;

  if target.id is not null then
    -- Associados e equipes: a chave (patrol_id, section_id) obriga a soltar a equipe, mover e religar.
    select coalesce(jsonb_object_agg(id, patrol_id), '{}'::jsonb) into assoc_patrols
    from public.associates where section_id = origin.id and patrol_id is not null;
    update public.associates set patrol_id = null where section_id = origin.id and patrol_id is not null;
    update public.associates set section_id = target.id, updated_at = now() where section_id = origin.id;
    for p in select id, name from public.patrols where section_id = origin.id loop
      select id into same_name from public.patrols where section_id = target.id and lower(name) = lower(p.name);
      if same_name is null then
        update public.patrols set section_id = target.id where id = p.id;
        patrol_map := patrol_map || jsonb_build_object(p.id::text, p.id);
      else
        update public.associate_moves set to_patrol_id = same_name where to_patrol_id = p.id;
        patrol_map := patrol_map || jsonb_build_object(p.id::text, same_name);
      end if;
    end loop;
    update public.associates a set patrol_id = (patrol_map ->> (assoc_patrols ->> a.id::text))::uuid
    where assoc_patrols ? a.id::text;
    delete from public.patrols where section_id = origin.id;

    if p_functions = 'anterior' then
      select coalesce(jsonb_agg(to_jsonb(f) - 'group_id'), '[]'::jsonb) into dropped_functions
      from public.associate_functions f where f.id in (select public.section_function_conflicts(origin.id, target.id));
      delete from public.associate_functions where id in (select (x ->> 'id')::uuid from jsonb_array_elements(dropped_functions) x);
    end if;
    update public.associate_functions set section_id = target.id where section_id = origin.id;
    update public.associate_moves set from_section_id = target.id where from_section_id = origin.id;
    update public.associate_moves set to_section_id = target.id where to_section_id = origin.id;

    -- Ações: vínculos repetidos ficam um só; marcas em conflito, fica a do destino.
    delete from public.task_sections o where o.section_id = origin.id
      and exists (select 1 from public.task_sections t where t.section_id = target.id and t.task_id = o.task_id);
    update public.task_sections set section_id = target.id where section_id = origin.id;
    delete from public.task_event_sections o where o.section_id = origin.id
      and exists (select 1 from public.task_event_sections t where t.section_id = target.id and t.event_id = o.event_id);
    update public.task_event_sections set section_id = target.id where section_id = origin.id;
    discarded := public.section_check_conflicts(origin.id, target.id);
    delete from public.task_checks o where o.section_id = origin.id and exists (
      select 1 from public.task_checks t
      where t.section_id = target.id and t.task_id = o.task_id and t.period is not distinct from o.period
        and t.stage_id is not distinct from o.stage_id and t.associate_id is not distinct from o.associate_id);
    update public.task_checks set section_id = target.id where section_id = origin.id;
    update public.task_plan_months set service_section_id = target.id where service_section_id = origin.id;
    update public.task_space_bookings set section_id = target.id where section_id = origin.id;

    select id into origin_area from public.task_areas where section_id = origin.id;
    select id into target_area from public.task_areas where section_id = target.id;
    if origin_area is not null and target_area is not null then
      delete from public.task_responsibles o where o.area_id = origin_area
        and exists (select 1 from public.task_responsibles t where t.area_id = target_area and t.task_id = o.task_id);
      update public.task_responsibles set area_id = target_area where area_id = origin_area;
      delete from public.task_area_members o where o.area_id = origin_area
        and exists (select 1 from public.task_area_members t where t.area_id = target_area and t.associate_id = o.associate_id);
      update public.task_area_members set area_id = target_area where area_id = origin_area;
      delete from public.task_areas where id = origin_area;
    elsif origin_area is not null then
      update public.task_areas set section_id = target.id where id = origin_area;
    end if;
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (origin.group_id, auth.uid(), 'section.deleted', 'section', origin.id::text,
    jsonb_build_object('before', public.section_snapshot(origin.id), 'target_id', target.id, 'target', target.name,
      'links', links, 'discarded_checks', discarded, 'functions', p_functions, 'dropped_functions', dropped_functions));
  delete from public.sections where id = origin.id;
  return links || jsonb_build_object('discarded_checks', discarded, 'dropped_functions', jsonb_array_length(dropped_functions));
end;
$$;


--
-- Name: section_delete_preview(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.section_delete_preview(p_group_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para gerir seções'; end if;
  return jsonb_build_object(
    'links', coalesce((select jsonb_object_agg(s.id, public.section_link_counts(s.id))
                       from public.sections s where s.group_id = p_group_id), '{}'::jsonb),
    'conflicts', coalesce((select jsonb_object_agg(o.id::text || ':' || t.id::text, public.section_check_conflicts(o.id, t.id))
                           from public.sections o join public.sections t
                             on t.group_id = o.group_id and t.branch = o.branch and t.id <> o.id
                           where o.group_id = p_group_id), '{}'::jsonb),
    -- "origem:destino" → nomes de quem ficaria com duas funções na seção de destino
    'function_conflicts', coalesce((
      select jsonb_object_agg(pair, names) from (
        select o.id::text || ':' || t.id::text as pair,
          (select jsonb_agg(distinct a.name order by a.name) from public.section_function_conflicts(o.id, t.id) c(id)
             join public.associate_functions f on f.id = c.id join public.associates a on a.id = f.associate_id) as names
        from public.sections o join public.sections t
          on t.group_id = o.group_id and t.branch = o.branch and t.id <> o.id
        where o.group_id = p_group_id) pairs
      where names is not null), '{}'::jsonb));
end;
$$;


--
-- Name: section_function_conflicts(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.section_function_conflicts(p_section_id uuid, p_target_id uuid) RETURNS SETOF uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select o.id from public.associate_functions o
  where o.section_id = p_section_id and exists (
    select 1 from public.associate_functions t
    where t.section_id = p_target_id and t.associate_id = o.associate_id and t.kind = o.kind);
$$;


--
-- Name: section_link_counts(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.section_link_counts(p_section_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'associates', (select count(*) from public.associates where section_id = p_section_id),
    'functions', (select count(*) from public.associate_functions where section_id = p_section_id),
    'moves', (select count(*) from public.associate_moves where from_section_id = p_section_id or to_section_id = p_section_id),
    'patrols', (select count(*) from public.patrols where section_id = p_section_id),
    'tasks', (select count(*) from public.task_sections where section_id = p_section_id),
    'checks', (select count(*) from public.task_checks where section_id = p_section_id),
    'events', (select count(*) from public.task_event_sections where section_id = p_section_id),
    'months', (select count(*) from public.task_plan_months where service_section_id = p_section_id),
    'bookings', (select count(*) from public.task_space_bookings where section_id = p_section_id),
    'responsibles', (select count(*) from public.task_responsibles r join public.task_areas a on a.id = r.area_id
                     where a.section_id = p_section_id)
  );
$$;


--
-- Name: section_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.section_snapshot(p_section_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('branch', s.branch, 'name', s.name, 'active', s.active) from public.sections s where s.id = p_section_id;
$$;


--
-- Name: seed_accounts(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.seed_accounts(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare cash_id uuid;
begin
  perform public.fallback_account(p_group_id);
  insert into public.accounts(group_id, name, kind) values (p_group_id, 'Caixa', 'caixa')
  on conflict (group_id, name) do nothing returning id into cash_id;
  if cash_id is not null then
    update public.payment_methods set default_account_id = cash_id
    where group_id = p_group_id and name = 'Dinheiro' and default_account_id is null;
  end if;
end;
$$;


--
-- Name: seed_categories(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.seed_categories(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare item record;
begin
  if exists (select 1 from public.categories where group_id = p_group_id and code is not null) then return; end if;
  for item in
    select code, name from (values
      ('1', 'Receitas'),
      ('1.0', 'Simples transferência'),
      ('1.1', 'Mensalidades'), ('1.2', 'Registros'), ('1.3', 'Pastelada'), ('1.4', 'Bufê de Sopas'),
      ('1.5', 'Campanhas financeiras'),
      ('1.6', 'Programa'),
      ('1.6.1', 'Acampamento de Grupo'), ('1.6.2', 'Acantonamento de Grupo'), ('1.6.3', 'Atividades da alcateia'),
      ('1.6.4', 'Atividades da tropa escoteira'), ('1.6.5', 'Atividades da tropa sênior'), ('1.6.6', 'Atividades do clã pioneiro'),
      ('1.7', 'Lojinha'),
      ('1.7.1', 'Roupas'), ('1.7.2', 'Adesivo'), ('1.7.3', 'Brechó'), ('1.7.4', 'Lenços'), ('1.7.5', 'Material escoteiro'),
      ('1.8', 'Doações'), ('1.9', 'Investimentos'),
      ('2', 'Despesas'),
      ('2.0', 'Simples transferência'),
      ('2.1', 'Despesas administrativas'),
      ('2.1.1', 'Cartório'), ('2.1.2', 'Contabilidade'), ('2.1.3', 'Taxas bancárias'), ('2.1.4', 'Tributos'),
      ('2.1.5', 'Registros'), ('2.1.6', 'Telefone'), ('2.1.7', 'Redes sociais'), ('2.1.8', 'Domínio e hospedagem'),
      ('2.1.9', 'Material de limpeza'), ('2.1.10', 'Material de escritório'), ('2.1.11', 'Camisetas'),
      ('2.1.12', 'Impressões / papelaria'), ('2.1.13', 'Taxas diversas'),
      ('2.2', 'Programa'),
      ('2.2.1', 'Escoteiro por um dia'), ('2.2.2', 'Acampamento de Grupo'), ('2.2.3', 'Acantonamento de Grupo'), ('2.2.4', 'Fórum de Jovens'),
      ('2.2.5', 'Confraternização de encerramento'), ('2.2.6', 'Lenços'), ('2.2.7', 'Atividades Estratégicas Nacionais'),
      ('2.2.8', 'Loja Escoteira'), ('2.2.9', 'Atividades da alcateia'), ('2.2.10', 'Atividades da tropa escoteira'),
      ('2.2.11', 'Atividades da tropa sênior'), ('2.2.12', 'Atividades do clã pioneiro'),
      ('2.3', 'Gestão de Adultos'),
      ('2.3.1', 'Cursos e capacitações'), ('2.3.2', 'Atividades de adultos'),
      ('2.4', 'Infraestrutura'),
      ('2.4.1', 'Manutenção'), ('2.4.2', 'Imobilizado'), ('2.4.3', 'Biblioteca'),
      ('2.5', 'Pastelada'),
      ('2.5.1', 'Salão'), ('2.5.2', 'Ingredientes'), ('2.5.3', 'Bebidas'), ('2.5.4', 'Descartáveis'), ('2.5.5', 'Divulgação'),
      ('2.6', 'Bufê de Sopas'),
      ('2.6.1', 'Salão, decoração e limpeza'), ('2.6.2', 'Ingredientes'), ('2.6.3', 'Bebidas'), ('2.6.4', 'Descartáveis'),
      ('2.6.5', 'Divulgação e convites'),
      ('2.7', 'Eventos CML'),
      ('2.7.1', 'Almoço da Confirmação'), ('2.7.2', 'Feijoada'), ('2.7.3', 'Chá da OASE'), ('2.7.4', 'Almoço Campeiro'),
      ('2.7.5', 'Martin Lutherfest'),
      ('2.8', 'Campanhas Financeiras'), ('2.9', 'Investimentos')
    ) as t(code, name)
    order by public.category_code_key(code)
  loop
    insert into public.categories(group_id, code, name, kind, position, parent_id, transfer, sells_items, donation)
    values (p_group_id, item.code, item.name,
      case left(item.code, 1) when '1' then 'receita'::public.category_kind else 'despesa'::public.category_kind end,
      (public.category_code_key(item.code))[array_length(public.category_code_key(item.code), 1)],
      (select id from public.categories where group_id = p_group_id and code = regexp_replace(item.code, '\.[0-9]+$', '') and item.code like '%.%'),
      item.code in ('1.0', '2.0'),
      item.code = '1.7', item.code = '1.8');
  end loop;
  -- posições começam em 0 como nas rubricas criadas depois; os códigos não mudam
  perform public.renumber_categories(p_group_id);
  -- rubrica de mensalidade inicial (fee_category_ids usa só a configurada)
  insert into public.fee_settings(group_id, category_id)
  select p_group_id, id from public.categories where group_id = p_group_id and code = '1.1'
  on conflict (group_id) do nothing;
end;
$_$;


--
-- Name: seed_payment_methods(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.seed_payment_methods(p_group_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.payment_methods(group_id, name) values
    (p_group_id, 'PIX'), (p_group_id, 'Transferência'), (p_group_id, 'Boleto'),
    (p_group_id, 'Cartão de débito'), (p_group_id, 'Cartão de crédito'),
    (p_group_id, 'Dinheiro'), (p_group_id, 'Débito automático'), (p_group_id, 'Tarifa bancária')
  on conflict (group_id, name) do nothing;
$$;


--
-- Name: set_account_active(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_account_active(p_account_id uuid, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account_group uuid; cleared int := 0;
begin
  select group_id into account_group from public.accounts where id = p_account_id for update;
  if account_group is null or not public.can_edit_group(account_group) then raise exception 'Conta não encontrada ou sem permissão'; end if;
  update public.accounts set active = coalesce(p_active, false), updated_at = now() where id = p_account_id;
  if not coalesce(p_active, false) then
    update public.payment_methods set default_account_id = null where default_account_id = p_account_id;
    get diagnostics cleared = row_count;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account_group, auth.uid(), case when p_active then 'account.activated' else 'account.deactivated' end, 'account', p_account_id::text,
    jsonb_build_object('active', coalesce(p_active, false), 'cleared_payment_method_defaults', cleared));
end;
$$;


--
-- Name: set_category_active(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_category_active(p_category_id uuid, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare category_group uuid;
begin
  select group_id into category_group from public.categories where id = p_category_id for update;
  if category_group is null or not public.can_edit_group(category_group) then raise exception 'Rubrica não encontrada ou sem permissão'; end if;
  update public.categories set active = coalesce(p_active, false) where id = p_category_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (category_group, auth.uid(), case when p_active then 'category.activated' else 'category.deactivated' end, 'category',
    p_category_id::text, jsonb_build_object('active', coalesce(p_active, false)));
end;
$$;


--
-- Name: set_debt_agreement(uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_debt_agreement(p_group_id uuid, p_associate_id uuid, p_agreement text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean text := nullif(trim(p_agreement), ''); before text;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para anotar dívidas'; end if;
  if not exists (select 1 from public.associates where id = p_associate_id and group_id = p_group_id) then raise exception 'Associado não encontrado'; end if;
  if char_length(clean) > 300 then raise exception 'Acordo: no máximo 300 caracteres'; end if;
  select agreement into before from public.debt_accounts where associate_id = p_associate_id;
  insert into public.debt_accounts(group_id, associate_id, agreement, updated_by) values (p_group_id, p_associate_id, clean, auth.uid())
  on conflict (associate_id) do update set agreement = excluded.agreement, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'debt_account.updated', 'associate', p_associate_id::text, jsonb_build_object('before', before, 'after', clean));
end;
$$;


--
-- Name: set_entries_document_filed(uuid, uuid[], boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_entries_document_filed(p_group_id uuid, p_entry_ids uuid[], p_filed boolean) RETURNS integer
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
        and s.document_filed is not null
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


--
-- Name: set_entries_payment_method(uuid, uuid[], uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_entries_payment_method(p_group_id uuid, p_entry_ids uuid[], p_payment_method_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare ids uuid[] := public.bulk_ids(p_entry_ids, 'lançamento'); before jsonb;
begin
  perform public.bulk_lock_entries(p_group_id, ids);
  if not exists (select 1 from public.payment_methods where id = p_payment_method_id and group_id = p_group_id and active) then
    raise exception 'Forma de pagamento inválida ou inativa';
  end if;
  select public.bulk_snapshots(array_agg(id)) into before from public.ledger_entries where id = any(ids) and payment_method_id <> p_payment_method_id;
  if before is null or before = '{}'::jsonb then return 0; end if;
  update public.ledger_entries set payment_method_id = p_payment_method_id, updated_at = now() where id = any(ids) and payment_method_id <> p_payment_method_id;
  return public.bulk_audit_entries(p_group_id, before);
end;
$$;


--
-- Name: set_entry_document_filed(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_entry_document_filed(p_entry_id uuid, p_filed boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.can_write_finance(entry_group) then raise exception 'Lançamento não encontrado ou sem permissão'; end if;
  update public.ledger_entries set document_filed = p_filed, updated_at = now() where id = p_entry_id;
  perform public.set_entry_manual_documents(p_entry_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.document_filed', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('filed', p_filed));
end;
$$;


--
-- Name: set_entry_manual_documents(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_entry_manual_documents(p_entry_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.entry_splits set document_filed = null
  where entry_id = p_entry_id and document_filed is not null;
$$;


--
-- Name: set_fee_adult_pays(uuid, integer, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_fee_adult_pays(p_associate_id uuid, p_year integer, p_pays boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.can_edit_group(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.branch <> 'adulto' then raise exception 'Só adultos são isentos por padrão'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if p_pays then
    insert into public.fee_adult_payers(group_id, associate_id, year, updated_by) values (a.group_id, a.id, p_year, auth.uid())
    on conflict (associate_id, year) do nothing;
  else
    delete from public.fee_adult_payers where associate_id = a.id and year = p_year;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'fee.adult_pays_set', 'associate', a.id::text, jsonb_build_object('year', p_year, 'pays', p_pays));
end;
$$;


--
-- Name: set_fee_associate_price(uuid, integer, bigint, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_fee_associate_price(p_associate_id uuid, p_year integer, p_monthly_cents bigint, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; before_state jsonb; new_reason text := nullif(trim(p_reason), '');
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.can_edit_group(associate_group) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  select jsonb_build_object('monthly_cents', p.monthly_cents, 'reason', p.reason) into before_state
  from public.fee_associate_prices p where p.associate_id = p_associate_id and p.year = p_year;
  if p_monthly_cents is null then
    delete from public.fee_associate_prices where associate_id = p_associate_id and year = p_year;
  else
    if p_monthly_cents < 0 then raise exception 'Valor inválido'; end if;
    if new_reason is null or char_length(new_reason) not between 2 and 120 then raise exception 'Informe o motivo (2 a 120 caracteres)'; end if;
    insert into public.fee_associate_prices(group_id, associate_id, year, monthly_cents, reason, updated_by)
    values (associate_group, p_associate_id, p_year, p_monthly_cents, new_reason, auth.uid())
    on conflict (associate_id, year) do update set monthly_cents = excluded.monthly_cents, reason = excluded.reason,
      updated_by = excluded.updated_by, updated_at = now();
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), case when p_monthly_cents is null then 'fee.price_removed' else 'fee.price_set' end, 'associate',
    p_associate_id::text, jsonb_build_object('year', p_year, 'before', before_state,
      'after', case when p_monthly_cents is null then null else jsonb_build_object('monthly_cents', p_monthly_cents, 'reason', new_reason) end));
end;
$$;


--
-- Name: set_fee_exemption(uuid, integer, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_fee_exemption(p_associate_id uuid, p_year integer, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; reason text := nullif(trim(p_reason), '');
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.can_edit_group(associate_group) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if reason is null then
    delete from public.fee_exemptions where associate_id = p_associate_id and year = p_year;
  else
    if char_length(reason) not between 2 and 120 then raise exception 'Informe o motivo (2 a 120 caracteres)'; end if;
    insert into public.fee_exemptions(group_id, associate_id, year, reason, updated_by)
    values (associate_group, p_associate_id, p_year, reason, auth.uid())
    on conflict (associate_id, year) do update set reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now();
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), case when reason is null then 'fee.exemption_removed' else 'fee.exempted' end, 'associate', p_associate_id::text,
    jsonb_build_object('year', p_year, 'reason', reason));
end;
$$;


--
-- Name: set_fee_record(uuid, integer, integer, public.fee_status, text, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_fee_record(p_associate_id uuid, p_year integer, p_month integer, p_status public.fee_status, p_note text, p_split_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  associate_group uuid;
  record_id uuid;
  before_state jsonb;
  categories uuid[];
  debt public.debts;
  fee_category uuid;
  month_cents bigint;
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.can_edit_group(associate_group) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if p_month not between 3 and 12 then raise exception 'Mês inválido (março a dezembro)'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if char_length(p_note) > 200 then raise exception 'Nota: no máximo 200 caracteres'; end if;

  select id into record_id from public.fee_records where associate_id = p_associate_id and year = p_year and month = p_month for update;
  before_state := case when record_id is null then null else public.fee_record_snapshot(record_id) end;
  if record_id is not null then select * into debt from public.debts where fee_record_id = record_id for update; end if;

  -- Dívida do mês (023): com pagamento, só pode continuar Não pago ou Pago; sem pagamento, sai ao deixar Não pago.
  if debt.id is not null and coalesce(p_status::text, '') <> 'nao_pago' then
    if exists (select 1 from public.entry_splits where debt_id = debt.id) then
      if p_status is distinct from 'pago' then
        raise exception 'Este mês tem dívida com pagamento: exclua ou troque o rateio que a paga antes de mudar';
      end if;
    else
      delete from public.debts where id = debt.id;
      debt := null;
    end if;
  end if;

  if p_status is null then
    if record_id is not null then delete from public.fee_records where id = record_id; end if;
  else
    categories := public.fee_category_ids(associate_group);
    if exists (
      select 1 from unnest(coalesce(p_split_ids, '{}')) x
      where not exists (select 1 from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
        where s.id = x and e.group_id = associate_group and s.associate_id = p_associate_id and s.category_id = any(categories))
    ) then raise exception 'Rateio inválido: use um rateio de mensalidade deste associado'; end if;

    insert into public.fee_records(group_id, associate_id, year, month, status, note, updated_by)
    values (associate_group, p_associate_id, p_year, p_month, p_status, nullif(trim(p_note), ''), auth.uid())
    on conflict (associate_id, year, month) do update
      set status = excluded.status, note = excluded.note, updated_by = excluded.updated_by, updated_at = now()
    returning id into record_id;
    if debt.id is null or p_status <> 'pago' then
      delete from public.fee_record_splits where fee_record_id = record_id;
      insert into public.fee_record_splits(fee_record_id, split_id)
      select record_id, x from (select distinct unnest(coalesce(p_split_ids, '{}')) as x) d;
    end if;

    -- A dívida do mês precisa da rubrica de mensalidade e do valor do mês; sem eles, o mês fica Não pago sem dívida.
    if p_status = 'nao_pago' and debt.id is null then
      select category_id into fee_category from public.fee_settings where group_id = associate_group;
      select public.fee_month_cents(p_associate_id, p_year) into month_cents;
    end if;
    if p_status = 'nao_pago' and debt.id is null and fee_category is not null and coalesce(month_cents, 0) > 0 then
      insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, origin, fee_record_id, created_by, updated_by)
      values (associate_group, p_associate_id, make_date(p_year, p_month, 1), month_cents,
        'Mensalidade ' || (array['jan.','fev.','mar.','abr.','mai.','jun.','jul.','ago.','set.','out.','nov.','dez.'])[p_month] || '/' || p_year,
        fee_category, 'mensalidade', record_id, auth.uid(), auth.uid());
    end if;
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), 'fee.recorded', 'associate', p_associate_id::text,
    jsonb_build_object('year', p_year, 'month', p_month, 'before', before_state,
      'after', case when p_status is null then null else public.fee_record_snapshot(record_id) end));
end;
$$;


--
-- Name: set_fee_settings(uuid, public.fee_due_rule, integer, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_fee_settings(p_group_id uuid, p_due_rule public.fee_due_rule, p_due_day integer, p_category_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar as configurações de mensalidade'; end if;
  if p_due_rule is null then raise exception 'Escolha a regra de vencimento'; end if;
  if p_due_rule = 'dia_fixo' and coalesce(p_due_day, 0) not between 1 and 28 then raise exception 'Dia do vencimento entre 1 e 28'; end if;
  if p_due_rule = 'dia_util' and coalesce(p_due_day, 0) not between 1 and 20 then raise exception 'Dia útil entre 1 e 20'; end if;
  if p_category_id is not null and not exists (select 1 from public.categories where id = p_category_id and group_id = p_group_id) then
    raise exception 'Rubrica inválida';
  end if;
  select to_jsonb(s) - 'group_id' - 'updated_by' - 'updated_at' into before_state from public.fee_settings s where s.group_id = p_group_id;
  insert into public.fee_settings(group_id, due_rule, due_day, category_id, updated_by)
  values (p_group_id, p_due_rule, case when p_due_rule = 'fim_do_mes' then 10 else p_due_day end, p_category_id, auth.uid())
  on conflict (group_id) do update set due_rule = excluded.due_rule, due_day = excluded.due_day, category_id = excluded.category_id,
    updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'fee.settings_updated', 'group', p_group_id::text,
    jsonb_build_object('before', before_state, 'after', jsonb_build_object('due_rule', p_due_rule, 'due_day', p_due_day, 'category_id', p_category_id)));
end;
$$;


--
-- Name: set_fee_year_settings(uuid, integer, bigint, numeric, date, numeric, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_fee_year_settings(p_group_id uuid, p_year integer, p_monthly_cents bigint, p_discount_pct numeric, p_deadline date, p_sibling_pct numeric DEFAULT 0, p_sibling_from integer DEFAULT 2) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar as configurações de mensalidade'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if coalesce(p_monthly_cents, 0) <= 0 then raise exception 'Informe o valor da mensalidade'; end if;
  if coalesce(p_discount_pct, 0) not between 0 and 100 then raise exception 'Desconto entre 0 e 100%%'; end if;
  if coalesce(p_discount_pct, 0) > 0 and p_deadline is null then raise exception 'Informe a data-limite do desconto'; end if;
  if coalesce(p_sibling_pct, 0) not between 0 and 100 then raise exception 'Desconto de irmãos entre 0 e 100%%'; end if;
  if coalesce(p_sibling_from, 2) not between 2 and 10 then raise exception 'O desconto de irmãos começa do 2º ao 10º irmão'; end if;
  select to_jsonb(s) - 'group_id' - 'updated_by' - 'updated_at' into before_state from public.fee_year_settings s where s.group_id = p_group_id and s.year = p_year;
  insert into public.fee_year_settings(group_id, year, monthly_cents, annual_discount_pct, annual_deadline, sibling_discount_pct,
    sibling_discount_from, updated_by)
  values (p_group_id, p_year, p_monthly_cents, coalesce(p_discount_pct, 0), p_deadline, coalesce(p_sibling_pct, 0),
    coalesce(p_sibling_from, 2), auth.uid())
  on conflict (group_id, year) do update set monthly_cents = excluded.monthly_cents, annual_discount_pct = excluded.annual_discount_pct,
    annual_deadline = excluded.annual_deadline, sibling_discount_pct = excluded.sibling_discount_pct,
    sibling_discount_from = excluded.sibling_discount_from, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'fee.year_settings_updated', 'group', p_group_id::text,
    jsonb_build_object('year', p_year, 'before', before_state,
      'after', jsonb_build_object('monthly_cents', p_monthly_cents, 'annual_discount_pct', coalesce(p_discount_pct, 0),
        'annual_deadline', p_deadline, 'sibling_discount_pct', coalesce(p_sibling_pct, 0), 'sibling_discount_from', coalesce(p_sibling_from, 2))));
end;
$$;


--
-- Name: set_ledger_entry_account(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_ledger_entry_account(p_entry_id uuid, p_account_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid; old_account uuid;
begin
  select group_id, account_id into entry_group, old_account from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.can_edit_group(entry_group) then raise exception 'Lançamento não encontrado ou sem permissão'; end if;
  if p_account_id is null or not exists (select 1 from public.accounts where id = p_account_id and group_id = entry_group and active) then
    raise exception 'Conta inválida';
  end if;
  if p_account_id = old_account then return; end if;
  update public.ledger_entries set account_id = p_account_id, updated_at = now() where id = p_entry_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.account_changed', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('from', old_account, 'to', p_account_id));
end;
$$;


--
-- Name: set_ledger_entry_outside_statement(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_ledger_entry_outside_statement(p_entry_id uuid, p_outside boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.can_edit_group(entry_group) then raise exception 'Lançamento não encontrado ou sem permissão'; end if;
  if coalesce(p_outside, false) and exists (select 1 from public.reconciliation_links where ledger_entry_id = p_entry_id) then
    raise exception 'O lançamento está conciliado com o extrato; desfaça o vínculo antes';
  end if;
  update public.ledger_entries set outside_statement = coalesce(p_outside, false), updated_at = now() where id = p_entry_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.outside_statement', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('outside_statement', coalesce(p_outside, false)));
end;
$$;


--
-- Name: set_payment_method_active(uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_payment_method_active(p_payment_method_id uuid, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method_group uuid;
begin
  select group_id into method_group from public.payment_methods where id = p_payment_method_id for update;
  if method_group is null or not public.can_edit_group(method_group) then raise exception 'Forma de pagamento não encontrada ou sem permissão'; end if;
  update public.payment_methods set active = coalesce(p_active, false) where id = p_payment_method_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method_group, auth.uid(), case when p_active then 'payment_method.activated' else 'payment_method.deactivated' end,
    'payment_method', p_payment_method_id::text, jsonb_build_object('active', coalesce(p_active, false)));
end;
$$;


--
-- Name: set_payment_method_default_account(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_payment_method_default_account(p_payment_method_id uuid, p_account_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method_group uuid; previous uuid;
begin
  select group_id, default_account_id into method_group, previous from public.payment_methods where id = p_payment_method_id for update;
  if method_group is null or not public.can_edit_group(method_group) then raise exception 'Forma de pagamento não encontrada ou sem permissão'; end if;
  if p_account_id is not null and not exists (select 1 from public.accounts where id = p_account_id and group_id = method_group and active) then
    raise exception 'Conta inválida';
  end if;
  update public.payment_methods set default_account_id = p_account_id where id = p_payment_method_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method_group, auth.uid(), 'payment_method.default_account_set', 'payment_method', p_payment_method_id::text,
    jsonb_build_object('from', previous, 'to', p_account_id));
end;
$$;


--
-- Name: set_registration_settings(uuid, integer, uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then
    raise exception 'Sem permissão para alterar as configurações de registro';
  end if;
  if p_expense_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_expense_category_id and group_id = p_group_id and active and kind = 'despesa' and parent_id is not null
  ) then raise exception 'Escolha uma rubrica de despesa ativa'; end if;
  if p_income_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_income_category_id and group_id = p_group_id and active and kind = 'receita' and parent_id is not null
  ) then raise exception 'Escolha uma rubrica de receita ativa'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select to_jsonb(s) - 'group_id' into before_state from public.registration_settings s where s.group_id = p_group_id;
  insert into public.registration_settings(group_id, amount_cents, expense_category_id, income_category_id)
  values (p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id)
  on conflict (group_id) do update set amount_cents = excluded.amount_cents,
    expense_category_id = excluded.expense_category_id, income_category_id = excluded.income_category_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'registration.settings_updated', 'group', p_group_id::text,
    jsonb_build_object('before', before_state, 'after', jsonb_build_object(
      'amount_cents', p_amount_cents, 'expense_category_id', p_expense_category_id,
      'income_category_id', p_income_category_id)));
end;
$$;


--
-- Name: set_split_documents_filed(uuid, uuid[], boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_split_documents_filed(p_group_id uuid, p_split_ids uuid[], p_filed boolean) RETURNS integer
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
      and s.revenue_invoice_id is null and coalesce(s.document_filed, e.document_filed) is distinct from p_filed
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


--
-- Name: set_splits_associate(uuid, uuid[], uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_splits_associate(p_group_id uuid, p_split_ids uuid[], p_associate_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare ids uuid[] := public.bulk_ids(p_split_ids, 'rateio'); entry_ids uuid[]; before jsonb;
begin
  select coalesce(array_agg(distinct entry_id), '{}') into entry_ids from public.entry_splits where id = any(ids);
  perform public.bulk_lock_entries(p_group_id, entry_ids);
  if (select count(*) from public.entry_splits where id = any(ids)) <> cardinality(ids) then raise exception 'Rateio não encontrado'; end if;
  if p_associate_id is not null and not exists (select 1 from public.associates where id = p_associate_id and group_id = p_group_id and active) then
    raise exception 'Associado inválido ou desligado';
  end if;
  if exists (select 1 from public.fee_record_splits f join public.entry_splits s on s.id = f.split_id
             where s.id = any(ids) and s.associate_id is distinct from p_associate_id) then
    raise exception 'Há rateios ligados a mensalidades: troque o associado pela tela de Mensalidades';
  end if;
  if exists (select 1 from public.entry_splits s where s.id = any(ids) and s.debt_id is not null and s.associate_id is distinct from p_associate_id) then
    raise exception 'Há rateios que pagam dívidas: o associado deles é o da dívida';
  end if;

  select public.bulk_snapshots(array_agg(distinct entry_id)) into before from public.entry_splits where id = any(ids) and associate_id is distinct from p_associate_id;
  if before is null or before = '{}'::jsonb then return 0; end if;
  update public.entry_splits set associate_id = p_associate_id where id = any(ids) and associate_id is distinct from p_associate_id;
  return public.bulk_audit_entries(p_group_id, before);
end;
$$;


--
-- Name: set_splits_category(uuid, uuid[], uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_splits_category(p_group_id uuid, p_split_ids uuid[], p_category_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  entry_ids uuid[];
  target public.categories;
  fees uuid[] := public.fee_category_ids(p_group_id);
  bad record;
  before jsonb;
begin
  select coalesce(array_agg(distinct entry_id), '{}') into entry_ids from public.entry_splits where id = any(ids);
  perform public.bulk_lock_entries(p_group_id, entry_ids);
  if (select count(*) from public.entry_splits where id = any(ids)) <> cardinality(ids) then raise exception 'Rateio não encontrado'; end if;
  select * into target from public.categories where id = p_category_id and group_id = p_group_id and active;
  if target.id is null then raise exception 'Rubrica inválida ou inativa'; end if;

  select s.amount_cents, e.name into bad from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
  where s.id = any(ids) and ((target.kind = 'receita' and s.amount_cents < 0) or (target.kind = 'despesa' and s.amount_cents > 0)) limit 1;
  if found then
    raise exception 'A rubrica % é de %, mas há rateio de % (em "%"): selecione só rateios do mesmo tipo',
      target.name, target.kind, case when bad.amount_cents < 0 then 'saída' else 'entrada' end, bad.name;
  end if;
  if exists (select 1 from public.entry_splits where id = any(ids) and debt_id is not null and category_id <> p_category_id) then
    raise exception 'Há rateios que pagam dívidas: a rubrica deles é a da dívida';
  end if;
  if not (target.id = any(fees)) and exists (select 1 from public.fee_record_splits f where f.split_id = any(ids) and f.split_id in (
      select id from public.entry_splits where id = any(ids) and category_id <> p_category_id)) then
    raise exception 'Há rateios ligados a mensalidades: eles só podem ir para uma rubrica de mensalidade';
  end if;

  select public.bulk_snapshots(array_agg(distinct entry_id)) into before from public.entry_splits where id = any(ids) and category_id <> p_category_id;
  if before is null or before = '{}'::jsonb then return 0; end if;
  update public.entry_splits set category_id = p_category_id where id = any(ids) and category_id <> p_category_id;
  return public.bulk_audit_entries(p_group_id, before);
end;
$$;


--
-- Name: split_ledger_entry_splits(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.split_ledger_entry_splits(p_group_id uuid, p_split_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  entry_ids uuid[];
  entry public.ledger_entries;
  split record;
  keep uuid;
  new_id uuid;
  before jsonb;
  created integer := 0;
begin
  select coalesce(array_agg(distinct entry_id), '{}') into entry_ids from public.entry_splits where id = any(ids);
  perform public.bulk_lock_entries(p_group_id, entry_ids);
  if exists (select 1 from public.reconciliation_links where ledger_entry_id = any(entry_ids)) then
    raise exception 'Há lançamento conciliado com o extrato: desfaça a conciliação antes de desagrupar (o total mudaria)';
  end if;
  if exists (select 1 from public.entry_splits where entry_id = any(entry_ids) and debt_id is not null)
    or exists (select 1 from public.debts where origin_entry_id = any(entry_ids)) then
    raise exception 'Há lançamento que paga ou gerou dívida: desagrupe-o no próprio lançamento';
  end if;

  for entry in select * from public.ledger_entries where id = any(entry_ids) order by entry_date, created_at loop
    -- Fica no original o primeiro rateio não marcado; se todos foram marcados, o primeiro marcado.
    select id into keep from public.entry_splits where entry_id = entry.id order by (id = any(ids)), created_at, id limit 1;
    if (select count(*) from public.entry_splits where entry_id = entry.id and id = any(ids) and id <> keep) = 0 then continue; end if;
    before := public.ledger_entry_snapshot(entry.id);
    for split in select * from public.entry_splits where entry_id = entry.id and id = any(ids) and id <> keep order by created_at, id loop
      insert into public.ledger_entries(group_id, entry_date, name, account_id, payment_method_id, document, document_filed, total_cents,
        created_by, notes, review_status, reviewed_by, reviewed_at)
      values (entry.group_id, entry.entry_date, entry.name, entry.account_id, entry.payment_method_id, entry.document, entry.document_filed,
        split.amount_cents, auth.uid(), entry.notes, entry.review_status, entry.reviewed_by, entry.reviewed_at)
      returning id into new_id;
      update public.entry_splits set entry_id = new_id where id = split.id;
      created := created + 1;
    end loop;
    update public.ledger_entries set total_cents = (select sum(amount_cents) from public.entry_splits where entry_id = entry.id), updated_at = now()
    where id = entry.id;
    if (select total_cents from public.ledger_entries where id = entry.id) = 0 then
      raise exception 'O lançamento "%" ficaria com total zero', entry.name;
    end if;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.updated', 'ledger_entry', entry.id::text,
      jsonb_build_object('before', before, 'after', public.ledger_entry_snapshot(entry.id), 'reason', 'desagrupado'));
  end loop;
  if created = 0 then raise exception 'Marque rateios de lançamentos com mais de um rateio para desagrupar'; end if;
  return created;
end;
$$;


--
-- Name: statement_description_key(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.statement_description_key(p_description text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select lower(regexp_replace(trim(coalesce(p_description, '')), '\s+', ' ', 'g'));
$$;


--
-- Name: statement_line_fingerprint(uuid, date, bigint, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.statement_line_fingerprint(p_account_id uuid, p_date date, p_amount_cents bigint, p_description text, p_occurrence integer) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select encode(sha256(convert_to(concat_ws('|', p_account_id::text, p_date::text, p_amount_cents::text,
    public.statement_description_key(p_description), p_occurrence::text), 'UTF8')), 'hex');
$$;


--
-- Name: statement_line_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.statement_line_snapshot(p_line_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('account_id', l.account_id, 'line_date', l.line_date, 'description', l.description,
    'counterparty', l.counterparty, 'amount_cents', l.amount_cents, 'status', l.status, 'ignored_reason', l.ignored_reason)
  from public.statement_lines l where l.id = p_line_id;
$$;


--
-- Name: sync_entry_sales(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_entry_sales(p_entry_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.sync_sales(p_entry_id, null);
$$;


--
-- Name: sync_sales(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.sync_sales(p_entry_id uuid, p_debt_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  owner_group uuid;
  label text;
  owner jsonb;
  r record;
  lot public.inventory_lots;
  material_name text;
  previous_channel text := coalesce(current_setting('inventory.channel', true), '');
begin
  if (p_entry_id is null) = (p_debt_id is null) then raise exception 'Informe o lançamento ou a dívida'; end if;
  if p_entry_id is not null then
    select group_id, 'Venda: ' || name into owner_group, label from public.ledger_entries where id = p_entry_id;
    owner := jsonb_build_object('entry_id', p_entry_id);
  else
    select d.group_id, 'Venda a pagar: ' || a.name into owner_group, label
    from public.debts d join public.associates a on a.id = d.associate_id where d.id = p_debt_id;
    owner := jsonb_build_object('debt_id', p_debt_id);
  end if;
  if owner_group is null then return; end if;
  perform set_config('inventory.channel', 'financeiro', true);
  for r in
    with sold as (select lot_id, sum(quantity)::int as q from public.entry_sale_items
                  where entry_id is not distinct from p_entry_id and debt_id is not distinct from p_debt_id group by lot_id),
      drawn as (select lot_id, sum(quantity)::int as q from public.entry_sale_draws
                where entry_id is not distinct from p_entry_id and debt_id is not distinct from p_debt_id group by lot_id)
    select coalesce(so.lot_id, dn.lot_id) as lot_id, coalesce(so.q, 0) as sold, coalesce(dn.q, 0) as drawn
    from sold so full join drawn dn on dn.lot_id = so.lot_id
    order by (coalesce(dn.q, 0) > coalesce(so.q, 0)) desc, 1  -- devoluções antes das baixas
  loop
    continue when r.sold = r.drawn;
    select * into lot from public.inventory_lots where id = r.lot_id for update;
    if r.drawn > r.sold then
      update public.inventory_lots set quantity = quantity + (r.drawn - r.sold), updated_at = now() where id = lot.id;
      perform public.inventory_log(owner_group, 'entrada', lot.material_id, lot.id, null, r.drawn - r.sold, null, lot.location_id, null, null, null,
        'Devolução da ' || lower(substr(label, 1, 1)) || substr(label, 2),
        owner || jsonb_build_object('sale_return', true, 'from', lot.quantity, 'to', lot.quantity + r.drawn - r.sold));
    else
      if lot.quantity < r.sold - r.drawn then
        select name into material_name from public.inventory_materials where id = lot.material_id;
        raise exception 'Estoque insuficiente de %: faltam % (há % no lote)', material_name || coalesce(' · ' || lot.variant, ''),
          r.sold - r.drawn - lot.quantity, lot.quantity;
      end if;
      update public.inventory_lots set quantity = quantity - (r.sold - r.drawn), updated_at = now() where id = lot.id;
      perform public.inventory_log(owner_group, 'baixa', lot.material_id, lot.id, null, r.sold - r.drawn, lot.location_id, null, null, null, 'venda',
        label, owner || jsonb_build_object('from', lot.quantity, 'to', lot.quantity - (r.sold - r.drawn)));
    end if;
    delete from public.entry_sale_draws
    where entry_id is not distinct from p_entry_id and debt_id is not distinct from p_debt_id and lot_id = r.lot_id;
    if r.sold > 0 then
      insert into public.entry_sale_draws(group_id, entry_id, debt_id, material_id, lot_id, quantity)
      values (owner_group, p_entry_id, p_debt_id, lot.material_id, lot.id, r.sold);
    end if;
  end loop;
  perform set_config('inventory.channel', previous_channel, true);
end;
$$;


--
-- Name: task_alert_prefs_save(uuid, text, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_alert_prefs_save(p_group_id uuid, p_scope text, p_window_days integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.can_read_tasks(p_group_id) then raise exception 'Sem acesso às Ações'; end if;
  if p_scope not in ('minhas', 'area', 'todas') then raise exception 'Escopo inválido'; end if;
  if p_window_days is null or p_window_days not between 1 and 90 then raise exception 'Janela de 1 a 90 dias'; end if;
  insert into public.task_alert_prefs(group_id, user_id, scope, window_days)
  values (p_group_id, auth.uid(), p_scope, p_window_days)
  on conflict (group_id, user_id) do update set scope = excluded.scope, window_days = excluded.window_days;
end;
$$;


--
-- Name: task_area_default_control_directorate(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_default_control_directorate(p_short text, p_name text) RETURNS public.directorate
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select (case
    when lower(trim(p_short)) = 'da' or lower(trim(p_name)) = 'diretoria administrativa' then 'administrativa'
    when lower(trim(p_short)) = 'dme' or lower(trim(p_name)) = 'diretoria de métodos educativos' then 'metodos_educativos'
    when lower(trim(p_short)) = 'df' or lower(trim(p_name)) = 'diretoria financeira' then 'financeira'
    when lower(trim(p_short)) in ('dc', 'comunicação') or lower(trim(p_name)) = 'diretoria de comunicação' then 'comunicacao'
  end)::public.directorate;
$$;


--
-- Name: task_area_default_home_alert_modules(text, text, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_default_home_alert_modules(p_short text, p_name text, p_section_id uuid) RETURNS text[]
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case
    when p_section_id is not null or lower(trim(p_short)) in ('chefia', 'chefias', 'escotistas')
      or lower(trim(p_name)) in ('chefia', 'chefias', 'chefias de seção', 'escotistas')
      then array['associados']
    when lower(trim(p_short)) = 'dme' or lower(trim(p_name)) = 'diretoria de métodos educativos'
      then array['educativos']
    when lower(trim(p_short)) = 'dp' or lower(trim(p_name)) in ('diretoria de patrimônio', 'diretoria de patrimonio')
      then array['inventario']
    when lower(trim(p_short)) = 'df' or lower(trim(p_name)) = 'diretoria financeira'
      then array['financeiro']
    else '{}'::text[]
  end;
$$;


--
-- Name: task_area_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.task_areas%rowtype;
begin
  select * into a from public.task_areas where id = p_id;
  if a.id is null then raise exception 'Área não encontrada'; end if;
  perform public.tasks_require_manage(a.group_id);
  if a.section_id is not null then raise exception 'A área de uma seção sai junto com a seção'; end if;
  if exists (select 1 from public.task_responsibles where area_id = a.id) then
    raise exception 'A área responde por ações: troque o responsável delas antes de apagar';
  end if;
  delete from public.task_areas where id = a.id;
  perform public.tasks_audit(a.group_id, 'task_area.deleted', 'task_area', a.id, jsonb_build_object('name', a.name));
end;
$$;


--
-- Name: task_area_save(uuid, uuid, text, text, text, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'Informe o nome da área'; end if;
  if public.tasks_clean(p_short) is null then raise exception 'Informe a sigla da área'; end if;
  if exists (select 1 from unnest(coalesce(p_member_ids, '{}')) m(id)
    where not exists (select 1 from public.associates a where a.id = m.id and a.group_id = p_group_id and a.branch = 'adulto')) then
    raise exception 'Só adultos do grupo podem ser membros de uma área';
  end if;
  if p_id is null then
    insert into public.task_areas(group_id, name, short, color, position)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), p_color,
      (select coalesce(max(position), -1) + 1 from public.task_areas where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_areas set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short), color = p_color
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Área não encontrada'; end if;
  end if;
  delete from public.task_area_members where area_id = saved and associate_id <> all(coalesce(p_member_ids, '{}'));
  insert into public.task_area_members(area_id, associate_id, group_id)
  select saved, m, p_group_id from unnest(coalesce(p_member_ids, '{}')) m on conflict do nothing;
  perform public.tasks_audit(p_group_id, 'task_area.saved', 'task_area', saved,
    jsonb_build_object('name', p_name, 'short', p_short, 'members', p_member_ids));
  return saved;
exception when unique_violation then raise exception 'Já existe uma área com essa sigla';
end;
$$;


--
-- Name: task_area_save_home_settings(uuid, uuid, text, text, text, uuid[], public.directorate[], text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_save_home_settings(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[], p_modules text[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid;
  previous text[];
  selected text[];
begin
  perform public.tasks_require_manage(p_group_id);
  if exists (
    select 1 from unnest(p_modules) m
    where m is null or m not in ('associados', 'acoes', 'financeiro', 'inventario', 'educativos')
  ) then raise exception 'Escolha um tipo de aviso válido.'; end if;
  select coalesce(array_agg(distinct m order by m), '{}') into selected from unnest(p_modules) m where m <> 'acoes';
  saved := public.task_area_save_with_control(p_group_id, p_id, p_name, p_short, p_color, p_member_ids, p_directorates);
  select home_alert_modules into previous from public.task_areas where id = saved;
  if previous is distinct from selected then
    update public.task_areas set home_alert_modules = selected where id = saved;
    perform public.tasks_audit(p_group_id, 'task_area.home_alert_modules_saved', 'task_area', saved,
      jsonb_build_object('before', previous, 'after', selected));
  end if;
  return saved;
end;
$$;


--
-- Name: task_area_save_with_control(uuid, uuid, text, text, text, uuid[], public.directorate[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_save_with_control(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid;
  previous public.directorate[];
  selected public.directorate[];
begin
  perform public.tasks_require_manage(p_group_id);
  select coalesce(array_agg(distinct d order by d), '{}') into selected
  from unnest(p_directorates) d where d is not null;
  saved := public.task_area_save(p_group_id, p_id, p_name, p_short, p_color, p_member_ids);
  select control_directorates into previous from public.task_areas where id = saved;
  if previous is distinct from selected then
    update public.task_areas set control_directorates = selected where id = saved;
    perform public.tasks_audit(p_group_id, 'task_area.control_directorates_saved', 'task_area', saved,
      jsonb_build_object('before', previous, 'after', selected));
  end if;
  return saved;
end;
$$;


--
-- Name: task_area_seed_control_directorates(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_seed_control_directorates() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.section_id is null and cardinality(new.control_directorates) = 0 then
    new.control_directorates := array_remove(
      array[public.task_area_default_control_directorate(new.short, new.name)], null
    );
  end if;
  return new;
end;
$$;


--
-- Name: task_area_seed_home_alert_modules(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_area_seed_home_alert_modules() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if cardinality(new.home_alert_modules) = 0 then
    new.home_alert_modules := public.task_area_default_home_alert_modules(new.short, new.name, new.section_id);
  end if;
  return new;
end;
$$;


--
-- Name: task_attendance_set(uuid, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_attendance_set(p_event_id uuid, p_associate_id uuid, p_answer text, p_code text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; clean_code text := public.tasks_clean(p_code);
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.can_write_tasks(e.group_id) then raise exception 'Evento não encontrado ou sem permissão'; end if;
  if not e.attendance then raise exception 'O evento não pede previsão de presença'; end if;
  if not public.can_manage_tasks(e.group_id) and p_associate_id is distinct from public.tasks_my_associate(e.group_id) then
    raise exception 'Você só responde a sua própria presença';
  end if;
  if not exists (select 1 from public.associates where id = p_associate_id and group_id = e.group_id and branch = 'adulto') then
    raise exception 'Só adultos do grupo respondem presença';
  end if;
  if p_answer is not null and p_answer not in ('sim', 'nao', 'parcial') then raise exception 'Resposta inválida'; end if;
  if char_length(clean_code) > 8 then raise exception 'Código: no máximo 8 caracteres'; end if;
  if p_answer is null and clean_code is null then
    delete from public.task_attendance where event_id = e.id and associate_id = p_associate_id;
  else
    insert into public.task_attendance(event_id, associate_id, group_id, answer, code, updated_by, updated_at)
    values (e.id, p_associate_id, e.group_id, p_answer, clean_code, auth.uid(), now())
    on conflict (event_id, associate_id) do update set answer = excluded.answer, code = excluded.code,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  perform public.tasks_audit(e.group_id, 'task_event.attendance', 'task_event', e.id,
    jsonb_build_object('associate_id', p_associate_id, 'answer', p_answer, 'code', clean_code));
end;
$$;


--
-- Name: task_booking_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_booking_delete(p_booking_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare b public.task_space_bookings%rowtype;
begin
  select * into b from public.task_space_bookings where id = p_booking_id for update;
  if b.id is null or not public.can_write_tasks(b.group_id) then raise exception 'Reserva não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(b.group_id) and b.created_by is distinct from auth.uid() then
    raise exception 'Só quem pediu ou um Editor cancela a reserva';
  end if;
  delete from public.task_space_bookings where id = b.id;
  perform public.tasks_audit(b.group_id, 'task_booking.deleted', 'task_booking', b.id,
    jsonb_build_object('space_id', b.space_id, 'booked_on', b.booked_on));
end;
$$;


--
-- Name: task_booking_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_booking_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clash record;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.space_id::text || new.booked_on::text, 0));
  select b.starts_at, b.ends_at into clash from public.task_space_bookings b
  where b.space_id = new.space_id and b.booked_on = new.booked_on and b.id <> new.id
    and (b.starts_at is null or new.starts_at is null
      or (b.starts_at < new.ends_at and new.starts_at < b.ends_at))
  limit 1;
  if found then
    raise exception 'O espaço já está reservado nesse horário (%)', coalesce(to_char(clash.starts_at, 'HH24:MI') || '–'
      || to_char(clash.ends_at, 'HH24:MI'), 'o dia todo');
  end if;
  return new;
end;
$$;


--
-- Name: task_booking_save(uuid, uuid, uuid, date, time without time zone, time without time zone, uuid, uuid, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_booking_save(p_group_id uuid, p_booking_id uuid, p_space_id uuid, p_booked_on date, p_starts_at time without time zone, p_ends_at time without time zone, p_event_id uuid, p_section_id uuid, p_area_id uuid, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; b public.task_space_bookings%rowtype; manager boolean := public.can_manage_tasks(p_group_id);
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'Sem permissão para esta alteração'; end if;
  if not exists (select 1 from public.task_spaces where id = p_space_id and group_id = p_group_id) then
    raise exception 'Escolha o espaço';
  end if;
  if p_booked_on is null then raise exception 'Informe a data'; end if;
  if (p_starts_at is null) <> (p_ends_at is null) then raise exception 'Informe início e fim, ou deixe os dois vazios (dia todo)'; end if;
  if p_ends_at <= p_starts_at then raise exception 'O fim deve ser depois do início'; end if;
  perform public.tasks_section_of_group(p_group_id, p_section_id);
  if p_event_id is not null and not exists (select 1 from public.task_events where id = p_event_id and group_id = p_group_id) then
    raise exception 'Evento não encontrado';
  end if;
  if p_area_id is not null and not exists (select 1 from public.task_areas where id = p_area_id and group_id = p_group_id) then
    raise exception 'Área não encontrada';
  end if;
  if p_booking_id is null then
    insert into public.task_space_bookings(group_id, space_id, booked_on, starts_at, ends_at, event_id, section_id, area_id,
      status, notes, created_by)
    values (p_group_id, p_space_id, p_booked_on, p_starts_at, p_ends_at, p_event_id, p_section_id, p_area_id,
      case when manager then 'confirmado' else 'pedido' end, public.tasks_clean(p_notes), auth.uid())
    returning id into saved;
  else
    select * into b from public.task_space_bookings where id = p_booking_id and group_id = p_group_id for update;
    if b.id is null then raise exception 'Reserva não encontrada'; end if;
    if not manager and b.created_by is distinct from auth.uid() then raise exception 'Só quem pediu ou um Editor altera a reserva'; end if;
    update public.task_space_bookings set space_id = p_space_id, booked_on = p_booked_on, starts_at = p_starts_at,
      ends_at = p_ends_at, event_id = p_event_id, section_id = p_section_id, area_id = p_area_id,
      notes = public.tasks_clean(p_notes), status = case when manager then status else 'pedido' end
    where id = b.id returning id into saved;
  end if;
  perform public.tasks_audit(p_group_id, case when p_booking_id is null then 'task_booking.created' else 'task_booking.updated' end,
    'task_booking', saved, jsonb_build_object('space_id', p_space_id, 'booked_on', p_booked_on, 'starts_at', p_starts_at,
    'ends_at', p_ends_at));
  return saved;
end;
$$;


--
-- Name: task_booking_set_status(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_booking_set_status(p_booking_id uuid, p_status text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare b public.task_space_bookings%rowtype;
begin
  select * into b from public.task_space_bookings where id = p_booking_id for update;
  if b.id is null then raise exception 'Reserva não encontrada'; end if;
  perform public.tasks_require_manage(b.group_id);
  if p_status not in ('pedido', 'confirmado') then raise exception 'Situação inválida'; end if;
  update public.task_space_bookings set status = p_status where id = b.id;
  perform public.tasks_audit(b.group_id, 'task_booking.status', 'task_booking', b.id, jsonb_build_object('from', b.status, 'to', p_status));
end;
$$;


--
-- Name: task_check_set(uuid, date, uuid, text, date, text, uuid, uuid, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date, p_note text, p_associate_id uuid DEFAULT NULL::uuid, p_stage_id uuid DEFAULT NULL::uuid, p_quick boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  t public.tasks%rowtype; plan_year int; m date := date_trunc('month', p_period)::date; before jsonb;
  clean_note text := public.tasks_clean(p_note);
  -- data futura = prevista (a confirmar depois do dia); Colaborador, fila sem sinal e registro rápido = para revisar
  is_planned boolean := coalesce(p_done_on > public.tasks_today(), false);
  review text;
begin
  select * into t from public.tasks where id = p_task_id;
  if t.id is null or not public.can_write_tasks(t.group_id) then raise exception 'Ação não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(t.group_id) and not public.task_is_mine(t.id) then
    raise exception 'Só quem responde pela ação ou um Editor das Ações marca o acompanhamento';
  end if;
  select year into plan_year from public.task_plans where id = t.plan_id;
  if p_value is not null and p_value not in ('ok', 'nao', 'na') then raise exception 'Marca inválida'; end if;

  -- período
  if t.cadence in ('mensal', 'continua') and m is null then raise exception 'Informe o mês'; end if;
  if t.cadence = 'continua' and extract(month from m)::smallint <> all(t.months) then
    raise exception 'A ação não é acompanhada nesse mês';
  end if;
  if t.cadence = 'etapas' then
    if p_stage_id is null or not exists (select 1 from public.task_stages where id = p_stage_id and task_id = t.id) then
      raise exception 'Informe a etapa';
    end if;
    m := null;
  elsif p_stage_id is not null then
    raise exception 'A ação não é acompanhada por etapas';
  end if;
  if t.cadence = 'unica' then m := null; end if;

  -- unidade
  if p_section_id is not null and p_associate_id is not null then raise exception 'Marque uma seção ou uma pessoa'; end if;
  if t.unit = 'grupo' and (p_section_id is not null or p_associate_id is not null) then
    raise exception 'A ação é acompanhada pelo grupo';
  end if;
  if t.unit = 'secao' then
    if p_associate_id is not null then raise exception 'A ação é acompanhada por seção'; end if;
    if p_section_id is null and not t.group_line then raise exception 'Escolha a seção'; end if;
    if p_section_id is not null and not exists (select 1 from public.task_sections where task_id = t.id and section_id = p_section_id) then
      raise exception 'A ação não é acompanhada nessa seção';
    end if;
  end if;
  if t.unit = 'pessoa' then
    if p_section_id is not null then raise exception 'A ação é acompanhada por pessoa'; end if;
    if p_associate_id is null or not exists (select 1 from public.task_people where task_id = t.id and associate_id = p_associate_id) then
      raise exception 'A pessoa não é acompanhada nesta ação';
    end if;
  end if;
  if is_planned and p_value in ('nao', 'na') then raise exception 'Data futura é prevista: marque OK quando acontecer'; end if;
  review := case when p_quick or public.tasks_role_of(t.group_id) = 'contributor' then 'para_revisar' else 'revisado' end;

  select to_jsonb(c) - 'id' - 'group_id' into before from public.task_checks c
  where c.task_id = t.id and c.period is not distinct from m and c.stage_id is not distinct from p_stage_id
    and c.section_id is not distinct from p_section_id and c.associate_id is not distinct from p_associate_id;
  if p_value is null and p_done_on is null and clean_note is null then
    delete from public.task_checks
    where task_id = t.id and period is not distinct from m and stage_id is not distinct from p_stage_id
      and section_id is not distinct from p_section_id and associate_id is not distinct from p_associate_id;
  else
    insert into public.task_checks(task_id, group_id, period, stage_id, section_id, associate_id, value, done_on, note,
      updated_by, updated_at, planned, review_status, reviewed_by, reviewed_at)
    values (t.id, t.group_id, m, p_stage_id, p_section_id, p_associate_id, p_value, p_done_on, clean_note, auth.uid(), now(),
      is_planned, review, case when review = 'revisado' then auth.uid() end, case when review = 'revisado' then now() end)
    on conflict on constraint task_checks_unique do update set value = excluded.value, done_on = excluded.done_on,
      note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at, planned = excluded.planned,
      review_status = excluded.review_status, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at;
  end if;
  perform public.tasks_audit(t.group_id, 'task.checked', 'task', t.id, jsonb_build_object('period', m, 'stage_id', p_stage_id,
    'section_id', p_section_id, 'associate_id', p_associate_id, 'before', before,
    'after', jsonb_build_object('value', p_value, 'done_on', p_done_on, 'note', clean_note, 'planned', is_planned),
    'review_status', review, 'quick', p_quick));
end;
$$;


--
-- Name: task_check_undo_review(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_check_undo_review(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.task_checks;
  change jsonb;
  previous jsonb;
begin
  select * into c from public.task_checks where id = p_id for update;
  if not found or not public.can_manage_tasks(c.group_id) or c.review_status <> 'para_revisar' then
    raise exception 'Marca fora da revisão ou sem permissão.';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'Informe o motivo, com até 400 caracteres.'; end if;
  select details into change from public.audit_events
  where group_id = c.group_id and entity_id = c.task_id::text and action = 'task.checked'
    and (details->>'period')::date is not distinct from c.period
    and (details->>'stage_id')::uuid is not distinct from c.stage_id
    and (details->>'section_id')::uuid is not distinct from c.section_id
    and (details->>'associate_id')::uuid is not distinct from c.associate_id
    and created_at = c.updated_at and actor_id is not distinct from c.updated_by
  order by id desc limit 1;
  if not found or change->'after' is distinct from jsonb_build_object(
    'value', c.value, 'done_on', c.done_on, 'note', c.note, 'planned', c.planned
  ) then raise exception 'Sem versão anterior confirmada. Corrija a marca no acompanhamento.'; end if;
  previous := change->'before';
  if previous is null or previous = 'null'::jsonb then
    delete from public.task_checks where id = c.id;
  else
    update public.task_checks set value = previous->>'value', done_on = (previous->>'done_on')::date,
      note = previous->>'note', planned = (previous->>'planned')::boolean,
      updated_by = auth.uid(), updated_at = now(), review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
    where id = c.id;
  end if;
  perform public.tasks_audit(c.group_id, 'task.check_review_undone', 'task', c.task_id,
    jsonb_build_object('check_id', c.id, 'reason', trim(p_reason), 'before', change->'after', 'after', previous));
end;
$$;


--
-- Name: task_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_delete(p_task_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare t public.tasks%rowtype; before jsonb;
begin
  t := public.task_for_edit(p_task_id);
  before := public.task_snapshot(t.id);
  delete from public.tasks where id = t.id;
  perform public.tasks_audit(t.group_id, 'task.deleted', 'task', t.id, jsonb_build_object('before', before));
end;
$$;


--
-- Name: task_edit_undo_review(uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_edit_undo_review(p_id uuid, p_event boolean, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  target record;
  entity text := case when p_event then 'task_event' else 'task' end;
  change record;
  previous jsonb;
  current_state jsonb;
  restored_fields text[] := case when p_event then array['title', 'short', 'time_text', 'location', 'theme', 'link', 'notes']
    else array['title', 'short', 'date_text', 'notes'] end;
  review_fields text[] := array['review_status', 'reviewed_at', 'reviewed_by'];
begin
  if p_event then
    select group_id, review_status, updated_at, reviewed_at into target from public.task_events where id = p_id for update;
  else
    select group_id, review_status, updated_at, reviewed_at into target from public.tasks where id = p_id for update;
  end if;
  if not found or not public.can_manage_tasks(target.group_id) or target.review_status <> 'para_revisar' then
    raise exception 'Registro fora da revisão ou sem permissão.';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'Informe o motivo, com até 400 caracteres.'; end if;
  select id, action, details, created_at into change from public.audit_events
  where group_id = target.group_id and entity_type = entity and entity_id = p_id::text
    and action in (entity || '.updated', 'task_event.outcome')
  order by id desc limit 1;
  if not found or change.created_at is distinct from target.updated_at or change.created_at <= target.reviewed_at then
    raise exception 'Sem versão anterior confirmada. Corrija o registro pelo formulário.';
  end if;
  previous := change.details->'before';
  if p_event and change.action = 'task_event.outcome' then
    perform public.task_event_outcome_set(p_id, change.details->>'before');
  else
    current_state := case when p_event then public.task_event_snapshot(p_id) else public.task_snapshot(p_id) end;
    if change.details->'after' is distinct from current_state or previous is null or previous = 'null'::jsonb
      or previous - (restored_fields || review_fields) is distinct from current_state - (restored_fields || review_fields) then
      raise exception 'Esta alteração requer correção pelo formulário.';
    end if;
    if p_event then
      update public.task_events set title = previous->>'title', short = previous->>'short', time_text = previous->>'time_text',
        location = previous->>'location', theme = previous->>'theme', link = previous->>'link', notes = previous->>'notes',
        updated_at = now() where id = p_id;
    else
      update public.tasks set title = previous->>'title', short = previous->>'short',
        date_text = previous->>'date_text', notes = previous->>'notes', updated_at = now() where id = p_id;
    end if;
  end if;
  if p_event then
    perform public.tasks_review(target.group_id, null, array[p_id], null);
  else
    perform public.tasks_review(target.group_id, array[p_id], null, null);
  end if;
  perform public.tasks_audit(target.group_id, entity || '.review_undone', entity, p_id,
    jsonb_build_object('reason', trim(p_reason), 'audit_id', change.id));
end;
$$;


--
-- Name: task_event_alternatives_set(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_alternatives_set(p_event_id uuid, p_dates jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; item jsonb; s date; f date; before jsonb; after jsonb;
begin
  e := public.task_event_for_edit(p_event_id);
  if jsonb_typeof(coalesce(p_dates, '[]')) <> 'array' then raise exception 'Datas alternativas inválidas'; end if;
  if jsonb_array_length(coalesce(p_dates, '[]')) > 5 then raise exception 'No máximo 5 datas alternativas'; end if;
  if jsonb_array_length(coalesce(p_dates, '[]')) > 0
    and exists (select 1 from public.task_event_parts where event_id = e.id) then
    raise exception 'Evento com partes não tem datas alternativas';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('starts_on', starts_on, 'ends_on', ends_on) order by starts_on), '[]')
    into before from public.task_event_alternatives where event_id = e.id;
  delete from public.task_event_alternatives where event_id = e.id;
  for item in select value from jsonb_array_elements(coalesce(p_dates, '[]')) loop
    s := nullif(item->>'starts_on', '')::date;
    f := nullif(nullif(item->>'ends_on', '')::date, s);
    if s is null then raise exception 'Informe cada data alternativa'; end if;
    if f is not null and f < s then raise exception 'O fim da data alternativa deve ser depois do início'; end if;
    if s = e.starts_on and f is not distinct from e.ends_on then continue; end if;
    if exists (select 1 from public.task_event_alternatives where event_id = e.id and starts_on = s
      and ends_on is not distinct from f) then continue; end if;
    insert into public.task_event_alternatives(event_id, group_id, starts_on, ends_on) values (e.id, e.group_id, s, f);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('starts_on', starts_on, 'ends_on', ends_on) order by starts_on), '[]')
    into after from public.task_event_alternatives where event_id = e.id;
  -- havendo alternativa, a data está a definir
  if after <> '[]' and not 'data' = any(e.pending_fields) then
    update public.task_events set pending_fields = (select array_agg(x.v order by x.v) from unnest(e.pending_fields || 'data'::text) as x(v))
      where id = e.id;
  end if;
  if before <> after then
    perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
      jsonb_build_object('before', jsonb_build_object('alternatives', before), 'after', jsonb_build_object('alternatives', after)));
  end if;
end;
$$;


--
-- Name: task_event_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_delete(p_event_id uuid) RETURNS void
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  select public.task_event_delete(p_event_id, '{}'::uuid[]);
$$;


--
-- Name: task_event_delete(uuid, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_delete(p_event_id uuid, p_delete_task_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; before jsonb; task_before jsonb; t record;
begin
  e := public.task_event_for_edit(p_event_id);
  before := public.task_event_snapshot(e.id);
  p_delete_task_ids := coalesce(p_delete_task_ids, '{}');
  if exists (
    select 1 from unnest(p_delete_task_ids) as requested(id)
    where not exists (select 1 from public.tasks where id = requested.id and event_id = e.id)
  ) then
    raise exception 'Uma ação selecionada não está mais vinculada ao evento. Atualize a lista e tente novamente.';
  end if;

  for t in select x.id from public.tasks x where x.event_id = e.id order by x.id for update loop
    task_before := public.task_snapshot(t.id);
    if t.id = any(p_delete_task_ids) then
      perform public.task_delete(t.id);
      continue;
    end if;

    update public.tasks set
      event_id = null,
      due_on = case when kind = 'evento' then coalesce(due_on, e.ends_on, e.starts_on) else due_on end,
      updated_at = now()
    where id = t.id;
    perform public.tasks_audit(e.group_id, 'task.updated', 'task', t.id,
      jsonb_build_object('before', task_before, 'after', public.task_snapshot(t.id), 'reason', 'evento excluído'));
  end loop;

  -- Confere de novo os vínculos selecionados, inclusive se outra sessão desvinculou uma ação.
  if exists (select 1 from public.tasks where id = any(p_delete_task_ids)) then
    raise exception 'Uma ação selecionada não está mais vinculada ao evento. Atualize a lista e tente novamente.';
  end if;

  delete from public.task_events where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.deleted', 'task_event', e.id, jsonb_build_object('before', before));
end;
$$;


--
-- Name: task_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    plan_id uuid NOT NULL,
    organizer_id uuid NOT NULL,
    title text NOT NULL,
    short text,
    starts_on date NOT NULL,
    ends_on date,
    time_text text,
    location text,
    theme text,
    highlight boolean DEFAULT false NOT NULL,
    registration_until date,
    link text,
    attendance boolean DEFAULT false NOT NULL,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    pending_fields text[] DEFAULT '{}'::text[] NOT NULL,
    review_status text DEFAULT 'revisado'::text NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    outcome text,
    outcome_by uuid,
    outcome_at timestamp with time zone,
    import_code text,
    CONSTRAINT task_events_dates CHECK (((ends_on IS NULL) OR (ends_on >= starts_on))),
    CONSTRAINT task_events_import_code CHECK (((char_length(import_code) >= 1) AND (char_length(import_code) <= 40))),
    CONSTRAINT task_events_link CHECK ((char_length(link) <= 500)),
    CONSTRAINT task_events_location CHECK ((char_length(location) <= 120)),
    CONSTRAINT task_events_notes CHECK ((char_length(notes) <= 2000)),
    CONSTRAINT task_events_outcome_check CHECK ((outcome = ANY (ARRAY['realizado'::text, 'cancelado'::text]))),
    CONSTRAINT task_events_pending_fields CHECK ((pending_fields <@ ARRAY['data'::text, 'horario'::text, 'local'::text, 'tema'::text])),
    CONSTRAINT task_events_review_status_check CHECK ((review_status = ANY (ARRAY['para_revisar'::text, 'revisado'::text]))),
    CONSTRAINT task_events_short CHECK (((char_length(short) >= 1) AND (char_length(short) <= 24))),
    CONSTRAINT task_events_theme CHECK ((char_length(theme) <= 120)),
    CONSTRAINT task_events_time CHECK ((char_length(time_text) <= 40)),
    CONSTRAINT task_events_title CHECK (((char_length(title) >= 2) AND (char_length(title) <= 120)))
);


--
-- Name: task_event_for_edit(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_for_edit(p_event_id uuid) RETURNS public.task_events
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id for update;
  if e.id is null or not public.can_write_tasks(e.group_id) then raise exception 'Evento não encontrado ou sem permissão'; end if;
  if not public.can_manage_tasks(e.group_id) and e.created_by is distinct from auth.uid()
    and not exists (select 1 from public.tasks t where t.event_id = e.id and public.task_is_mine(t.id)) then
    raise exception 'Só quem criou o evento, quem responde por ele ou um Editor das Ações pode alterá-lo';
  end if;
  return e;
end;
$$;


--
-- Name: task_event_is_mine(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_is_mine(p_event_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.tasks t where t.event_id = p_event_id and t.kind = 'evento' and public.task_is_mine(t.id));
$$;


--
-- Name: task_event_outcome_set(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_outcome_set(p_event_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.can_write_tasks(e.group_id) then raise exception 'Evento não encontrado ou sem permissão'; end if;
  if not public.can_manage_tasks(e.group_id) and not public.task_event_is_mine(e.id) then
    raise exception 'Só quem responde pelo evento ou um Editor das Ações confirma a realização';
  end if;
  if p_outcome is not null and p_outcome not in ('realizado', 'cancelado') then raise exception 'Situação inválida'; end if;
  if p_outcome = 'realizado' and e.starts_on > public.tasks_today() then
    raise exception 'O evento ainda não começou: para mudar a data, edite o evento';
  end if;
  update public.task_events set outcome = p_outcome, outcome_by = auth.uid(), outcome_at = now(), updated_at = now()
  where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.outcome', 'task_event', e.id,
    jsonb_build_object('before', e.outcome, 'after', p_outcome));
end;
$$;


--
-- Name: task_event_parts_set(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_parts_set(p_event_id uuid, p_parts jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; item jsonb; s date; f date; m text; pos int := 0; before jsonb; after jsonb;
begin
  e := public.task_event_for_edit(p_event_id);
  if jsonb_typeof(coalesce(p_parts, '[]')) <> 'array' then raise exception 'Partes inválidas'; end if;
  if jsonb_array_length(coalesce(p_parts, '[]')) > 6 then raise exception 'No máximo 6 partes'; end if;
  if jsonb_array_length(coalesce(p_parts, '[]')) > 0
    and exists (select 1 from public.task_event_alternatives where event_id = e.id) then
    raise exception 'Evento com partes não tem datas alternativas';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('mode', mode, 'starts_on', starts_on, 'ends_on', ends_on,
    'location', location) order by starts_on, position), '[]') into before
    from public.task_event_parts where event_id = e.id;
  delete from public.task_event_parts where event_id = e.id;
  for item in select value from jsonb_array_elements(coalesce(p_parts, '[]')) loop
    m := item->>'mode';
    s := nullif(item->>'starts_on', '')::date;
    f := nullif(nullif(item->>'ends_on', '')::date, s);
    if m is null or m not in ('ead', 'presencial') then raise exception 'Modalidade da parte inválida'; end if;
    if s is null then raise exception 'Informe o início de cada parte'; end if;
    if f is not null and f < s then raise exception 'O fim da parte deve ser depois do início'; end if;
    insert into public.task_event_parts(event_id, group_id, mode, starts_on, ends_on, location, position)
      values (e.id, e.group_id, m, s, f, left(coalesce(item->>'location', ''), 120), pos);
    pos := pos + 1;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('mode', mode, 'starts_on', starts_on, 'ends_on', ends_on,
    'location', location) order by starts_on, position), '[]') into after
    from public.task_event_parts where event_id = e.id;
  if before <> after then
    perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
      jsonb_build_object('before', jsonb_build_object('parts', before), 'after', jsonb_build_object('parts', after)));
  end if;
end;
$$;


--
-- Name: task_event_save(uuid, uuid, uuid, uuid, text, text, date, date, text, text, text, boolean, date, text, boolean, text, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_highlight boolean, p_registration_until date, p_link text, p_attendance boolean, p_notes text, p_section_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; before jsonb; e public.task_events%rowtype;
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'Sem permissão para esta alteração'; end if;
  if not exists (select 1 from public.task_plans where id = p_plan_id and group_id = p_group_id) then
    raise exception 'Plano não encontrado';
  end if;
  if not exists (select 1 from public.task_organizers where id = p_organizer_id and group_id = p_group_id) then
    raise exception 'Escolha o órgão do evento';
  end if;
  if public.tasks_clean(p_title) is null then raise exception 'Informe o nome do evento'; end if;
  if p_starts_on is null then raise exception 'Informe a data do evento'; end if;
  if p_ends_on is not null and p_ends_on < p_starts_on then raise exception 'O fim do evento deve ser depois do início'; end if;
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'Seção não encontrada no grupo';
  end if;
  if p_event_id is null then
    insert into public.task_events(group_id, plan_id, organizer_id, title, short, starts_on, ends_on, time_text, location,
      theme, highlight, registration_until, link, attendance, notes, created_by)
    values (p_group_id, p_plan_id, p_organizer_id, public.tasks_clean(p_title), public.tasks_clean(p_short), p_starts_on,
      nullif(p_ends_on, p_starts_on), public.tasks_clean(p_time_text), public.tasks_clean(p_location),
      public.tasks_clean(p_theme), coalesce(p_highlight, false), p_registration_until, public.tasks_clean(p_link),
      coalesce(p_attendance, false), public.tasks_clean(p_notes), auth.uid())
    returning id into saved;
  else
    e := public.task_event_for_edit(p_event_id);
    if e.group_id <> p_group_id then raise exception 'Evento não encontrado'; end if;
    before := public.task_event_snapshot(e.id);
    update public.task_events set plan_id = p_plan_id, organizer_id = p_organizer_id, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), starts_on = p_starts_on, ends_on = nullif(p_ends_on, p_starts_on),
      time_text = public.tasks_clean(p_time_text), location = public.tasks_clean(p_location),
      theme = public.tasks_clean(p_theme), highlight = coalesce(p_highlight, false), registration_until = p_registration_until,
      link = public.tasks_clean(p_link), attendance = coalesce(p_attendance, false), notes = public.tasks_clean(p_notes),
      updated_at = now()
    where id = e.id returning id into saved;
    -- as ações do evento acompanham a troca de plano
    update public.tasks set plan_id = p_plan_id where event_id = saved and plan_id <> p_plan_id;
  end if;
  delete from public.task_event_sections where event_id = saved and section_id <> all(coalesce(p_section_ids, '{}'));
  insert into public.task_event_sections(event_id, section_id, group_id)
  select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  perform public.tasks_audit(p_group_id, case when before is null then 'task_event.created' else 'task_event.updated' end,
    'task_event', saved, jsonb_build_object('before', before, 'after', public.task_event_snapshot(saved)));
  return saved;
end;
$$;


--
-- Name: task_event_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_event_snapshot(p_event_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select to_jsonb(e) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object('sections', (select coalesce(jsonb_agg(section_id), '[]') from public.task_event_sections where event_id = e.id))
  from public.task_events e where e.id = p_event_id;
$$;


--
-- Name: tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tasks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    plan_id uuid NOT NULL,
    kind public.task_kind NOT NULL,
    cadence public.task_cadence NOT NULL,
    title text NOT NULL,
    short text,
    event_id uuid,
    starts_on date,
    due_on date,
    date_text text,
    months smallint[] DEFAULT '{}'::smallint[] NOT NULL,
    remind_days smallint,
    notes text,
    "position" integer DEFAULT 0 NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    unit text DEFAULT 'grupo'::text NOT NULL,
    group_line boolean DEFAULT false NOT NULL,
    due_kind text DEFAULT 'dia'::text NOT NULL,
    pending_fields text[] DEFAULT '{}'::text[] NOT NULL,
    review_status text DEFAULT 'revisado'::text NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    import_code text,
    CONSTRAINT tasks_date_text CHECK ((char_length(date_text) <= 120)),
    CONSTRAINT tasks_dates CHECK (((due_on IS NULL) OR (starts_on IS NULL) OR (due_on >= starts_on))),
    CONSTRAINT tasks_due_kind CHECK ((due_kind = ANY (ARRAY['dia'::text, 'ate'::text, 'mes'::text]))),
    CONSTRAINT tasks_event_kind CHECK (((kind <> 'evento'::public.task_kind) OR (event_id IS NOT NULL) OR (due_on IS NOT NULL))),
    CONSTRAINT tasks_import_code CHECK (((char_length(import_code) >= 1) AND (char_length(import_code) <= 40))),
    CONSTRAINT tasks_mensal_start CHECK (((cadence <> 'mensal'::public.task_cadence) OR (starts_on IS NOT NULL))),
    CONSTRAINT tasks_months CHECK ((months <@ ARRAY[(1)::smallint, (2)::smallint, (3)::smallint, (4)::smallint, (5)::smallint, (6)::smallint, (7)::smallint, (8)::smallint, (9)::smallint, (10)::smallint, (11)::smallint, (12)::smallint])),
    CONSTRAINT tasks_notes CHECK ((char_length(notes) <= 2000)),
    CONSTRAINT tasks_pending_fields CHECK ((pending_fields <@ ARRAY['data'::text, 'responsavel'::text])),
    CONSTRAINT tasks_remind CHECK (((remind_days >= 0) AND (remind_days <= 120))),
    CONSTRAINT tasks_review_status_check CHECK ((review_status = ANY (ARRAY['para_revisar'::text, 'revisado'::text]))),
    CONSTRAINT tasks_short CHECK (((char_length(short) >= 1) AND (char_length(short) <= 24))),
    CONSTRAINT tasks_title CHECK (((char_length(title) >= 2) AND (char_length(title) <= 160))),
    CONSTRAINT tasks_unit CHECK ((unit = ANY (ARRAY['grupo'::text, 'secao'::text, 'pessoa'::text])))
);


--
-- Name: task_for_edit(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_for_edit(p_task_id uuid) RETURNS public.tasks
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if t.id is null or not public.can_write_tasks(t.group_id) then raise exception 'Ação não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(t.group_id) and t.created_by is distinct from auth.uid() and not public.task_is_mine(t.id) then
    raise exception 'Só quem responde pela ação, quem a criou ou um Editor das Ações pode alterá-la';
  end if;
  return t;
end;
$$;


--
-- Name: task_group_row_color_save(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_group_row_color_save(p_group_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.tasks_require_manage(p_group_id);
  insert into public.task_display_settings(group_id, group_row_color) values (p_group_id, p_color)
  on conflict (group_id) do update set group_row_color = excluded.group_row_color;
  perform public.tasks_audit(p_group_id, 'task_group_row_color.saved', 'task_display_settings', p_group_id,
    jsonb_build_object('color', p_color));
end;
$$;


--
-- Name: task_is_mine(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_is_mine(p_task_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.tasks t join public.task_responsibles r on r.task_id = t.id
    where t.id = p_task_id and (
      r.associate_id = public.tasks_my_associate(t.group_id)
      or r.area_id = any(public.tasks_my_areas(t.group_id))
      or (r.service and exists (
        select 1 from public.task_plan_months pm
        join public.task_areas ar on ar.section_id = pm.service_section_id
        where pm.plan_id = t.plan_id and ar.id = any(public.tasks_my_areas(t.group_id))))));
$$;


--
-- Name: task_organizer_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_organizer_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare o public.task_organizers%rowtype;
begin
  select * into o from public.task_organizers where id = p_id;
  if o.id is null then raise exception 'Órgão não encontrado'; end if;
  perform public.tasks_require_manage(o.group_id);
  if exists (select 1 from public.task_events where organizer_id = o.id) then
    raise exception 'O órgão tem eventos: mude os eventos de órgão antes de apagar';
  end if;
  delete from public.task_organizers where id = o.id;
  perform public.tasks_audit(o.group_id, 'task_organizer.deleted', 'task_organizer', o.id, jsonb_build_object('name', o.name));
end;
$$;


--
-- Name: task_organizer_save(uuid, uuid, text, text, boolean, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean, p_commemorative boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'Informe o nome do órgão'; end if;
  if p_id is null then
    insert into public.task_organizers(group_id, name, short, external, position, commemorative)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), coalesce(p_external, true),
      (select coalesce(max(position), -1) + 1 from public.task_organizers where group_id = p_group_id),
      coalesce(p_commemorative, false))
    returning id into saved;
  else
    update public.task_organizers set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short),
      external = coalesce(p_external, external), commemorative = coalesce(p_commemorative, commemorative)
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Órgão não encontrado'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_organizer.saved', 'task_organizer', saved,
    jsonb_build_object('name', p_name, 'commemorative', p_commemorative));
  return saved;
exception when unique_violation then raise exception 'Já existe um órgão com esse nome';
end;
$$;


--
-- Name: task_pending_set(text, uuid, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_pending_set(p_kind text, p_id uuid, p_fields text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare fields text[] := array(select distinct f from unnest(coalesce(p_fields, '{}')) f order by f);
  e public.task_events%rowtype; t public.tasks%rowtype;
begin
  if p_kind = 'evento' then
    if not fields <@ array['data', 'horario', 'local', 'tema'] then raise exception 'Campo a definir inválido'; end if;
    e := public.task_event_for_edit(p_id);
    if e.pending_fields = fields then return; end if;
    update public.task_events set pending_fields = fields, updated_at = now() where id = e.id;
    perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
      jsonb_build_object('before', jsonb_build_object('pending_fields', e.pending_fields),
        'after', jsonb_build_object('pending_fields', fields)));
  elsif p_kind = 'acao' then
    if not fields <@ array['data', 'responsavel'] then raise exception 'Campo a definir inválido'; end if;
    t := public.task_for_edit(p_id);
    if t.pending_fields = fields then return; end if;
    update public.tasks set pending_fields = fields, updated_at = now() where id = t.id;
    perform public.tasks_audit(t.group_id, 'task.updated', 'task', t.id,
      jsonb_build_object('before', jsonb_build_object('pending_fields', t.pending_fields),
        'after', jsonb_build_object('pending_fields', fields)));
  else
    raise exception 'Tipo inválido';
  end if;
end;
$$;


--
-- Name: task_people_json(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_people_json(p_task_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object('associate_id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''))
    order by p.position), '[]')
  from public.task_people p join public.associates a on a.id = p.associate_id
  where p.task_id = p_task_id and public.can_read_tasks(p.group_id) and a.deletion_due_on is null;
$$;


--
-- Name: task_plan_month_save(uuid, date, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans%rowtype; m date := date_trunc('month', p_month)::date;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'Plano não encontrado'; end if;
  perform public.tasks_require_manage(p.group_id);
  perform public.tasks_section_of_group(p.group_id, p_service_section_id);
  if m is null then raise exception 'Informe o mês'; end if;
  if p_service_section_id is null and public.tasks_clean(p_notes) is null then
    delete from public.task_plan_months where plan_id = p.id and month = m;
  else
    insert into public.task_plan_months(plan_id, month, group_id, service_section_id, notes)
    values (p.id, m, p.group_id, p_service_section_id, public.tasks_clean(p_notes))
    on conflict (plan_id, month) do update set service_section_id = excluded.service_section_id, notes = excluded.notes;
  end if;
  perform public.tasks_audit(p.group_id, 'task_plan.month_saved', 'task_plan', p.id,
    jsonb_build_object('month', m, 'service_section_id', p_service_section_id));
end;
$$;


--
-- Name: task_plan_months_save(uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_plan_months_save(p_plan_id uuid, p_months jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m jsonb; saved integer := 0;
begin
  if jsonb_typeof(coalesce(p_months, '[]')) <> 'array' then raise exception 'Meses inválidos'; end if;
  if jsonb_array_length(p_months) > 24 then raise exception 'No máximo 24 meses por vez'; end if;
  for m in select value from jsonb_array_elements(p_months) loop
    perform public.task_plan_month_save(p_plan_id, (m->>'month')::date, nullif(m->>'service_section_id', '')::uuid,
      m->>'notes');
    saved := saved + 1;
  end loop;
  return saved;
end;
$$;


--
-- Name: task_plan_save(uuid, uuid, integer, text, date, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_status text, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; clean_title text := public.tasks_clean(p_title);
begin
  perform public.tasks_require_manage(p_group_id);
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  clean_title := coalesce(clean_title, 'Programa de Grupo ' || p_year);
  if p_starts_on is null then raise exception 'Informe o início do acompanhamento'; end if;
  if p_starts_on > make_date(p_year, 12, 31) then raise exception 'O acompanhamento deve começar até o fim do ano do plano'; end if;
  if coalesce(p_status, 'rascunho') not in ('rascunho', 'em_execucao', 'encerrado') then raise exception 'Situação inválida'; end if;
  if exists (select 1 from public.task_plans where group_id = p_group_id and year = p_year and id is distinct from p_plan_id) then
    raise exception 'Já existe o plano de %', p_year;
  end if;
  if p_plan_id is null then
    insert into public.task_plans(group_id, year, title, starts_on, status, notes)
    values (p_group_id, p_year, clean_title, date_trunc('month', p_starts_on)::date, coalesce(p_status, 'rascunho'),
      public.tasks_clean(p_notes))
    returning id into saved;
    perform public.tasks_audit(p_group_id, 'task_plan.created', 'task_plan', saved, jsonb_build_object('year', p_year));
  else
    update public.task_plans set year = p_year, title = clean_title, starts_on = date_trunc('month', p_starts_on)::date,
      status = coalesce(p_status, status), notes = public.tasks_clean(p_notes), updated_at = now()
    where id = p_plan_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Plano não encontrado'; end if;
    perform public.tasks_audit(p_group_id, 'task_plan.updated', 'task_plan', saved, jsonb_build_object('year', p_year, 'status', p_status));
  end if;
  return saved;
end;
$$;


--
-- Name: task_responsibles_json(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_responsibles_json(p_task_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
      'service', r.service,
      'label', case when r.service then 'Seção de serviço' else coalesce(ar.short, nullif(trim(a.nickname), ''), split_part(trim(a.name), ' ', 1)) end,
      'name', case when r.service then 'Seção de serviço' else coalesce(ar.name, a.name) end,
      'color', ar.color, 'section_id', ar.section_id) order by r.position), '[]')
  from public.task_responsibles r
  left join public.associates a on a.id = r.associate_id
  left join public.task_areas ar on ar.id = r.area_id
  where r.task_id = p_task_id and public.can_read_tasks(r.group_id);
$$;


--
-- Name: task_save(uuid, uuid, uuid, public.task_kind, public.task_cadence, text, text, uuid, date, date, text, smallint[], uuid[], integer, text, jsonb, jsonb, text, boolean, uuid[], text, jsonb, text[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text DEFAULT 'grupo'::text, p_group_line boolean DEFAULT false, p_people uuid[] DEFAULT '{}'::uuid[], p_due_kind text DEFAULT 'dia'::text, p_stages jsonb DEFAULT '[]'::jsonb, p_pending_fields text[] DEFAULT NULL::text[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on; due date := p_due_on; stage_ids uuid[] := '{}';
  st_id uuid; st_label text; st_from date; st_to date;
  v_unit text := coalesce(p_unit, 'grupo'); v_due_kind text := coalesce(p_due_kind, 'dia'); v_pending text[];
  v_months smallint[] := '{}';
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'Sem permissão para esta alteração'; end if;
  select * into plan from public.task_plans where id = p_plan_id and group_id = p_group_id;
  if plan.id is null then raise exception 'Plano não encontrado'; end if;
  if p_kind is null then raise exception 'Escolha o tipo da ação'; end if;
  if p_cadence is null then raise exception 'Escolha como a ação é acompanhada'; end if;
  if v_unit not in ('grupo', 'secao', 'pessoa') then raise exception 'Escolha por onde a ação é acompanhada'; end if;
  if v_due_kind not in ('dia', 'ate', 'mes') then raise exception 'Prazo inválido'; end if;
  if public.tasks_clean(p_title) is null then raise exception 'Informe o que é a ação'; end if;
  if p_event_id is not null then
    select * into ev from public.task_events where id = p_event_id and group_id = p_group_id;
    if ev.id is null then raise exception 'Evento não encontrado'; end if;
  elsif p_kind = 'evento' and not exists (
    select 1 from public.tasks
    where id = p_task_id and group_id = p_group_id and kind = 'evento' and event_id is null
  ) then
    raise exception 'Escolha o evento que a ação acompanha';
  end if;
  if p_cadence = 'continua' or (p_kind = 'sem_data' and p_cadence = 'unica') then
    v_months := array(select distinct m from unnest(p_months) m where m between 1 and 12 order by m);
  end if;
  if p_cadence = 'continua' and cardinality(v_months) = 0 then raise exception 'Marque os meses acompanhados'; end if;
  if jsonb_typeof(coalesce(p_stages, '[]')) <> 'array' then raise exception 'Etapas inválidas'; end if;
  if p_cadence = 'etapas' and jsonb_array_length(coalesce(p_stages, '[]')) = 0 then raise exception 'Informe as etapas'; end if;
  if v_unit = 'secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'Escolha as seções acompanhadas'; end if;
  if v_unit = 'pessoa' and coalesce(cardinality(p_people), 0) = 0 then raise exception 'Escolha as pessoas acompanhadas'; end if;
  if v_due_kind = 'mes' and due is null then raise exception 'Escolha o mês da ação'; end if;
  if v_due_kind = 'mes' then due := (date_trunc('month', due) + interval '1 month - 1 day')::date; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if due is not null and starts is not null and due < starts then raise exception 'A data da ação deve ser depois do início'; end if;
  -- campos a definir (043): nulo mantém os de antes
  if p_pending_fields is null then
    select pending_fields into v_pending from public.tasks where id = p_task_id;
    v_pending := coalesce(v_pending, '{}');
  else
    v_pending := array(select distinct f from unnest(p_pending_fields) f order by f);
    if not v_pending <@ array['data', 'responsavel'] then raise exception 'Campo a definir inválido'; end if;
  end if;
  if jsonb_typeof(coalesce(p_responsibles, '[]')) <> 'array' then raise exception 'Responsáveis inválidos'; end if;
  -- sem responsável só com o responsável marcado a definir
  if jsonb_array_length(coalesce(p_responsibles, '[]')) = 0 and not 'responsavel' = any(v_pending) then
    raise exception 'Escolha pelo menos um responsável ou marque o responsável como a definir';
  end if;

  if p_task_id is null then
    insert into public.tasks(group_id, plan_id, kind, cadence, title, short, event_id, starts_on, due_on, date_text, months,
      remind_days, notes, position, created_by, unit, group_line, due_kind, pending_fields)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, due, public.tasks_clean(p_date_text), v_months,
      p_remind_days, public.tasks_clean(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid(),
      v_unit, v_unit = 'secao' and coalesce(p_group_line, false), v_due_kind, v_pending)
    returning id into saved;
  else
    t := public.task_for_edit(p_task_id);
    if t.group_id <> p_group_id then raise exception 'Ação não encontrada'; end if;
    before := public.task_snapshot(t.id);
    update public.tasks set plan_id = p_plan_id, kind = p_kind, cadence = p_cadence, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), event_id = p_event_id, starts_on = starts, due_on = due,
      date_text = public.tasks_clean(p_date_text),
      months = v_months, remind_days = p_remind_days,
      notes = public.tasks_clean(p_notes), unit = v_unit, group_line = v_unit = 'secao' and coalesce(p_group_line, false),
      due_kind = v_due_kind, pending_fields = v_pending,
      updated_at = now()
    where id = t.id returning id into saved;
    delete from public.task_responsibles where task_id = saved;
    delete from public.task_origins where task_id = saved;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_responsibles, '[]')) loop
    if item ? 'associate_id' and nullif(item->>'associate_id', '') is not null then
      if not exists (select 1 from public.associates where id = (item->>'associate_id')::uuid and group_id = p_group_id
        and branch = 'adulto') then
        raise exception 'Só adultos do grupo podem ser responsáveis';
      end if;
      insert into public.task_responsibles(task_id, group_id, associate_id, position)
      values (saved, p_group_id, (item->>'associate_id')::uuid, pos) on conflict do nothing;
    elsif item ? 'area_id' and nullif(item->>'area_id', '') is not null then
      if not exists (select 1 from public.task_areas where id = (item->>'area_id')::uuid and group_id = p_group_id) then
        raise exception 'Área não encontrada';
      end if;
      insert into public.task_responsibles(task_id, group_id, area_id, position)
      values (saved, p_group_id, (item->>'area_id')::uuid, pos) on conflict do nothing;
    elsif coalesce((item->>'service')::boolean, false) then
      insert into public.task_responsibles(task_id, group_id, service, position)
      values (saved, p_group_id, true, pos) on conflict do nothing;
    else
      raise exception 'Responsável inválido';
    end if;
    pos := pos + 1;
  end loop;

  pos := 0;
  for item in select value from jsonb_array_elements(coalesce(p_origins, '[]')) loop
    if item->>'kind' = 'indicador' then
      if not exists (select 1 from public.planning_indicators where code = item->>'code') then
        raise exception 'Indicador % não existe no catálogo', item->>'code';
      end if;
      insert into public.task_origins(task_id, group_id, kind, indicator_code, position)
      values (saved, p_group_id, 'indicador', item->>'code', pos);
    elsif item->>'kind' = 'calendario' then
      insert into public.task_origins(task_id, group_id, kind, position) values (saved, p_group_id, 'calendario', pos);
    elsif item->>'kind' = 'documento' then
      if public.tasks_clean(item->>'label') is null then raise exception 'Informe o documento de origem'; end if;
      insert into public.task_origins(task_id, group_id, kind, label, position)
      values (saved, p_group_id, 'documento', left(public.tasks_clean(item->>'label'), 40), pos);
    else
      raise exception 'Origem inválida';
    end if;
    pos := pos + 1;
  end loop;

  -- seções (unidade seção) e pessoas (unidade pessoa); o resto some
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'Seção não encontrada no grupo';
  end if;
  delete from public.task_sections where task_id = saved
    and (v_unit <> 'secao' or section_id <> all(coalesce(p_section_ids, '{}')));
  if v_unit = 'secao' then
    insert into public.task_sections(task_id, section_id, group_id)
    select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  end if;
  if exists (select 1 from unnest(coalesce(p_people, '{}')) p(id)
    where not exists (select 1 from public.associates a where a.id = p.id and a.group_id = p_group_id)) then
    raise exception 'Pessoa não encontrada no grupo';
  end if;
  delete from public.task_people where task_id = saved;
  if v_unit = 'pessoa' then
    insert into public.task_people(task_id, associate_id, group_id, position)
    select saved, p, p_group_id, (o - 1)::smallint from unnest(coalesce(p_people, '{}')) with ordinality u(p, o)
    on conflict do nothing;
  end if;

  -- etapas (só na cadência por etapas): mantém as que vêm com id, cria as novas, apaga as que faltam (com as marcas)
  pos := 0;
  if p_cadence = 'etapas' then
    for item in select value from jsonb_array_elements(p_stages) loop
      st_label := public.tasks_clean(item->>'label');
      st_from := date_trunc('month', nullif(item->>'starts_on', '')::date)::date;
      st_to := date_trunc('month', nullif(item->>'ends_on', '')::date)::date;
      if st_label is null or char_length(st_label) > 40 then raise exception 'Informe o nome de cada etapa (até 40 letras)'; end if;
      if st_from is null or st_to is null then raise exception 'Informe os meses da etapa %', st_label; end if;
      if st_to < st_from then raise exception 'A etapa % termina antes de começar', st_label; end if;
      if st_from < date_trunc('month', plan.starts_on)::date or st_to > make_date(plan.year, 12, 1) then
        raise exception 'A etapa % fica fora do plano', st_label;
      end if;
      st_id := nullif(item->>'id', '')::uuid;
      if st_id is null then
        -- reimportação: a etapa de mesmo nome continua a mesma (mantém as marcas)
        select s.id into st_id from public.task_stages s where s.task_id = saved and lower(s.label) = lower(st_label)
          and s.id <> all(stage_ids);
      end if;
      if st_id is not null and exists (select 1 from public.task_stages where id = st_id and task_id = saved) then
        update public.task_stages set label = st_label, starts_on = st_from, ends_on = st_to, position = pos where id = st_id;
      else
        insert into public.task_stages(task_id, group_id, position, label, starts_on, ends_on)
        values (saved, p_group_id, pos, st_label, st_from, st_to) returning id into st_id;
      end if;
      stage_ids := stage_ids || st_id;
      pos := pos + 1;
    end loop;
  end if;
  delete from public.task_stages where task_id = saved and id <> all(stage_ids);

  perform public.tasks_audit(p_group_id, case when before is null then 'task.created' else 'task.updated' end, 'task', saved,
    jsonb_build_object('before', before, 'after', public.task_snapshot(saved)));
  return saved;
end;
$$;


--
-- Name: task_snapshot(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_snapshot(p_task_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select to_jsonb(t) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object(
      'responsibles', (select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
        'service', r.service) order by r.position), '[]')
        from public.task_responsibles r where r.task_id = t.id),
      'origins', (select coalesce(jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position), '[]')
        from public.task_origins o where o.task_id = t.id),
      'sections', (select coalesce(jsonb_agg(s.section_id), '[]') from public.task_sections s where s.task_id = t.id),
      'people', (select coalesce(jsonb_agg(p.associate_id order by p.position), '[]') from public.task_people p where p.task_id = t.id),
      'stages', (select coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on)
        order by s.position), '[]') from public.task_stages s where s.task_id = t.id))
  from public.tasks t where t.id = p_task_id;
$$;


--
-- Name: task_space_delete(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_space_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s public.task_spaces%rowtype;
begin
  select * into s from public.task_spaces where id = p_id;
  if s.id is null then raise exception 'Espaço não encontrado'; end if;
  perform public.tasks_require_manage(s.group_id);
  if exists (select 1 from public.task_space_bookings where space_id = s.id and booked_on >= public.tasks_today()) then
    raise exception 'O espaço tem reservas futuras: cancele-as antes de apagar';
  end if;
  delete from public.task_spaces where id = s.id;
  perform public.tasks_audit(s.group_id, 'task_space.deleted', 'task_space', s.id, jsonb_build_object('name', s.name));
end;
$$;


--
-- Name: task_space_save(uuid, uuid, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'Informe o nome do espaço'; end if;
  if p_id is null then
    insert into public.task_spaces(group_id, name, needs_request, position)
    values (p_group_id, public.tasks_clean(p_name), coalesce(p_needs_request, false),
      (select coalesce(max(position), -1) + 1 from public.task_spaces where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_spaces set name = public.tasks_clean(p_name), needs_request = coalesce(p_needs_request, needs_request)
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Espaço não encontrado'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_space.saved', 'task_space', saved, jsonb_build_object('name', p_name));
  return saved;
exception when unique_violation then raise exception 'Já existe um espaço com esse nome';
end;
$$;


--
-- Name: tasks_adults(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_adults(p_group_id uuid) RETURNS TABLE(id uuid, name text, nickname text, active boolean, scouter_section_ids uuid[], dirigente boolean)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select a.id, a.name, nullif(a.nickname, ''), a.active,
    coalesce((select array_agg(distinct f.section_id) from public.associate_functions f
      where f.associate_id = a.id and f.kind = 'escotista' and f.section_id is not null
        and (f.ended_on is null or f.ended_on > public.tasks_today())), '{}'),
    exists (select 1 from public.associate_functions f where f.associate_id = a.id and f.kind = 'dirigente'
      and (f.ended_on is null or f.ended_on > public.tasks_today()))
  from public.associates a
  where a.group_id = p_group_id and a.branch = 'adulto' and a.deletion_due_on is null
    and public.can_read_tasks(p_group_id)
  order by a.name;
$$;


--
-- Name: tasks_audit(uuid, text, text, uuid, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb DEFAULT '{}'::jsonb) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), p_action, p_type, p_id::text, coalesce(p_details, '{}'::jsonb));
$$;


--
-- Name: tasks_clean(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_clean(p_text text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select nullif(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '');
$$;


--
-- Name: tasks_contributor_review(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_contributor_review() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.tasks_role_of(new.group_id) = 'contributor' then
    new.review_status := 'para_revisar';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;


--
-- Name: tasks_my_areas(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_my_areas(p_group_id uuid) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with me as (
    select id from public.associates
    where id = public.tasks_my_associate(p_group_id) and group_id = p_group_id and active
  ), roles as (
    select f.kind, f.section_id
    from public.associate_functions f join me on me.id = f.associate_id
    where f.group_id = p_group_id and (f.started_on is null or f.started_on <= public.tasks_today())
      and (f.ended_on is null or f.ended_on > public.tasks_today())
  )
  select coalesce(array_agg(a.id order by a.id), '{}'::uuid[])
  from public.task_areas a cross join me
  where a.group_id = p_group_id and (
    exists (select 1 from public.task_area_members m where m.area_id = a.id and m.associate_id = me.id)
    or exists (
      select 1 from roles f
      where (f.kind = 'escotista' and (
        a.section_id = f.section_id
        or (a.section_id is null and (
          lower(trim(a.short)) in ('chefia', 'chefias', 'escotistas')
          or lower(trim(a.name)) in ('chefia', 'chefias', 'chefias de seção', 'escotistas')
        ))
      )) or (f.kind = 'dirigente' and a.section_id is null and (
        lower(trim(a.short)) = 'diretoria' or lower(trim(a.name)) = 'diretoria'
      ))
    )
  );
$$;


--
-- Name: tasks_my_associate(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_my_associate(p_group_id uuid) RETURNS uuid
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select associate_id from public.memberships where group_id = p_group_id and user_id = auth.uid();
$$;


--
-- Name: tasks_my_home_alert_modules(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_my_home_alert_modules(p_group_id uuid) RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(distinct m.module order by m.module), '{}'::text[])
  from public.task_areas a
  cross join lateral unnest(a.home_alert_modules) m(module)
  where public.is_group_member(p_group_id) and a.group_id = p_group_id
    and a.id = any(public.tasks_my_areas(p_group_id));
$$;


--
-- Name: tasks_order(uuid, text, uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_order(p_group_id uuid, p_kind text, p_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare tbl text;
begin
  perform public.tasks_require_manage(p_group_id);
  tbl := case p_kind when 'orgaos' then 'task_organizers' when 'areas' then 'task_areas' when 'espacos' then 'task_spaces' end;
  if tbl is null then raise exception 'Lista inválida'; end if;
  execute format('update public.%I t set position = o.pos - 1 from unnest($2) with ordinality o(id, pos)
    where t.id = o.id and t.group_id = $1', tbl) using p_group_id, p_ids;
  perform public.tasks_audit(p_group_id, 'tasks.reordered', p_kind, null, jsonb_build_object('ids', p_ids));
end;
$_$;


--
-- Name: tasks_require_manage(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_require_manage(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações podem fazer esta alteração'; end if;
end;
$$;


--
-- Name: tasks_review(uuid, uuid[], uuid[], uuid[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_review(p_group_id uuid, p_task_ids uuid[], p_event_ids uuid[], p_check_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare total integer := 0; n integer;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só um Editor das Ações revisa'; end if;
  update public.tasks set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_task_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  update public.task_events set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_event_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  update public.task_checks set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_check_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  perform public.tasks_audit(p_group_id, 'tasks.reviewed', 'group', p_group_id, jsonb_build_object(
    'task_ids', coalesce(p_task_ids, '{}'), 'event_ids', coalesce(p_event_ids, '{}'), 'check_ids', coalesce(p_check_ids, '{}'),
    'count', total));
  return total;
end;
$$;


--
-- Name: tasks_role_of(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_role_of(p_group_id uuid) RETURNS public.module_role
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select tasks_role from public.memberships where group_id = p_group_id and user_id = auth.uid()), 'none');
$$;


--
-- Name: tasks_section_area(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_section_area() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.task_areas(group_id, name, short, section_id, position)
  values (new.group_id, new.name, left(new.name, 16), new.id,
    (select coalesce(max(position), 0) + 1 from public.task_areas where group_id = new.group_id))
  on conflict do nothing;
  return new;
end;
$$;


--
-- Name: tasks_section_of_group(uuid, uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_section_of_group(p_group_id uuid, p_section_id uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if p_section_id is not null and not exists (select 1 from public.sections where id = p_section_id and group_id = p_group_id) then
    raise exception 'Seção não encontrada no grupo';
  end if;
end;
$$;


--
-- Name: tasks_seed(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_seed(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s record; pos int := 0;
begin
  insert into public.task_organizers(group_id, name, short, external, position, commemorative)
  select p_group_id, o.name, o.short, o.external, o.position, o.name = 'Datas especiais'
  from (values ('GEAS', 'GEAS', false, 0), ('Diretoria', 'Dir.', false, 1), ('Comunidade e entorno', 'CML', true, 2),
    ('Distrito', 'Distr.', true, 3), ('Região', 'Reg.', true, 4), ('Cursos', 'Cursos', true, 5),
    ('Nacional', 'Nac.', true, 6), ('Mundial', 'Mund.', true, 7), ('Datas especiais', 'Datas', true, 8))
    as o(name, short, external, position)
  on conflict do nothing;

  insert into public.task_areas(group_id, name, short, color, position)
  select p_group_id, a.name, a.short, a.color, a.position
  from (values ('Presidência', 'Presidente', 'azul', 0), ('Diretoria', 'Diretoria', 'azul', 1),
    ('Diretoria de Métodos Educativos', 'DME', 'azul', 2), ('Diretoria Administrativa', 'DA', 'azul', 3),
    ('Diretoria Financeira', 'DF', 'azul', 4), ('Diretoria de Comunicação', 'Comunicação', 'azul', 5),
    ('Chefias de seção', 'chefias', 'lilas', 6), ('Escotistas', 'Escotistas', 'lilas', 7))
    as a(name, short, color, position)
  on conflict do nothing;
  select coalesce(max(position), 0) + 1 into pos from public.task_areas where group_id = p_group_id;
  for s in select id, name from public.sections where group_id = p_group_id and active order by branch, name loop
    insert into public.task_areas(group_id, name, short, section_id, position)
    values (p_group_id, s.name, left(s.name, 16), s.id, pos)
    on conflict do nothing;
    pos := pos + 1;
  end loop;

  insert into public.task_spaces(group_id, name, needs_request, position)
  select p_group_id, e.name, e.needs_request, e.position
  from (values ('Quadra', false, 0), ('Saguão', false, 1), ('Sala dos confirmandos', true, 2), ('Pracinha', false, 3),
    ('Sala de reuniões', false, 4), ('Frente do salão', false, 5), ('Lado do sino', false, 6),
    ('Lá em cima (fundos)', false, 7), ('Salão', true, 8), ('Quadras do colégio', true, 9))
    as e(name, needs_request, position)
  on conflict do nothing;
end;
$$;


--
-- Name: tasks_shape_guard(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_shape_guard() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if new.kind = 'evento' and new.cadence <> 'mensal' then
    raise exception 'A ação de um evento é acompanhada mês a mês até o evento';
  elsif new.kind = 'mes' then
    if new.due_kind <> 'mes' or new.due_on is null then raise exception 'Escolha o mês da ação do mês'; end if;
    if new.cadence <> 'unica' then raise exception 'A ação do mês tem um registro só'; end if;
  elsif new.kind = 'sem_data' then
    if new.cadence = 'mensal' then
      raise exception 'Na ação sem data fixa, escolha acompanhar uma vez, por etapas ou mês a mês';
    end if;
    if new.due_on is not null and (new.cadence <> 'unica' or new.due_kind <> 'ate') then
      raise exception 'Na ação sem data fixa, o prazo é só "até" uma data, quando ela é feita uma vez';
    end if;
  elsif new.kind = 'continua' then
    if new.cadence <> 'continua' then raise exception 'A ação contínua é acompanhada nos meses escolhidos'; end if;
    if new.due_on is not null then raise exception 'A ação contínua não tem prazo'; end if;
  end if;
  return new;
end;
$$;


--
-- Name: tasks_today(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.tasks_today() RETURNS date
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;


--
-- Name: undo_fee_suggestions(jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.undo_fee_suggestions(p_items jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  item jsonb;
  rec public.fee_records;
  splits uuid[];
  done int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Nenhuma sugestão'; end if;
  if jsonb_array_length(p_items) > 5000 then raise exception 'Sugestões demais de uma vez'; end if;
  for item in select value from jsonb_array_elements(p_items)
  loop
    select * into rec from public.fee_records
    where associate_id = (item->>'associateId')::uuid and year = (item->>'year')::int and month = (item->>'month')::int;
    if rec.id is null then continue; end if;
    select coalesce(array_agg(split_id), '{}') into splits from public.fee_record_splits where fee_record_id = rec.id;
    if rec.status::text <> coalesce(item->>'status', 'pago')
      or splits <> array[(item->>'splitId')::uuid]
      or coalesce(rec.note, '') <> coalesce(left(item->>'note', 200), '') then
      continue;
    end if;
    -- set_fee_record confere a permissão (Editor do Financeiro do grupo do associado) e audita
    perform public.set_fee_record(rec.associate_id, rec.year, rec.month, null, null, '{}');
    done := done + 1;
  end loop;
  return done;
end;
$$;


--
-- Name: unlink_reconciliation(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.unlink_reconciliation(p_statement_line_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid; set_ids uuid[];
begin
  select group_id into line_group from public.statement_lines where id = p_statement_line_id for update;
  if line_group is null or not public.can_edit_group(line_group) then raise exception 'Linha do extrato não encontrada ou sem permissão'; end if;
  select array_agg(distinct link_set_id) into set_ids from public.reconciliation_links where statement_line_id = p_statement_line_id;
  if set_ids is null then raise exception 'A linha não está conciliada'; end if;
  perform public.dissolve_reconciliation_sets(set_ids, 'desfeito');
end;
$$;


--
-- Name: update_account(uuid, text, public.account_kind, text, text, text, bigint, date, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_account(p_account_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account_group uuid; before_state jsonb;
begin
  select group_id into account_group from public.accounts where id = p_account_id for update;
  if account_group is null or not public.can_edit_group(account_group) then raise exception 'Conta não encontrada ou sem permissão'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Informe o nome da conta'; end if;
  if exists (select 1 from public.accounts where group_id = account_group and id <> p_account_id and lower(name) = lower(trim(p_name))) then
    raise exception 'Já existe uma conta com esse nome';
  end if;
  before_state := public.account_snapshot(p_account_id);
  update public.accounts set
    name = trim(p_name),
    kind = coalesce(p_kind, kind),
    bank = nullif(trim(p_bank), ''),
    branch = nullif(trim(p_branch), ''),
    number = nullif(trim(p_number), ''),
    opening_balance_cents = coalesce(p_opening_balance_cents, 0),
    opening_date = p_opening_date,
    ledger_code = nullif(trim(p_ledger_code), ''),
    updated_at = now()
  where id = p_account_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account_group, auth.uid(), 'account.updated', 'account', p_account_id::text,
    jsonb_build_object('before', before_state, 'after', public.account_snapshot(p_account_id)));
end;
$$;


--
-- Name: update_category(uuid, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_category(p_category_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare cat public.categories; parent public.categories; before_state jsonb; subtree uuid[]; height int;
begin
  select * into cat from public.categories where id = p_category_id for update;
  if cat.id is null or not public.can_edit_group(cat.group_id) then raise exception 'Rubrica não encontrada ou sem permissão'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 then raise exception 'Informe um nome com 2 a 100 caracteres'; end if;
  before_state := public.category_snapshot(p_category_id);
  if p_parent_id is distinct from cat.parent_id then
    if cat.parent_id is null and cat.code is not null then raise exception 'As rubricas raiz (1 Receitas, 2 Despesas) não mudam de lugar'; end if;
    if p_parent_id is null then raise exception 'Escolha a rubrica pai'; end if;
    select array_agg(id), max(depth) into subtree, height from public.category_subtree(p_category_id);
    if p_parent_id = any(subtree) then raise exception 'Uma rubrica não pode ficar dentro dela mesma'; end if;
    parent := public.check_category_parent(cat.group_id, p_parent_id, height);
    perform public.check_category_kind_fits(subtree, parent.kind);
    update public.categories set parent_id = parent.id, position = public.next_category_position(parent.id) where id = p_category_id;
  end if;
  update public.categories set name = trim(p_name), ledger_code = nullif(trim(p_ledger_code), '') where id = p_category_id;
  perform public.renumber_categories(cat.group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (cat.group_id, auth.uid(), 'category.updated', 'category', p_category_id::text,
    jsonb_build_object('before', before_state, 'after', public.category_snapshot(p_category_id)));
end;
$$;


--
-- Name: update_debt_line(uuid, date, bigint, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_debt_line(p_id uuid, p_debt_date date, p_amount_cents bigint, p_category_id uuid, p_description text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old public.debts; before_state jsonb; clean_description text := nullif(trim(p_description), '');
begin
  select * into old from public.debts where id = p_id for update;
  if old.id is null or not public.can_edit_group(old.group_id) then raise exception 'Dívida não encontrada ou sem permissão'; end if;
  if p_debt_date is null then raise exception 'Informe a data da dívida'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'Informe um valor maior que zero'; end if;
  if not exists (select 1 from public.categories where id = p_category_id and group_id = old.group_id and kind = 'receita') then
    raise exception 'Escolha a rubrica de receita da dívida';
  end if;
  if clean_description is null or char_length(clean_description) not between 2 and 200 then raise exception 'Descrição: de 2 a 200 caracteres'; end if;
  if (old.fee_record_id is not null or old.origin = 'venda') and (old.amount_cents <> p_amount_cents or old.category_id <> p_category_id) then
    raise exception 'Dívida de %: valor e rubrica vêm da origem', case when old.fee_record_id is not null then 'mensalidade' else 'venda' end;
  end if;
  if old.category_id <> p_category_id and exists (select 1 from public.entry_splits where debt_id = p_id) then
    raise exception 'A dívida já tem pagamento: a rubrica não muda';
  end if;
  if p_amount_cents < public.debt_paid_cents(p_id) then raise exception 'O valor não pode ficar abaixo do que já foi pago'; end if;
  before_state := public.debt_snapshot(p_id);
  update public.debts set debt_date = p_debt_date, amount_cents = p_amount_cents, category_id = p_category_id, description = clean_description,
    updated_by = auth.uid(), updated_at = now()
  where id = p_id;
  perform public.debt_settle_fee(p_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (old.group_id, auth.uid(), 'debt.updated', 'debt', p_id::text, jsonb_build_object('before', before_state, 'after', public.debt_snapshot(p_id)));
end;
$$;


--
-- Name: update_ledger_entry(uuid, date, text, uuid, text, boolean, bigint, jsonb, uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_ledger_entry(p_entry_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare split_documents jsonb;
  entry_group uuid;
  old_payment_method uuid;
  old_account uuid;
  before_state jsonb;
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

  update public.ledger_entries set
    entry_date = p_entry_date,
    name = trim(p_name),
    account_id = coalesce(p_account_id, old_account),
    payment_method_id = p_payment_method_id,
    document = nullif(trim(p_document), ''),
    document_filed = coalesce(p_document_filed, false),
    total_cents = p_total_cents,
    notes = nullif(trim(p_notes), ''),
    updated_at = now()
  where id = p_entry_id;

  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) into split_documents from public.entry_splits s where s.entry_id = p_entry_id;
  delete from public.entry_splits where entry_id = p_entry_id;
  perform public.write_entry_splits(p_entry_id, entry_group, p_splits, before_state->'splits');
  perform public.restore_split_documents(p_entry_id, split_documents, (before_state->>'document_filed')::boolean = coalesce(p_document_filed, false), (before_state->>'entry_date')::date = p_entry_date);
  perform public.sync_entry_sales(p_entry_id);

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.updated', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('before', before_state, 'after', public.ledger_entry_snapshot(p_entry_id)));
end;
$$;


--
-- Name: update_patrol(uuid, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_patrol(p_patrol_id uuid, p_name text, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare patrol_group uuid; patrol_section uuid; before_state jsonb; clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select group_id, section_id into patrol_group, patrol_section from public.patrols where id = p_patrol_id;
  if patrol_group is null or not public.can_manage_associates(patrol_group) then raise exception 'Patrulha não encontrada ou sem permissão'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'Informe um nome de patrulha com 2 a 60 caracteres'; end if;
  if exists (select 1 from public.patrols where section_id = patrol_section and lower(name) = lower(clean_name) and id <> p_patrol_id) then
    raise exception 'Já existe a patrulha % nesta seção', clean_name;
  end if;
  before_state := public.patrol_snapshot(p_patrol_id);
  update public.patrols set name = clean_name, active = coalesce(p_active, active), updated_at = now() where id = p_patrol_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (patrol_group, auth.uid(), 'patrol.updated', 'patrol', p_patrol_id::text,
    jsonb_build_object('before', before_state, 'after', public.patrol_snapshot(p_patrol_id)));
end;
$$;


--
-- Name: update_payment_method(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_payment_method(p_payment_method_id uuid, p_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method_group uuid; previous text;
begin
  select group_id, name into method_group, previous from public.payment_methods where id = p_payment_method_id for update;
  if method_group is null or not public.can_edit_group(method_group) then raise exception 'Forma de pagamento não encontrada ou sem permissão'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'Informe um nome com 2 a 60 caracteres'; end if;
  if exists (select 1 from public.payment_methods where group_id = method_group and id <> p_payment_method_id and lower(name) = lower(trim(p_name))) then
    raise exception 'Já existe uma forma de pagamento com esse nome';
  end if;
  update public.payment_methods set name = trim(p_name) where id = p_payment_method_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method_group, auth.uid(), 'payment_method.updated', 'payment_method', p_payment_method_id::text,
    jsonb_build_object('from', previous, 'to', trim(p_name)));
end;
$$;


--
-- Name: update_section(uuid, text, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_section(p_section_id uuid, p_name text, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare section_group uuid; before_state jsonb; clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select group_id into section_group from public.sections where id = p_section_id;
  if section_group is null or not public.can_manage_associates(section_group) then raise exception 'Seção não encontrada ou sem permissão'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'Informe um nome de seção com 2 a 60 caracteres'; end if;
  if exists (select 1 from public.sections where group_id = section_group and lower(name) = lower(clean_name) and id <> p_section_id) then
    raise exception 'Já existe a seção %', clean_name;
  end if;
  before_state := public.section_snapshot(p_section_id);
  update public.sections set name = clean_name, active = coalesce(p_active, active), updated_at = now() where id = p_section_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (section_group, auth.uid(), 'section.updated', 'section', p_section_id::text,
    jsonb_build_object('before', before_state, 'after', public.section_snapshot(p_section_id)));
end;
$$;


--
-- Name: validate_entry_totals(bigint, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_entry_totals(p_total_cents bigint, p_splits jsonb) RETURNS void
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare split_total bigint;
begin
  if p_total_cents = 0 then raise exception 'O total não pode ser zero'; end if;
  if jsonb_typeof(p_splits) <> 'array'
    or not exists (select 1 from jsonb_array_elements(p_splits) where coalesce(value->>'kind', 'rateio') <> 'divida') then
    raise exception 'Informe ao menos uma rubrica';
  end if;
  if exists (select 1 from jsonb_array_elements(p_splits) where coalesce(value->>'kind', 'rateio') <> 'divida'
      and coalesce((value->>'amount_cents')::bigint, 0) = 0) then
    raise exception 'O valor de cada rubrica não pode ser zero';
  end if;
  select coalesce(sum((value->>'amount_cents')::bigint), 0) into split_total from jsonb_array_elements(p_splits)
  where coalesce(value->>'kind', 'rateio') <> 'divida';
  if split_total <> p_total_cents then raise exception 'A soma das rubricas deve ser igual ao total'; end if;
end;
$$;


--
-- Name: write_entry_splits(uuid, uuid, jsonb, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.write_entry_splits(p_entry_id uuid, p_group_id uuid, p_splits jsonb, p_previous_splits jsonb DEFAULT '[]'::jsonb) RETURNS void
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
  line public.debts;
  kept uuid[];
  sale record;
  received bigint;
  owed bigint;
begin
  select e.entry_date into entry_date from public.ledger_entries e where e.id = p_entry_id;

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

    insert into public.entry_splits (entry_id, category_id, amount_cents, description, associate_id, debt_id)
    values (p_entry_id, split_category, split_amount, trim(split->>'description'), split_associate, split_debt)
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


--
-- Name: sessions; Type: TABLE; Schema: auth; Owner: -
--

CREATE TABLE auth.sessions (
    id text NOT NULL,
    user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT sessions_id_check CHECK ((id ~ '^[0-9a-f]{64}$'::text))
);


--
-- Name: users; Type: TABLE; Schema: auth; Owner: -
--

CREATE TABLE auth.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    google_sub text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_sign_in_at timestamp with time zone,
    banned_until timestamp with time zone,
    CONSTRAINT users_email_check CHECK (((email = lower(btrim(email))) AND (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text)))
);


--
-- Name: accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    kind public.account_kind DEFAULT 'corrente'::public.account_kind NOT NULL,
    bank text,
    branch text,
    number text,
    opening_balance_cents bigint DEFAULT 0 NOT NULL,
    opening_date date,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    ledger_code public.ledger_code,
    CONSTRAINT accounts_bank_check CHECK ((char_length(bank) <= 60)),
    CONSTRAINT accounts_branch_check CHECK ((char_length(branch) <= 20)),
    CONSTRAINT accounts_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 60))),
    CONSTRAINT accounts_number_check CHECK ((char_length(number) <= 30))
);


--
-- Name: associate_audiences; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.associate_audiences WITH (security_invoker='true') AS
 SELECT id AS associate_id,
    group_id,
    (
        CASE
            WHEN (branch = 'adulto'::public.scout_branch) THEN 'adulto'::text
            ELSE 'jovem'::text
        END)::public.control_audience AS audience
   FROM public.associates a;


--
-- Name: associate_functions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associate_functions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    kind public.associate_function_kind NOT NULL,
    title text,
    started_on date,
    ended_on date,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    section_id uuid,
    elected boolean DEFAULT false NOT NULL,
    CONSTRAINT associate_functions_check CHECK (((ended_on IS NULL) OR (started_on IS NULL) OR (ended_on >= started_on))),
    CONSTRAINT associate_functions_elected_board CHECK (((NOT elected) OR (kind = 'dirigente'::public.associate_function_kind))),
    CONSTRAINT associate_functions_section_only_scouter CHECK (((kind = 'escotista'::public.associate_function_kind) OR (section_id IS NULL))),
    CONSTRAINT associate_functions_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80)))
);


--
-- Name: sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sections (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    branch public.scout_branch NOT NULL,
    name text NOT NULL COLLATE public.pt_br,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT sections_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 60)))
);


--
-- Name: associate_function_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.associate_function_rows WITH (security_invoker='true') AS
 SELECT f.id,
    f.group_id,
    f.associate_id,
    a.name AS associate_name,
    f.kind,
    f.title,
    f.started_on,
    f.ended_on,
    ((f.ended_on IS NULL) OR (f.ended_on > CURRENT_DATE)) AS active,
    f.created_at,
    f.section_id,
    s.name AS section,
    f.elected
   FROM ((public.associate_functions f
     JOIN public.associates a ON ((a.id = f.associate_id)))
     LEFT JOIN public.sections s ON ((s.id = f.section_id)));


--
-- Name: associate_life_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associate_life_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    event_date date NOT NULL,
    title text NOT NULL,
    description text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT associate_life_events_description CHECK (((char_length(description) >= 1) AND (char_length(description) <= 1000))),
    CONSTRAINT associate_life_events_title CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80)))
);


--
-- Name: associate_life_exclusions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associate_life_exclusions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    started_on date NOT NULL,
    ended_on date NOT NULL,
    reason text NOT NULL,
    note text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT associate_life_exclusions_dates CHECK ((ended_on > started_on)),
    CONSTRAINT associate_life_exclusions_note CHECK (((char_length(note) >= 1) AND (char_length(note) <= 500))),
    CONSTRAINT associate_life_exclusions_other_note CHECK (((reason <> 'outro'::text) OR (note IS NOT NULL))),
    CONSTRAINT associate_life_exclusions_reason CHECK ((reason = ANY (ARRAY['frequencia'::text, 'licenca'::text, 'suspensao'::text, 'outro'::text])))
);


--
-- Name: associate_life_periods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associate_life_periods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    branch public.scout_branch NOT NULL,
    started_on date NOT NULL,
    ended_on date,
    place text,
    source text DEFAULT 'manual'::text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT associate_life_periods_dates CHECK (((ended_on IS NULL) OR (ended_on > started_on))),
    CONSTRAINT associate_life_periods_place CHECK (((char_length(place) >= 1) AND (char_length(place) <= 80))),
    CONSTRAINT associate_life_periods_source CHECK ((source = ANY (ARRAY['manual'::text, 'automatico'::text, 'cadastro'::text, 'planilha'::text])))
);


--
-- Name: associate_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associate_movements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    movement_date date NOT NULL,
    kind public.associate_movement_kind NOT NULL,
    reason text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT associate_movements_reason_check CHECK ((char_length(reason) <= 120))
);


--
-- Name: associate_moves; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associate_moves (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    move_date date NOT NULL,
    from_branch public.scout_branch NOT NULL,
    to_branch public.scout_branch NOT NULL,
    from_section_id uuid,
    to_section_id uuid,
    to_patrol_id uuid,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: patrols; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.patrols (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    section_id uuid NOT NULL,
    name text NOT NULL COLLATE public.pt_br,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT patrols_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 60)))
);


--
-- Name: associate_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.associate_rows WITH (security_invoker='true') AS
 SELECT a.id,
    a.group_id,
    a.name,
    a.branch,
    a.active,
    a.section_id,
    s.name AS section,
    a.patrol_id,
    p.name AS patrol,
    a.created_at,
    a.updated_at
   FROM ((public.associates a
     LEFT JOIN public.sections s ON ((s.id = a.section_id)))
     LEFT JOIN public.patrols p ON ((p.id = a.patrol_id)));


--
-- Name: associate_profile_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.associate_profile_rows WITH (security_invoker='true') AS
 SELECT r.id,
    r.group_id,
    r.name,
    r.branch,
    r.active,
    r.section_id,
    r.section,
    r.patrol_id,
    r.patrol,
    r.created_at,
    r.updated_at,
    a.birth_date,
    a.promise_date,
    a.joined_on,
    a.notes,
        CASE
            WHEN r.active THEN NULL::date
            ELSE ( SELECT max(m.movement_date) AS max
               FROM public.associate_movements m
              WHERE ((m.associate_id = r.id) AND (m.kind = 'saida'::public.associate_movement_kind)))
        END AS left_on,
    a.review_status,
    a.transition_started_on,
    a.registration,
    a.nickname
   FROM (public.associate_rows r
     JOIN public.associates a ON ((a.id = r.id)));


--
-- Name: associate_stars; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.associate_stars (
    associate_id uuid NOT NULL,
    star smallint NOT NULL,
    group_id uuid NOT NULL,
    branch public.scout_branch,
    delivered_on date,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT associate_stars_star CHECK (((star >= 1) AND (star <= 99)))
);


--
-- Name: audit_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_events (
    id bigint NOT NULL,
    group_id uuid NOT NULL,
    actor_id uuid,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id text,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: audit_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.audit_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.audit_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: client_submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_submissions (
    group_id uuid NOT NULL,
    client_key uuid NOT NULL,
    kind text NOT NULL,
    result_id text NOT NULL,
    created_by uuid DEFAULT auth.uid() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_submissions_kind_check CHECK ((kind = ANY (ARRAY['lancamento'::text, 'retirada'::text, 'material'::text, 'associado'::text])))
);


--
-- Name: control_item_audiences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.control_item_audiences (
    item_id uuid NOT NULL,
    group_id uuid NOT NULL,
    audience public.control_audience NOT NULL,
    initial_status public.control_status
);


--
-- Name: control_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.control_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    kind public.control_item_kind NOT NULL,
    value_kind public.control_value_kind DEFAULT 'situacao'::public.control_value_kind NOT NULL,
    directorate public.directorate NOT NULL,
    validity_months integer,
    remove_on_leave boolean DEFAULT false NOT NULL,
    active boolean DEFAULT true NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    allow_no boolean DEFAULT false NOT NULL,
    CONSTRAINT control_items_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80))),
    CONSTRAINT control_items_validity_months_check CHECK (((validity_months >= 1) AND (validity_months <= 120)))
);


--
-- Name: control_statuses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.control_statuses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid,
    relative_id uuid,
    item_id uuid NOT NULL,
    status public.control_status NOT NULL,
    status_date date,
    valid_until date,
    value_year integer,
    note text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT control_statuses_check CHECK ((num_nonnulls(associate_id, relative_id) = 1)),
    CONSTRAINT control_statuses_note_check CHECK ((char_length(note) <= 200)),
    CONSTRAINT control_statuses_value_year_check CHECK (((value_year >= 1900) AND (value_year <= 2100)))
);


--
-- Name: control_status_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.control_status_rows WITH (security_invoker='true') AS
 SELECT id,
    group_id,
    associate_id,
    relative_id,
    item_id,
    status,
        CASE
            WHEN ((status = 'ok'::public.control_status) AND ((valid_until < CURRENT_DATE) OR (value_year < (EXTRACT(year FROM CURRENT_DATE))::integer))) THEN 'desatualizado'::public.control_status
            ELSE status
        END AS effective_status,
    status_date,
    valid_until,
    value_year,
    note,
    updated_at,
    updated_by
   FROM public.control_statuses s;


--
-- Name: debt_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.debt_accounts (
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    agreement text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT debt_accounts_agreement_check CHECK ((char_length(agreement) <= 300))
);


--
-- Name: debts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.debts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    debt_date date NOT NULL,
    amount_cents bigint NOT NULL,
    description text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    category_id uuid NOT NULL,
    origin public.debt_origin DEFAULT 'manual'::public.debt_origin NOT NULL,
    origin_entry_id uuid,
    fee_record_id uuid,
    CONSTRAINT debts_amount_cents_check CHECK ((amount_cents > 0)),
    CONSTRAINT debts_description_check CHECK (((char_length(description) >= 2) AND (char_length(description) <= 200)))
);


--
-- Name: donation_receipt_waivers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.donation_receipt_waivers (
    entry_id uuid NOT NULL,
    group_id uuid NOT NULL,
    donor_name text NOT NULL,
    donor_cnpj text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT donation_receipt_waivers_donor_cnpj_check CHECK (public.cnpj_valid(donor_cnpj)),
    CONSTRAINT donation_receipt_waivers_donor_name_check CHECK (((char_length(donor_name) >= 3) AND (char_length(donor_name) <= 160)))
);


--
-- Name: donation_receipts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.donation_receipts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    year integer NOT NULL,
    number integer NOT NULL,
    entry_id uuid,
    signature_id uuid,
    donor_name text NOT NULL,
    donor_document text NOT NULL,
    amount_cents bigint NOT NULL,
    received_on date NOT NULL,
    payment_kind text NOT NULL,
    payment_other text,
    entry_reference text NOT NULL,
    issued_by uuid,
    issued_at timestamp with time zone DEFAULT now() NOT NULL,
    canceled_at timestamp with time zone,
    canceled_by uuid,
    cancel_reason text,
    kind text DEFAULT 'doacao'::text NOT NULL,
    description text,
    CONSTRAINT donation_receipts_amount_cents_check CHECK ((amount_cents > 0)),
    CONSTRAINT donation_receipts_cancel CHECK (((canceled_at IS NULL) = (cancel_reason IS NULL))),
    CONSTRAINT donation_receipts_cancel_reason_check CHECK ((char_length(cancel_reason) <= 300)),
    CONSTRAINT donation_receipts_description_check CHECK (((char_length(description) >= 3) AND (char_length(description) <= 300))),
    CONSTRAINT donation_receipts_donor_document_check CHECK ((public.cpf_valid(donor_document) OR public.cnpj_valid(donor_document))),
    CONSTRAINT donation_receipts_donor_name_check CHECK (((char_length(donor_name) >= 3) AND (char_length(donor_name) <= 160))),
    CONSTRAINT donation_receipts_entry_reference_check CHECK ((char_length(entry_reference) <= 260)),
    CONSTRAINT donation_receipts_kind_check CHECK ((kind = ANY (ARRAY['doacao'::text, 'pagamento'::text]))),
    CONSTRAINT donation_receipts_kind_shape CHECK (
CASE kind
    WHEN 'doacao'::text THEN ((signature_id IS NOT NULL) AND (description IS NULL))
    ELSE ((signature_id IS NULL) AND (description IS NOT NULL))
END),
    CONSTRAINT donation_receipts_number_check CHECK ((number > 0)),
    CONSTRAINT donation_receipts_payment_kind_check CHECK ((payment_kind = ANY (ARRAY['pix'::text, 'transferencia'::text, 'dinheiro'::text, 'outra'::text]))),
    CONSTRAINT donation_receipts_payment_other CHECK (((payment_kind = 'outra'::text) = (payment_other IS NOT NULL))),
    CONSTRAINT donation_receipts_payment_other_check CHECK ((char_length(payment_other) <= 60)),
    CONSTRAINT donation_receipts_year_check CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: TABLE donation_receipts; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.donation_receipts IS 'Recibos emitidos pelo grupo: doação (kind doacao, o grupo recebe) e pagamento (kind pagamento, alguém recebe do grupo).';


--
-- Name: COLUMN donation_receipts.entry_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.donation_receipts.entry_id IS 'Lançamento de origem; continua com o id depois de o lançamento ser excluído ou agrupado (sem chave estrangeira).';


--
-- Name: entry_splits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.entry_splits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    entry_id uuid NOT NULL,
    category_id uuid NOT NULL,
    amount_cents bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    description text NOT NULL,
    associate_id uuid,
    debt_id uuid,
    document_filed boolean,
    revenue_invoice_id uuid,
    CONSTRAINT entry_splits_amount_cents_check CHECK ((amount_cents <> 0)),
    CONSTRAINT entry_splits_description_check CHECK (((char_length(description) >= 2) AND (char_length(description) <= 200)))
);


--
-- Name: ledger_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ledger_entries (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    entry_date date NOT NULL,
    document text,
    total_cents bigint NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    payment_method_id uuid NOT NULL,
    document_filed boolean DEFAULT false NOT NULL,
    name text NOT NULL,
    account_id uuid NOT NULL,
    outside_statement boolean DEFAULT false NOT NULL,
    notes text,
    review_status text DEFAULT 'revisado'::text NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    review_note text,
    CONSTRAINT ledger_entries_document_check CHECK ((char_length(document) <= 60)),
    CONSTRAINT ledger_entries_name_length CHECK (((char_length(name) >= 2) AND (char_length(name) <= 200))),
    CONSTRAINT ledger_entries_notes_check CHECK ((char_length(notes) <= 2000)),
    CONSTRAINT ledger_entries_review_note_check CHECK (((review_note IS NULL) OR ((char_length(review_note) >= 1) AND (char_length(review_note) <= 500)))),
    CONSTRAINT ledger_entries_review_status_check CHECK ((review_status = ANY (ARRAY['para_revisar'::text, 'revisado'::text]))),
    CONSTRAINT ledger_entries_total_cents_check CHECK ((total_cents <> 0))
);


--
-- Name: donation_pending_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.donation_pending_rows WITH (security_invoker='true') AS
 WITH RECURSIVE donation_categories AS (
         SELECT categories.id
           FROM public.categories
          WHERE (categories.donation AND (categories.kind = 'receita'::public.category_kind))
        UNION
         SELECT c.id
           FROM (public.categories c
             JOIN donation_categories d_1 ON ((c.parent_id = d_1.id)))
        ), donations AS (
         SELECT s.entry_id,
            (sum(s.amount_cents))::bigint AS donation_cents
           FROM (public.entry_splits s
             JOIN donation_categories d_1 ON ((d_1.id = s.category_id)))
          GROUP BY s.entry_id
        )
 SELECT e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.name,
    d.donation_cents,
    (COALESCE(r.receipted_cents, (0)::numeric))::bigint AS receipted_cents
   FROM ((donations d
     JOIN public.ledger_entries e ON (((e.id = d.entry_id) AND (e.total_cents > 0))))
     LEFT JOIN LATERAL ( SELECT sum(donation_receipts.amount_cents) AS receipted_cents
           FROM public.donation_receipts
          WHERE ((donation_receipts.entry_id = e.id) AND (donation_receipts.kind = 'doacao'::text) AND (donation_receipts.canceled_at IS NULL))) r ON (true))
  WHERE ((d.donation_cents > 0) AND (COALESCE(r.receipted_cents, (0)::numeric) < (d.donation_cents)::numeric) AND (NOT (EXISTS ( SELECT 1
           FROM public.donation_receipt_waivers w
          WHERE (w.entry_id = e.id)))));


--
-- Name: donation_signatures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.donation_signatures (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    president_name text NOT NULL,
    president_cpf text NOT NULL,
    png bytea NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT donation_signatures_png_check CHECK (((octet_length(png) >= 100) AND (octet_length(png) <= 1048576))),
    CONSTRAINT donation_signatures_president_cpf_check CHECK (public.cpf_valid(president_cpf)),
    CONSTRAINT donation_signatures_president_name_check CHECK (((char_length(president_name) >= 3) AND (char_length(president_name) <= 120)))
);


--
-- Name: entry_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.entry_attachments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    entry_id uuid NOT NULL,
    storage_path text NOT NULL,
    file_name text NOT NULL,
    content_type text NOT NULL,
    size_bytes bigint NOT NULL,
    uploaded_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT entry_attachments_content_type_check CHECK ((content_type = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text, 'image/heic'::text, 'image/heif'::text]))),
    CONSTRAINT entry_attachments_file_name_check CHECK (((length(btrim(file_name)) >= 1) AND (length(btrim(file_name)) <= 200))),
    CONSTRAINT entry_attachments_size_bytes_check CHECK (((size_bytes >= 1) AND (size_bytes <= 10485760)))
);


--
-- Name: entry_sale_draws; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.entry_sale_draws (
    id bigint NOT NULL,
    group_id uuid NOT NULL,
    entry_id uuid,
    material_id uuid NOT NULL,
    lot_id uuid NOT NULL,
    quantity integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    debt_id uuid,
    CONSTRAINT entry_sale_draws_owner CHECK (((entry_id IS NULL) <> (debt_id IS NULL))),
    CONSTRAINT entry_sale_draws_quantity_check CHECK ((quantity > 0))
);


--
-- Name: entry_sale_draws_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.entry_sale_draws ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.entry_sale_draws_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: entry_sale_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.entry_sale_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    entry_id uuid,
    split_id uuid,
    material_id uuid NOT NULL,
    quantity integer NOT NULL,
    unit_price_cents bigint NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lot_id uuid NOT NULL,
    debt_id uuid,
    CONSTRAINT entry_sale_items_owner CHECK ((((entry_id IS NULL) <> (debt_id IS NULL)) AND ((entry_id IS NULL) OR (split_id IS NOT NULL)))),
    CONSTRAINT entry_sale_items_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT entry_sale_items_unit_price_cents_check CHECK ((unit_price_cents >= 0))
);


--
-- Name: payment_methods; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.payment_methods (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    default_account_id uuid,
    CONSTRAINT payment_methods_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 60)))
);


--
-- Name: reconciliation_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reconciliation_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    statement_line_id uuid NOT NULL,
    ledger_entry_id uuid NOT NULL,
    amount_cents bigint NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    link_set_id uuid DEFAULT gen_random_uuid() NOT NULL,
    CONSTRAINT reconciliation_links_amount_cents_check CHECK ((amount_cents <> 0))
);


--
-- Name: revenue_invoices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.revenue_invoices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    category_id uuid,
    reference_month date NOT NULL,
    number text NOT NULL,
    issued_on date NOT NULL,
    amount_cents bigint NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    invoice_group_id uuid,
    CONSTRAINT revenue_invoices_amount_cents_check CHECK ((amount_cents > 0)),
    CONSTRAINT revenue_invoices_number_check CHECK (((char_length(number) >= 1) AND (char_length(number) <= 60))),
    CONSTRAINT revenue_invoices_one_scope CHECK ((num_nonnulls(category_id, invoice_group_id) = 1)),
    CONSTRAINT revenue_invoices_reference_month_check CHECK ((EXTRACT(day FROM reference_month) = (1)::numeric))
);


--
-- Name: entry_split_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.entry_split_rows WITH (security_invoker='true') AS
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
          WHERE (i.id = s.revenue_invoice_id)), e.document) AS document,
    ((s.revenue_invoice_id IS NOT NULL) OR COALESCE(s.document_filed, e.document_filed)) AS document_filed,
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


--
-- Name: fee_adult_payers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_adult_payers (
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    year integer NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fee_adult_payers_year_check CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: fee_associate_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_associate_prices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    year integer NOT NULL,
    monthly_cents bigint NOT NULL,
    reason text NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fee_associate_prices_monthly_cents_check CHECK ((monthly_cents >= 0)),
    CONSTRAINT fee_associate_prices_reason_check CHECK (((char_length(reason) >= 2) AND (char_length(reason) <= 120))),
    CONSTRAINT fee_associate_prices_year_check CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: fee_exemptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_exemptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    year integer NOT NULL,
    reason text NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fee_exemptions_reason_check CHECK (((char_length(reason) >= 2) AND (char_length(reason) <= 120))),
    CONSTRAINT fee_exemptions_year_check CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: fee_record_splits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_record_splits (
    fee_record_id uuid NOT NULL,
    split_id uuid NOT NULL
);


--
-- Name: fee_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    year integer NOT NULL,
    month integer NOT NULL,
    status public.fee_status NOT NULL,
    note text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fee_records_month_check CHECK (((month >= 3) AND (month <= 12))),
    CONSTRAINT fee_records_note_check CHECK ((char_length(note) <= 200)),
    CONSTRAINT fee_records_year_check CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: fee_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_settings (
    group_id uuid NOT NULL,
    due_rule public.fee_due_rule DEFAULT 'dia_fixo'::public.fee_due_rule NOT NULL,
    due_day integer DEFAULT 10 NOT NULL,
    category_id uuid,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fee_settings_due_day_check CHECK (((due_day >= 1) AND (due_day <= 28)))
);


--
-- Name: fee_split_candidates; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.fee_split_candidates WITH (security_invoker='true') AS
 SELECT s.id AS split_id,
    e.group_id,
    s.associate_id,
    e.id AS entry_id,
    e.entry_date,
    e.name AS entry_name,
    s.amount_cents,
    s.description,
    COALESCE(( SELECT array_agg(((r.year * 100) + r.month) ORDER BY r.year, r.month) AS array_agg
           FROM (public.fee_record_splits rs
             JOIN public.fee_records r ON ((r.id = rs.fee_record_id)))
          WHERE (rs.split_id = s.id)), '{}'::integer[]) AS linked_periods
   FROM (public.entry_splits s
     JOIN public.ledger_entries e ON ((e.id = s.entry_id)))
  WHERE ((s.associate_id IS NOT NULL) AND (s.category_id = ANY (public.fee_category_ids(e.group_id))));


--
-- Name: fee_year_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_year_settings (
    group_id uuid NOT NULL,
    year integer NOT NULL,
    monthly_cents bigint NOT NULL,
    annual_discount_pct numeric(5,2) DEFAULT 0 NOT NULL,
    annual_deadline date,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    sibling_discount_pct numeric(5,2) DEFAULT 0 NOT NULL,
    sibling_discount_from integer DEFAULT 2 NOT NULL,
    CONSTRAINT fee_year_settings_annual_discount_pct_check CHECK (((annual_discount_pct >= (0)::numeric) AND (annual_discount_pct <= (100)::numeric))),
    CONSTRAINT fee_year_settings_monthly_cents_check CHECK ((monthly_cents > 0)),
    CONSTRAINT fee_year_settings_sibling_discount_from_check CHECK (((sibling_discount_from >= 2) AND (sibling_discount_from <= 10))),
    CONSTRAINT fee_year_settings_sibling_discount_pct_check CHECK (((sibling_discount_pct >= (0)::numeric) AND (sibling_discount_pct <= (100)::numeric))),
    CONSTRAINT fee_year_settings_year_check CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.groups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT groups_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 120)))
);


--
-- Name: import_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.import_profiles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    format text NOT NULL,
    header_signature text,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT import_profiles_format_check CHECK ((format = ANY (ARRAY['csv'::text, 'ofx'::text]))),
    CONSTRAINT import_profiles_header_signature_check CHECK ((char_length(header_signature) <= 2000)),
    CONSTRAINT import_profiles_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80))),
    CONSTRAINT import_profiles_settings_check CHECK ((jsonb_typeof(settings) = 'object'::text))
);


--
-- Name: inventory_counts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_counts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    year integer NOT NULL,
    material_id uuid NOT NULL,
    location_id uuid NOT NULL,
    quantity integer NOT NULL,
    notes text,
    recorded_by uuid,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_counts_notes_check CHECK ((char_length(notes) <= 500)),
    CONSTRAINT inventory_counts_quantity_check CHECK ((quantity >= 0)),
    CONSTRAINT inventory_counts_year_check CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: inventory_families; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_families (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    code text,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_families_code_check CHECK ((code ~ '^[0-9]{3}$'::text)),
    CONSTRAINT inventory_families_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80)))
);


--
-- Name: inventory_locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_locations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    parent_id uuid,
    name text NOT NULL,
    description text,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    CONSTRAINT inventory_locations_check CHECK (((parent_id IS NULL) OR (parent_id <> id))),
    CONSTRAINT inventory_locations_description_check CHECK ((char_length(description) <= 300)),
    CONSTRAINT inventory_locations_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 80)))
);


--
-- Name: inventory_location_paths; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.inventory_location_paths WITH (security_invoker='true') AS
 WITH RECURSIVE tree AS (
         SELECT inventory_locations.id,
            inventory_locations.group_id,
            inventory_locations.parent_id,
            inventory_locations.name,
            inventory_locations.active,
            inventory_locations.name AS path,
            0 AS depth,
            ARRAY[inventory_locations.id] AS ancestors,
            ARRAY[inventory_locations."position"] AS sort_key
           FROM public.inventory_locations
          WHERE (inventory_locations.parent_id IS NULL)
        UNION ALL
         SELECT l.id,
            l.group_id,
            l.parent_id,
            l.name,
            l.active,
            ((tree_1.path || ' › '::text) || l.name),
            (tree_1.depth + 1),
            (tree_1.ancestors || l.id),
            (tree_1.sort_key || l."position")
           FROM (public.inventory_locations l
             JOIN tree tree_1 ON ((l.parent_id = tree_1.id)))
        )
 SELECT id,
    group_id,
    parent_id,
    name,
    active,
    path,
    depth,
    ancestors,
    sort_key
   FROM tree;


--
-- Name: inventory_material_positions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_material_positions (
    group_id uuid NOT NULL,
    material_id uuid NOT NULL,
    location_id uuid NOT NULL,
    "position" integer NOT NULL,
    CONSTRAINT inventory_material_positions_position_check CHECK (("position" >= 0))
);


--
-- Name: inventory_materials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_materials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    family_id uuid,
    name text NOT NULL,
    tracking public.inventory_tracking NOT NULL,
    consumable boolean DEFAULT false NOT NULL,
    minimum_quantity integer,
    description text,
    active boolean DEFAULT true NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_materials_check CHECK (((NOT consumable) OR (tracking = 'lot'::public.inventory_tracking))),
    CONSTRAINT inventory_materials_description_check CHECK ((char_length(description) <= 500)),
    CONSTRAINT inventory_materials_minimum_quantity_check CHECK ((minimum_quantity >= 0)),
    CONSTRAINT inventory_materials_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 120)))
);


--
-- Name: inventory_material_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.inventory_material_rows WITH (security_invoker='true') AS
 SELECT m.id,
    m.group_id,
    m.name,
    m.tracking,
    m.consumable,
    m.minimum_quantity,
    m.description,
    m.active,
    m.family_id,
    f.name AS family_name,
    f.code AS family_code,
        CASE
            WHEN (m.tracking = 'lot'::public.inventory_tracking) THEN COALESCE(l.quantity, 0)
            ELSE COALESCE(u.quantity, 0)
        END AS quantity,
    COALESCE(l.lots, 0) AS lots,
    (COALESCE(l.value_cents, (0)::bigint) + COALESCE(u.value_cents, (0)::bigint)) AS estimated_value_cents,
    l.next_expiry,
    ((m.minimum_quantity IS NOT NULL) AND ((COALESCE(l.quantity, 0) + COALESCE(u.quantity, 0)) < m.minimum_quantity)) AS below_minimum,
    m.updated_at,
    public.inventory_search_normalize(concat_ws(' '::text, m.name, m.description, f.name, f.code, l.search_text, u.search_text)) AS search_text,
    COALESCE(l.for_sale, false) AS for_sale,
    l.sale_price_cents
   FROM (((public.inventory_materials m
     LEFT JOIN public.inventory_families f ON ((f.id = m.family_id)))
     LEFT JOIN LATERAL ( SELECT (sum(inventory_lots.quantity))::integer AS quantity,
            (count(*) FILTER (WHERE (inventory_lots.quantity > 0)))::integer AS lots,
            (sum((inventory_lots.quantity * COALESCE(inventory_lots.unit_value_cents, (0)::bigint))))::bigint AS value_cents,
            min(inventory_lots.expires_on) FILTER (WHERE (inventory_lots.quantity > 0)) AS next_expiry,
            string_agg(concat_ws(' '::text, inventory_lots.notes, inventory_lots.supplier), ' '::text) FILTER (WHERE (inventory_lots.quantity > 0)) AS search_text,
            bool_or(inventory_lots.for_sale) FILTER (WHERE (inventory_lots.quantity > 0)) AS for_sale,
            min(inventory_lots.sale_price_cents) FILTER (WHERE (inventory_lots.for_sale AND (inventory_lots.quantity > 0))) AS sale_price_cents
           FROM public.inventory_lots
          WHERE (inventory_lots.material_id = m.id)) l ON (true))
     LEFT JOIN LATERAL ( SELECT (count(*))::integer AS quantity,
            (sum(COALESCE(inventory_units.unit_value_cents, (0)::bigint)))::bigint AS value_cents,
            string_agg(concat_ws(' '::text, inventory_units.tag, inventory_units.legacy_code, inventory_units.description, inventory_units.notes), ' '::text) AS search_text
           FROM public.inventory_units
          WHERE ((inventory_units.material_id = m.id) AND (inventory_units.written_off_at IS NULL))) u ON (true));


--
-- Name: inventory_movements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_movements (
    id bigint NOT NULL,
    group_id uuid NOT NULL,
    kind public.inventory_movement_kind NOT NULL,
    material_id uuid NOT NULL,
    lot_id uuid,
    unit_id uuid,
    quantity integer,
    from_location_id uuid,
    to_location_id uuid,
    from_condition public.inventory_condition,
    to_condition public.inventory_condition,
    write_off_reason public.inventory_write_off_reason,
    notes text,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    review_status public.inventory_review_status NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    review_notes text,
    channel text DEFAULT 'web'::text NOT NULL,
    CONSTRAINT inventory_movements_channel_check CHECK ((channel = ANY (ARRAY['web'::text, 'rapido'::text, 'importacao'::text, 'financeiro'::text]))),
    CONSTRAINT inventory_movements_check CHECK (((lot_id IS NULL) OR (unit_id IS NULL))),
    CONSTRAINT inventory_movements_notes_check CHECK ((char_length(notes) <= 500)),
    CONSTRAINT inventory_movements_quantity_check CHECK ((quantity >= 0)),
    CONSTRAINT inventory_movements_review_notes_check CHECK ((char_length(review_notes) <= 500))
);


--
-- Name: inventory_movements_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.inventory_movements ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.inventory_movements_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: inventory_stock_by_location; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.inventory_stock_by_location WITH (security_invoker='true') AS
 WITH stock AS (
         SELECT inventory_lots.group_id,
            inventory_lots.material_id,
            inventory_lots.location_id,
            inventory_lots.quantity,
            (inventory_lots.quantity * COALESCE(inventory_lots.unit_value_cents, (0)::bigint)) AS value_cents,
            inventory_lots.expires_on,
            inventory_lots.condition,
            inventory_lots.unit_value_cents,
            inventory_lots.for_sale,
            inventory_lots.sale_price_cents
           FROM public.inventory_lots
          WHERE (inventory_lots.quantity > 0)
        UNION ALL
         SELECT inventory_units.group_id,
            inventory_units.material_id,
            inventory_units.location_id,
            1,
            COALESCE(inventory_units.unit_value_cents, (0)::bigint) AS "coalesce",
            NULL::date AS date,
            inventory_units.condition,
            inventory_units.unit_value_cents,
            false,
            NULL::bigint AS int8
           FROM public.inventory_units
          WHERE (inventory_units.written_off_at IS NULL)
        ), by_condition AS (
         SELECT c_1.group_id,
            c_1.material_id,
            c_1.location_id,
            jsonb_object_agg(c_1.condition, c_1.quantity) AS conditions
           FROM ( SELECT stock.group_id,
                    stock.material_id,
                    stock.location_id,
                    stock.condition,
                    (sum(stock.quantity))::integer AS quantity
                   FROM stock
                  WHERE (stock.condition IS NOT NULL)
                  GROUP BY stock.group_id, stock.material_id, stock.location_id, stock.condition) c_1
          GROUP BY c_1.group_id, c_1.material_id, c_1.location_id
        )
 SELECT s.group_id,
    s.material_id,
    s.location_id,
    (sum(s.quantity))::integer AS quantity,
    (sum(s.value_cents))::bigint AS value_cents,
    min(s.expires_on) AS next_expiry,
    (array_agg(s.condition ORDER BY (public.inventory_condition_rank(s.condition)) DESC NULLS LAST))[1] AS worst_condition,
    COALESCE(c.conditions, '{}'::jsonb) AS conditions,
    min(s.unit_value_cents) AS min_unit_cents,
    max(s.unit_value_cents) AS max_unit_cents,
    (sum(s.quantity) FILTER (WHERE s.for_sale))::integer AS sale_quantity,
    min(s.sale_price_cents) FILTER (WHERE s.for_sale) AS min_sale_cents,
    max(s.sale_price_cents) FILTER (WHERE s.for_sale) AS max_sale_cents
   FROM (stock s
     LEFT JOIN by_condition c USING (group_id, material_id, location_id))
  GROUP BY s.group_id, s.material_id, s.location_id, c.conditions;


--
-- Name: ledger_entry_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.ledger_entry_rows AS
SELECT
    NULL::uuid AS entry_id,
    NULL::uuid AS group_id,
    NULL::date AS entry_date,
    NULL::timestamp with time zone AS created_at,
    NULL::text AS name,
    NULL::uuid AS account_id,
    NULL::text AS account_name,
    NULL::public.ledger_code AS account_ledger_code,
    NULL::uuid AS payment_method_id,
    NULL::text AS payment_method_name,
    NULL::text AS document,
    NULL::boolean AS document_filed,
    NULL::bigint AS total_cents,
    NULL::integer AS split_count,
    NULL::uuid[] AS category_ids,
    NULL::uuid[] AS associate_ids,
    NULL::boolean AS has_split_without_associate,
    NULL::text[] AS external_ids,
    NULL::boolean AS reconciled,
    NULL::boolean AS outside_statement,
    NULL::text COLLATE public.pt_br AS search_text,
    NULL::text AS review_status;


--
-- Name: memberships; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.memberships (
    group_id uuid NOT NULL,
    user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    inventory_role public.module_role DEFAULT 'viewer'::public.module_role NOT NULL,
    associates_role public.module_role DEFAULT 'viewer'::public.module_role NOT NULL,
    associate_id uuid,
    finance_role public.module_role DEFAULT 'viewer'::public.module_role NOT NULL,
    tasks_role public.module_role DEFAULT 'none'::public.module_role NOT NULL
);


--
-- Name: planning_indicators; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.planning_indicators (
    code text NOT NULL,
    area text NOT NULL,
    text text NOT NULL,
    merged_into text,
    CONSTRAINT planning_indicators_code CHECK ((code ~ '^[0-9]{3}$'::text))
);


--
-- Name: statement_lines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.statement_lines (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    account_id uuid NOT NULL,
    import_id uuid NOT NULL,
    line_date date NOT NULL,
    description text NOT NULL,
    kind text,
    counterparty text,
    external_id text,
    amount_cents bigint NOT NULL,
    balance_cents bigint,
    fingerprint text NOT NULL,
    status public.statement_line_status DEFAULT 'aberta'::public.statement_line_status NOT NULL,
    ignored_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    trn_type text,
    check_number text,
    reference text,
    payee text,
    CONSTRAINT statement_lines_amount_cents_check CHECK ((amount_cents <> 0)),
    CONSTRAINT statement_lines_check CHECK (((status <> 'ignorada'::public.statement_line_status) OR (ignored_reason IS NOT NULL))),
    CONSTRAINT statement_lines_check_number_check CHECK ((char_length(check_number) <= 60)),
    CONSTRAINT statement_lines_counterparty_check CHECK ((char_length(counterparty) <= 200)),
    CONSTRAINT statement_lines_description_check CHECK (((char_length(description) >= 1) AND (char_length(description) <= 500))),
    CONSTRAINT statement_lines_external_id_check CHECK ((char_length(external_id) <= 200)),
    CONSTRAINT statement_lines_ignored_reason_check CHECK ((char_length(ignored_reason) <= 200)),
    CONSTRAINT statement_lines_kind_check CHECK ((char_length(kind) <= 200)),
    CONSTRAINT statement_lines_payee_check CHECK ((char_length(payee) <= 200)),
    CONSTRAINT statement_lines_reference_check CHECK ((char_length(reference) <= 60)),
    CONSTRAINT statement_lines_trn_type_check CHECK ((char_length(trn_type) <= 20))
);


--
-- Name: reconciliation_link_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.reconciliation_link_rows WITH (security_invoker='true') AS
 SELECT rl.id AS link_id,
    rl.link_set_id,
    l.group_id,
    l.account_id,
    rl.statement_line_id,
    l.line_date,
    l.description AS line_description,
    l.kind AS line_kind,
    l.counterparty AS line_counterparty,
    l.amount_cents AS line_amount_cents,
    l.external_id AS line_external_id,
    l.trn_type AS line_trn_type,
    rl.ledger_entry_id,
    e.entry_date,
    e.name AS entry_name,
    e.total_cents AS entry_total_cents,
    rl.amount_cents,
    rl.created_at
   FROM ((public.reconciliation_links rl
     JOIN public.statement_lines l ON ((l.id = rl.statement_line_id)))
     JOIN public.ledger_entries e ON ((e.id = rl.ledger_entry_id)));


--
-- Name: reconciliation_rejections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reconciliation_rejections (
    statement_line_id uuid NOT NULL,
    ledger_entry_id uuid NOT NULL,
    rejected_by uuid,
    rejected_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: registration_renewal_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.registration_renewal_reviews (
    id uuid NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    entry_id uuid,
    validity_item_id uuid NOT NULL,
    year_item_id uuid NOT NULL,
    previous_validity jsonb NOT NULL,
    previous_year jsonb,
    next_validity jsonb NOT NULL,
    next_year jsonb NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    decision text,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    CONSTRAINT registration_renewal_reviews_decision_check CHECK ((decision = ANY (ARRAY['accept'::text, 'correct'::text, 'undo'::text])))
);


--
-- Name: registration_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.registration_settings (
    group_id uuid NOT NULL,
    amount_cents integer,
    expense_category_id uuid,
    income_category_id uuid,
    CONSTRAINT registration_settings_amount_cents_check CHECK ((amount_cents > 0))
);


--
-- Name: relative_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.relative_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    relative_id uuid NOT NULL,
    kinship public.relative_kinship NOT NULL,
    kinship_note text,
    legal boolean DEFAULT false NOT NULL,
    financial boolean DEFAULT false NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT relative_links_check CHECK (((kinship <> 'outro'::public.relative_kinship) OR (kinship_note IS NOT NULL))),
    CONSTRAINT relative_links_kinship_note_check CHECK (((char_length(kinship_note) >= 1) AND (char_length(kinship_note) <= 40)))
);


--
-- Name: relatives; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.relatives (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    associate_id uuid,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT relatives_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 120))),
    CONSTRAINT relatives_notes_check CHECK ((char_length(notes) <= 200))
);


--
-- Name: relative_link_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.relative_link_rows WITH (security_invoker='true') AS
 SELECT l.id,
    l.group_id,
    l.associate_id,
    l.relative_id,
    r.name AS relative_name,
    r.associate_id AS relative_associate_id,
    l.kinship,
    l.kinship_note,
    l.legal,
    l.financial,
    l."position",
    ( SELECT (count(*))::integer AS count
           FROM public.relative_links o
          WHERE ((o.relative_id = l.relative_id) AND (o.id <> l.id))) AS sibling_count
   FROM (public.relative_links l
     JOIN public.relatives r ON ((r.id = l.relative_id)));


--
-- Name: revenue_invoice_eligible_categories; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.revenue_invoice_eligible_categories WITH (security_invoker='true') AS
 WITH RECURSIVE donation_categories AS (
         SELECT categories.id
           FROM public.categories
          WHERE categories.donation
        UNION
         SELECT c_1.id
           FROM (public.categories c_1
             JOIN donation_categories d ON ((c_1.parent_id = d.id)))
        )
 SELECT id,
    group_id,
    code,
    name,
    active
   FROM public.categories c
  WHERE ((kind = 'receita'::public.category_kind) AND (NOT transfer) AND public.can_read_finance(group_id) AND (NOT (EXISTS ( SELECT 1
           FROM donation_categories d
          WHERE (d.id = c.id)))));


--
-- Name: revenue_invoice_group_categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.revenue_invoice_group_categories (
    category_id uuid NOT NULL,
    invoice_group_id uuid NOT NULL
);


--
-- Name: revenue_invoice_group_totals; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.revenue_invoice_group_totals WITH (security_invoker='true') AS
 WITH cash AS (
         SELECT e.group_id,
            m.invoice_group_id,
                CASE
                    WHEN (m.invoice_group_id IS NULL) THEN s.category_id
                    ELSE NULL::uuid
                END AS category_id,
            (date_trunc('month'::text, (e.entry_date)::timestamp without time zone))::date AS reference_month,
            (sum(s.amount_cents))::bigint AS cash_cents,
            (COALESCE(sum(s.amount_cents) FILTER (WHERE ((s.revenue_invoice_id IS NULL) AND (NOT COALESCE(s.document_filed, e.document_filed)))), (0)::numeric))::bigint AS open_cents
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
            (0)::bigint AS issued_cents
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


--
-- Name: revenue_invoice_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.revenue_invoice_groups (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    CONSTRAINT revenue_invoice_groups_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 100)))
);


--
-- Name: revenue_invoice_totals; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.revenue_invoice_totals WITH (security_invoker='true') AS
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
            (COALESCE(sum(s.amount_cents) FILTER (WHERE ((s.revenue_invoice_id IS NULL) AND (NOT COALESCE(s.document_filed, e.document_filed)))), (0)::numeric))::bigint AS open_cents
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
    COALESCE(issued.issued_cents, (0)::bigint) AS issued_cents,
    COALESCE(cash.open_cents, (0)::bigint) AS pending_cents
   FROM (cash
     FULL JOIN issued USING (group_id, category_id, reference_month));


--
-- Name: statement_imports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.statement_imports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    account_id uuid NOT NULL,
    profile_id uuid,
    profile_settings jsonb,
    file_name text NOT NULL,
    imported_by uuid,
    imported_at timestamp with time zone DEFAULT now() NOT NULL,
    period_from date NOT NULL,
    period_to date NOT NULL,
    line_count integer DEFAULT 0 NOT NULL,
    duplicate_count integer DEFAULT 0 NOT NULL,
    opening_balance_cents bigint,
    closing_balance_cents bigint,
    CONSTRAINT statement_imports_check CHECK ((period_from <= period_to)),
    CONSTRAINT statement_imports_file_name_check CHECK (((char_length(file_name) >= 1) AND (char_length(file_name) <= 255)))
);


--
-- Name: task_alert_prefs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_alert_prefs (
    group_id uuid NOT NULL,
    user_id uuid NOT NULL,
    scope text DEFAULT 'minhas'::text NOT NULL,
    window_days smallint DEFAULT 15 NOT NULL,
    CONSTRAINT task_alert_prefs_scope CHECK ((scope = ANY (ARRAY['minhas'::text, 'area'::text, 'todas'::text]))),
    CONSTRAINT task_alert_prefs_window CHECK (((window_days >= 1) AND (window_days <= 90)))
);


--
-- Name: task_area_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_area_members (
    area_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL
);


--
-- Name: task_areas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_areas (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    short text NOT NULL,
    color text,
    section_id uuid,
    "position" integer DEFAULT 0 NOT NULL,
    control_directorates public.directorate[] DEFAULT '{}'::public.directorate[] NOT NULL,
    home_alert_modules text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT task_areas_color CHECK ((color = ANY (ARRAY['azul'::text, 'lilas'::text, 'laranja'::text, 'amarelo'::text, 'verde'::text, 'grena'::text, 'vermelho'::text, 'cinza'::text]))),
    CONSTRAINT task_areas_home_alert_modules_check CHECK (((array_position(home_alert_modules, NULL::text) IS NULL) AND (home_alert_modules <@ ARRAY['associados'::text, 'acoes'::text, 'financeiro'::text, 'inventario'::text, 'educativos'::text]))),
    CONSTRAINT task_areas_name CHECK (((char_length(name) >= 2) AND (char_length(name) <= 60))),
    CONSTRAINT task_areas_short CHECK (((char_length(short) >= 1) AND (char_length(short) <= 16)))
);


--
-- Name: task_attendance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_attendance (
    event_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    answer text,
    code text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT task_attendance_answer CHECK ((answer = ANY (ARRAY['sim'::text, 'nao'::text, 'parcial'::text]))),
    CONSTRAINT task_attendance_code CHECK (((char_length(code) >= 1) AND (char_length(code) <= 8))),
    CONSTRAINT task_attendance_something CHECK (((answer IS NOT NULL) OR (code IS NOT NULL)))
);


--
-- Name: task_checks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_checks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    task_id uuid NOT NULL,
    group_id uuid NOT NULL,
    period date,
    section_id uuid,
    value text,
    done_on date,
    note text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    associate_id uuid,
    stage_id uuid,
    review_status text DEFAULT 'revisado'::text NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    planned boolean DEFAULT false NOT NULL,
    CONSTRAINT task_checks_note CHECK ((char_length(note) <= 500)),
    CONSTRAINT task_checks_one_unit CHECK (((section_id IS NULL) OR (associate_id IS NULL))),
    CONSTRAINT task_checks_period CHECK (((period IS NULL) OR (EXTRACT(day FROM period) = (1)::numeric))),
    CONSTRAINT task_checks_review_status_check CHECK ((review_status = ANY (ARRAY['para_revisar'::text, 'revisado'::text]))),
    CONSTRAINT task_checks_something CHECK (((value IS NOT NULL) OR (done_on IS NOT NULL) OR (note IS NOT NULL))),
    CONSTRAINT task_checks_stage CHECK (((stage_id IS NULL) OR (period IS NULL))),
    CONSTRAINT task_checks_value CHECK ((value = ANY (ARRAY['ok'::text, 'nao'::text, 'na'::text])))
);


--
-- Name: task_display_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_display_settings (
    group_id uuid NOT NULL,
    group_row_color text DEFAULT 'azul'::text NOT NULL,
    CONSTRAINT task_display_settings_group_row_color_check CHECK ((group_row_color = ANY (ARRAY['azul'::text, 'lilas'::text, 'laranja'::text, 'amarelo'::text, 'verde'::text, 'grena'::text, 'vermelho'::text, 'cinza'::text])))
);


--
-- Name: task_event_alternatives; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_event_alternatives (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    group_id uuid NOT NULL,
    starts_on date NOT NULL,
    ends_on date,
    CONSTRAINT task_event_alternatives_range CHECK (((ends_on IS NULL) OR (ends_on > starts_on)))
);


--
-- Name: task_event_parts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_event_parts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    group_id uuid NOT NULL,
    mode text NOT NULL,
    starts_on date NOT NULL,
    ends_on date,
    location text DEFAULT ''::text NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    CONSTRAINT task_event_parts_mode_check CHECK ((mode = ANY (ARRAY['ead'::text, 'presencial'::text]))),
    CONSTRAINT task_event_parts_range CHECK (((ends_on IS NULL) OR (ends_on > starts_on)))
);


--
-- Name: task_event_sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_event_sections (
    event_id uuid NOT NULL,
    section_id uuid NOT NULL,
    group_id uuid NOT NULL
);


--
-- Name: task_organizers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_organizers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    short text,
    external boolean DEFAULT false NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    commemorative boolean DEFAULT false NOT NULL,
    CONSTRAINT task_organizers_name CHECK (((char_length(name) >= 2) AND (char_length(name) <= 60))),
    CONSTRAINT task_organizers_short CHECK (((char_length(short) >= 1) AND (char_length(short) <= 12)))
);


--
-- Name: task_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    year smallint NOT NULL,
    title text NOT NULL,
    starts_on date NOT NULL,
    status text DEFAULT 'rascunho'::text NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT task_plans_notes CHECK ((char_length(notes) <= 2000)),
    CONSTRAINT task_plans_status CHECK ((status = ANY (ARRAY['rascunho'::text, 'em_execucao'::text, 'encerrado'::text]))),
    CONSTRAINT task_plans_title CHECK (((char_length(title) >= 2) AND (char_length(title) <= 80))),
    CONSTRAINT task_plans_year_range CHECK (((year >= 2000) AND (year <= 2100)))
);


--
-- Name: task_event_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.task_event_rows WITH (security_invoker='true') AS
 SELECT e.id,
    e.group_id,
    e.plan_id,
    p.year AS plan_year,
    e.organizer_id,
    o.name AS organizer_name,
    o.short AS organizer_short,
    o.external,
    o."position" AS organizer_position,
    e.title,
    e.short,
    e.starts_on,
    e.ends_on,
    e.time_text,
    e.location,
    e.theme,
    e.highlight,
    e.registration_until,
    e.link,
    e.attendance,
    e.notes,
    e.created_by,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_event_sections s
          WHERE (s.event_id = e.id)), '{}'::uuid[]) AS section_ids,
    e.pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS parts,
    e.review_status,
    e.outcome
   FROM ((public.task_events e
     JOIN public.task_plans p ON ((p.id = e.plan_id)))
     JOIN public.task_organizers o ON ((o.id = e.organizer_id)));


--
-- Name: task_origins; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_origins (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    task_id uuid NOT NULL,
    group_id uuid NOT NULL,
    kind text NOT NULL,
    indicator_code text,
    label text,
    "position" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT task_origins_kind CHECK ((kind = ANY (ARRAY['indicador'::text, 'calendario'::text, 'documento'::text]))),
    CONSTRAINT task_origins_shape CHECK ((((kind = 'indicador'::text) AND (indicator_code IS NOT NULL) AND (label IS NULL)) OR ((kind = 'calendario'::text) AND (indicator_code IS NULL) AND (label IS NULL)) OR ((kind = 'documento'::text) AND (indicator_code IS NULL) AND ((char_length(label) >= 1) AND (char_length(label) <= 40)))))
);


--
-- Name: task_people; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_people (
    task_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    "position" smallint DEFAULT 0 NOT NULL
);


--
-- Name: task_plan_months; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_plan_months (
    plan_id uuid NOT NULL,
    month date NOT NULL,
    group_id uuid NOT NULL,
    service_section_id uuid,
    notes text,
    CONSTRAINT task_plan_months_first CHECK ((EXTRACT(day FROM month) = (1)::numeric)),
    CONSTRAINT task_plan_months_notes CHECK ((char_length(notes) <= 1000))
);


--
-- Name: task_responsible_aliases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_responsible_aliases (
    group_id uuid NOT NULL,
    source_key text NOT NULL,
    source text NOT NULL,
    refs jsonb DEFAULT '[]'::jsonb NOT NULL,
    pending boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT task_responsible_aliases_refs CHECK ((jsonb_typeof(refs) = 'array'::text)),
    CONSTRAINT task_responsible_aliases_some CHECK ((pending OR (jsonb_array_length(refs) > 0))),
    CONSTRAINT task_responsible_aliases_source CHECK (((char_length(source) >= 1) AND (char_length(source) <= 300)))
);


--
-- Name: task_responsibles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_responsibles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    task_id uuid NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid,
    area_id uuid,
    "position" smallint DEFAULT 0 NOT NULL,
    service boolean DEFAULT false NOT NULL,
    CONSTRAINT task_responsibles_one CHECK (((num_nonnulls(associate_id, area_id) + (service)::integer) = 1))
);


--
-- Name: task_sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_sections (
    task_id uuid NOT NULL,
    section_id uuid NOT NULL,
    group_id uuid NOT NULL
);


--
-- Name: task_stages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_stages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    task_id uuid NOT NULL,
    group_id uuid NOT NULL,
    "position" smallint DEFAULT 0 NOT NULL,
    label text NOT NULL,
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    CONSTRAINT task_stages_label CHECK (((char_length(label) >= 1) AND (char_length(label) <= 40))),
    CONSTRAINT task_stages_months CHECK (((EXTRACT(day FROM starts_on) = (1)::numeric) AND (EXTRACT(day FROM ends_on) = (1)::numeric))),
    CONSTRAINT task_stages_order CHECK ((ends_on >= starts_on))
);


--
-- Name: task_rows; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.task_rows WITH (security_invoker='true') AS
 SELECT t.id,
    t.group_id,
    t.plan_id,
    p.year AS plan_year,
    t.kind,
    t.cadence,
    t.title,
    t.short,
    t.event_id,
    e.title AS event_title,
    e.short AS event_short,
    e.starts_on AS event_starts_on,
    e.ends_on AS event_ends_on,
    e.registration_until AS event_registration_until,
    e.organizer_id AS event_organizer_id,
    t.starts_on,
    t.due_on,
    t.date_text,
    t.months,
    t.remind_days,
    t.notes,
    t."position",
    t.created_by,
    t.created_at,
    t.updated_at,
    r.responsibles,
    t.unit,
    t.group_line,
    t.due_kind,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on) ORDER BY s."position") AS jsonb_agg
           FROM public.task_stages s
          WHERE (s.task_id = t.id)), '[]'::jsonb) AS stages,
    public.task_people_json(t.id) AS people,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) ORDER BY o."position") AS jsonb_agg
           FROM public.task_origins o
          WHERE (o.task_id = t.id)), '[]'::jsonb) AS origins,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_sections s
          WHERE (s.task_id = t.id)), '{}'::uuid[]) AS section_ids,
    public.task_is_mine(t.id) AS mine,
    public.inventory_search_normalize(concat_ws(' '::text, t.title, t.short, e.title, e.short, e.theme, t.notes, ( SELECT string_agg(concat_ws(' '::text, (x.value ->> 'label'::text), (x.value ->> 'name'::text)), ' '::text) AS string_agg
           FROM jsonb_array_elements(r.responsibles) x(value)))) AS search_text,
    t.pending_fields,
    COALESCE(e.pending_fields, '{}'::text[]) AS event_pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS event_alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS event_parts,
    t.review_status,
    e.theme AS event_theme
   FROM (((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     CROSS JOIN LATERAL ( SELECT public.task_responsibles_json(t.id) AS responsibles) r);


--
-- Name: task_space_bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_space_bookings (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    space_id uuid NOT NULL,
    booked_on date NOT NULL,
    starts_at time without time zone,
    ends_at time without time zone,
    event_id uuid,
    section_id uuid,
    area_id uuid,
    status text DEFAULT 'pedido'::text NOT NULL,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT task_bookings_notes CHECK ((char_length(notes) <= 300)),
    CONSTRAINT task_bookings_status CHECK ((status = ANY (ARRAY['pedido'::text, 'confirmado'::text]))),
    CONSTRAINT task_bookings_times CHECK ((((starts_at IS NULL) = (ends_at IS NULL)) AND ((ends_at IS NULL) OR (ends_at > starts_at))))
);


--
-- Name: task_spaces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_spaces (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    name text NOT NULL,
    needs_request boolean DEFAULT false NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    CONSTRAINT task_spaces_name CHECK (((char_length(name) >= 2) AND (char_length(name) <= 60)))
);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_google_sub_key; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.users
    ADD CONSTRAINT users_google_sub_key UNIQUE (google_sub);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: accounts accounts_group_id_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_group_id_name_key UNIQUE (group_id, name);


--
-- Name: accounts accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_pkey PRIMARY KEY (id);


--
-- Name: associate_functions associate_functions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_functions
    ADD CONSTRAINT associate_functions_pkey PRIMARY KEY (id);


--
-- Name: associate_life_events associate_life_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_events
    ADD CONSTRAINT associate_life_events_pkey PRIMARY KEY (id);


--
-- Name: associate_life_exclusions associate_life_exclusions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_exclusions
    ADD CONSTRAINT associate_life_exclusions_pkey PRIMARY KEY (id);


--
-- Name: associate_life_periods associate_life_periods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_periods
    ADD CONSTRAINT associate_life_periods_pkey PRIMARY KEY (id);


--
-- Name: associate_movements associate_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_movements
    ADD CONSTRAINT associate_movements_pkey PRIMARY KEY (id);


--
-- Name: associate_moves associate_moves_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_moves
    ADD CONSTRAINT associate_moves_pkey PRIMARY KEY (id);


--
-- Name: associate_stars associate_stars_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_stars
    ADD CONSTRAINT associate_stars_pkey PRIMARY KEY (associate_id, star);


--
-- Name: associates associates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associates
    ADD CONSTRAINT associates_pkey PRIMARY KEY (id);


--
-- Name: audit_events audit_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_pkey PRIMARY KEY (id);


--
-- Name: categories categories_group_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_group_code_key UNIQUE (group_id, code) DEFERRABLE;


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);


--
-- Name: client_submissions client_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_submissions
    ADD CONSTRAINT client_submissions_pkey PRIMARY KEY (group_id, client_key);


--
-- Name: control_item_audiences control_item_audiences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_item_audiences
    ADD CONSTRAINT control_item_audiences_pkey PRIMARY KEY (item_id, audience);


--
-- Name: control_items control_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_items
    ADD CONSTRAINT control_items_pkey PRIMARY KEY (id);


--
-- Name: control_statuses control_statuses_associate_id_item_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_associate_id_item_id_key UNIQUE (associate_id, item_id);


--
-- Name: control_statuses control_statuses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_pkey PRIMARY KEY (id);


--
-- Name: control_statuses control_statuses_relative_id_item_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_relative_id_item_id_key UNIQUE (relative_id, item_id);


--
-- Name: debt_accounts debt_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debt_accounts
    ADD CONSTRAINT debt_accounts_pkey PRIMARY KEY (associate_id);


--
-- Name: debts debts_fee_record_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_fee_record_id_key UNIQUE (fee_record_id);


--
-- Name: debts debts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_pkey PRIMARY KEY (id);


--
-- Name: donation_receipt_waivers donation_receipt_waivers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipt_waivers
    ADD CONSTRAINT donation_receipt_waivers_pkey PRIMARY KEY (entry_id);


--
-- Name: donation_receipts donation_receipts_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipts
    ADD CONSTRAINT donation_receipts_number_key UNIQUE (group_id, kind, year, number);


--
-- Name: donation_receipts donation_receipts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipts
    ADD CONSTRAINT donation_receipts_pkey PRIMARY KEY (id);


--
-- Name: donation_signatures donation_signatures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_signatures
    ADD CONSTRAINT donation_signatures_pkey PRIMARY KEY (id);


--
-- Name: entry_attachments entry_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_attachments
    ADD CONSTRAINT entry_attachments_pkey PRIMARY KEY (id);


--
-- Name: entry_attachments entry_attachments_storage_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_attachments
    ADD CONSTRAINT entry_attachments_storage_path_key UNIQUE (storage_path);


--
-- Name: entry_sale_draws entry_sale_draws_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_draws
    ADD CONSTRAINT entry_sale_draws_pkey PRIMARY KEY (id);


--
-- Name: entry_sale_items entry_sale_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_items
    ADD CONSTRAINT entry_sale_items_pkey PRIMARY KEY (id);


--
-- Name: entry_splits entry_splits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_splits
    ADD CONSTRAINT entry_splits_pkey PRIMARY KEY (id);


--
-- Name: fee_adult_payers fee_adult_payers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_adult_payers
    ADD CONSTRAINT fee_adult_payers_pkey PRIMARY KEY (associate_id, year);


--
-- Name: fee_associate_prices fee_associate_prices_associate_id_year_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_associate_prices
    ADD CONSTRAINT fee_associate_prices_associate_id_year_key UNIQUE (associate_id, year);


--
-- Name: fee_associate_prices fee_associate_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_associate_prices
    ADD CONSTRAINT fee_associate_prices_pkey PRIMARY KEY (id);


--
-- Name: fee_exemptions fee_exemptions_associate_id_year_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_exemptions
    ADD CONSTRAINT fee_exemptions_associate_id_year_key UNIQUE (associate_id, year);


--
-- Name: fee_exemptions fee_exemptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_exemptions
    ADD CONSTRAINT fee_exemptions_pkey PRIMARY KEY (id);


--
-- Name: fee_record_splits fee_record_splits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_record_splits
    ADD CONSTRAINT fee_record_splits_pkey PRIMARY KEY (fee_record_id, split_id);


--
-- Name: fee_records fee_records_associate_id_year_month_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_records
    ADD CONSTRAINT fee_records_associate_id_year_month_key UNIQUE (associate_id, year, month);


--
-- Name: fee_records fee_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_records
    ADD CONSTRAINT fee_records_pkey PRIMARY KEY (id);


--
-- Name: fee_settings fee_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_settings
    ADD CONSTRAINT fee_settings_pkey PRIMARY KEY (group_id);


--
-- Name: fee_year_settings fee_year_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_year_settings
    ADD CONSTRAINT fee_year_settings_pkey PRIMARY KEY (group_id, year);


--
-- Name: groups groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.groups
    ADD CONSTRAINT groups_pkey PRIMARY KEY (id);


--
-- Name: import_profiles import_profiles_group_id_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_profiles
    ADD CONSTRAINT import_profiles_group_id_name_key UNIQUE (group_id, name);


--
-- Name: import_profiles import_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_profiles
    ADD CONSTRAINT import_profiles_pkey PRIMARY KEY (id);


--
-- Name: inventory_counts inventory_counts_group_id_year_material_id_location_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_counts
    ADD CONSTRAINT inventory_counts_group_id_year_material_id_location_id_key UNIQUE (group_id, year, material_id, location_id);


--
-- Name: inventory_counts inventory_counts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_counts
    ADD CONSTRAINT inventory_counts_pkey PRIMARY KEY (id);


--
-- Name: inventory_families inventory_families_group_id_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_families
    ADD CONSTRAINT inventory_families_group_id_code_key UNIQUE (group_id, code);


--
-- Name: inventory_families inventory_families_group_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_families
    ADD CONSTRAINT inventory_families_group_id_id_key UNIQUE (group_id, id);


--
-- Name: inventory_families inventory_families_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_families
    ADD CONSTRAINT inventory_families_pkey PRIMARY KEY (id);


--
-- Name: inventory_locations inventory_locations_group_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_locations
    ADD CONSTRAINT inventory_locations_group_id_id_key UNIQUE (group_id, id);


--
-- Name: inventory_locations inventory_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_locations
    ADD CONSTRAINT inventory_locations_pkey PRIMARY KEY (id);


--
-- Name: inventory_lots inventory_lots_group_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_lots
    ADD CONSTRAINT inventory_lots_group_id_id_key UNIQUE (group_id, id);


--
-- Name: inventory_lots inventory_lots_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_lots
    ADD CONSTRAINT inventory_lots_pkey PRIMARY KEY (id);


--
-- Name: inventory_material_positions inventory_material_positions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_material_positions
    ADD CONSTRAINT inventory_material_positions_pkey PRIMARY KEY (location_id, material_id);


--
-- Name: inventory_materials inventory_materials_group_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_materials
    ADD CONSTRAINT inventory_materials_group_id_id_key UNIQUE (group_id, id);


--
-- Name: inventory_materials inventory_materials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_materials
    ADD CONSTRAINT inventory_materials_pkey PRIMARY KEY (id);


--
-- Name: inventory_movements inventory_movements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_movements
    ADD CONSTRAINT inventory_movements_pkey PRIMARY KEY (id);


--
-- Name: inventory_units inventory_units_group_id_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_units
    ADD CONSTRAINT inventory_units_group_id_id_key UNIQUE (group_id, id);


--
-- Name: inventory_units inventory_units_group_id_tag_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_units
    ADD CONSTRAINT inventory_units_group_id_tag_key UNIQUE (group_id, tag);


--
-- Name: inventory_units inventory_units_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_units
    ADD CONSTRAINT inventory_units_pkey PRIMARY KEY (id);


--
-- Name: ledger_entries ledger_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ledger_entries
    ADD CONSTRAINT ledger_entries_pkey PRIMARY KEY (id);


--
-- Name: memberships memberships_one_group_per_user; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_one_group_per_user UNIQUE (user_id);


--
-- Name: memberships memberships_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_pkey PRIMARY KEY (group_id, user_id);


--
-- Name: patrols patrols_id_section_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patrols
    ADD CONSTRAINT patrols_id_section_id_key UNIQUE (id, section_id);


--
-- Name: patrols patrols_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patrols
    ADD CONSTRAINT patrols_pkey PRIMARY KEY (id);


--
-- Name: payment_methods payment_methods_group_id_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_group_id_name_key UNIQUE (group_id, name);


--
-- Name: payment_methods payment_methods_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_pkey PRIMARY KEY (id);


--
-- Name: planning_indicators planning_indicators_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.planning_indicators
    ADD CONSTRAINT planning_indicators_pkey PRIMARY KEY (code);


--
-- Name: reconciliation_links reconciliation_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_links
    ADD CONSTRAINT reconciliation_links_pkey PRIMARY KEY (id);


--
-- Name: reconciliation_links reconciliation_links_statement_line_id_ledger_entry_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_links
    ADD CONSTRAINT reconciliation_links_statement_line_id_ledger_entry_id_key UNIQUE (statement_line_id, ledger_entry_id);


--
-- Name: reconciliation_rejections reconciliation_rejections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_rejections
    ADD CONSTRAINT reconciliation_rejections_pkey PRIMARY KEY (statement_line_id, ledger_entry_id);


--
-- Name: registration_renewal_reviews registration_renewal_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_renewal_reviews
    ADD CONSTRAINT registration_renewal_reviews_pkey PRIMARY KEY (id);


--
-- Name: registration_settings registration_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_settings
    ADD CONSTRAINT registration_settings_pkey PRIMARY KEY (group_id);


--
-- Name: relative_links relative_links_associate_id_relative_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relative_links
    ADD CONSTRAINT relative_links_associate_id_relative_id_key UNIQUE (associate_id, relative_id);


--
-- Name: relative_links relative_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relative_links
    ADD CONSTRAINT relative_links_pkey PRIMARY KEY (id);


--
-- Name: relatives relatives_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relatives
    ADD CONSTRAINT relatives_pkey PRIMARY KEY (id);


--
-- Name: revenue_invoice_group_categories revenue_invoice_group_categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoice_group_categories
    ADD CONSTRAINT revenue_invoice_group_categories_pkey PRIMARY KEY (category_id);


--
-- Name: revenue_invoice_groups revenue_invoice_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoice_groups
    ADD CONSTRAINT revenue_invoice_groups_pkey PRIMARY KEY (id);


--
-- Name: revenue_invoices revenue_invoices_group_id_category_id_reference_month_numbe_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoices
    ADD CONSTRAINT revenue_invoices_group_id_category_id_reference_month_numbe_key UNIQUE (group_id, category_id, reference_month, number);


--
-- Name: revenue_invoices revenue_invoices_group_number; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoices
    ADD CONSTRAINT revenue_invoices_group_number UNIQUE (group_id, invoice_group_id, reference_month, number);


--
-- Name: revenue_invoices revenue_invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoices
    ADD CONSTRAINT revenue_invoices_pkey PRIMARY KEY (id);


--
-- Name: sections sections_id_group_id_branch_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_id_group_id_branch_key UNIQUE (id, group_id, branch);


--
-- Name: sections sections_id_group_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_id_group_id_key UNIQUE (id, group_id);


--
-- Name: sections sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_pkey PRIMARY KEY (id);


--
-- Name: statement_imports statement_imports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_imports
    ADD CONSTRAINT statement_imports_pkey PRIMARY KEY (id);


--
-- Name: statement_lines statement_lines_account_id_fingerprint_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_lines
    ADD CONSTRAINT statement_lines_account_id_fingerprint_key UNIQUE (account_id, fingerprint);


--
-- Name: statement_lines statement_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_lines
    ADD CONSTRAINT statement_lines_pkey PRIMARY KEY (id);


--
-- Name: task_alert_prefs task_alert_prefs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_alert_prefs
    ADD CONSTRAINT task_alert_prefs_pkey PRIMARY KEY (group_id, user_id);


--
-- Name: task_area_members task_area_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_area_members
    ADD CONSTRAINT task_area_members_pkey PRIMARY KEY (area_id, associate_id);


--
-- Name: task_areas task_areas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_areas
    ADD CONSTRAINT task_areas_pkey PRIMARY KEY (id);


--
-- Name: task_attendance task_attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_attendance
    ADD CONSTRAINT task_attendance_pkey PRIMARY KEY (event_id, associate_id);


--
-- Name: task_checks task_checks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_pkey PRIMARY KEY (id);


--
-- Name: task_checks task_checks_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_unique UNIQUE NULLS NOT DISTINCT (task_id, period, stage_id, section_id, associate_id);


--
-- Name: task_display_settings task_display_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_display_settings
    ADD CONSTRAINT task_display_settings_pkey PRIMARY KEY (group_id);


--
-- Name: task_event_alternatives task_event_alternatives_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_alternatives
    ADD CONSTRAINT task_event_alternatives_pkey PRIMARY KEY (id);


--
-- Name: task_event_parts task_event_parts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_parts
    ADD CONSTRAINT task_event_parts_pkey PRIMARY KEY (id);


--
-- Name: task_event_sections task_event_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_sections
    ADD CONSTRAINT task_event_sections_pkey PRIMARY KEY (event_id, section_id);


--
-- Name: task_events task_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_events
    ADD CONSTRAINT task_events_pkey PRIMARY KEY (id);


--
-- Name: task_organizers task_organizers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_organizers
    ADD CONSTRAINT task_organizers_pkey PRIMARY KEY (id);


--
-- Name: task_origins task_origins_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_origins
    ADD CONSTRAINT task_origins_pkey PRIMARY KEY (id);


--
-- Name: task_people task_people_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_people
    ADD CONSTRAINT task_people_pkey PRIMARY KEY (task_id, associate_id);


--
-- Name: task_plan_months task_plan_months_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_plan_months
    ADD CONSTRAINT task_plan_months_pkey PRIMARY KEY (plan_id, month);


--
-- Name: task_plans task_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_plans
    ADD CONSTRAINT task_plans_pkey PRIMARY KEY (id);


--
-- Name: task_plans task_plans_year; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_plans
    ADD CONSTRAINT task_plans_year UNIQUE (group_id, year);


--
-- Name: task_responsible_aliases task_responsible_aliases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_responsible_aliases
    ADD CONSTRAINT task_responsible_aliases_pkey PRIMARY KEY (group_id, source_key);


--
-- Name: task_responsibles task_responsibles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_responsibles
    ADD CONSTRAINT task_responsibles_pkey PRIMARY KEY (id);


--
-- Name: task_sections task_sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_sections
    ADD CONSTRAINT task_sections_pkey PRIMARY KEY (task_id, section_id);


--
-- Name: task_space_bookings task_space_bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_space_bookings
    ADD CONSTRAINT task_space_bookings_pkey PRIMARY KEY (id);


--
-- Name: task_spaces task_spaces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_spaces
    ADD CONSTRAINT task_spaces_pkey PRIMARY KEY (id);


--
-- Name: task_stages task_stages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_stages
    ADD CONSTRAINT task_stages_pkey PRIMARY KEY (id);


--
-- Name: tasks tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);


--
-- Name: sessions_expires_idx; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX sessions_expires_idx ON auth.sessions USING btree (expires_at);


--
-- Name: sessions_user_idx; Type: INDEX; Schema: auth; Owner: -
--

CREATE INDEX sessions_user_idx ON auth.sessions USING btree (user_id);


--
-- Name: accounts_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX accounts_group_idx ON public.accounts USING btree (group_id);


--
-- Name: associate_functions_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_functions_associate_idx ON public.associate_functions USING btree (associate_id);


--
-- Name: associate_functions_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_functions_group_idx ON public.associate_functions USING btree (group_id);


--
-- Name: associate_functions_section_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_functions_section_idx ON public.associate_functions USING btree (section_id);


--
-- Name: associate_life_events_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_life_events_associate_idx ON public.associate_life_events USING btree (associate_id, event_date);


--
-- Name: associate_life_events_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_life_events_group_idx ON public.associate_life_events USING btree (group_id);


--
-- Name: associate_life_exclusions_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_life_exclusions_associate_idx ON public.associate_life_exclusions USING btree (associate_id, started_on);


--
-- Name: associate_life_exclusions_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_life_exclusions_group_idx ON public.associate_life_exclusions USING btree (group_id);


--
-- Name: associate_life_periods_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_life_periods_associate_idx ON public.associate_life_periods USING btree (associate_id, started_on);


--
-- Name: associate_life_periods_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_life_periods_group_idx ON public.associate_life_periods USING btree (group_id);


--
-- Name: associate_life_periods_one_open; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX associate_life_periods_one_open ON public.associate_life_periods USING btree (associate_id) WHERE (ended_on IS NULL);


--
-- Name: associate_movements_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_movements_associate_idx ON public.associate_movements USING btree (associate_id, movement_date);


--
-- Name: associate_movements_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_movements_group_idx ON public.associate_movements USING btree (group_id);


--
-- Name: associate_moves_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_moves_associate_idx ON public.associate_moves USING btree (associate_id, move_date);


--
-- Name: associate_moves_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_moves_group_idx ON public.associate_moves USING btree (group_id);


--
-- Name: associate_stars_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associate_stars_group_idx ON public.associate_stars USING btree (group_id);


--
-- Name: associates_deletion_due_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associates_deletion_due_idx ON public.associates USING btree (deletion_due_on) WHERE (deletion_due_on IS NOT NULL);


--
-- Name: associates_group_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associates_group_name_idx ON public.associates USING btree (group_id, name);


--
-- Name: associates_review_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associates_review_idx ON public.associates USING btree (group_id) WHERE (review_status = 'para_revisar'::text);


--
-- Name: associates_section_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX associates_section_idx ON public.associates USING btree (section_id);


--
-- Name: audit_events_entity_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_events_entity_idx ON public.audit_events USING btree (entity_type, entity_id);


--
-- Name: audit_events_group_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_events_group_created_idx ON public.audit_events USING btree (group_id, created_at DESC);


--
-- Name: audit_events_module_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_events_module_idx ON public.audit_events USING btree (group_id, public.audit_module(action), id DESC);


--
-- Name: categories_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX categories_group_idx ON public.categories USING btree (group_id);


--
-- Name: categories_one_transfer_per_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX categories_one_transfer_per_parent ON public.categories USING btree (parent_id) WHERE transfer;


--
-- Name: categories_parent_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX categories_parent_idx ON public.categories USING btree (parent_id);


--
-- Name: control_item_audiences_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX control_item_audiences_group_idx ON public.control_item_audiences USING btree (group_id);


--
-- Name: control_items_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX control_items_group_idx ON public.control_items USING btree (group_id, directorate, "position");


--
-- Name: control_items_group_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX control_items_group_name_idx ON public.control_items USING btree (group_id, lower(name));


--
-- Name: control_statuses_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX control_statuses_group_idx ON public.control_statuses USING btree (group_id);


--
-- Name: control_statuses_item_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX control_statuses_item_idx ON public.control_statuses USING btree (item_id);


--
-- Name: debts_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX debts_associate_idx ON public.debts USING btree (associate_id);


--
-- Name: debts_group_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX debts_group_date_idx ON public.debts USING btree (group_id, debt_date);


--
-- Name: debts_origin_entry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX debts_origin_entry ON public.debts USING btree (origin_entry_id);


--
-- Name: donation_receipts_entry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX donation_receipts_entry_idx ON public.donation_receipts USING btree (entry_id);


--
-- Name: donation_signatures_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX donation_signatures_group_idx ON public.donation_signatures USING btree (group_id, created_at DESC);


--
-- Name: entry_attachments_entry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_attachments_entry_idx ON public.entry_attachments USING btree (entry_id);


--
-- Name: entry_attachments_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_attachments_group_idx ON public.entry_attachments USING btree (group_id);


--
-- Name: entry_sale_draws_debt; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_sale_draws_debt ON public.entry_sale_draws USING btree (debt_id);


--
-- Name: entry_sale_draws_entry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_sale_draws_entry ON public.entry_sale_draws USING btree (entry_id);


--
-- Name: entry_sale_items_debt; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_sale_items_debt ON public.entry_sale_items USING btree (debt_id);


--
-- Name: entry_sale_items_entry; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_sale_items_entry ON public.entry_sale_items USING btree (entry_id);


--
-- Name: entry_sale_items_lot; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_sale_items_lot ON public.entry_sale_items USING btree (lot_id);


--
-- Name: entry_sale_items_material; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_sale_items_material ON public.entry_sale_items USING btree (material_id);


--
-- Name: entry_sale_items_split; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_sale_items_split ON public.entry_sale_items USING btree (split_id);


--
-- Name: entry_splits_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_splits_associate_idx ON public.entry_splits USING btree (associate_id);


--
-- Name: entry_splits_category_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_splits_category_idx ON public.entry_splits USING btree (category_id);


--
-- Name: entry_splits_debt; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_splits_debt ON public.entry_splits USING btree (debt_id);


--
-- Name: entry_splits_entry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_splits_entry_idx ON public.entry_splits USING btree (entry_id);


--
-- Name: entry_splits_revenue_invoice_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX entry_splits_revenue_invoice_idx ON public.entry_splits USING btree (revenue_invoice_id) WHERE (revenue_invoice_id IS NOT NULL);


--
-- Name: fee_adult_payers_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX fee_adult_payers_group_idx ON public.fee_adult_payers USING btree (group_id, year);


--
-- Name: fee_associate_prices_group_year_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX fee_associate_prices_group_year_idx ON public.fee_associate_prices USING btree (group_id, year);


--
-- Name: fee_exemptions_group_year_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX fee_exemptions_group_year_idx ON public.fee_exemptions USING btree (group_id, year);


--
-- Name: fee_record_splits_split_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX fee_record_splits_split_idx ON public.fee_record_splits USING btree (split_id);


--
-- Name: fee_records_group_year_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX fee_records_group_year_idx ON public.fee_records USING btree (group_id, year);


--
-- Name: import_profiles_signature_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX import_profiles_signature_idx ON public.import_profiles USING btree (group_id, header_signature);


--
-- Name: inventory_counts_year_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_counts_year_idx ON public.inventory_counts USING btree (group_id, year);


--
-- Name: inventory_families_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX inventory_families_name_idx ON public.inventory_families USING btree (group_id, lower(name));


--
-- Name: inventory_locations_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX inventory_locations_name_idx ON public.inventory_locations USING btree (group_id, COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));


--
-- Name: inventory_locations_parent_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_locations_parent_idx ON public.inventory_locations USING btree (group_id, parent_id);


--
-- Name: inventory_lots_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_lots_expires_idx ON public.inventory_lots USING btree (group_id, expires_on) WHERE ((expires_on IS NOT NULL) AND (quantity > 0));


--
-- Name: inventory_lots_location_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_lots_location_idx ON public.inventory_lots USING btree (group_id, location_id);


--
-- Name: inventory_lots_material_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_lots_material_idx ON public.inventory_lots USING btree (group_id, material_id);


--
-- Name: inventory_material_positions_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_material_positions_group_idx ON public.inventory_material_positions USING btree (group_id);


--
-- Name: inventory_materials_family_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_materials_family_idx ON public.inventory_materials USING btree (group_id, family_id);


--
-- Name: inventory_materials_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX inventory_materials_name_idx ON public.inventory_materials USING btree (group_id, lower(name));


--
-- Name: inventory_movements_group_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_movements_group_date_idx ON public.inventory_movements USING btree (group_id, created_at DESC);


--
-- Name: inventory_movements_material_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_movements_material_idx ON public.inventory_movements USING btree (group_id, material_id, created_at DESC);


--
-- Name: inventory_movements_review_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_movements_review_idx ON public.inventory_movements USING btree (group_id, review_status) WHERE (review_status = 'para_revisar'::public.inventory_review_status);


--
-- Name: inventory_units_location_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_units_location_idx ON public.inventory_units USING btree (group_id, location_id);


--
-- Name: inventory_units_material_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX inventory_units_material_idx ON public.inventory_units USING btree (group_id, material_id);


--
-- Name: ledger_entries_account_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ledger_entries_account_date_idx ON public.ledger_entries USING btree (account_id, entry_date);


--
-- Name: ledger_entries_group_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ledger_entries_group_date_idx ON public.ledger_entries USING btree (group_id, entry_date DESC);


--
-- Name: ledger_entries_group_filed_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ledger_entries_group_filed_idx ON public.ledger_entries USING btree (group_id) WHERE (NOT document_filed);


--
-- Name: ledger_entries_review_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ledger_entries_review_idx ON public.ledger_entries USING btree (group_id) WHERE (review_status = 'para_revisar'::text);


--
-- Name: memberships_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX memberships_associate_idx ON public.memberships USING btree (group_id, associate_id) WHERE (associate_id IS NOT NULL);


--
-- Name: memberships_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX memberships_user_idx ON public.memberships USING btree (user_id);


--
-- Name: patrols_section_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX patrols_section_name_key ON public.patrols USING btree (section_id, lower(name));


--
-- Name: payment_methods_default_account_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payment_methods_default_account_idx ON public.payment_methods USING btree (default_account_id);


--
-- Name: payment_methods_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX payment_methods_group_idx ON public.payment_methods USING btree (group_id);


--
-- Name: reconciliation_links_entry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reconciliation_links_entry_idx ON public.reconciliation_links USING btree (ledger_entry_id);


--
-- Name: reconciliation_links_line_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reconciliation_links_line_idx ON public.reconciliation_links USING btree (statement_line_id);


--
-- Name: reconciliation_links_set_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reconciliation_links_set_idx ON public.reconciliation_links USING btree (link_set_id);


--
-- Name: reconciliation_rejections_entry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reconciliation_rejections_entry_idx ON public.reconciliation_rejections USING btree (ledger_entry_id);


--
-- Name: registration_renewal_one_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX registration_renewal_one_pending ON public.registration_renewal_reviews USING btree (associate_id) WHERE (decision IS NULL);


--
-- Name: relative_links_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX relative_links_group_idx ON public.relative_links USING btree (group_id);


--
-- Name: relative_links_one_financial; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX relative_links_one_financial ON public.relative_links USING btree (associate_id) WHERE financial;


--
-- Name: relative_links_relative_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX relative_links_relative_idx ON public.relative_links USING btree (relative_id);


--
-- Name: relatives_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX relatives_associate_idx ON public.relatives USING btree (associate_id);


--
-- Name: relatives_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX relatives_group_idx ON public.relatives USING btree (group_id);


--
-- Name: revenue_invoice_group_categories_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX revenue_invoice_group_categories_group_idx ON public.revenue_invoice_group_categories USING btree (invoice_group_id);


--
-- Name: revenue_invoice_groups_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX revenue_invoice_groups_name_idx ON public.revenue_invoice_groups USING btree (group_id, lower(name));


--
-- Name: sections_group_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sections_group_name_key ON public.sections USING btree (group_id, lower(name));


--
-- Name: statement_imports_account_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX statement_imports_account_idx ON public.statement_imports USING btree (account_id, imported_at DESC);


--
-- Name: statement_lines_account_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX statement_lines_account_date_idx ON public.statement_lines USING btree (account_id, line_date);


--
-- Name: statement_lines_external_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX statement_lines_external_idx ON public.statement_lines USING btree (account_id, external_id, line_date, amount_cents) WHERE (external_id IS NOT NULL);


--
-- Name: statement_lines_import_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX statement_lines_import_idx ON public.statement_lines USING btree (import_id);


--
-- Name: statement_lines_open_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX statement_lines_open_idx ON public.statement_lines USING btree (account_id, line_date) WHERE (status = 'aberta'::public.statement_line_status);


--
-- Name: task_area_members_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_area_members_associate_idx ON public.task_area_members USING btree (associate_id);


--
-- Name: task_areas_section_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX task_areas_section_idx ON public.task_areas USING btree (section_id) WHERE (section_id IS NOT NULL);


--
-- Name: task_areas_short_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX task_areas_short_idx ON public.task_areas USING btree (group_id, lower(short));


--
-- Name: task_attendance_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_attendance_associate_idx ON public.task_attendance USING btree (associate_id);


--
-- Name: task_bookings_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_bookings_group_idx ON public.task_space_bookings USING btree (group_id, booked_on);


--
-- Name: task_bookings_space_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_bookings_space_idx ON public.task_space_bookings USING btree (space_id, booked_on);


--
-- Name: task_checks_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_checks_group_idx ON public.task_checks USING btree (group_id);


--
-- Name: task_checks_planned_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_checks_planned_idx ON public.task_checks USING btree (group_id, done_on) WHERE planned;


--
-- Name: task_checks_review_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_checks_review_idx ON public.task_checks USING btree (group_id) WHERE (review_status = 'para_revisar'::text);


--
-- Name: task_checks_stage_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_checks_stage_idx ON public.task_checks USING btree (stage_id);


--
-- Name: task_event_alternatives_event_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_event_alternatives_event_idx ON public.task_event_alternatives USING btree (event_id, starts_on);


--
-- Name: task_event_parts_event_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_event_parts_event_idx ON public.task_event_parts USING btree (event_id, starts_on);


--
-- Name: task_events_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_events_group_idx ON public.task_events USING btree (group_id);


--
-- Name: task_events_import_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX task_events_import_code_idx ON public.task_events USING btree (plan_id, lower(import_code)) WHERE (import_code IS NOT NULL);


--
-- Name: task_events_plan_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_events_plan_idx ON public.task_events USING btree (plan_id, starts_on);


--
-- Name: task_events_review_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_events_review_idx ON public.task_events USING btree (group_id) WHERE (review_status = 'para_revisar'::text);


--
-- Name: task_organizers_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX task_organizers_name_idx ON public.task_organizers USING btree (group_id, lower(name));


--
-- Name: task_origins_task_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_origins_task_idx ON public.task_origins USING btree (task_id);


--
-- Name: task_people_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_people_associate_idx ON public.task_people USING btree (associate_id);


--
-- Name: task_responsibles_area_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_responsibles_area_idx ON public.task_responsibles USING btree (area_id);


--
-- Name: task_responsibles_associate_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_responsibles_associate_idx ON public.task_responsibles USING btree (associate_id);


--
-- Name: task_responsibles_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX task_responsibles_unique ON public.task_responsibles USING btree (task_id, associate_id, area_id, service) NULLS NOT DISTINCT;


--
-- Name: task_spaces_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX task_spaces_name_idx ON public.task_spaces USING btree (group_id, lower(name));


--
-- Name: task_stages_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_stages_group_idx ON public.task_stages USING btree (group_id);


--
-- Name: task_stages_task_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX task_stages_task_idx ON public.task_stages USING btree (task_id, "position");


--
-- Name: tasks_event_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tasks_event_idx ON public.tasks USING btree (event_id);


--
-- Name: tasks_group_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tasks_group_idx ON public.tasks USING btree (group_id);


--
-- Name: tasks_import_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tasks_import_code_idx ON public.tasks USING btree (plan_id, lower(import_code)) WHERE (import_code IS NOT NULL);


--
-- Name: tasks_plan_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tasks_plan_idx ON public.tasks USING btree (plan_id, kind, "position");


--
-- Name: tasks_review_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tasks_review_idx ON public.tasks USING btree (group_id) WHERE (review_status = 'para_revisar'::text);


--
-- Name: ledger_entry_rows _RETURN; Type: RULE; Schema: public; Owner: -
--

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
    e.document,
    COALESCE(bool_and(((s.revenue_invoice_id IS NOT NULL) OR COALESCE(s.document_filed, e.document_filed))) FILTER (WHERE (s.id IS NOT NULL)), e.document_filed) AS document_filed,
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


--
-- Name: associate_functions associate_functions_contributor_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associate_functions_contributor_touch AFTER INSERT OR DELETE OR UPDATE ON public.associate_functions FOR EACH ROW EXECUTE FUNCTION public.associates_contributor_touch();


--
-- Name: associate_functions associate_functions_life_follow; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associate_functions_life_follow AFTER INSERT OR UPDATE ON public.associate_functions FOR EACH ROW EXECUTE FUNCTION public.life_follow_function();


--
-- Name: associate_movements associate_movements_contributor_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associate_movements_contributor_touch AFTER INSERT OR DELETE OR UPDATE ON public.associate_movements FOR EACH ROW EXECUTE FUNCTION public.associates_contributor_touch();


--
-- Name: associate_movements associate_movements_life_follow; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associate_movements_life_follow AFTER INSERT ON public.associate_movements FOR EACH ROW EXECUTE FUNCTION public.life_follow_movement();


--
-- Name: associate_movements associate_movements_sync_active; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associate_movements_sync_active AFTER INSERT OR DELETE ON public.associate_movements FOR EACH ROW EXECUTE FUNCTION public.associates_sync_active();


--
-- Name: associate_moves associate_moves_contributor_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associate_moves_contributor_touch AFTER INSERT OR DELETE OR UPDATE ON public.associate_moves FOR EACH ROW EXECUTE FUNCTION public.associates_contributor_touch();


--
-- Name: associate_moves associate_moves_life_follow; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associate_moves_life_follow AFTER INSERT ON public.associate_moves FOR EACH ROW EXECUTE FUNCTION public.life_follow_move();


--
-- Name: associates associates_clear_transition; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associates_clear_transition BEFORE UPDATE ON public.associates FOR EACH ROW EXECUTE FUNCTION public.associates_clear_transition();


--
-- Name: associates associates_contributor_review; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associates_contributor_review BEFORE INSERT OR UPDATE ON public.associates FOR EACH ROW EXECUTE FUNCTION public.associates_contributor_review();


--
-- Name: associates associates_follow_audience; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER associates_follow_audience AFTER UPDATE OF branch ON public.associates FOR EACH ROW EXECUTE FUNCTION public.associates_follow_audience();


--
-- Name: categories categories_transfer_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER categories_transfer_guard BEFORE INSERT OR UPDATE OF transfer, parent_id ON public.categories FOR EACH ROW EXECUTE FUNCTION public.categories_transfer_guard();


--
-- Name: control_item_audiences control_item_initial_no_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER control_item_initial_no_guard BEFORE INSERT OR UPDATE OF initial_status, item_id ON public.control_item_audiences FOR EACH ROW EXECUTE FUNCTION public.control_item_initial_no_guard();


--
-- Name: control_items control_items_allow_no_standard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER control_items_allow_no_standard BEFORE INSERT OR UPDATE ON public.control_items FOR EACH ROW EXECUTE FUNCTION public.control_items_allow_no_standard();


--
-- Name: control_statuses control_statuses_contributor_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER control_statuses_contributor_touch AFTER INSERT OR DELETE OR UPDATE ON public.control_statuses FOR EACH ROW EXECUTE FUNCTION public.associates_contributor_touch();


--
-- Name: debts debts_sale_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER debts_sale_guard BEFORE DELETE ON public.debts FOR EACH ROW EXECUTE FUNCTION public.debt_sale_delete_guard();


--
-- Name: entry_splits entry_split_preserve_document_on_move; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER entry_split_preserve_document_on_move BEFORE UPDATE OF entry_id ON public.entry_splits FOR EACH ROW EXECUTE FUNCTION public.entry_split_preserve_document_on_move();


--
-- Name: entry_splits entry_splits_debt_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER entry_splits_debt_guard AFTER INSERT OR DELETE OR UPDATE OF debt_id, amount_cents, category_id, associate_id ON public.entry_splits FOR EACH ROW EXECUTE FUNCTION public.entry_split_debt_guard();


--
-- Name: entry_splits entry_splits_sale_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER entry_splits_sale_guard BEFORE UPDATE OF entry_id, category_id ON public.entry_splits FOR EACH ROW EXECUTE FUNCTION public.entry_sale_split_guard();


--
-- Name: groups groups_seed_control_items; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER groups_seed_control_items AFTER INSERT ON public.groups FOR EACH ROW EXECUTE FUNCTION public.groups_seed_control_items();


--
-- Name: ledger_entries ledger_entries_contributor_review; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ledger_entries_contributor_review BEFORE INSERT OR DELETE OR UPDATE ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.ledger_entries_contributor_review();


--
-- Name: ledger_entries ledger_entries_receipt_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ledger_entries_receipt_guard BEFORE DELETE ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.ledger_entry_receipt_guard();


--
-- Name: ledger_entries ledger_entries_sale_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ledger_entries_sale_guard BEFORE DELETE ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.entry_sale_delete_guard();


--
-- Name: ledger_entries ledger_entry_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ledger_entry_audit AFTER INSERT ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.audit_ledger_entry_created();


--
-- Name: ledger_entries ledger_entry_reconciliation_on_delete; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ledger_entry_reconciliation_on_delete BEFORE DELETE ON public.ledger_entries FOR EACH ROW EXECUTE FUNCTION public.ledger_entry_reconciliation_guard();


--
-- Name: ledger_entries ledger_entry_reconciliation_on_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER ledger_entry_reconciliation_on_update AFTER UPDATE OF total_cents, account_id ON public.ledger_entries FOR EACH ROW WHEN (((old.total_cents IS DISTINCT FROM new.total_cents) OR (old.account_id IS DISTINCT FROM new.account_id))) EXECUTE FUNCTION public.ledger_entry_reconciliation_guard();


--
-- Name: associates pioneer_init_controls; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER pioneer_init_controls AFTER INSERT OR UPDATE OF branch ON public.associates FOR EACH ROW EXECUTE FUNCTION public.pioneer_init_controls_trigger();


--
-- Name: relative_links relative_links_contributor_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER relative_links_contributor_touch AFTER INSERT OR DELETE OR UPDATE ON public.relative_links FOR EACH ROW EXECUTE FUNCTION public.associates_contributor_touch();


--
-- Name: relative_links relative_links_financial_after; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER relative_links_financial_after AFTER DELETE OR UPDATE OF financial ON public.relative_links FOR EACH ROW EXECUTE FUNCTION public.relative_links_financial();


--
-- Name: relative_links relative_links_financial_before; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER relative_links_financial_before BEFORE INSERT OR UPDATE OF financial ON public.relative_links FOR EACH ROW EXECUTE FUNCTION public.relative_links_financial();


--
-- Name: relatives relatives_contributor_touch; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER relatives_contributor_touch AFTER INSERT OR DELETE OR UPDATE ON public.relatives FOR EACH ROW EXECUTE FUNCTION public.associates_contributor_touch();


--
-- Name: revenue_invoices revenue_invoice_file_splits; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER revenue_invoice_file_splits AFTER INSERT ON public.revenue_invoices FOR EACH ROW EXECUTE FUNCTION public.revenue_invoice_file_splits_trigger();


--
-- Name: sections sections_task_area; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER sections_task_area AFTER INSERT ON public.sections FOR EACH ROW EXECUTE FUNCTION public.tasks_section_area();


--
-- Name: task_areas task_area_seed_control_directorates; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER task_area_seed_control_directorates BEFORE INSERT ON public.task_areas FOR EACH ROW EXECUTE FUNCTION public.task_area_seed_control_directorates();


--
-- Name: task_areas task_area_seed_home_alert_modules; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER task_area_seed_home_alert_modules BEFORE INSERT ON public.task_areas FOR EACH ROW EXECUTE FUNCTION public.task_area_seed_home_alert_modules();


--
-- Name: task_events task_events_contributor_review; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER task_events_contributor_review BEFORE INSERT OR UPDATE ON public.task_events FOR EACH ROW EXECUTE FUNCTION public.tasks_contributor_review();


--
-- Name: task_space_bookings task_space_bookings_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER task_space_bookings_guard BEFORE INSERT OR UPDATE ON public.task_space_bookings FOR EACH ROW EXECUTE FUNCTION public.task_booking_guard();


--
-- Name: tasks tasks_contributor_review; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tasks_contributor_review BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.tasks_contributor_review();


--
-- Name: tasks tasks_shape_guard; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER tasks_shape_guard BEFORE INSERT OR UPDATE OF kind, cadence, due_on, due_kind ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.tasks_shape_guard();


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: auth; Owner: -
--

ALTER TABLE ONLY auth.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: accounts accounts_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_functions associate_functions_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_functions
    ADD CONSTRAINT associate_functions_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: associate_functions associate_functions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_functions
    ADD CONSTRAINT associate_functions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associate_functions associate_functions_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_functions
    ADD CONSTRAINT associate_functions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_functions associate_functions_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_functions
    ADD CONSTRAINT associate_functions_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(id) ON DELETE RESTRICT;


--
-- Name: associate_life_events associate_life_events_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_events
    ADD CONSTRAINT associate_life_events_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: associate_life_events associate_life_events_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_events
    ADD CONSTRAINT associate_life_events_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associate_life_events associate_life_events_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_events
    ADD CONSTRAINT associate_life_events_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_life_exclusions associate_life_exclusions_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_exclusions
    ADD CONSTRAINT associate_life_exclusions_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: associate_life_exclusions associate_life_exclusions_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_exclusions
    ADD CONSTRAINT associate_life_exclusions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associate_life_exclusions associate_life_exclusions_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_exclusions
    ADD CONSTRAINT associate_life_exclusions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_life_periods associate_life_periods_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_periods
    ADD CONSTRAINT associate_life_periods_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: associate_life_periods associate_life_periods_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_periods
    ADD CONSTRAINT associate_life_periods_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associate_life_periods associate_life_periods_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_life_periods
    ADD CONSTRAINT associate_life_periods_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_movements associate_movements_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_movements
    ADD CONSTRAINT associate_movements_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: associate_movements associate_movements_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_movements
    ADD CONSTRAINT associate_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associate_movements associate_movements_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_movements
    ADD CONSTRAINT associate_movements_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_moves associate_moves_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_moves
    ADD CONSTRAINT associate_moves_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: associate_moves associate_moves_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_moves
    ADD CONSTRAINT associate_moves_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associate_moves associate_moves_from_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_moves
    ADD CONSTRAINT associate_moves_from_section_id_fkey FOREIGN KEY (from_section_id) REFERENCES public.sections(id) ON DELETE SET NULL;


--
-- Name: associate_moves associate_moves_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_moves
    ADD CONSTRAINT associate_moves_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_moves associate_moves_to_patrol_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_moves
    ADD CONSTRAINT associate_moves_to_patrol_id_fkey FOREIGN KEY (to_patrol_id) REFERENCES public.patrols(id) ON DELETE SET NULL;


--
-- Name: associate_moves associate_moves_to_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_moves
    ADD CONSTRAINT associate_moves_to_section_id_fkey FOREIGN KEY (to_section_id) REFERENCES public.sections(id) ON DELETE SET NULL;


--
-- Name: associate_stars associate_stars_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_stars
    ADD CONSTRAINT associate_stars_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: associate_stars associate_stars_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_stars
    ADD CONSTRAINT associate_stars_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associate_stars associate_stars_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associate_stars
    ADD CONSTRAINT associate_stars_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associates associates_deletion_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associates
    ADD CONSTRAINT associates_deletion_requested_by_fkey FOREIGN KEY (deletion_requested_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associates associates_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associates
    ADD CONSTRAINT associates_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: associates associates_patrol_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associates
    ADD CONSTRAINT associates_patrol_fkey FOREIGN KEY (patrol_id, section_id) REFERENCES public.patrols(id, section_id);


--
-- Name: associates associates_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associates
    ADD CONSTRAINT associates_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: associates associates_section_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.associates
    ADD CONSTRAINT associates_section_fkey FOREIGN KEY (section_id, group_id, branch) REFERENCES public.sections(id, group_id, branch);


--
-- Name: audit_events audit_events_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: audit_events audit_events_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE RESTRICT;


--
-- Name: categories categories_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: categories categories_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.categories(id) ON DELETE RESTRICT;


--
-- Name: client_submissions client_submissions_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_submissions
    ADD CONSTRAINT client_submissions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: control_item_audiences control_item_audiences_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_item_audiences
    ADD CONSTRAINT control_item_audiences_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: control_item_audiences control_item_audiences_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_item_audiences
    ADD CONSTRAINT control_item_audiences_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.control_items(id) ON DELETE CASCADE;


--
-- Name: control_items control_items_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_items
    ADD CONSTRAINT control_items_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: control_statuses control_statuses_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: control_statuses control_statuses_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: control_statuses control_statuses_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.control_items(id) ON DELETE CASCADE;


--
-- Name: control_statuses control_statuses_relative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_relative_id_fkey FOREIGN KEY (relative_id) REFERENCES public.relatives(id) ON DELETE CASCADE;


--
-- Name: control_statuses control_statuses_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.control_statuses
    ADD CONSTRAINT control_statuses_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: debt_accounts debt_accounts_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debt_accounts
    ADD CONSTRAINT debt_accounts_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: debt_accounts debt_accounts_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debt_accounts
    ADD CONSTRAINT debt_accounts_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: debt_accounts debt_accounts_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debt_accounts
    ADD CONSTRAINT debt_accounts_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: debts debts_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE RESTRICT;


--
-- Name: debts debts_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: debts debts_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: debts debts_fee_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_fee_record_id_fkey FOREIGN KEY (fee_record_id) REFERENCES public.fee_records(id) ON DELETE SET NULL;


--
-- Name: debts debts_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: debts debts_origin_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_origin_entry_id_fkey FOREIGN KEY (origin_entry_id) REFERENCES public.ledger_entries(id) ON DELETE SET NULL;


--
-- Name: debts debts_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.debts
    ADD CONSTRAINT debts_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: donation_receipt_waivers donation_receipt_waivers_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipt_waivers
    ADD CONSTRAINT donation_receipt_waivers_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: donation_receipt_waivers donation_receipt_waivers_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipt_waivers
    ADD CONSTRAINT donation_receipt_waivers_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES public.ledger_entries(id) ON DELETE CASCADE;


--
-- Name: donation_receipt_waivers donation_receipt_waivers_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipt_waivers
    ADD CONSTRAINT donation_receipt_waivers_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: donation_receipts donation_receipts_canceled_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipts
    ADD CONSTRAINT donation_receipts_canceled_by_fkey FOREIGN KEY (canceled_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: donation_receipts donation_receipts_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipts
    ADD CONSTRAINT donation_receipts_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: donation_receipts donation_receipts_issued_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipts
    ADD CONSTRAINT donation_receipts_issued_by_fkey FOREIGN KEY (issued_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: donation_receipts donation_receipts_signature_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_receipts
    ADD CONSTRAINT donation_receipts_signature_id_fkey FOREIGN KEY (signature_id) REFERENCES public.donation_signatures(id);


--
-- Name: donation_signatures donation_signatures_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_signatures
    ADD CONSTRAINT donation_signatures_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: donation_signatures donation_signatures_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.donation_signatures
    ADD CONSTRAINT donation_signatures_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: entry_attachments entry_attachments_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_attachments
    ADD CONSTRAINT entry_attachments_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES public.ledger_entries(id) ON DELETE CASCADE;


--
-- Name: entry_attachments entry_attachments_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_attachments
    ADD CONSTRAINT entry_attachments_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: entry_attachments entry_attachments_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_attachments
    ADD CONSTRAINT entry_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: entry_sale_draws entry_sale_draws_debt_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_draws
    ADD CONSTRAINT entry_sale_draws_debt_id_fkey FOREIGN KEY (debt_id) REFERENCES public.debts(id) ON DELETE CASCADE;


--
-- Name: entry_sale_draws entry_sale_draws_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_draws
    ADD CONSTRAINT entry_sale_draws_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES public.ledger_entries(id) ON DELETE CASCADE;


--
-- Name: entry_sale_draws entry_sale_draws_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_draws
    ADD CONSTRAINT entry_sale_draws_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: entry_sale_draws entry_sale_draws_lot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_draws
    ADD CONSTRAINT entry_sale_draws_lot_id_fkey FOREIGN KEY (lot_id) REFERENCES public.inventory_lots(id);


--
-- Name: entry_sale_draws entry_sale_draws_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_draws
    ADD CONSTRAINT entry_sale_draws_material_id_fkey FOREIGN KEY (material_id) REFERENCES public.inventory_materials(id);


--
-- Name: entry_sale_items entry_sale_items_debt_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_items
    ADD CONSTRAINT entry_sale_items_debt_id_fkey FOREIGN KEY (debt_id) REFERENCES public.debts(id) ON DELETE CASCADE;


--
-- Name: entry_sale_items entry_sale_items_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_items
    ADD CONSTRAINT entry_sale_items_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES public.ledger_entries(id) ON DELETE CASCADE;


--
-- Name: entry_sale_items entry_sale_items_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_items
    ADD CONSTRAINT entry_sale_items_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: entry_sale_items entry_sale_items_lot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_items
    ADD CONSTRAINT entry_sale_items_lot_id_fkey FOREIGN KEY (lot_id) REFERENCES public.inventory_lots(id);


--
-- Name: entry_sale_items entry_sale_items_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_items
    ADD CONSTRAINT entry_sale_items_material_id_fkey FOREIGN KEY (material_id) REFERENCES public.inventory_materials(id);


--
-- Name: entry_sale_items entry_sale_items_split_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_sale_items
    ADD CONSTRAINT entry_sale_items_split_id_fkey FOREIGN KEY (split_id) REFERENCES public.entry_splits(id) ON DELETE CASCADE;


--
-- Name: entry_splits entry_splits_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_splits
    ADD CONSTRAINT entry_splits_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id);


--
-- Name: entry_splits entry_splits_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_splits
    ADD CONSTRAINT entry_splits_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id);


--
-- Name: entry_splits entry_splits_debt_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_splits
    ADD CONSTRAINT entry_splits_debt_id_fkey FOREIGN KEY (debt_id) REFERENCES public.debts(id);


--
-- Name: entry_splits entry_splits_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_splits
    ADD CONSTRAINT entry_splits_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES public.ledger_entries(id) ON DELETE CASCADE;


--
-- Name: entry_splits entry_splits_revenue_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.entry_splits
    ADD CONSTRAINT entry_splits_revenue_invoice_id_fkey FOREIGN KEY (revenue_invoice_id) REFERENCES public.revenue_invoices(id) ON DELETE SET NULL;


--
-- Name: fee_adult_payers fee_adult_payers_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_adult_payers
    ADD CONSTRAINT fee_adult_payers_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: fee_adult_payers fee_adult_payers_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_adult_payers
    ADD CONSTRAINT fee_adult_payers_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: fee_associate_prices fee_associate_prices_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_associate_prices
    ADD CONSTRAINT fee_associate_prices_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: fee_associate_prices fee_associate_prices_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_associate_prices
    ADD CONSTRAINT fee_associate_prices_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: fee_associate_prices fee_associate_prices_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_associate_prices
    ADD CONSTRAINT fee_associate_prices_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: fee_exemptions fee_exemptions_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_exemptions
    ADD CONSTRAINT fee_exemptions_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: fee_exemptions fee_exemptions_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_exemptions
    ADD CONSTRAINT fee_exemptions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: fee_exemptions fee_exemptions_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_exemptions
    ADD CONSTRAINT fee_exemptions_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: fee_record_splits fee_record_splits_fee_record_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_record_splits
    ADD CONSTRAINT fee_record_splits_fee_record_id_fkey FOREIGN KEY (fee_record_id) REFERENCES public.fee_records(id) ON DELETE CASCADE;


--
-- Name: fee_record_splits fee_record_splits_split_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_record_splits
    ADD CONSTRAINT fee_record_splits_split_id_fkey FOREIGN KEY (split_id) REFERENCES public.entry_splits(id) ON DELETE CASCADE;


--
-- Name: fee_records fee_records_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_records
    ADD CONSTRAINT fee_records_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: fee_records fee_records_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_records
    ADD CONSTRAINT fee_records_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: fee_records fee_records_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_records
    ADD CONSTRAINT fee_records_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: fee_settings fee_settings_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_settings
    ADD CONSTRAINT fee_settings_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: fee_settings fee_settings_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_settings
    ADD CONSTRAINT fee_settings_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: fee_settings fee_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_settings
    ADD CONSTRAINT fee_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: fee_year_settings fee_year_settings_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_year_settings
    ADD CONSTRAINT fee_year_settings_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: fee_year_settings fee_year_settings_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_year_settings
    ADD CONSTRAINT fee_year_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: import_profiles import_profiles_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_profiles
    ADD CONSTRAINT import_profiles_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: import_profiles import_profiles_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_profiles
    ADD CONSTRAINT import_profiles_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: import_profiles import_profiles_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.import_profiles
    ADD CONSTRAINT import_profiles_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: inventory_counts inventory_counts_group_id_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_counts
    ADD CONSTRAINT inventory_counts_group_id_location_id_fkey FOREIGN KEY (group_id, location_id) REFERENCES public.inventory_locations(group_id, id) ON DELETE CASCADE;


--
-- Name: inventory_counts inventory_counts_group_id_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_counts
    ADD CONSTRAINT inventory_counts_group_id_material_id_fkey FOREIGN KEY (group_id, material_id) REFERENCES public.inventory_materials(group_id, id) ON DELETE CASCADE;


--
-- Name: inventory_counts inventory_counts_recorded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_counts
    ADD CONSTRAINT inventory_counts_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: inventory_families inventory_families_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_families
    ADD CONSTRAINT inventory_families_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: inventory_locations inventory_locations_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_locations
    ADD CONSTRAINT inventory_locations_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: inventory_locations inventory_locations_group_id_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_locations
    ADD CONSTRAINT inventory_locations_group_id_parent_id_fkey FOREIGN KEY (group_id, parent_id) REFERENCES public.inventory_locations(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_lots inventory_lots_group_id_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_lots
    ADD CONSTRAINT inventory_lots_group_id_location_id_fkey FOREIGN KEY (group_id, location_id) REFERENCES public.inventory_locations(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_lots inventory_lots_group_id_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_lots
    ADD CONSTRAINT inventory_lots_group_id_material_id_fkey FOREIGN KEY (group_id, material_id) REFERENCES public.inventory_materials(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_material_positions inventory_material_positions_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_material_positions
    ADD CONSTRAINT inventory_material_positions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: inventory_material_positions inventory_material_positions_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_material_positions
    ADD CONSTRAINT inventory_material_positions_location_id_fkey FOREIGN KEY (location_id) REFERENCES public.inventory_locations(id) ON DELETE CASCADE;


--
-- Name: inventory_material_positions inventory_material_positions_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_material_positions
    ADD CONSTRAINT inventory_material_positions_material_id_fkey FOREIGN KEY (material_id) REFERENCES public.inventory_materials(id) ON DELETE CASCADE;


--
-- Name: inventory_materials inventory_materials_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_materials
    ADD CONSTRAINT inventory_materials_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: inventory_materials inventory_materials_group_id_family_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_materials
    ADD CONSTRAINT inventory_materials_group_id_family_id_fkey FOREIGN KEY (group_id, family_id) REFERENCES public.inventory_families(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_materials inventory_materials_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_materials
    ADD CONSTRAINT inventory_materials_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: inventory_movements inventory_movements_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_movements
    ADD CONSTRAINT inventory_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: inventory_movements inventory_movements_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_movements
    ADD CONSTRAINT inventory_movements_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: inventory_movements inventory_movements_group_id_lot_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_movements
    ADD CONSTRAINT inventory_movements_group_id_lot_id_fkey FOREIGN KEY (group_id, lot_id) REFERENCES public.inventory_lots(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_movements inventory_movements_group_id_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_movements
    ADD CONSTRAINT inventory_movements_group_id_material_id_fkey FOREIGN KEY (group_id, material_id) REFERENCES public.inventory_materials(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_movements inventory_movements_group_id_unit_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_movements
    ADD CONSTRAINT inventory_movements_group_id_unit_id_fkey FOREIGN KEY (group_id, unit_id) REFERENCES public.inventory_units(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_movements inventory_movements_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_movements
    ADD CONSTRAINT inventory_movements_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: inventory_units inventory_units_group_id_location_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_units
    ADD CONSTRAINT inventory_units_group_id_location_id_fkey FOREIGN KEY (group_id, location_id) REFERENCES public.inventory_locations(group_id, id) ON DELETE RESTRICT;


--
-- Name: inventory_units inventory_units_group_id_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_units
    ADD CONSTRAINT inventory_units_group_id_material_id_fkey FOREIGN KEY (group_id, material_id) REFERENCES public.inventory_materials(group_id, id) ON DELETE RESTRICT;


--
-- Name: ledger_entries ledger_entries_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ledger_entries
    ADD CONSTRAINT ledger_entries_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE RESTRICT;


--
-- Name: ledger_entries ledger_entries_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ledger_entries
    ADD CONSTRAINT ledger_entries_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: ledger_entries ledger_entries_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ledger_entries
    ADD CONSTRAINT ledger_entries_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: ledger_entries ledger_entries_payment_method_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ledger_entries
    ADD CONSTRAINT ledger_entries_payment_method_id_fkey FOREIGN KEY (payment_method_id) REFERENCES public.payment_methods(id);


--
-- Name: ledger_entries ledger_entries_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ledger_entries
    ADD CONSTRAINT ledger_entries_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: memberships memberships_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE SET NULL;


--
-- Name: memberships memberships_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: memberships memberships_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.memberships
    ADD CONSTRAINT memberships_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: patrols patrols_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patrols
    ADD CONSTRAINT patrols_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: patrols patrols_section_id_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.patrols
    ADD CONSTRAINT patrols_section_id_group_id_fkey FOREIGN KEY (section_id, group_id) REFERENCES public.sections(id, group_id) ON DELETE CASCADE;


--
-- Name: payment_methods payment_methods_default_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_default_account_id_fkey FOREIGN KEY (default_account_id) REFERENCES public.accounts(id) ON DELETE SET NULL;


--
-- Name: payment_methods payment_methods_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.payment_methods
    ADD CONSTRAINT payment_methods_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: planning_indicators planning_indicators_merged_into_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.planning_indicators
    ADD CONSTRAINT planning_indicators_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES public.planning_indicators(code);


--
-- Name: reconciliation_links reconciliation_links_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_links
    ADD CONSTRAINT reconciliation_links_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: reconciliation_links reconciliation_links_ledger_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_links
    ADD CONSTRAINT reconciliation_links_ledger_entry_id_fkey FOREIGN KEY (ledger_entry_id) REFERENCES public.ledger_entries(id) ON DELETE CASCADE;


--
-- Name: reconciliation_links reconciliation_links_statement_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_links
    ADD CONSTRAINT reconciliation_links_statement_line_id_fkey FOREIGN KEY (statement_line_id) REFERENCES public.statement_lines(id) ON DELETE CASCADE;


--
-- Name: reconciliation_rejections reconciliation_rejections_ledger_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_rejections
    ADD CONSTRAINT reconciliation_rejections_ledger_entry_id_fkey FOREIGN KEY (ledger_entry_id) REFERENCES public.ledger_entries(id) ON DELETE CASCADE;


--
-- Name: reconciliation_rejections reconciliation_rejections_rejected_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_rejections
    ADD CONSTRAINT reconciliation_rejections_rejected_by_fkey FOREIGN KEY (rejected_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: reconciliation_rejections reconciliation_rejections_statement_line_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reconciliation_rejections
    ADD CONSTRAINT reconciliation_rejections_statement_line_id_fkey FOREIGN KEY (statement_line_id) REFERENCES public.statement_lines(id) ON DELETE CASCADE;


--
-- Name: registration_renewal_reviews registration_renewal_reviews_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_renewal_reviews
    ADD CONSTRAINT registration_renewal_reviews_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: registration_renewal_reviews registration_renewal_reviews_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_renewal_reviews
    ADD CONSTRAINT registration_renewal_reviews_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES public.ledger_entries(id) ON DELETE SET NULL;


--
-- Name: registration_renewal_reviews registration_renewal_reviews_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_renewal_reviews
    ADD CONSTRAINT registration_renewal_reviews_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: registration_settings registration_settings_expense_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_settings
    ADD CONSTRAINT registration_settings_expense_category_id_fkey FOREIGN KEY (expense_category_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: registration_settings registration_settings_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_settings
    ADD CONSTRAINT registration_settings_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: registration_settings registration_settings_income_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.registration_settings
    ADD CONSTRAINT registration_settings_income_category_id_fkey FOREIGN KEY (income_category_id) REFERENCES public.categories(id) ON DELETE SET NULL;


--
-- Name: relative_links relative_links_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relative_links
    ADD CONSTRAINT relative_links_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: relative_links relative_links_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relative_links
    ADD CONSTRAINT relative_links_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: relative_links relative_links_relative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relative_links
    ADD CONSTRAINT relative_links_relative_id_fkey FOREIGN KEY (relative_id) REFERENCES public.relatives(id) ON DELETE CASCADE;


--
-- Name: relatives relatives_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relatives
    ADD CONSTRAINT relatives_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE SET NULL;


--
-- Name: relatives relatives_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.relatives
    ADD CONSTRAINT relatives_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: revenue_invoice_group_categories revenue_invoice_group_categories_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoice_group_categories
    ADD CONSTRAINT revenue_invoice_group_categories_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE CASCADE;


--
-- Name: revenue_invoice_group_categories revenue_invoice_group_categories_invoice_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoice_group_categories
    ADD CONSTRAINT revenue_invoice_group_categories_invoice_group_id_fkey FOREIGN KEY (invoice_group_id) REFERENCES public.revenue_invoice_groups(id) ON DELETE CASCADE;


--
-- Name: revenue_invoice_groups revenue_invoice_groups_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoice_groups
    ADD CONSTRAINT revenue_invoice_groups_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: revenue_invoices revenue_invoices_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoices
    ADD CONSTRAINT revenue_invoices_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id);


--
-- Name: revenue_invoices revenue_invoices_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoices
    ADD CONSTRAINT revenue_invoices_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: revenue_invoices revenue_invoices_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoices
    ADD CONSTRAINT revenue_invoices_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: revenue_invoices revenue_invoices_invoice_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.revenue_invoices
    ADD CONSTRAINT revenue_invoices_invoice_group_id_fkey FOREIGN KEY (invoice_group_id) REFERENCES public.revenue_invoice_groups(id);


--
-- Name: sections sections_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: statement_imports statement_imports_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_imports
    ADD CONSTRAINT statement_imports_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE RESTRICT;


--
-- Name: statement_imports statement_imports_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_imports
    ADD CONSTRAINT statement_imports_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: statement_imports statement_imports_imported_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_imports
    ADD CONSTRAINT statement_imports_imported_by_fkey FOREIGN KEY (imported_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: statement_imports statement_imports_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_imports
    ADD CONSTRAINT statement_imports_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.import_profiles(id) ON DELETE SET NULL;


--
-- Name: statement_lines statement_lines_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_lines
    ADD CONSTRAINT statement_lines_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE RESTRICT;


--
-- Name: statement_lines statement_lines_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_lines
    ADD CONSTRAINT statement_lines_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: statement_lines statement_lines_import_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.statement_lines
    ADD CONSTRAINT statement_lines_import_id_fkey FOREIGN KEY (import_id) REFERENCES public.statement_imports(id) ON DELETE CASCADE;


--
-- Name: task_alert_prefs task_alert_prefs_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_alert_prefs
    ADD CONSTRAINT task_alert_prefs_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_alert_prefs task_alert_prefs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_alert_prefs
    ADD CONSTRAINT task_alert_prefs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: task_area_members task_area_members_area_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_area_members
    ADD CONSTRAINT task_area_members_area_id_fkey FOREIGN KEY (area_id) REFERENCES public.task_areas(id) ON DELETE CASCADE;


--
-- Name: task_area_members task_area_members_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_area_members
    ADD CONSTRAINT task_area_members_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: task_area_members task_area_members_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_area_members
    ADD CONSTRAINT task_area_members_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_areas task_areas_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_areas
    ADD CONSTRAINT task_areas_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_areas task_areas_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_areas
    ADD CONSTRAINT task_areas_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(id) ON DELETE CASCADE;


--
-- Name: task_attendance task_attendance_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_attendance
    ADD CONSTRAINT task_attendance_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: task_attendance task_attendance_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_attendance
    ADD CONSTRAINT task_attendance_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE CASCADE;


--
-- Name: task_attendance task_attendance_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_attendance
    ADD CONSTRAINT task_attendance_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_attendance task_attendance_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_attendance
    ADD CONSTRAINT task_attendance_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: task_checks task_checks_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: task_checks task_checks_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_checks task_checks_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: task_checks task_checks_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(id) ON DELETE CASCADE;


--
-- Name: task_checks task_checks_stage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_stage_id_fkey FOREIGN KEY (stage_id) REFERENCES public.task_stages(id) ON DELETE CASCADE;


--
-- Name: task_checks task_checks_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;


--
-- Name: task_checks task_checks_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_checks
    ADD CONSTRAINT task_checks_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: task_display_settings task_display_settings_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_display_settings
    ADD CONSTRAINT task_display_settings_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_event_alternatives task_event_alternatives_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_alternatives
    ADD CONSTRAINT task_event_alternatives_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE CASCADE;


--
-- Name: task_event_alternatives task_event_alternatives_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_alternatives
    ADD CONSTRAINT task_event_alternatives_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_event_parts task_event_parts_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_parts
    ADD CONSTRAINT task_event_parts_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE CASCADE;


--
-- Name: task_event_parts task_event_parts_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_parts
    ADD CONSTRAINT task_event_parts_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_event_sections task_event_sections_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_sections
    ADD CONSTRAINT task_event_sections_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE CASCADE;


--
-- Name: task_event_sections task_event_sections_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_sections
    ADD CONSTRAINT task_event_sections_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_event_sections task_event_sections_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_event_sections
    ADD CONSTRAINT task_event_sections_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(id) ON DELETE CASCADE;


--
-- Name: task_events task_events_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_events
    ADD CONSTRAINT task_events_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: task_events task_events_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_events
    ADD CONSTRAINT task_events_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_events task_events_organizer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_events
    ADD CONSTRAINT task_events_organizer_id_fkey FOREIGN KEY (organizer_id) REFERENCES public.task_organizers(id);


--
-- Name: task_events task_events_outcome_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_events
    ADD CONSTRAINT task_events_outcome_by_fkey FOREIGN KEY (outcome_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: task_events task_events_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_events
    ADD CONSTRAINT task_events_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.task_plans(id) ON DELETE CASCADE;


--
-- Name: task_events task_events_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_events
    ADD CONSTRAINT task_events_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: task_organizers task_organizers_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_organizers
    ADD CONSTRAINT task_organizers_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_origins task_origins_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_origins
    ADD CONSTRAINT task_origins_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_origins task_origins_indicator_code_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_origins
    ADD CONSTRAINT task_origins_indicator_code_fkey FOREIGN KEY (indicator_code) REFERENCES public.planning_indicators(code);


--
-- Name: task_origins task_origins_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_origins
    ADD CONSTRAINT task_origins_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;


--
-- Name: task_people task_people_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_people
    ADD CONSTRAINT task_people_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: task_people task_people_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_people
    ADD CONSTRAINT task_people_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_people task_people_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_people
    ADD CONSTRAINT task_people_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;


--
-- Name: task_plan_months task_plan_months_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_plan_months
    ADD CONSTRAINT task_plan_months_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_plan_months task_plan_months_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_plan_months
    ADD CONSTRAINT task_plan_months_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.task_plans(id) ON DELETE CASCADE;


--
-- Name: task_plan_months task_plan_months_service_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_plan_months
    ADD CONSTRAINT task_plan_months_service_section_id_fkey FOREIGN KEY (service_section_id) REFERENCES public.sections(id) ON DELETE SET NULL;


--
-- Name: task_plans task_plans_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_plans
    ADD CONSTRAINT task_plans_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_responsible_aliases task_responsible_aliases_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_responsible_aliases
    ADD CONSTRAINT task_responsible_aliases_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_responsibles task_responsibles_area_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_responsibles
    ADD CONSTRAINT task_responsibles_area_id_fkey FOREIGN KEY (area_id) REFERENCES public.task_areas(id) ON DELETE CASCADE;


--
-- Name: task_responsibles task_responsibles_associate_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_responsibles
    ADD CONSTRAINT task_responsibles_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE;


--
-- Name: task_responsibles task_responsibles_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_responsibles
    ADD CONSTRAINT task_responsibles_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_responsibles task_responsibles_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_responsibles
    ADD CONSTRAINT task_responsibles_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;


--
-- Name: task_sections task_sections_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_sections
    ADD CONSTRAINT task_sections_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_sections task_sections_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_sections
    ADD CONSTRAINT task_sections_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(id) ON DELETE CASCADE;


--
-- Name: task_sections task_sections_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_sections
    ADD CONSTRAINT task_sections_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;


--
-- Name: task_space_bookings task_space_bookings_area_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_space_bookings
    ADD CONSTRAINT task_space_bookings_area_id_fkey FOREIGN KEY (area_id) REFERENCES public.task_areas(id) ON DELETE SET NULL;


--
-- Name: task_space_bookings task_space_bookings_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_space_bookings
    ADD CONSTRAINT task_space_bookings_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: task_space_bookings task_space_bookings_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_space_bookings
    ADD CONSTRAINT task_space_bookings_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE SET NULL;


--
-- Name: task_space_bookings task_space_bookings_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_space_bookings
    ADD CONSTRAINT task_space_bookings_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_space_bookings task_space_bookings_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_space_bookings
    ADD CONSTRAINT task_space_bookings_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(id) ON DELETE SET NULL;


--
-- Name: task_space_bookings task_space_bookings_space_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_space_bookings
    ADD CONSTRAINT task_space_bookings_space_id_fkey FOREIGN KEY (space_id) REFERENCES public.task_spaces(id) ON DELETE CASCADE;


--
-- Name: task_spaces task_spaces_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_spaces
    ADD CONSTRAINT task_spaces_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_stages task_stages_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_stages
    ADD CONSTRAINT task_stages_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: task_stages task_stages_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_stages
    ADD CONSTRAINT task_stages_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: tasks tasks_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id);


--
-- Name: tasks tasks_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.task_plans(id) ON DELETE CASCADE;


--
-- Name: tasks tasks_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_functions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associate_functions ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_life_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associate_life_events ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_life_exclusions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associate_life_exclusions ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_life_periods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associate_life_periods ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_movements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associate_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_moves; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associate_moves ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_stars; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associate_stars ENABLE ROW LEVEL SECURITY;

--
-- Name: associates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.associates ENABLE ROW LEVEL SECURITY;

--
-- Name: associate_life_events associates readers read life events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "associates readers read life events" ON public.associate_life_events FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: associate_life_exclusions associates readers read life exclusions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "associates readers read life exclusions" ON public.associate_life_exclusions FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: associate_life_periods associates readers read life periods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "associates readers read life periods" ON public.associate_life_periods FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: associate_stars associates readers read stars; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "associates readers read stars" ON public.associate_stars FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: audit_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

--
-- Name: categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

--
-- Name: client_submissions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.client_submissions ENABLE ROW LEVEL SECURITY;

--
-- Name: control_item_audiences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.control_item_audiences ENABLE ROW LEVEL SECURITY;

--
-- Name: control_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.control_items ENABLE ROW LEVEL SECURITY;

--
-- Name: control_statuses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.control_statuses ENABLE ROW LEVEL SECURITY;

--
-- Name: debt_accounts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.debt_accounts ENABLE ROW LEVEL SECURITY;

--
-- Name: debts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;

--
-- Name: donation_receipt_waivers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.donation_receipt_waivers ENABLE ROW LEVEL SECURITY;

--
-- Name: donation_receipts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.donation_receipts ENABLE ROW LEVEL SECURITY;

--
-- Name: donation_signatures; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.donation_signatures ENABLE ROW LEVEL SECURITY;

--
-- Name: debt_accounts editors read debt accounts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "editors read debt accounts" ON public.debt_accounts FOR SELECT USING (public.can_edit_group(group_id));


--
-- Name: debts editors read debts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "editors read debts" ON public.debts FOR SELECT USING (public.can_edit_group(group_id));


--
-- Name: entry_attachments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.entry_attachments ENABLE ROW LEVEL SECURITY;

--
-- Name: entry_sale_draws; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.entry_sale_draws ENABLE ROW LEVEL SECURITY;

--
-- Name: entry_sale_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.entry_sale_items ENABLE ROW LEVEL SECURITY;

--
-- Name: entry_splits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.entry_splits ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_adult_payers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fee_adult_payers ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_associate_prices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fee_associate_prices ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_exemptions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fee_exemptions ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_record_splits; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fee_record_splits ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_records; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fee_records ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fee_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_year_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.fee_year_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: fee_adult_payers finance readers read adult payers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "finance readers read adult payers" ON public.fee_adult_payers FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: associates finance readers read associates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "finance readers read associates" ON public.associates FOR SELECT USING ((public.can_read_finance(group_id) AND (deletion_due_on IS NULL)));


--
-- Name: donation_receipt_waivers finance readers read donation receipt waivers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "finance readers read donation receipt waivers" ON public.donation_receipt_waivers FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: donation_receipts finance readers read donation receipts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "finance readers read donation receipts" ON public.donation_receipts FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: donation_signatures finance readers read donation signatures; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "finance readers read donation signatures" ON public.donation_signatures FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: registration_settings finance readers read registration settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "finance readers read registration settings" ON public.registration_settings FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;

--
-- Name: import_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.import_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_counts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_counts ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_families; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_families ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_locations; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_locations ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_lots; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_lots ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_material_positions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_material_positions ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_materials; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_materials ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_movements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_units; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_units ENABLE ROW LEVEL SECURITY;

--
-- Name: ledger_entries; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: accounts members read accounts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read accounts" ON public.accounts FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: associate_functions members read associate functions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read associate functions" ON public.associate_functions FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: associate_movements members read associate movements; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read associate movements" ON public.associate_movements FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: associate_moves members read associate moves; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read associate moves" ON public.associate_moves FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: associates members read associates; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read associates" ON public.associates FOR SELECT USING ((public.can_read_associates(group_id) AND (deletion_due_on IS NULL)));


--
-- Name: categories members read categories; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read categories" ON public.categories FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: control_item_audiences members read control item audiences; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read control item audiences" ON public.control_item_audiences FOR SELECT USING (public.can_read_associates(group_id));


--
-- Name: control_items members read control items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read control items" ON public.control_items FOR SELECT USING (public.can_read_associates(group_id));


--
-- Name: control_statuses members read control statuses; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read control statuses" ON public.control_statuses FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: ledger_entries members read entries; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read entries" ON public.ledger_entries FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: entry_attachments members read entry attachments; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read entry attachments" ON public.entry_attachments FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: fee_associate_prices members read fee associate prices; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read fee associate prices" ON public.fee_associate_prices FOR SELECT USING ((public.can_read_finance(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: fee_exemptions members read fee exemptions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read fee exemptions" ON public.fee_exemptions FOR SELECT USING ((public.can_read_finance(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: fee_record_splits members read fee record splits; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read fee record splits" ON public.fee_record_splits FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.fee_records r
  WHERE ((r.id = fee_record_splits.fee_record_id) AND public.can_read_finance(r.group_id)))));


--
-- Name: fee_records members read fee records; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read fee records" ON public.fee_records FOR SELECT USING ((public.can_read_finance(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: fee_settings members read fee settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read fee settings" ON public.fee_settings FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: fee_year_settings members read fee year settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read fee year settings" ON public.fee_year_settings FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: groups members read groups; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read groups" ON public.groups FOR SELECT USING (public.is_group_member(id));


--
-- Name: import_profiles members read import profiles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read import profiles" ON public.import_profiles FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: planning_indicators members read indicators; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read indicators" ON public.planning_indicators FOR SELECT USING ((auth.uid() IS NOT NULL));


--
-- Name: inventory_counts members read inventory counts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory counts" ON public.inventory_counts FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: inventory_families members read inventory families; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory families" ON public.inventory_families FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: inventory_locations members read inventory locations; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory locations" ON public.inventory_locations FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: inventory_lots members read inventory lots; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory lots" ON public.inventory_lots FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: inventory_material_positions members read inventory material positions; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory material positions" ON public.inventory_material_positions FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: inventory_materials members read inventory materials; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory materials" ON public.inventory_materials FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: inventory_movements members read inventory movements; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory movements" ON public.inventory_movements FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: inventory_units members read inventory units; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read inventory units" ON public.inventory_units FOR SELECT USING (public.can_read_inventory(group_id));


--
-- Name: memberships members read memberships; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read memberships" ON public.memberships FOR SELECT USING (public.is_group_member(group_id));


--
-- Name: patrols members read patrols; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read patrols" ON public.patrols FOR SELECT USING (public.is_group_member(group_id));


--
-- Name: payment_methods members read payment methods; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read payment methods" ON public.payment_methods FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: reconciliation_links members read reconciliation links; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read reconciliation links" ON public.reconciliation_links FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.statement_lines l
  WHERE ((l.id = reconciliation_links.statement_line_id) AND public.can_read_finance(l.group_id)))));


--
-- Name: reconciliation_rejections members read reconciliation rejections; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read reconciliation rejections" ON public.reconciliation_rejections FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.statement_lines l
  WHERE ((l.id = reconciliation_rejections.statement_line_id) AND public.can_read_finance(l.group_id)))));


--
-- Name: relative_links members read relative links; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read relative links" ON public.relative_links FOR SELECT USING ((public.can_read_associates(group_id) AND ((associate_id IS NULL) OR (NOT public.associate_quarantined(associate_id)))));


--
-- Name: relatives members read relatives; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read relatives" ON public.relatives FOR SELECT USING (public.can_read_associates(group_id));


--
-- Name: entry_sale_draws members read sale draws; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read sale draws" ON public.entry_sale_draws FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: entry_sale_items members read sale items; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read sale items" ON public.entry_sale_items FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: sections members read sections; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read sections" ON public.sections FOR SELECT USING (public.is_group_member(group_id));


--
-- Name: entry_splits members read splits; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read splits" ON public.entry_splits FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.ledger_entries e
  WHERE ((e.id = entry_splits.entry_id) AND public.can_read_finance(e.group_id)))));


--
-- Name: statement_imports members read statement imports; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read statement imports" ON public.statement_imports FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: statement_lines members read statement lines; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "members read statement lines" ON public.statement_lines FOR SELECT USING (public.can_read_finance(group_id));


--
-- Name: memberships; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_events module editors read audit; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "module editors read audit" ON public.audit_events FOR SELECT TO authenticated USING (public.can_read_audit(group_id, public.audit_module(action)));


--
-- Name: task_alert_prefs own alert prefs; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "own alert prefs" ON public.task_alert_prefs FOR SELECT USING ((user_id = auth.uid()));


--
-- Name: patrols; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.patrols ENABLE ROW LEVEL SECURITY;

--
-- Name: payment_methods; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

--
-- Name: planning_indicators; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.planning_indicators ENABLE ROW LEVEL SECURITY;

--
-- Name: reconciliation_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reconciliation_links ENABLE ROW LEVEL SECURITY;

--
-- Name: reconciliation_rejections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.reconciliation_rejections ENABLE ROW LEVEL SECURITY;

--
-- Name: registration_renewal_reviews registration_renewal_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY registration_renewal_read ON public.registration_renewal_reviews FOR SELECT TO authenticated USING (public.can_read_associates(group_id));


--
-- Name: registration_renewal_reviews; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.registration_renewal_reviews ENABLE ROW LEVEL SECURITY;

--
-- Name: registration_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.registration_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: relative_links; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.relative_links ENABLE ROW LEVEL SECURITY;

--
-- Name: relatives; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.relatives ENABLE ROW LEVEL SECURITY;

--
-- Name: revenue_invoice_group_categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.revenue_invoice_group_categories ENABLE ROW LEVEL SECURITY;

--
-- Name: revenue_invoice_group_categories revenue_invoice_group_categories_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY revenue_invoice_group_categories_read ON public.revenue_invoice_group_categories FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.revenue_invoice_groups g
  WHERE (g.id = revenue_invoice_group_categories.invoice_group_id))));


--
-- Name: revenue_invoice_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.revenue_invoice_groups ENABLE ROW LEVEL SECURITY;

--
-- Name: revenue_invoice_groups revenue_invoice_groups_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY revenue_invoice_groups_read ON public.revenue_invoice_groups FOR SELECT TO authenticated USING (public.can_read_finance(group_id));


--
-- Name: revenue_invoices; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.revenue_invoices ENABLE ROW LEVEL SECURITY;

--
-- Name: revenue_invoices revenue_invoices_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY revenue_invoices_read ON public.revenue_invoices FOR SELECT TO authenticated USING (public.can_read_finance(group_id));


--
-- Name: sections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sections ENABLE ROW LEVEL SECURITY;

--
-- Name: statement_imports; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.statement_imports ENABLE ROW LEVEL SECURITY;

--
-- Name: statement_lines; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.statement_lines ENABLE ROW LEVEL SECURITY;

--
-- Name: task_alert_prefs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_alert_prefs ENABLE ROW LEVEL SECURITY;

--
-- Name: task_area_members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_area_members ENABLE ROW LEVEL SECURITY;

--
-- Name: task_areas; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_areas ENABLE ROW LEVEL SECURITY;

--
-- Name: task_attendance; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_attendance ENABLE ROW LEVEL SECURITY;

--
-- Name: task_checks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_checks ENABLE ROW LEVEL SECURITY;

--
-- Name: task_display_settings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_display_settings ENABLE ROW LEVEL SECURITY;

--
-- Name: task_event_alternatives; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_event_alternatives ENABLE ROW LEVEL SECURITY;

--
-- Name: task_event_parts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_event_parts ENABLE ROW LEVEL SECURITY;

--
-- Name: task_event_sections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_event_sections ENABLE ROW LEVEL SECURITY;

--
-- Name: task_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_events ENABLE ROW LEVEL SECURITY;

--
-- Name: task_organizers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_organizers ENABLE ROW LEVEL SECURITY;

--
-- Name: task_origins; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_origins ENABLE ROW LEVEL SECURITY;

--
-- Name: task_people; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_people ENABLE ROW LEVEL SECURITY;

--
-- Name: task_plan_months; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_plan_months ENABLE ROW LEVEL SECURITY;

--
-- Name: task_plans; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_plans ENABLE ROW LEVEL SECURITY;

--
-- Name: task_responsible_aliases; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_responsible_aliases ENABLE ROW LEVEL SECURITY;

--
-- Name: task_responsibles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_responsibles ENABLE ROW LEVEL SECURITY;

--
-- Name: task_sections; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_sections ENABLE ROW LEVEL SECURITY;

--
-- Name: task_space_bookings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_space_bookings ENABLE ROW LEVEL SECURITY;

--
-- Name: task_spaces; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_spaces ENABLE ROW LEVEL SECURITY;

--
-- Name: task_stages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.task_stages ENABLE ROW LEVEL SECURITY;

--
-- Name: tasks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

--
-- Name: task_display_settings tasks readers read display settings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read display settings" ON public.task_display_settings FOR SELECT TO authenticated USING (public.can_read_tasks(group_id));


--
-- Name: task_area_members tasks readers read task_area_members; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_area_members" ON public.task_area_members FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_areas tasks readers read task_areas; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_areas" ON public.task_areas FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_attendance tasks readers read task_attendance; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_attendance" ON public.task_attendance FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_checks tasks readers read task_checks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_checks" ON public.task_checks FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_event_alternatives tasks readers read task_event_alternatives; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_event_alternatives" ON public.task_event_alternatives FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_event_parts tasks readers read task_event_parts; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_event_parts" ON public.task_event_parts FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_event_sections tasks readers read task_event_sections; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_event_sections" ON public.task_event_sections FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_events tasks readers read task_events; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_events" ON public.task_events FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_organizers tasks readers read task_organizers; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_organizers" ON public.task_organizers FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_origins tasks readers read task_origins; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_origins" ON public.task_origins FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_people tasks readers read task_people; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_people" ON public.task_people FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_plan_months tasks readers read task_plan_months; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_plan_months" ON public.task_plan_months FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_plans tasks readers read task_plans; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_plans" ON public.task_plans FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_responsible_aliases tasks readers read task_responsible_aliases; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_responsible_aliases" ON public.task_responsible_aliases FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_responsibles tasks readers read task_responsibles; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_responsibles" ON public.task_responsibles FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_sections tasks readers read task_sections; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_sections" ON public.task_sections FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_space_bookings tasks readers read task_space_bookings; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_space_bookings" ON public.task_space_bookings FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_spaces tasks readers read task_spaces; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_spaces" ON public.task_spaces FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: task_stages tasks readers read task_stages; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read task_stages" ON public.task_stages FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: tasks tasks readers read tasks; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "tasks readers read tasks" ON public.tasks FOR SELECT USING (public.can_read_tasks(group_id));


--
-- Name: SCHEMA auth; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT USAGE ON SCHEMA auth TO geas_auth;


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO authenticated;


--
-- Name: FUNCTION uid(); Type: ACL; Schema: auth; Owner: -
--

REVOKE ALL ON FUNCTION auth.uid() FROM PUBLIC;
GRANT ALL ON FUNCTION auth.uid() TO authenticated;
GRANT ALL ON FUNCTION auth.uid() TO geas_auth;


--
-- Name: FUNCTION account_balance_before(p_account_id uuid, p_date date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.account_balance_before(p_account_id uuid, p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.account_balance_before(p_account_id uuid, p_date date) TO authenticated;


--
-- Name: FUNCTION account_snapshot(p_account_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.account_snapshot(p_account_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION add_associate_movement(p_associate_id uuid, p_date date, p_kind public.associate_movement_kind, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.add_associate_movement(p_associate_id uuid, p_date date, p_kind public.associate_movement_kind, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_associate_movement(p_associate_id uuid, p_date date, p_kind public.associate_movement_kind, p_reason text) TO authenticated;


--
-- Name: FUNCTION add_entry_attachment(p_entry_id uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.add_entry_attachment(p_entry_id uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.add_entry_attachment(p_entry_id uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes bigint) TO authenticated;


--
-- Name: FUNCTION admin_add_member(p_group_id uuid, p_email text, p_finance_role public.module_role, p_inventory_role public.module_role, p_associates_role public.module_role, p_tasks_role public.module_role); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_add_member(p_group_id uuid, p_email text, p_finance_role public.module_role, p_inventory_role public.module_role, p_associates_role public.module_role, p_tasks_role public.module_role) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_add_member(p_group_id uuid, p_email text, p_finance_role public.module_role, p_inventory_role public.module_role, p_associates_role public.module_role, p_tasks_role public.module_role) TO authenticated;


--
-- Name: FUNCTION admin_bootstrap_group(p_admin_email text, p_group_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_bootstrap_group(p_admin_email text, p_group_name text) FROM PUBLIC;


--
-- Name: FUNCTION admin_link_member_associate(p_group_id uuid, p_user_id uuid, p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_link_member_associate(p_group_id uuid, p_user_id uuid, p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_link_member_associate(p_group_id uuid, p_user_id uuid, p_associate_id uuid) TO authenticated;


--
-- Name: FUNCTION admin_remove_member(p_group_id uuid, p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_remove_member(p_group_id uuid, p_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_remove_member(p_group_id uuid, p_user_id uuid) TO authenticated;


--
-- Name: FUNCTION admin_set_module_role(p_group_id uuid, p_user_id uuid, p_module text, p_role public.module_role); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.admin_set_module_role(p_group_id uuid, p_user_id uuid, p_module text, p_role public.module_role) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_set_module_role(p_group_id uuid, p_user_id uuid, p_module text, p_role public.module_role) TO authenticated;


--
-- Name: FUNCTION append_entry_note(p_existing text, p_line text, p_max integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.append_entry_note(p_existing text, p_line text, p_max integer) FROM PUBLIC;


--
-- Name: FUNCTION associate_audience_of(p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associate_audience_of(p_associate_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION associate_function_snapshot(p_function_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associate_function_snapshot(p_function_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION associate_quarantined(p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associate_quarantined(p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associate_quarantined(p_associate_id uuid) TO authenticated;


--
-- Name: FUNCTION associate_snapshot(p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associate_snapshot(p_associate_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION associate_undo_review(p_id uuid, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associate_undo_review(p_id uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associate_undo_review(p_id uuid, p_reason text) TO authenticated;


--
-- Name: FUNCTION associates_add_function(p_associate_id uuid, p_kind public.associate_function_kind, p_title text, p_started_on date, p_section_id uuid, p_elected boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_add_function(p_associate_id uuid, p_kind public.associate_function_kind, p_title text, p_started_on date, p_section_id uuid, p_elected boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_add_function(p_associate_id uuid, p_kind public.associate_function_kind, p_title text, p_started_on date, p_section_id uuid, p_elected boolean) TO authenticated;


--
-- Name: FUNCTION associates_bulk_edit(p_group_id uuid, p_ids uuid[], p_operation text, p_section_id uuid, p_patrol_id uuid, p_date date, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_bulk_edit(p_group_id uuid, p_ids uuid[], p_operation text, p_section_id uuid, p_patrol_id uuid, p_date date, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_bulk_edit(p_group_id uuid, p_ids uuid[], p_operation text, p_section_id uuid, p_patrol_id uuid, p_date date, p_reason text) TO authenticated;


--
-- Name: FUNCTION associates_cancel_deletion(p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_cancel_deletion(p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_cancel_deletion(p_associate_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_check_details(p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_check_details(p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) FROM PUBLIC;


--
-- Name: FUNCTION associates_check_function_section(p_group_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_current uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_check_function_section(p_group_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_current uuid) FROM PUBLIC;


--
-- Name: FUNCTION associates_check_placement(p_group_id uuid, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_check_placement(p_group_id uuid, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION associates_contributor_review(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_contributor_review() FROM PUBLIC;


--
-- Name: FUNCTION associates_contributor_touch(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_contributor_touch() FROM PUBLIC;


--
-- Name: FUNCTION associates_correct_entry(p_associate_id uuid, p_date date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_correct_entry(p_associate_id uuid, p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_correct_entry(p_associate_id uuid, p_date date) TO authenticated;


--
-- Name: FUNCTION associates_create(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_create(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_create(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) TO authenticated;


--
-- Name: FUNCTION associates_create_quick(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_create_quick(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_create_quick(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) TO authenticated;


--
-- Name: FUNCTION associates_delete_function(p_function_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_delete_function(p_function_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_delete_function(p_function_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_end_function(p_function_id uuid, p_ended_on date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_end_function(p_function_id uuid, p_ended_on date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_end_function(p_function_id uuid, p_ended_on date) TO authenticated;


--
-- Name: FUNCTION associates_follow_audience(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_follow_audience() FROM PUBLIC;


--
-- Name: FUNCTION associates_function_taken(p_associate_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_except uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_function_taken(p_associate_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_except uuid) FROM PUBLIC;


--
-- Name: FUNCTION associates_leave(p_associate_id uuid, p_date date, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_leave(p_associate_id uuid, p_date date, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_leave(p_associate_id uuid, p_date date, p_reason text) TO authenticated;


--
-- Name: FUNCTION associates_move(p_associate_id uuid, p_date date, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_move(p_associate_id uuid, p_date date, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_move(p_associate_id uuid, p_date date, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_my_control_directorates(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_my_control_directorates(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_my_control_directorates(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_next_branch(p_branch public.scout_branch); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_next_branch(p_branch public.scout_branch) FROM PUBLIC;


--
-- Name: FUNCTION associates_purge_due(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_purge_due() FROM PUBLIC;


--
-- Name: FUNCTION associates_quarantine(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_quarantine(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_quarantine(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_quarantined_names(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_quarantined_names(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_quarantined_names(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_rejoin(p_associate_id uuid, p_date date, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_rejoin(p_associate_id uuid, p_date date, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_rejoin(p_associate_id uuid, p_date date, p_reason text) TO authenticated;


--
-- Name: FUNCTION associates_request_deletion(p_associate_id uuid, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_request_deletion(p_associate_id uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_request_deletion(p_associate_id uuid, p_reason text) TO authenticated;


--
-- Name: FUNCTION associates_review(p_group_id uuid, p_associate_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_review(p_group_id uuid, p_associate_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_review(p_group_id uuid, p_associate_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION associates_role_of(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_role_of(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_role_of(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_section_alert_rows(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_section_alert_rows(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_section_alert_rows(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_section_star_rows(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_section_star_rows(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_section_star_rows(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_seed_control_items(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_seed_control_items(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_seed_control_items(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_set_transition(p_associate_id uuid, p_date date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_set_transition(p_associate_id uuid, p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_set_transition(p_associate_id uuid, p_date date) TO authenticated;


--
-- Name: FUNCTION associates_sync_active(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_sync_active() FROM PUBLIC;


--
-- Name: FUNCTION associates_update(p_associate_id uuid, p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text, p_registration public.associate_registration, p_nickname text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_update(p_associate_id uuid, p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text, p_registration public.associate_registration, p_nickname text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_update(p_associate_id uuid, p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text, p_registration public.associate_registration, p_nickname text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) TO authenticated;


--
-- Name: FUNCTION associates_update_function(p_function_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_started_on date, p_ended_on date, p_elected boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.associates_update_function(p_function_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_started_on date, p_ended_on date, p_elected boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_update_function(p_function_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_started_on date, p_ended_on date, p_elected boolean) TO authenticated;


--
-- Name: FUNCTION audit_actor_label(p_group_id uuid, p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.audit_actor_label(p_group_id uuid, p_user_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_actor_label(p_group_id uuid, p_user_id uuid) TO authenticated;


--
-- Name: FUNCTION audit_actors(p_group_id uuid, p_module text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.audit_actors(p_group_id uuid, p_module text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_actors(p_group_id uuid, p_module text) TO authenticated;


--
-- Name: FUNCTION audit_log(p_group_id uuid, p_module text, p_entity_type text, p_entity_id text, p_actor uuid, p_from date, p_to date, p_before bigint, p_limit integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.audit_log(p_group_id uuid, p_module text, p_entity_type text, p_entity_id text, p_actor uuid, p_from date, p_to date, p_before bigint, p_limit integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.audit_log(p_group_id uuid, p_module text, p_entity_type text, p_entity_id text, p_actor uuid, p_from date, p_to date, p_before bigint, p_limit integer) TO authenticated;


--
-- Name: FUNCTION bulk_audit_entries(p_group_id uuid, p_before jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.bulk_audit_entries(p_group_id uuid, p_before jsonb) FROM PUBLIC;


--
-- Name: FUNCTION bulk_ids(p_ids uuid[], p_what text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.bulk_ids(p_ids uuid[], p_what text) FROM PUBLIC;


--
-- Name: FUNCTION bulk_lock_entries(p_group_id uuid, p_entry_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.bulk_lock_entries(p_group_id uuid, p_entry_ids uuid[]) FROM PUBLIC;


--
-- Name: FUNCTION bulk_snapshots(p_entry_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.bulk_snapshots(p_entry_ids uuid[]) FROM PUBLIC;


--
-- Name: FUNCTION can_admin_finance(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_admin_finance(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_admin_finance(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_delete_attachment_object(p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_delete_attachment_object(p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_delete_attachment_object(p_name text) TO authenticated;


--
-- Name: FUNCTION can_edit_group(requested_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_edit_group(requested_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_edit_group(requested_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_edit_inventory(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_edit_inventory(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_edit_inventory(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_manage_associates(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_manage_associates(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_manage_associates(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_manage_inventory(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_manage_inventory(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_manage_inventory(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_manage_tasks(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_manage_tasks(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_manage_tasks(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_read_associates(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_read_associates(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_associates(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_read_attachment_object(p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_read_attachment_object(p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_attachment_object(p_name text) TO authenticated;


--
-- Name: FUNCTION can_read_audit(p_group_id uuid, p_module text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_read_audit(p_group_id uuid, p_module text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_audit(p_group_id uuid, p_module text) TO authenticated;


--
-- Name: FUNCTION can_read_finance(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_read_finance(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_finance(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_read_inventory(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_read_inventory(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_inventory(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_read_tasks(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_read_tasks(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_read_tasks(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_write_associates(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_write_associates(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_write_associates(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_write_attachment_object(p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_write_attachment_object(p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_write_attachment_object(p_name text) TO authenticated;


--
-- Name: FUNCTION can_write_finance(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_write_finance(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_write_finance(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION can_write_tasks(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.can_write_tasks(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_write_tasks(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION category_sells_items(p_category_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.category_sells_items(p_category_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.category_sells_items(p_category_id uuid) TO authenticated;


--
-- Name: FUNCTION category_snapshot(p_category_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.category_snapshot(p_category_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION category_subtree(p_category_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.category_subtree(p_category_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION check_category_kind_fits(p_ids uuid[], p_kind public.category_kind); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.check_category_kind_fits(p_ids uuid[], p_kind public.category_kind) FROM PUBLIC;


--
-- Name: TABLE categories; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.categories TO authenticated;


--
-- Name: FUNCTION check_category_parent(p_group_id uuid, p_parent_id uuid, p_height integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.check_category_parent(p_group_id uuid, p_parent_id uuid, p_height integer) FROM PUBLIC;


--
-- Name: FUNCTION client_submission_allowed(p_group_id uuid, p_kind text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.client_submission_allowed(p_group_id uuid, p_kind text) FROM PUBLIC;


--
-- Name: FUNCTION client_submission_record(p_group_id uuid, p_client_key uuid, p_kind text, p_result_id text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.client_submission_record(p_group_id uuid, p_client_key uuid, p_kind text, p_result_id text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.client_submission_record(p_group_id uuid, p_client_key uuid, p_kind text, p_result_id text) TO authenticated;


--
-- Name: FUNCTION client_submission_result(p_group_id uuid, p_client_key uuid, p_kind text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.client_submission_result(p_group_id uuid, p_client_key uuid, p_kind text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.client_submission_result(p_group_id uuid, p_client_key uuid, p_kind text) TO authenticated;


--
-- Name: FUNCTION cnpj_valid(p text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.cnpj_valid(p text) TO authenticated;


--
-- Name: FUNCTION confirm_fee_suggestions(p_items jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.confirm_fee_suggestions(p_items jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.confirm_fee_suggestions(p_items jsonb) TO authenticated;


--
-- Name: FUNCTION control_item_applies(p_item_id uuid, p_audience public.control_audience); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_item_applies(p_item_id uuid, p_audience public.control_audience) FROM PUBLIC;


--
-- Name: FUNCTION control_item_check(p_group_id uuid, p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_item_check(p_group_id uuid, p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer) FROM PUBLIC;


--
-- Name: FUNCTION control_item_create(p_group_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_value_kind public.control_value_kind, p_allow_no boolean); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.control_item_create(p_group_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_value_kind public.control_value_kind, p_allow_no boolean) TO authenticated;


--
-- Name: FUNCTION control_item_place(p_item_id uuid, p_position integer, p_directorate public.directorate); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_item_place(p_item_id uuid, p_position integer, p_directorate public.directorate) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_item_place(p_item_id uuid, p_position integer, p_directorate public.directorate) TO authenticated;


--
-- Name: FUNCTION control_item_save_audiences(p_item_id uuid, p_group_id uuid, p_audiences jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_item_save_audiences(p_item_id uuid, p_group_id uuid, p_audiences jsonb) FROM PUBLIC;


--
-- Name: FUNCTION control_item_snapshot(p_item_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_item_snapshot(p_item_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION control_item_update(p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_active boolean, p_value_kind public.control_value_kind, p_allow_no boolean); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.control_item_update(p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_active boolean, p_value_kind public.control_value_kind, p_allow_no boolean) TO authenticated;


--
-- Name: FUNCTION control_items_renumber(p_group_id uuid, p_directorate public.directorate); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_items_renumber(p_group_id uuid, p_directorate public.directorate) FROM PUBLIC;


--
-- Name: FUNCTION control_items_seed(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_items_seed(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_items_seed(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION control_status_check(p_group_id uuid, p_item_id uuid, p_audience public.control_audience, p_who text, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer, OUT o_status public.control_status, OUT o_valid_until date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_check(p_group_id uuid, p_item_id uuid, p_audience public.control_audience, p_who text, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer, OUT o_status public.control_status, OUT o_valid_until date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_status_check(p_group_id uuid, p_item_id uuid, p_audience public.control_audience, p_who text, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer, OUT o_status public.control_status, OUT o_valid_until date) TO authenticated;


--
-- Name: FUNCTION control_status_clear(p_associate_id uuid, p_item_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_clear(p_associate_id uuid, p_item_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_status_clear(p_associate_id uuid, p_item_id uuid) TO authenticated;


--
-- Name: FUNCTION control_status_clear_relative(p_relative_id uuid, p_item_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_clear_relative(p_relative_id uuid, p_item_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_status_clear_relative(p_relative_id uuid, p_item_id uuid) TO authenticated;


--
-- Name: FUNCTION control_status_set(p_associate_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_set(p_associate_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_status_set(p_associate_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer) TO authenticated;


--
-- Name: FUNCTION control_status_set_relative(p_relative_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_set_relative(p_relative_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_status_set_relative(p_relative_id uuid, p_item_id uuid, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer) TO authenticated;


--
-- Name: FUNCTION control_status_snapshot(p_associate_id uuid, p_item_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_snapshot(p_associate_id uuid, p_item_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION control_status_snapshot_relative(p_relative_id uuid, p_item_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_snapshot_relative(p_relative_id uuid, p_item_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION control_status_standardize(p_item_id uuid, p_people jsonb, p_status public.control_status, p_status_date date, p_valid_until date, p_value_year integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_status_standardize(p_item_id uuid, p_people jsonb, p_status public.control_status, p_status_date date, p_valid_until date, p_value_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.control_status_standardize(p_item_id uuid, p_people jsonb, p_status public.control_status, p_status_date date, p_valid_until date, p_value_year integer) TO authenticated;


--
-- Name: FUNCTION control_statuses_drop_audience(p_item_id uuid, p_audience public.control_audience); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_statuses_drop_audience(p_item_id uuid, p_audience public.control_audience) FROM PUBLIC;


--
-- Name: FUNCTION control_statuses_init(p_group_id uuid, p_associate_id uuid, p_relative_id uuid, p_audience public.control_audience); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_statuses_init(p_group_id uuid, p_associate_id uuid, p_relative_id uuid, p_audience public.control_audience) FROM PUBLIC;


--
-- Name: FUNCTION control_statuses_init_audience(p_item_id uuid, p_audience public.control_audience); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.control_statuses_init_audience(p_item_id uuid, p_audience public.control_audience) FROM PUBLIC;


--
-- Name: FUNCTION cpf_valid(p text); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.cpf_valid(p text) TO authenticated;


--
-- Name: FUNCTION create_account(p_group_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_account(p_group_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_account(p_group_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) TO authenticated;


--
-- Name: FUNCTION create_category(p_group_id uuid, p_parent_id uuid, p_name text, p_ledger_code text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_category(p_group_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_category(p_group_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) TO authenticated;


--
-- Name: FUNCTION create_debt_lines(p_group_id uuid, p_debt_date date, p_lines jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_debt_lines(p_group_id uuid, p_debt_date date, p_lines jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_debt_lines(p_group_id uuid, p_debt_date date, p_lines jsonb) TO authenticated;


--
-- Name: FUNCTION create_entries_from_statement_lines(p_items jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_entries_from_statement_lines(p_items jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_entries_from_statement_lines(p_items jsonb) TO authenticated;


--
-- Name: FUNCTION create_entry_from_statement_line(p_statement_line_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_entry_from_statement_line(p_statement_line_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_entry_from_statement_line(p_statement_line_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_notes text) TO authenticated;


--
-- Name: FUNCTION create_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION create_patrol(p_section_id uuid, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_patrol(p_section_id uuid, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_patrol(p_section_id uuid, p_name text) TO authenticated;


--
-- Name: FUNCTION create_payment_method(p_group_id uuid, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_payment_method(p_group_id uuid, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_payment_method(p_group_id uuid, p_name text) TO authenticated;


--
-- Name: FUNCTION create_quick_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_total_cents bigint, p_category_id uuid, p_description text, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_quick_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_total_cents bigint, p_category_id uuid, p_description text, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_quick_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_total_cents bigint, p_category_id uuid, p_description text, p_notes text) TO authenticated;


--
-- Name: FUNCTION create_section(p_group_id uuid, p_branch public.scout_branch, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.create_section(p_group_id uuid, p_branch public.scout_branch, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.create_section(p_group_id uuid, p_branch public.scout_branch, p_name text) TO authenticated;


--
-- Name: FUNCTION debt_money(p_cents bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.debt_money(p_cents bigint) FROM PUBLIC;


--
-- Name: FUNCTION debt_paid_cents(p_debt_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.debt_paid_cents(p_debt_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.debt_paid_cents(p_debt_id uuid) TO authenticated;


--
-- Name: FUNCTION debt_rows(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.debt_rows(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.debt_rows(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION debt_settle_fee(p_debt_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.debt_settle_fee(p_debt_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION debt_snapshot(p_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.debt_snapshot(p_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION delete_associate_movement(p_movement_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_associate_movement(p_movement_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_associate_movement(p_movement_id uuid) TO authenticated;


--
-- Name: FUNCTION delete_debt(p_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_debt(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_debt(p_id uuid) TO authenticated;


--
-- Name: FUNCTION delete_entry_attachment(p_attachment_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_entry_attachment(p_attachment_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_entry_attachment(p_attachment_id uuid) TO authenticated;


--
-- Name: FUNCTION delete_import_profile(p_profile_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_import_profile(p_profile_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_import_profile(p_profile_id uuid) TO authenticated;


--
-- Name: FUNCTION delete_ledger_entries(p_group_id uuid, p_entry_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION delete_ledger_entry(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_ledger_entry(p_entry_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_ledger_entry(p_entry_id uuid) TO authenticated;


--
-- Name: FUNCTION delete_statement_import(p_import_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.delete_statement_import(p_import_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.delete_statement_import(p_import_id uuid) TO authenticated;


--
-- Name: FUNCTION dissolve_reconciliation_sets(p_set_ids uuid[], p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.dissolve_reconciliation_sets(p_set_ids uuid[], p_reason text) FROM PUBLIC;


--
-- Name: FUNCTION donation_receipt_cancel(p_receipt_id uuid, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.donation_receipt_cancel(p_receipt_id uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.donation_receipt_cancel(p_receipt_id uuid, p_reason text) TO authenticated;


--
-- Name: FUNCTION donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_document text, p_amount_cents bigint, p_received_on date, p_payment_kind text, p_payment_other text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_document text, p_amount_cents bigint, p_received_on date, p_payment_kind text, p_payment_other text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_document text, p_amount_cents bigint, p_received_on date, p_payment_kind text, p_payment_other text) TO authenticated;


--
-- Name: FUNCTION donation_signature_set(p_group_id uuid, p_president_name text, p_president_cpf text, p_png bytea); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.donation_signature_set(p_group_id uuid, p_president_name text, p_president_cpf text, p_png bytea) FROM PUBLIC;
GRANT ALL ON FUNCTION public.donation_signature_set(p_group_id uuid, p_president_name text, p_president_cpf text, p_png bytea) TO authenticated;


--
-- Name: FUNCTION donation_waiver_remove(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.donation_waiver_remove(p_entry_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.donation_waiver_remove(p_entry_id uuid) TO authenticated;


--
-- Name: FUNCTION donation_waiver_set(p_entry_id uuid, p_donor_name text, p_donor_cnpj text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.donation_waiver_set(p_entry_id uuid, p_donor_name text, p_donor_cnpj text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.donation_waiver_set(p_entry_id uuid, p_donor_name text, p_donor_cnpj text) TO authenticated;


--
-- Name: FUNCTION entry_debt_lines(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.entry_debt_lines(p_entry_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.entry_debt_lines(p_entry_id uuid) TO authenticated;


--
-- Name: FUNCTION entry_external_ids(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.entry_external_ids(p_entry_id uuid) TO authenticated;


--
-- Name: FUNCTION entry_split_preserve_document_on_move(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.entry_split_preserve_document_on_move() FROM PUBLIC;


--
-- Name: FUNCTION fallback_account(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.fallback_account(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION fee_category_ids(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.fee_category_ids(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION fee_month_cents(p_associate_id uuid, p_year integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.fee_month_cents(p_associate_id uuid, p_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.fee_month_cents(p_associate_id uuid, p_year integer) TO authenticated;


--
-- Name: FUNCTION fee_record_snapshot(p_record_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.fee_record_snapshot(p_record_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION fee_sibling_rank(p_associate_id uuid, p_year integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.fee_sibling_rank(p_associate_id uuid, p_year integer) FROM PUBLIC;


--
-- Name: FUNCTION finance_role_of(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.finance_role_of(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.finance_role_of(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION finance_sale_lots(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.finance_sale_lots(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.finance_sale_lots(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION flag_ledger_entries_for_review(p_group_id uuid, p_entry_ids uuid[], p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.flag_ledger_entries_for_review(p_group_id uuid, p_entry_ids uuid[], p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.flag_ledger_entries_for_review(p_group_id uuid, p_entry_ids uuid[], p_reason text) TO authenticated;


--
-- Name: FUNCTION group_users(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.group_users(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_users(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION groups_seed_control_items(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.groups_seed_control_items() FROM PUBLIC;


--
-- Name: FUNCTION ignore_statement_line(p_id uuid, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ignore_statement_line(p_id uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ignore_statement_line(p_id uuid, p_reason text) TO authenticated;


--
-- Name: FUNCTION ignore_statement_lines(p_ids uuid[], p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ignore_statement_lines(p_ids uuid[], p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ignore_statement_lines(p_ids uuid[], p_reason text) TO authenticated;


--
-- Name: FUNCTION import_batch(p_group_id uuid, p_files jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) TO authenticated;


--
-- Name: FUNCTION import_cited_associate(p_group_id uuid, p_row jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_cited_associate(p_group_id uuid, p_row jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_control_items(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_control_items(p_group_id uuid, p_rows jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.import_control_items(p_group_id uuid, p_rows jsonb) TO authenticated;


--
-- Name: FUNCTION import_control_relative(p_group_id uuid, p_row jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_control_relative(p_group_id uuid, p_row jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_controls(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_controls(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_date(p_row jsonb, p_key text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_date(p_row jsonb, p_key text) FROM PUBLIC;


--
-- Name: FUNCTION import_find_associate(p_group_id uuid, p_id uuid, p_name text, p_birth date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_find_associate(p_group_id uuid, p_id uuid, p_name text, p_birth date) FROM PUBLIC;


--
-- Name: FUNCTION import_functions(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_functions(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_inventory_family(p_group_id uuid, p_code text, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_inventory_family(p_group_id uuid, p_code text, p_name text) FROM PUBLIC;


--
-- Name: FUNCTION import_inventory_location(p_group_id uuid, p_path text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_inventory_location(p_group_id uuid, p_path text) FROM PUBLIC;


--
-- Name: FUNCTION import_inventory_lots(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_inventory_lots(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_inventory_material(p_group_id uuid, p_row jsonb, p_tracking public.inventory_tracking); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_inventory_material(p_group_id uuid, p_row jsonb, p_tracking public.inventory_tracking) FROM PUBLIC;


--
-- Name: FUNCTION import_inventory_units(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_inventory_units(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_inventory_wipe(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_inventory_wipe(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION import_ledger_entries(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_ledger_entries(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_ledger_entries_guard(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_ledger_entries_guard(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION import_life(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_life(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_name_key(p_text text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_name_key(p_text text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.import_name_key(p_text text) TO authenticated;


--
-- Name: FUNCTION import_patrol(p_section_id uuid, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_patrol(p_section_id uuid, p_name text) FROM PUBLIC;


--
-- Name: FUNCTION import_people(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_people(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_relatives(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_relatives(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_section(p_group_id uuid, p_branch public.scout_branch, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_section(p_group_id uuid, p_branch public.scout_branch, p_name text) FROM PUBLIC;


--
-- Name: FUNCTION import_section_by_name(p_group_id uuid, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_section_by_name(p_group_id uuid, p_name text) FROM PUBLIC;


--
-- Name: FUNCTION import_sections(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_sections(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_statement_lines(p_account_id uuid, p_profile_id uuid, p_profile_settings jsonb, p_file_name text, p_period_from date, p_period_to date, p_opening_balance_cents bigint, p_closing_balance_cents bigint, p_lines jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_statement_lines(p_account_id uuid, p_profile_id uuid, p_profile_settings jsonb, p_file_name text, p_period_from date, p_period_to date, p_opening_balance_cents bigint, p_closing_balance_cents bigint, p_lines jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.import_statement_lines(p_account_id uuid, p_profile_id uuid, p_profile_settings jsonb, p_file_name text, p_period_from date, p_period_to date, p_opening_balance_cents bigint, p_closing_balance_cents bigint, p_lines jsonb) TO authenticated;


--
-- Name: FUNCTION import_task_events(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_task_events(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_task_new_areas(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_task_new_areas(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_task_plans(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_task_plans(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_task_responsible_aliases(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_task_responsible_aliases(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_tasks(p_group_id uuid, p_rows jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_tasks(p_group_id uuid, p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION import_text(p_row jsonb, p_key text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.import_text(p_row jsonb, p_key text) FROM PUBLIC;


--
-- Name: FUNCTION inventory_add_lot(p_material_id uuid, p_location_id uuid, p_quantity integer, p_condition public.inventory_condition, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text, p_for_sale boolean, p_sale_price_cents bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_add_lot(p_material_id uuid, p_location_id uuid, p_quantity integer, p_condition public.inventory_condition, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text, p_for_sale boolean, p_sale_price_cents bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_add_lot(p_material_id uuid, p_location_id uuid, p_quantity integer, p_condition public.inventory_condition, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text, p_for_sale boolean, p_sale_price_cents bigint) TO authenticated;


--
-- Name: FUNCTION inventory_add_unit(p_material_id uuid, p_location_id uuid, p_tag text, p_legacy_code text, p_description text, p_condition public.inventory_condition, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_add_unit(p_material_id uuid, p_location_id uuid, p_tag text, p_legacy_code text, p_description text, p_condition public.inventory_condition, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_add_unit(p_material_id uuid, p_location_id uuid, p_tag text, p_legacy_code text, p_description text, p_condition public.inventory_condition, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_adjust_lot(p_lot_id uuid, p_quantity integer, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_adjust_lot(p_lot_id uuid, p_quantity integer, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_adjust_lot(p_lot_id uuid, p_quantity integer, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_bulk(p_group_id uuid, p_action text, p_targets jsonb, p_args jsonb, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_bulk(p_group_id uuid, p_action text, p_targets jsonb, p_args jsonb, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_bulk(p_group_id uuid, p_action text, p_targets jsonb, p_args jsonb, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_check_location(p_group_id uuid, p_location_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_check_location(p_group_id uuid, p_location_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION inventory_check_tag(p_group_id uuid, p_material_id uuid, p_unit_id uuid, p_tag text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_check_tag(p_group_id uuid, p_material_id uuid, p_unit_id uuid, p_tag text) FROM PUBLIC;


--
-- Name: TABLE inventory_lots; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_lots TO authenticated;


--
-- Name: FUNCTION inventory_lock_lot(p_lot_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_lock_lot(p_lot_id uuid) FROM PUBLIC;


--
-- Name: TABLE inventory_units; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_units TO authenticated;


--
-- Name: FUNCTION inventory_lock_unit(p_unit_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_lock_unit(p_unit_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION inventory_log(p_group_id uuid, p_kind public.inventory_movement_kind, p_material_id uuid, p_lot_id uuid, p_unit_id uuid, p_quantity integer, p_from_location uuid, p_to_location uuid, p_from_condition public.inventory_condition, p_to_condition public.inventory_condition, p_reason public.inventory_write_off_reason, p_notes text, p_details jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_log(p_group_id uuid, p_kind public.inventory_movement_kind, p_material_id uuid, p_lot_id uuid, p_unit_id uuid, p_quantity integer, p_from_location uuid, p_to_location uuid, p_from_condition public.inventory_condition, p_to_condition public.inventory_condition, p_reason public.inventory_write_off_reason, p_notes text, p_details jsonb) FROM PUBLIC;


--
-- Name: FUNCTION inventory_matching_lot(p_material_id uuid, p_location_id uuid, p_condition public.inventory_condition, p_expires_on date, p_variant text, p_except uuid, p_for_sale boolean, p_sale_price_cents bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_matching_lot(p_material_id uuid, p_location_id uuid, p_condition public.inventory_condition, p_expires_on date, p_variant text, p_except uuid, p_for_sale boolean, p_sale_price_cents bigint) FROM PUBLIC;


--
-- Name: FUNCTION inventory_merged_value(p_value bigint, p_quantity integer, p_added_value bigint, p_added integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_merged_value(p_value bigint, p_quantity integer, p_added_value bigint, p_added integer) FROM PUBLIC;


--
-- Name: FUNCTION inventory_next_location_position(p_group_id uuid, p_parent_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_next_location_position(p_group_id uuid, p_parent_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION inventory_next_tag(p_family_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_next_tag(p_family_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_next_tag(p_family_id uuid) TO authenticated;


--
-- Name: FUNCTION inventory_order_materials(p_location_id uuid, p_material_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_order_materials(p_location_id uuid, p_material_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_order_materials(p_location_id uuid, p_material_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION inventory_place_location(p_id uuid, p_target uuid, p_place text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_place_location(p_id uuid, p_target uuid, p_place text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_place_location(p_id uuid, p_target uuid, p_place text) TO authenticated;


--
-- Name: FUNCTION inventory_quick(p_action text, p_args jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_quick(p_action text, p_args jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_quick(p_action text, p_args jsonb) TO authenticated;


--
-- Name: FUNCTION inventory_record_count(p_material_id uuid, p_location_id uuid, p_year integer, p_quantity integer, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_record_count(p_material_id uuid, p_location_id uuid, p_year integer, p_quantity integer, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_record_count(p_material_id uuid, p_location_id uuid, p_year integer, p_quantity integer, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_review_movements(p_group_id uuid, p_ids bigint[], p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_review_movements(p_group_id uuid, p_ids bigint[], p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_review_movements(p_group_id uuid, p_ids bigint[], p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_role_of(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_role_of(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_role_of(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION inventory_save_family(p_group_id uuid, p_id uuid, p_name text, p_code text, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_save_family(p_group_id uuid, p_id uuid, p_name text, p_code text, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_save_family(p_group_id uuid, p_id uuid, p_name text, p_code text, p_active boolean) TO authenticated;


--
-- Name: FUNCTION inventory_save_location(p_group_id uuid, p_id uuid, p_parent_id uuid, p_name text, p_description text, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_save_location(p_group_id uuid, p_id uuid, p_parent_id uuid, p_name text, p_description text, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_save_location(p_group_id uuid, p_id uuid, p_parent_id uuid, p_name text, p_description text, p_active boolean) TO authenticated;


--
-- Name: FUNCTION inventory_save_material(p_group_id uuid, p_id uuid, p_family_id uuid, p_name text, p_tracking public.inventory_tracking, p_consumable boolean, p_minimum_quantity integer, p_description text, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_save_material(p_group_id uuid, p_id uuid, p_family_id uuid, p_name text, p_tracking public.inventory_tracking, p_consumable boolean, p_minimum_quantity integer, p_description text, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_save_material(p_group_id uuid, p_id uuid, p_family_id uuid, p_name text, p_tracking public.inventory_tracking, p_consumable boolean, p_minimum_quantity integer, p_description text, p_active boolean) TO authenticated;


--
-- Name: FUNCTION inventory_set_lot_condition(p_lot_id uuid, p_condition public.inventory_condition, p_quantity integer, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_set_lot_condition(p_lot_id uuid, p_condition public.inventory_condition, p_quantity integer, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_set_lot_condition(p_lot_id uuid, p_condition public.inventory_condition, p_quantity integer, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_set_lot_sale(p_lot_id uuid, p_for_sale boolean, p_sale_price_cents bigint, p_quantity integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_set_lot_sale(p_lot_id uuid, p_for_sale boolean, p_sale_price_cents bigint, p_quantity integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_set_lot_sale(p_lot_id uuid, p_for_sale boolean, p_sale_price_cents bigint, p_quantity integer) TO authenticated;


--
-- Name: FUNCTION inventory_set_unit_condition(p_unit_id uuid, p_condition public.inventory_condition, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_set_unit_condition(p_unit_id uuid, p_condition public.inventory_condition, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_set_unit_condition(p_unit_id uuid, p_condition public.inventory_condition, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_split_lot(p_lot public.inventory_lots, p_quantity integer, p_location_id uuid, p_condition public.inventory_condition); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_split_lot(p_lot public.inventory_lots, p_quantity integer, p_location_id uuid, p_condition public.inventory_condition) FROM PUBLIC;


--
-- Name: FUNCTION inventory_split_lot(p_lot public.inventory_lots, p_quantity integer, p_location_id uuid, p_condition public.inventory_condition, p_for_sale boolean, p_sale_price_cents bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_split_lot(p_lot public.inventory_lots, p_quantity integer, p_location_id uuid, p_condition public.inventory_condition, p_for_sale boolean, p_sale_price_cents bigint) FROM PUBLIC;


--
-- Name: FUNCTION inventory_transfer_lot(p_lot_id uuid, p_to_location_id uuid, p_quantity integer, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_transfer_lot(p_lot_id uuid, p_to_location_id uuid, p_quantity integer, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_transfer_lot(p_lot_id uuid, p_to_location_id uuid, p_quantity integer, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_transfer_unit(p_unit_id uuid, p_to_location_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_transfer_unit(p_unit_id uuid, p_to_location_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_transfer_unit(p_unit_id uuid, p_to_location_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_undo_review(p_id bigint, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_undo_review(p_id bigint, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_undo_review(p_id bigint, p_reason text) TO authenticated;


--
-- Name: FUNCTION inventory_update_lot(p_lot_id uuid, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_update_lot(p_lot_id uuid, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_update_lot(p_lot_id uuid, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text) TO authenticated;


--
-- Name: FUNCTION inventory_update_unit(p_unit_id uuid, p_tag text, p_legacy_code text, p_description text, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_update_unit(p_unit_id uuid, p_tag text, p_legacy_code text, p_description text, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_update_unit(p_unit_id uuid, p_tag text, p_legacy_code text, p_description text, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_write_off_lot(p_lot_id uuid, p_quantity integer, p_reason public.inventory_write_off_reason, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_write_off_lot(p_lot_id uuid, p_quantity integer, p_reason public.inventory_write_off_reason, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_write_off_lot(p_lot_id uuid, p_quantity integer, p_reason public.inventory_write_off_reason, p_notes text) TO authenticated;


--
-- Name: FUNCTION inventory_write_off_unit(p_unit_id uuid, p_reason public.inventory_write_off_reason, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.inventory_write_off_unit(p_unit_id uuid, p_reason public.inventory_write_off_reason, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.inventory_write_off_unit(p_unit_id uuid, p_reason public.inventory_write_off_reason, p_notes text) TO authenticated;


--
-- Name: FUNCTION is_any_module_admin(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_any_module_admin(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_any_module_admin(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION ledger_entries_contributor_review(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ledger_entries_contributor_review() FROM PUBLIC;


--
-- Name: FUNCTION ledger_entry_history(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ledger_entry_history(p_entry_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ledger_entry_history(p_entry_id uuid) TO authenticated;


--
-- Name: FUNCTION ledger_entry_receipt_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ledger_entry_receipt_guard() FROM PUBLIC;


--
-- Name: FUNCTION ledger_entry_reconciliation_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ledger_entry_reconciliation_guard() FROM PUBLIC;


--
-- Name: FUNCTION ledger_entry_snapshot(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ledger_entry_snapshot(p_entry_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION ledger_entry_undo_review(p_id uuid, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ledger_entry_undo_review(p_id uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ledger_entry_undo_review(p_id uuid, p_reason text) TO authenticated;


--
-- Name: TABLE associates; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associates TO authenticated;


--
-- Name: FUNCTION life_associate_for_edit(p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_associate_for_edit(p_associate_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION life_event_delete(p_event_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_event_delete(p_event_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_event_delete(p_event_id uuid) TO authenticated;


--
-- Name: FUNCTION life_event_save(p_associate_id uuid, p_event_id uuid, p_date date, p_title text, p_description text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_event_save(p_associate_id uuid, p_event_id uuid, p_date date, p_title text, p_description text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_event_save(p_associate_id uuid, p_event_id uuid, p_date date, p_title text, p_description text) TO authenticated;


--
-- Name: FUNCTION life_exclusion_delete(p_exclusion_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_exclusion_delete(p_exclusion_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_exclusion_delete(p_exclusion_id uuid) TO authenticated;


--
-- Name: FUNCTION life_exclusion_save(p_associate_id uuid, p_exclusion_id uuid, p_started_on date, p_ended_on date, p_reason text, p_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_exclusion_save(p_associate_id uuid, p_exclusion_id uuid, p_started_on date, p_ended_on date, p_reason text, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_exclusion_save(p_associate_id uuid, p_exclusion_id uuid, p_started_on date, p_ended_on date, p_reason text, p_note text) TO authenticated;


--
-- Name: FUNCTION life_expected_branch(p_associate_id uuid, p_branch public.scout_branch, p_active boolean, p_on date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_expected_branch(p_associate_id uuid, p_branch public.scout_branch, p_active boolean, p_on date) FROM PUBLIC;


--
-- Name: FUNCTION life_follow(p_associate_id uuid, p_on date, p_expected public.scout_branch); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_follow(p_associate_id uuid, p_on date, p_expected public.scout_branch) FROM PUBLIC;


--
-- Name: FUNCTION life_follow_function(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_follow_function() FROM PUBLIC;


--
-- Name: FUNCTION life_follow_move(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_follow_move() FROM PUBLIC;


--
-- Name: FUNCTION life_follow_movement(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_follow_movement() FROM PUBLIC;


--
-- Name: FUNCTION life_notes_set(p_associate_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_notes_set(p_associate_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_notes_set(p_associate_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION life_period_check(p_associate_id uuid, p_branch public.scout_branch, p_started_on date, p_ended_on date, p_place text, p_except uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_period_check(p_associate_id uuid, p_branch public.scout_branch, p_started_on date, p_ended_on date, p_place text, p_except uuid) FROM PUBLIC;


--
-- Name: FUNCTION life_period_delete(p_period_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_period_delete(p_period_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_period_delete(p_period_id uuid) TO authenticated;


--
-- Name: FUNCTION life_period_save(p_associate_id uuid, p_period_id uuid, p_branch public.scout_branch, p_started_on date, p_ended_on date, p_place text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_period_save(p_associate_id uuid, p_period_id uuid, p_branch public.scout_branch, p_started_on date, p_ended_on date, p_place text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_period_save(p_associate_id uuid, p_period_id uuid, p_branch public.scout_branch, p_started_on date, p_ended_on date, p_place text) TO authenticated;


--
-- Name: FUNCTION life_period_snapshot(p_period_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_period_snapshot(p_period_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION life_period_switch(p_associate_id uuid, p_date date, p_branch public.scout_branch); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_period_switch(p_associate_id uuid, p_date date, p_branch public.scout_branch) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_period_switch(p_associate_id uuid, p_date date, p_branch public.scout_branch) TO authenticated;


--
-- Name: FUNCTION life_periods_add(p_associate_id uuid, p_periods jsonb, p_source text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_periods_add(p_associate_id uuid, p_periods jsonb, p_source text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_periods_add(p_associate_id uuid, p_periods jsonb, p_source text) TO authenticated;


--
-- Name: FUNCTION life_star_deliver(p_associate_id uuid, p_star integer, p_date date); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_star_deliver(p_associate_id uuid, p_star integer, p_date date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_star_deliver(p_associate_id uuid, p_star integer, p_date date) TO authenticated;


--
-- Name: FUNCTION life_star_set_branch(p_associate_id uuid, p_star integer, p_branch public.scout_branch); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.life_star_set_branch(p_associate_id uuid, p_star integer, p_branch public.scout_branch) FROM PUBLIC;
GRANT ALL ON FUNCTION public.life_star_set_branch(p_associate_id uuid, p_star integer, p_branch public.scout_branch) TO authenticated;


--
-- Name: FUNCTION link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION members_drop_if_empty(p_group_id uuid, p_user_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.members_drop_if_empty(p_group_id uuid, p_user_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION merge_ledger_entries(p_group_id uuid, p_split_ids uuid[], p_entry jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.merge_ledger_entries(p_group_id uuid, p_split_ids uuid[], p_entry jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.merge_ledger_entries(p_group_id uuid, p_split_ids uuid[], p_entry jsonb) TO authenticated;


--
-- Name: FUNCTION module_role_of(p_group_id uuid, p_module text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.module_role_of(p_group_id uuid, p_module text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.module_role_of(p_group_id uuid, p_module text) TO authenticated;


--
-- Name: FUNCTION move_ledger_entries_account(p_entry_ids uuid[], p_account_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.move_ledger_entries_account(p_entry_ids uuid[], p_account_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.move_ledger_entries_account(p_entry_ids uuid[], p_account_id uuid) TO authenticated;


--
-- Name: FUNCTION next_category_position(p_parent_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.next_category_position(p_parent_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION open_debts(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.open_debts(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.open_debts(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION patrol_snapshot(p_patrol_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.patrol_snapshot(p_patrol_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION payment_receipt_issue(p_entry_id uuid, p_payee_name text, p_payee_document text, p_amount_cents bigint, p_received_on date, p_description text, p_payment_kind text, p_payment_other text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.payment_receipt_issue(p_entry_id uuid, p_payee_name text, p_payee_document text, p_amount_cents bigint, p_received_on date, p_description text, p_payment_kind text, p_payment_other text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.payment_receipt_issue(p_entry_id uuid, p_payee_name text, p_payee_document text, p_amount_cents bigint, p_received_on date, p_description text, p_payment_kind text, p_payment_other text) TO authenticated;


--
-- Name: FUNCTION pioneer_init_controls(p_associate_id uuid, p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.pioneer_init_controls(p_associate_id uuid, p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION pioneer_init_controls_trigger(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.pioneer_init_controls_trigger() FROM PUBLIC;


--
-- Name: FUNCTION preview_statement_lines(p_account_id uuid, p_period_from date, p_period_to date, p_lines jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.preview_statement_lines(p_account_id uuid, p_period_from date, p_period_to date, p_lines jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.preview_statement_lines(p_account_id uuid, p_period_from date, p_period_to date, p_lines jsonb) TO authenticated;


--
-- Name: FUNCTION realized_by_month(p_group_id uuid, p_year integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.realized_by_month(p_group_id uuid, p_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.realized_by_month(p_group_id uuid, p_year integer) TO authenticated;


--
-- Name: FUNCTION receipt_number(p_number integer, p_year integer); Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON FUNCTION public.receipt_number(p_number integer, p_year integer) TO authenticated;


--
-- Name: FUNCTION registration_renew(p_request_id uuid, p_group_id uuid, p_associate_id uuid, p_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.registration_renew(p_request_id uuid, p_group_id uuid, p_associate_id uuid, p_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.registration_renew(p_request_id uuid, p_group_id uuid, p_associate_id uuid, p_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION registration_renewal_review(p_id uuid, p_decision text, p_validity date, p_year integer, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.registration_renewal_review(p_id uuid, p_decision text, p_validity date, p_year integer, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.registration_renewal_review(p_id uuid, p_decision text, p_validity date, p_year integer, p_reason text) TO authenticated;


--
-- Name: FUNCTION reject_reconciliation_suggestion(p_statement_line_id uuid, p_ledger_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.reject_reconciliation_suggestion(p_statement_line_id uuid, p_ledger_entry_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reject_reconciliation_suggestion(p_statement_line_id uuid, p_ledger_entry_id uuid) TO authenticated;


--
-- Name: FUNCTION relative_financial_candidate(p_associate_id uuid, p_except uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relative_financial_candidate(p_associate_id uuid, p_except uuid) FROM PUBLIC;


--
-- Name: FUNCTION relative_link_snapshot(p_link_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relative_link_snapshot(p_link_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION relatives_check_associate(p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_check_associate(p_associate_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION relatives_check_details(p_group_id uuid, p_name text, p_relative_associate_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_check_details(p_group_id uuid, p_name text, p_relative_associate_id uuid, p_notes text) FROM PUBLIC;


--
-- Name: FUNCTION relatives_check_kinship(p_kinship public.relative_kinship, p_kinship_note text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_check_kinship(p_kinship public.relative_kinship, p_kinship_note text) FROM PUBLIC;


--
-- Name: FUNCTION relatives_create(p_associate_id uuid, p_name text, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean, p_relative_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_create(p_associate_id uuid, p_name text, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean, p_relative_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.relatives_create(p_associate_id uuid, p_name text, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean, p_relative_associate_id uuid) TO authenticated;


--
-- Name: FUNCTION relatives_insert_link(p_group_id uuid, p_associate_id uuid, p_relative_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_insert_link(p_group_id uuid, p_associate_id uuid, p_relative_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) FROM PUBLIC;


--
-- Name: FUNCTION relatives_link(p_associate_id uuid, p_relative_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_link(p_associate_id uuid, p_relative_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.relatives_link(p_associate_id uuid, p_relative_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) TO authenticated;


--
-- Name: FUNCTION relatives_rename(p_relative_id uuid, p_name text, p_relative_associate_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_rename(p_relative_id uuid, p_name text, p_relative_associate_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.relatives_rename(p_relative_id uuid, p_name text, p_relative_associate_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION relatives_set_financial(p_link_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_set_financial(p_link_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.relatives_set_financial(p_link_id uuid) TO authenticated;


--
-- Name: FUNCTION relatives_unlink(p_link_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_unlink(p_link_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.relatives_unlink(p_link_id uuid) TO authenticated;


--
-- Name: FUNCTION relatives_update_link(p_link_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.relatives_update_link(p_link_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.relatives_update_link(p_link_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) TO authenticated;


--
-- Name: FUNCTION rename_import_profile(p_profile_id uuid, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.rename_import_profile(p_profile_id uuid, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.rename_import_profile(p_profile_id uuid, p_name text) TO authenticated;


--
-- Name: FUNCTION renumber_categories(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.renumber_categories(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION reopen_statement_line(p_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.reopen_statement_line(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reopen_statement_line(p_id uuid) TO authenticated;


--
-- Name: FUNCTION resolve_entry_account(p_group_id uuid, p_payment_method_id uuid, p_account_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.resolve_entry_account(p_group_id uuid, p_payment_method_id uuid, p_account_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION restore_split_documents(p_entry_id uuid, p_previous jsonb, p_preserve_manual boolean, p_preserve_invoice boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.restore_split_documents(p_entry_id uuid, p_previous jsonb, p_preserve_manual boolean, p_preserve_invoice boolean) FROM PUBLIC;


--
-- Name: FUNCTION revenue_invoice_file_splits(p_invoice_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.revenue_invoice_file_splits(p_invoice_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION revenue_invoice_file_splits_trigger(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.revenue_invoice_file_splits_trigger() FROM PUBLIC;


--
-- Name: FUNCTION revenue_invoice_group_save(p_group_id uuid, p_id uuid, p_name text, p_categories uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.revenue_invoice_group_save(p_group_id uuid, p_id uuid, p_name text, p_categories uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.revenue_invoice_group_save(p_group_id uuid, p_id uuid, p_name text, p_categories uuid[]) TO authenticated;


--
-- Name: FUNCTION revenue_invoice_register(p_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.revenue_invoice_register(p_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.revenue_invoice_register(p_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint) TO authenticated;


--
-- Name: FUNCTION revenue_invoice_register_for_scope(p_group_id uuid, p_invoice_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.revenue_invoice_register_for_scope(p_group_id uuid, p_invoice_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.revenue_invoice_register_for_scope(p_group_id uuid, p_invoice_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint) TO authenticated;


--
-- Name: FUNCTION review_ledger_entries(p_group_id uuid, p_entry_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.review_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.review_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION save_category_tree(p_group_id uuid, p_nodes jsonb, p_deleted jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.save_category_tree(p_group_id uuid, p_nodes jsonb, p_deleted jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_category_tree(p_group_id uuid, p_nodes jsonb, p_deleted jsonb) TO authenticated;


--
-- Name: FUNCTION save_import_profile(p_group_id uuid, p_profile_id uuid, p_name text, p_format text, p_header_signature text, p_settings jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.save_import_profile(p_group_id uuid, p_profile_id uuid, p_name text, p_format text, p_header_signature text, p_settings jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.save_import_profile(p_group_id uuid, p_profile_id uuid, p_name text, p_format text, p_header_signature text, p_settings jsonb) TO authenticated;


--
-- Name: FUNCTION section_check_conflicts(p_section_id uuid, p_target_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.section_check_conflicts(p_section_id uuid, p_target_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION section_delete(p_section_id uuid, p_target_id uuid, p_functions text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.section_delete(p_section_id uuid, p_target_id uuid, p_functions text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.section_delete(p_section_id uuid, p_target_id uuid, p_functions text) TO authenticated;


--
-- Name: FUNCTION section_delete_preview(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.section_delete_preview(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.section_delete_preview(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION section_function_conflicts(p_section_id uuid, p_target_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.section_function_conflicts(p_section_id uuid, p_target_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION section_link_counts(p_section_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.section_link_counts(p_section_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION section_snapshot(p_section_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.section_snapshot(p_section_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION seed_accounts(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.seed_accounts(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION seed_categories(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.seed_categories(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION seed_payment_methods(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.seed_payment_methods(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION set_account_active(p_account_id uuid, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_account_active(p_account_id uuid, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_account_active(p_account_id uuid, p_active boolean) TO authenticated;


--
-- Name: FUNCTION set_category_active(p_category_id uuid, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_category_active(p_category_id uuid, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_category_active(p_category_id uuid, p_active boolean) TO authenticated;


--
-- Name: FUNCTION set_debt_agreement(p_group_id uuid, p_associate_id uuid, p_agreement text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_debt_agreement(p_group_id uuid, p_associate_id uuid, p_agreement text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_debt_agreement(p_group_id uuid, p_associate_id uuid, p_agreement text) TO authenticated;


--
-- Name: FUNCTION set_entries_document_filed(p_group_id uuid, p_entry_ids uuid[], p_filed boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_entries_document_filed(p_group_id uuid, p_entry_ids uuid[], p_filed boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_entries_document_filed(p_group_id uuid, p_entry_ids uuid[], p_filed boolean) TO authenticated;


--
-- Name: FUNCTION set_entries_payment_method(p_group_id uuid, p_entry_ids uuid[], p_payment_method_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_entries_payment_method(p_group_id uuid, p_entry_ids uuid[], p_payment_method_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_entries_payment_method(p_group_id uuid, p_entry_ids uuid[], p_payment_method_id uuid) TO authenticated;


--
-- Name: FUNCTION set_entry_document_filed(p_entry_id uuid, p_filed boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_entry_document_filed(p_entry_id uuid, p_filed boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_entry_document_filed(p_entry_id uuid, p_filed boolean) TO authenticated;


--
-- Name: FUNCTION set_entry_manual_documents(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_entry_manual_documents(p_entry_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION set_fee_adult_pays(p_associate_id uuid, p_year integer, p_pays boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_fee_adult_pays(p_associate_id uuid, p_year integer, p_pays boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_fee_adult_pays(p_associate_id uuid, p_year integer, p_pays boolean) TO authenticated;


--
-- Name: FUNCTION set_fee_associate_price(p_associate_id uuid, p_year integer, p_monthly_cents bigint, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_fee_associate_price(p_associate_id uuid, p_year integer, p_monthly_cents bigint, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_fee_associate_price(p_associate_id uuid, p_year integer, p_monthly_cents bigint, p_reason text) TO authenticated;


--
-- Name: FUNCTION set_fee_exemption(p_associate_id uuid, p_year integer, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_fee_exemption(p_associate_id uuid, p_year integer, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_fee_exemption(p_associate_id uuid, p_year integer, p_reason text) TO authenticated;


--
-- Name: FUNCTION set_fee_record(p_associate_id uuid, p_year integer, p_month integer, p_status public.fee_status, p_note text, p_split_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_fee_record(p_associate_id uuid, p_year integer, p_month integer, p_status public.fee_status, p_note text, p_split_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_fee_record(p_associate_id uuid, p_year integer, p_month integer, p_status public.fee_status, p_note text, p_split_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION set_fee_settings(p_group_id uuid, p_due_rule public.fee_due_rule, p_due_day integer, p_category_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_fee_settings(p_group_id uuid, p_due_rule public.fee_due_rule, p_due_day integer, p_category_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_fee_settings(p_group_id uuid, p_due_rule public.fee_due_rule, p_due_day integer, p_category_id uuid) TO authenticated;


--
-- Name: FUNCTION set_fee_year_settings(p_group_id uuid, p_year integer, p_monthly_cents bigint, p_discount_pct numeric, p_deadline date, p_sibling_pct numeric, p_sibling_from integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_fee_year_settings(p_group_id uuid, p_year integer, p_monthly_cents bigint, p_discount_pct numeric, p_deadline date, p_sibling_pct numeric, p_sibling_from integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_fee_year_settings(p_group_id uuid, p_year integer, p_monthly_cents bigint, p_discount_pct numeric, p_deadline date, p_sibling_pct numeric, p_sibling_from integer) TO authenticated;


--
-- Name: FUNCTION set_ledger_entry_account(p_entry_id uuid, p_account_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_ledger_entry_account(p_entry_id uuid, p_account_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_ledger_entry_account(p_entry_id uuid, p_account_id uuid) TO authenticated;


--
-- Name: FUNCTION set_ledger_entry_outside_statement(p_entry_id uuid, p_outside boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_ledger_entry_outside_statement(p_entry_id uuid, p_outside boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_ledger_entry_outside_statement(p_entry_id uuid, p_outside boolean) TO authenticated;


--
-- Name: FUNCTION set_payment_method_active(p_payment_method_id uuid, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_payment_method_active(p_payment_method_id uuid, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_payment_method_active(p_payment_method_id uuid, p_active boolean) TO authenticated;


--
-- Name: FUNCTION set_payment_method_default_account(p_payment_method_id uuid, p_account_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_payment_method_default_account(p_payment_method_id uuid, p_account_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_payment_method_default_account(p_payment_method_id uuid, p_account_id uuid) TO authenticated;


--
-- Name: FUNCTION set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid) TO authenticated;


--
-- Name: FUNCTION set_split_documents_filed(p_group_id uuid, p_split_ids uuid[], p_filed boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_split_documents_filed(p_group_id uuid, p_split_ids uuid[], p_filed boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_split_documents_filed(p_group_id uuid, p_split_ids uuid[], p_filed boolean) TO authenticated;


--
-- Name: FUNCTION set_splits_associate(p_group_id uuid, p_split_ids uuid[], p_associate_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_splits_associate(p_group_id uuid, p_split_ids uuid[], p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_splits_associate(p_group_id uuid, p_split_ids uuid[], p_associate_id uuid) TO authenticated;


--
-- Name: FUNCTION set_splits_category(p_group_id uuid, p_split_ids uuid[], p_category_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_splits_category(p_group_id uuid, p_split_ids uuid[], p_category_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_splits_category(p_group_id uuid, p_split_ids uuid[], p_category_id uuid) TO authenticated;


--
-- Name: FUNCTION split_ledger_entry_splits(p_group_id uuid, p_split_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.split_ledger_entry_splits(p_group_id uuid, p_split_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.split_ledger_entry_splits(p_group_id uuid, p_split_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION statement_line_snapshot(p_line_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.statement_line_snapshot(p_line_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION sync_entry_sales(p_entry_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.sync_entry_sales(p_entry_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION sync_sales(p_entry_id uuid, p_debt_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.sync_sales(p_entry_id uuid, p_debt_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION task_alert_prefs_save(p_group_id uuid, p_scope text, p_window_days integer); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_alert_prefs_save(p_group_id uuid, p_scope text, p_window_days integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_alert_prefs_save(p_group_id uuid, p_scope text, p_window_days integer) TO authenticated;


--
-- Name: FUNCTION task_area_default_control_directorate(p_short text, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_default_control_directorate(p_short text, p_name text) FROM PUBLIC;


--
-- Name: FUNCTION task_area_default_home_alert_modules(p_short text, p_name text, p_section_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_default_home_alert_modules(p_short text, p_name text, p_section_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION task_area_delete(p_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_delete(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_area_delete(p_id uuid) TO authenticated;


--
-- Name: FUNCTION task_area_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_area_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION task_area_save_home_settings(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[], p_modules text[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_save_home_settings(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[], p_modules text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_area_save_home_settings(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[], p_modules text[]) TO authenticated;


--
-- Name: FUNCTION task_area_save_with_control(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_save_with_control(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_area_save_with_control(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[]) TO authenticated;


--
-- Name: FUNCTION task_area_seed_control_directorates(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_seed_control_directorates() FROM PUBLIC;


--
-- Name: FUNCTION task_area_seed_home_alert_modules(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_area_seed_home_alert_modules() FROM PUBLIC;


--
-- Name: FUNCTION task_attendance_set(p_event_id uuid, p_associate_id uuid, p_answer text, p_code text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_attendance_set(p_event_id uuid, p_associate_id uuid, p_answer text, p_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_attendance_set(p_event_id uuid, p_associate_id uuid, p_answer text, p_code text) TO authenticated;


--
-- Name: FUNCTION task_booking_delete(p_booking_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_booking_delete(p_booking_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_booking_delete(p_booking_id uuid) TO authenticated;


--
-- Name: FUNCTION task_booking_guard(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_booking_guard() FROM PUBLIC;


--
-- Name: FUNCTION task_booking_save(p_group_id uuid, p_booking_id uuid, p_space_id uuid, p_booked_on date, p_starts_at time without time zone, p_ends_at time without time zone, p_event_id uuid, p_section_id uuid, p_area_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_booking_save(p_group_id uuid, p_booking_id uuid, p_space_id uuid, p_booked_on date, p_starts_at time without time zone, p_ends_at time without time zone, p_event_id uuid, p_section_id uuid, p_area_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_booking_save(p_group_id uuid, p_booking_id uuid, p_space_id uuid, p_booked_on date, p_starts_at time without time zone, p_ends_at time without time zone, p_event_id uuid, p_section_id uuid, p_area_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION task_booking_set_status(p_booking_id uuid, p_status text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_booking_set_status(p_booking_id uuid, p_status text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_booking_set_status(p_booking_id uuid, p_status text) TO authenticated;


--
-- Name: FUNCTION task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date, p_note text, p_associate_id uuid, p_stage_id uuid, p_quick boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date, p_note text, p_associate_id uuid, p_stage_id uuid, p_quick boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date, p_note text, p_associate_id uuid, p_stage_id uuid, p_quick boolean) TO authenticated;


--
-- Name: FUNCTION task_check_undo_review(p_id uuid, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_check_undo_review(p_id uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_check_undo_review(p_id uuid, p_reason text) TO authenticated;


--
-- Name: FUNCTION task_delete(p_task_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_delete(p_task_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_delete(p_task_id uuid) TO authenticated;


--
-- Name: FUNCTION task_edit_undo_review(p_id uuid, p_event boolean, p_reason text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_edit_undo_review(p_id uuid, p_event boolean, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_edit_undo_review(p_id uuid, p_event boolean, p_reason text) TO authenticated;


--
-- Name: FUNCTION task_event_alternatives_set(p_event_id uuid, p_dates jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_alternatives_set(p_event_id uuid, p_dates jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_alternatives_set(p_event_id uuid, p_dates jsonb) TO authenticated;


--
-- Name: FUNCTION task_event_delete(p_event_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_delete(p_event_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_delete(p_event_id uuid) TO authenticated;


--
-- Name: FUNCTION task_event_delete(p_event_id uuid, p_delete_task_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_delete(p_event_id uuid, p_delete_task_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_delete(p_event_id uuid, p_delete_task_ids uuid[]) TO authenticated;


--
-- Name: TABLE task_events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_events TO authenticated;


--
-- Name: FUNCTION task_event_for_edit(p_event_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_for_edit(p_event_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION task_event_is_mine(p_event_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_is_mine(p_event_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_is_mine(p_event_id uuid) TO authenticated;


--
-- Name: FUNCTION task_event_outcome_set(p_event_id uuid, p_outcome text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_outcome_set(p_event_id uuid, p_outcome text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_outcome_set(p_event_id uuid, p_outcome text) TO authenticated;


--
-- Name: FUNCTION task_event_parts_set(p_event_id uuid, p_parts jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_parts_set(p_event_id uuid, p_parts jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_parts_set(p_event_id uuid, p_parts jsonb) TO authenticated;


--
-- Name: FUNCTION task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_highlight boolean, p_registration_until date, p_link text, p_attendance boolean, p_notes text, p_section_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_highlight boolean, p_registration_until date, p_link text, p_attendance boolean, p_notes text, p_section_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_highlight boolean, p_registration_until date, p_link text, p_attendance boolean, p_notes text, p_section_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION task_event_snapshot(p_event_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_event_snapshot(p_event_id uuid) FROM PUBLIC;


--
-- Name: TABLE tasks; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.tasks TO authenticated;


--
-- Name: FUNCTION task_for_edit(p_task_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_for_edit(p_task_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION task_group_row_color_save(p_group_id uuid, p_color text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_group_row_color_save(p_group_id uuid, p_color text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_group_row_color_save(p_group_id uuid, p_color text) TO authenticated;


--
-- Name: FUNCTION task_is_mine(p_task_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_is_mine(p_task_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_is_mine(p_task_id uuid) TO authenticated;


--
-- Name: FUNCTION task_organizer_delete(p_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_organizer_delete(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_organizer_delete(p_id uuid) TO authenticated;


--
-- Name: FUNCTION task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean, p_commemorative boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean, p_commemorative boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean, p_commemorative boolean) TO authenticated;


--
-- Name: FUNCTION task_pending_set(p_kind text, p_id uuid, p_fields text[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_pending_set(p_kind text, p_id uuid, p_fields text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_pending_set(p_kind text, p_id uuid, p_fields text[]) TO authenticated;


--
-- Name: FUNCTION task_people_json(p_task_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_people_json(p_task_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_people_json(p_task_id uuid) TO authenticated;


--
-- Name: FUNCTION task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION task_plan_months_save(p_plan_id uuid, p_months jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_plan_months_save(p_plan_id uuid, p_months jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_plan_months_save(p_plan_id uuid, p_months jsonb) TO authenticated;


--
-- Name: FUNCTION task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_status text, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_status text, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_status text, p_notes text) TO authenticated;


--
-- Name: FUNCTION task_responsibles_json(p_task_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_responsibles_json(p_task_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_responsibles_json(p_task_id uuid) TO authenticated;


--
-- Name: FUNCTION task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text, p_group_line boolean, p_people uuid[], p_due_kind text, p_stages jsonb, p_pending_fields text[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text, p_group_line boolean, p_people uuid[], p_due_kind text, p_stages jsonb, p_pending_fields text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text, p_group_line boolean, p_people uuid[], p_due_kind text, p_stages jsonb, p_pending_fields text[]) TO authenticated;


--
-- Name: FUNCTION task_snapshot(p_task_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_snapshot(p_task_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION task_space_delete(p_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_space_delete(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_space_delete(p_id uuid) TO authenticated;


--
-- Name: FUNCTION task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean) TO authenticated;


--
-- Name: FUNCTION tasks_adults(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_adults(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_adults(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION tasks_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb) FROM PUBLIC;


--
-- Name: FUNCTION tasks_contributor_review(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_contributor_review() FROM PUBLIC;


--
-- Name: FUNCTION tasks_my_areas(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_my_areas(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_my_areas(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION tasks_my_associate(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_my_associate(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_my_associate(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION tasks_my_home_alert_modules(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_my_home_alert_modules(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_my_home_alert_modules(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION tasks_order(p_group_id uuid, p_kind text, p_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_order(p_group_id uuid, p_kind text, p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_order(p_group_id uuid, p_kind text, p_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION tasks_require_manage(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_require_manage(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION tasks_review(p_group_id uuid, p_task_ids uuid[], p_event_ids uuid[], p_check_ids uuid[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_review(p_group_id uuid, p_task_ids uuid[], p_event_ids uuid[], p_check_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_review(p_group_id uuid, p_task_ids uuid[], p_event_ids uuid[], p_check_ids uuid[]) TO authenticated;


--
-- Name: FUNCTION tasks_role_of(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_role_of(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_role_of(p_group_id uuid) TO authenticated;


--
-- Name: FUNCTION tasks_section_area(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_section_area() FROM PUBLIC;


--
-- Name: FUNCTION tasks_section_of_group(p_group_id uuid, p_section_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_section_of_group(p_group_id uuid, p_section_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION tasks_seed(p_group_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.tasks_seed(p_group_id uuid) FROM PUBLIC;


--
-- Name: FUNCTION undo_fee_suggestions(p_items jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.undo_fee_suggestions(p_items jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.undo_fee_suggestions(p_items jsonb) TO authenticated;


--
-- Name: FUNCTION unlink_reconciliation(p_statement_line_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.unlink_reconciliation(p_statement_line_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.unlink_reconciliation(p_statement_line_id uuid) TO authenticated;


--
-- Name: FUNCTION update_account(p_account_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_account(p_account_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_account(p_account_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) TO authenticated;


--
-- Name: FUNCTION update_category(p_category_id uuid, p_parent_id uuid, p_name text, p_ledger_code text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_category(p_category_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_category(p_category_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) TO authenticated;


--
-- Name: FUNCTION update_debt_line(p_id uuid, p_debt_date date, p_amount_cents bigint, p_category_id uuid, p_description text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_debt_line(p_id uuid, p_debt_date date, p_amount_cents bigint, p_category_id uuid, p_description text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_debt_line(p_id uuid, p_debt_date date, p_amount_cents bigint, p_category_id uuid, p_description text) TO authenticated;


--
-- Name: FUNCTION update_ledger_entry(p_entry_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_ledger_entry(p_entry_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_ledger_entry(p_entry_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) TO authenticated;


--
-- Name: FUNCTION update_patrol(p_patrol_id uuid, p_name text, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_patrol(p_patrol_id uuid, p_name text, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_patrol(p_patrol_id uuid, p_name text, p_active boolean) TO authenticated;


--
-- Name: FUNCTION update_payment_method(p_payment_method_id uuid, p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_payment_method(p_payment_method_id uuid, p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_payment_method(p_payment_method_id uuid, p_name text) TO authenticated;


--
-- Name: FUNCTION update_section(p_section_id uuid, p_name text, p_active boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.update_section(p_section_id uuid, p_name text, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_section(p_section_id uuid, p_name text, p_active boolean) TO authenticated;


--
-- Name: FUNCTION write_entry_splits(p_entry_id uuid, p_group_id uuid, p_splits jsonb, p_previous_splits jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.write_entry_splits(p_entry_id uuid, p_group_id uuid, p_splits jsonb, p_previous_splits jsonb) FROM PUBLIC;


--
-- Name: TABLE sessions; Type: ACL; Schema: auth; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE auth.sessions TO geas_auth;


--
-- Name: TABLE users; Type: ACL; Schema: auth; Owner: -
--

GRANT SELECT,UPDATE ON TABLE auth.users TO geas_auth;


--
-- Name: TABLE accounts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.accounts TO authenticated;


--
-- Name: TABLE associate_audiences; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_audiences TO authenticated;


--
-- Name: TABLE associate_functions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_functions TO authenticated;


--
-- Name: TABLE sections; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.sections TO authenticated;


--
-- Name: TABLE associate_function_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_function_rows TO authenticated;


--
-- Name: TABLE associate_life_events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_life_events TO authenticated;


--
-- Name: TABLE associate_life_exclusions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_life_exclusions TO authenticated;


--
-- Name: TABLE associate_life_periods; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_life_periods TO authenticated;


--
-- Name: TABLE associate_movements; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_movements TO authenticated;


--
-- Name: TABLE associate_moves; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_moves TO authenticated;


--
-- Name: TABLE patrols; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.patrols TO authenticated;


--
-- Name: TABLE associate_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_rows TO authenticated;


--
-- Name: TABLE associate_profile_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_profile_rows TO authenticated;


--
-- Name: TABLE associate_stars; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.associate_stars TO authenticated;


--
-- Name: TABLE audit_events; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.audit_events TO authenticated;


--
-- Name: SEQUENCE audit_events_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.audit_events_id_seq TO authenticated;


--
-- Name: TABLE client_submissions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.client_submissions TO authenticated;


--
-- Name: TABLE control_item_audiences; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.control_item_audiences TO authenticated;


--
-- Name: TABLE control_items; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.control_items TO authenticated;


--
-- Name: TABLE control_statuses; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.control_statuses TO authenticated;


--
-- Name: TABLE control_status_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.control_status_rows TO authenticated;


--
-- Name: TABLE debt_accounts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.debt_accounts TO authenticated;


--
-- Name: TABLE debts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.debts TO authenticated;


--
-- Name: TABLE donation_receipt_waivers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.donation_receipt_waivers TO authenticated;


--
-- Name: TABLE donation_receipts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.donation_receipts TO authenticated;


--
-- Name: TABLE entry_splits; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.entry_splits TO authenticated;


--
-- Name: TABLE ledger_entries; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.ledger_entries TO authenticated;


--
-- Name: TABLE donation_pending_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.donation_pending_rows TO authenticated;


--
-- Name: TABLE donation_signatures; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.donation_signatures TO authenticated;


--
-- Name: TABLE entry_attachments; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.entry_attachments TO authenticated;


--
-- Name: TABLE entry_sale_draws; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.entry_sale_draws TO authenticated;


--
-- Name: SEQUENCE entry_sale_draws_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.entry_sale_draws_id_seq TO authenticated;


--
-- Name: TABLE entry_sale_items; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.entry_sale_items TO authenticated;


--
-- Name: TABLE payment_methods; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.payment_methods TO authenticated;


--
-- Name: TABLE reconciliation_links; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.reconciliation_links TO authenticated;


--
-- Name: TABLE revenue_invoices; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.revenue_invoices TO authenticated;


--
-- Name: TABLE entry_split_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.entry_split_rows TO authenticated;


--
-- Name: TABLE fee_adult_payers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_adult_payers TO authenticated;


--
-- Name: TABLE fee_associate_prices; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_associate_prices TO authenticated;


--
-- Name: TABLE fee_exemptions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_exemptions TO authenticated;


--
-- Name: TABLE fee_record_splits; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_record_splits TO authenticated;


--
-- Name: TABLE fee_records; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_records TO authenticated;


--
-- Name: TABLE fee_settings; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_settings TO authenticated;


--
-- Name: TABLE fee_split_candidates; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_split_candidates TO authenticated;


--
-- Name: TABLE fee_year_settings; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.fee_year_settings TO authenticated;


--
-- Name: TABLE groups; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.groups TO authenticated;


--
-- Name: TABLE import_profiles; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.import_profiles TO authenticated;


--
-- Name: TABLE inventory_counts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_counts TO authenticated;


--
-- Name: TABLE inventory_families; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_families TO authenticated;


--
-- Name: TABLE inventory_locations; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_locations TO authenticated;


--
-- Name: TABLE inventory_location_paths; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_location_paths TO authenticated;


--
-- Name: TABLE inventory_material_positions; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_material_positions TO authenticated;


--
-- Name: TABLE inventory_materials; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_materials TO authenticated;


--
-- Name: TABLE inventory_material_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_material_rows TO authenticated;


--
-- Name: TABLE inventory_movements; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_movements TO authenticated;


--
-- Name: SEQUENCE inventory_movements_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.inventory_movements_id_seq TO authenticated;


--
-- Name: TABLE inventory_stock_by_location; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.inventory_stock_by_location TO authenticated;


--
-- Name: TABLE ledger_entry_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.ledger_entry_rows TO authenticated;


--
-- Name: TABLE memberships; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.memberships TO authenticated;


--
-- Name: TABLE planning_indicators; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.planning_indicators TO authenticated;


--
-- Name: TABLE statement_lines; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.statement_lines TO authenticated;


--
-- Name: TABLE reconciliation_link_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.reconciliation_link_rows TO authenticated;


--
-- Name: TABLE reconciliation_rejections; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.reconciliation_rejections TO authenticated;


--
-- Name: TABLE registration_renewal_reviews; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.registration_renewal_reviews TO authenticated;


--
-- Name: TABLE registration_settings; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.registration_settings TO authenticated;


--
-- Name: TABLE relative_links; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.relative_links TO authenticated;


--
-- Name: TABLE relatives; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.relatives TO authenticated;


--
-- Name: TABLE relative_link_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.relative_link_rows TO authenticated;


--
-- Name: TABLE revenue_invoice_eligible_categories; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.revenue_invoice_eligible_categories TO authenticated;


--
-- Name: TABLE revenue_invoice_group_categories; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.revenue_invoice_group_categories TO authenticated;


--
-- Name: TABLE revenue_invoice_group_totals; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.revenue_invoice_group_totals TO authenticated;


--
-- Name: TABLE revenue_invoice_groups; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.revenue_invoice_groups TO authenticated;


--
-- Name: TABLE revenue_invoice_totals; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.revenue_invoice_totals TO authenticated;


--
-- Name: TABLE statement_imports; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.statement_imports TO authenticated;


--
-- Name: TABLE task_alert_prefs; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_alert_prefs TO authenticated;


--
-- Name: TABLE task_area_members; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_area_members TO authenticated;


--
-- Name: TABLE task_areas; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_areas TO authenticated;


--
-- Name: TABLE task_attendance; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_attendance TO authenticated;


--
-- Name: TABLE task_checks; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_checks TO authenticated;


--
-- Name: TABLE task_display_settings; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_display_settings TO authenticated;


--
-- Name: TABLE task_event_alternatives; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_event_alternatives TO authenticated;


--
-- Name: TABLE task_event_parts; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_event_parts TO authenticated;


--
-- Name: TABLE task_event_sections; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_event_sections TO authenticated;


--
-- Name: TABLE task_organizers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_organizers TO authenticated;


--
-- Name: TABLE task_plans; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_plans TO authenticated;


--
-- Name: TABLE task_event_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_event_rows TO authenticated;


--
-- Name: TABLE task_origins; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_origins TO authenticated;


--
-- Name: TABLE task_people; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_people TO authenticated;


--
-- Name: TABLE task_plan_months; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_plan_months TO authenticated;


--
-- Name: TABLE task_responsible_aliases; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_responsible_aliases TO authenticated;


--
-- Name: TABLE task_responsibles; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_responsibles TO authenticated;


--
-- Name: TABLE task_sections; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_sections TO authenticated;


--
-- Name: TABLE task_stages; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_stages TO authenticated;


--
-- Name: TABLE task_rows; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_rows TO authenticated;


--
-- Name: TABLE task_space_bookings; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_space_bookings TO authenticated;


--
-- Name: TABLE task_spaces; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_spaces TO authenticated;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT,USAGE ON SEQUENCES TO authenticated;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT,INSERT,DELETE,UPDATE ON TABLES TO authenticated;


--
-- PostgreSQL database dump complete
--



INSERT INTO public.planning_indicators (code, area, text, merged_into) VALUES
	('001', 'Valores', 'Conseguimos fazer com que nossos jovens assumam seu próprio desenvolvimento e sejam responsáveis pelas decisões que tomam?', NULL),
	('002', 'Valores', 'Nossos jovens expressam por ações seu gosto pela vida e sua disposição para conviver com os demais, valorizando igualmente a todas as pessoas?', NULL),
	('003', 'Valores', 'Nossos jovens manifestam seu interesse pelo meio ambiente, participando de atividades voltadas para preservá-lo e melhorá-lo?', NULL),
	('004', 'Valores', 'Jovens e adultos do grupo escoteiro integram sua fé religiosa à sua vida?', NULL),
	('005', 'Valores', 'Nossos jovens compreendem a importância de ter uma só palavra?', NULL),
	('006', 'Valores', 'Nosso grupo realiza atividades que possibilitem aos jovens o desenvolvimento e a valorização da lealdade?', NULL),
	('007', 'Valores', 'Nossos jovens cativam aos demais pela sua cortesia e cordialidade?', NULL),
	('008', 'Valores', 'Nossos jovens se esforçam para viver segundo os valores contidos na Lei e na Promessa?', NULL),
	('009', 'Valores', 'No relacionamento dos nossos jovens com os demais, se percebe a limpeza de pensamentos, palavras e ações?', NULL),
	('010', 'Valores', 'Promovemos, por meio da coeducação, a igualdade de direitos e o enriquecimento mútuo, respeitando as particularidades de cada sexo?', NULL),
	('011', 'Valores', 'Escotistas e dirigentes dão testemunho dos valores escoteiros e, pela sua conduta, convidam a viver segundo esses valores?', NULL),
	('012', 'Valores', 'As reuniões de diretoria e do Conselho de Dirigentes e Escotistas constituem oportunidades para o desenvolvimento de valores?', NULL),
	('013', 'Programa de Jovens', 'As atividades realizadas pelas seções contribuem para que os jovens adquiram competências em todas as áreas de desenvolvimento (físico, intelectual, social, afetivo, espiritual e do caráter)?', NULL),
	('014', 'Programa de Jovens', 'Nossas atividades dão oportunidades para que os jovens vivenciem os valores da Lei e da Promessa?', NULL),
	('015', 'Programa de Jovens', 'A vida em grupo em nossas seções evidencia a aplicação de todos os seguintes elementos do método escoteiro: suporte do adulto, sistema de equipes, marco simbólico, aprender fazendo?', NULL),
	('016', 'Programa de Jovens', 'As equipes/patrulhas conservam sua identidade e realizam atividades independentes das das seções?', NULL),
	('017', 'Programa de Jovens', 'Pelo menos 50% das ideias exploradas em atividades são fornecidas pelos jovens?', NULL),
	('018', 'Programa de Jovens', 'Os jovens alcançam, em média, a conclusão de uma etapa de progressão a cada ano de permanência?', NULL),
	('020', 'Programa de Jovens', 'Os marcos simbólicos de cada ramo são corretamente explorados nas seções correspondentes?', NULL),
	('021', 'Programa de Jovens', 'Os jovens conquistam, pelo menos, três especialidades em cada ramo?', NULL),
	('022', 'Programa de Jovens', 'Entre os jogos aplicados anualmente em cada seção, pelo menos vinte são jogos novos?', NULL),
	('023', 'Programa de Jovens', 'Os membros juvenis aprendem, a cada ano, um mínimo de vinte novas canções?', NULL),
	('024', 'Programa de Jovens', 'Os membros juvenis participam, anualmente, de um mínimo de 4 lamparadas, fogos de conselho ou alguma outra atividade que possibilite a expressão artística?', NULL),
	('025', 'Programa de Jovens', 'Os membros juvenis participam de uma atividade semanal de reflexão, apropriada à sua idade?', NULL),
	('026', 'Programa de Jovens', 'As orações e outras expressões de vida espiritual se integram adequadamente às nossas atividades?', NULL),
	('027', 'Programa de Jovens', 'Os ciclos de programa das seções incluem excursões e acampamentos decididos pelos jovens, e se observa superação na sua preparação, montagem e realização?', NULL),
	('028', 'Programa de Jovens', 'O ramo Lobinho acantonou um mínimo de seis noites durante o ano?', NULL),
	('029', 'Programa de Jovens', 'Os ramos Escoteiro e Sênior passaram um mínimo de dez noites em acampamento durante o ano?', NULL),
	('030', 'Programa de Jovens', 'O ramo Pioneiro dedicou um mínimo de quinze dias, ao longo do ano, a atividades de desenvolvimento sociocultural?', NULL),
	('031', 'Programa de Jovens', 'As seções procuram motivar os membros juvenis à conquista das insígnias de interesse especial?', NULL),
	('032', 'Programa de Jovens', 'Nossos jovens se integram à comunidade por meio de ações de serviço e/ou desenvolvimento?', NULL),
	('033', 'Programa de Jovens', 'As seções têm conseguido integrar jovens carentes, mesmo não se situando o grupo em área com essa característica?', NULL),
	('034', 'Programa de Jovens', 'As seções têm conseguido integrar jovens com deficiências?', NULL),
	('035', 'Programa de Jovens', 'As seções paralelas de um mesmo ramo realizam, pelo menos, uma atividade mensal de natureza coeducativa?', NULL),
	('036', 'Programa de Jovens', 'A educação para o relacionamento afetivo de ambos os sexos se faz presente em uma atividade mensal de cada seção?', NULL),
	('037', 'Programa de Jovens', 'A educação para a paz é tema de, pelo menos, duas atividades anuais de cada seção?', NULL),
	('038', 'Programa de Jovens', 'A educação para o desenvolvimento é tema de, pelo menos, duas atividades anuais de cada seção?', NULL),
	('039', 'Programa de Jovens', 'A educação para a democracia é tema de, pelo menos, duas atividades anuais de cada seção?', NULL),
	('040', 'Programa de Jovens', 'Os ramos Pioneiro e Sênior dedicam duas atividades anuais ao descobrimento e à orientação vocacional?', NULL),
	('041', 'Programa de Jovens', 'A fraternidade mundial e a compreensão intercultural são temas de, pelo menos, uma atividade anual de cada seção?', NULL),
	('042', 'Programa de Jovens', 'As atividades das seções ocorrem conforme o planejamento, sem atrasos ou ausências de escotistas?', NULL),
	('043', 'Programa de Jovens', 'Cada atividade conta com a participação de, pelo menos, 80% do efetivo de cada seção?', NULL),
	('044', 'Programa de Jovens', 'Os membros juvenis participam ativamente dos diversos órgãos que eles integram (ex.: Conselho de Patrulha, Assembleia de Tropa, Corte de Honra), de acordo com o método escoteiro?', NULL),
	('045', 'Programa de Jovens', 'As ações se regem pelas decisões dos órgãos juvenis competentes (ex.: Assembleia de Tropa), de acordo com o método escoteiro?', NULL),
	('046', 'Programa de Jovens', 'As seções do grupo escoteiro elaboram seus calendários de atividades com a participação de seus jovens e utilizam o ciclo de programa?', NULL),
	('048', 'Programa de Jovens', 'Todos os jovens têm oportunidade de exercitar a liderança?', NULL),
	('049', 'Programa de Jovens', 'As seções conservam atualizados os registros que permitam avaliar o seu desenvolvimento (frequência, acompanhamento das competências, atividades, fichas 120 e outros)?', NULL),
	('050', 'Programa de Jovens', 'As competências adquiridas pelos jovens são adequadamente avaliadas e reconhecidas?', NULL),
	('051', 'Programa de Jovens', 'Os escotistas se apresentam corretamente trajados?', NULL),
	('052', 'Programa de Jovens', 'Os membros juvenis se apresentam corretamente trajados?', NULL),
	('053', 'Programa de Jovens', 'Os escotistas se integram ao dinamismo juvenil das atividades, sem atitudes infantis, escapistas ou autoritárias?', NULL),
	('054', 'Programa de Jovens', 'Os membros juvenis permanecem ligados ao Movimento por um prazo não inferior a seis anos?', NULL),
	('055', 'Programa de Jovens', 'O grupo costuma realizar uma atividade semestral de todo o grupo?', NULL),
	('056', 'Programa de Jovens', 'As tradições mantidas pelo grupo reforçam os valores do Movimento e motivam nos jovens o orgulho de integrá-lo?', NULL),
	('058', 'Programa de Jovens', 'O grupo incentiva a atuação dos membros juvenis em outras organizações culturais, religiosas, esportivas, sociais ou políticas?', NULL),
	('059', 'Programa de Jovens', 'As atividades se desenvolvem sob rigorosas condições de segurança?', NULL),
	('060', 'Recursos Humanos', 'Os adultos do grupo, compreendendo a diretoria e o Conselho de Dirigentes e Escotistas, formam um ponto de encontro de diferentes gerações em que se integram harmoniosamente indivíduos de idades variadas?', NULL),
	('061', 'Recursos Humanos', 'Todos os chefes em atuação no ramo Lobinho têm mais de 18 anos de idade?', NULL),
	('062', 'Recursos Humanos', 'Todos os chefes em atuação no ramo Escoteiro têm mais de 21 anos de idade?', NULL),
	('063', 'Recursos Humanos', 'Todos os chefes dos ramos Sênior e Pioneiro, assim como o Diretor de Métodos Educativos, têm mais de 25 anos de idade?', NULL),
	('064', 'Recursos Humanos', 'A chefia e a diretoria são integradas por ex-membros juvenis do grupo e por adultos da comunidade com que o grupo se relaciona?', NULL),
	('065', 'Recursos Humanos', 'Os dirigentes e escotistas do grupo cursaram o Ensino Médio e possuem formação cultural adequada para a função que desempenham?', NULL),
	('066', 'Recursos Humanos', 'O grupo escoteiro consegue captar adultos para atender às próprias necessidades e de acordo com o perfil indicado para o exercício de cada função?', NULL),
	('067', 'Recursos Humanos', 'O grupo estimula pais, antigos membros juvenis e membros da entidade patrocinadora a assumir funções como escotistas e dirigentes?', NULL),
	('069', 'Recursos Humanos', 'Os adultos estão procurando obter melhor qualificação para o exercício de suas funções, de acordo com o previsto em seu plano pessoal de formação?', NULL),
	('072', 'Recursos Humanos', 'O grupo conta com, pelo menos, um escotista portador da Insígnia de Madeira?', NULL),
	('073', 'Recursos Humanos', 'Os dirigentes do grupo participam de cursos específicos da linha de formação de dirigentes institucionais?', NULL),
	('074', 'Recursos Humanos', 'Existe, no grupo, pelo menos um escotista que integre alguma EQUIPE regional?', NULL),
	('075', 'Recursos Humanos', 'Os chefes de seção permanecem em suas funções por períodos de 3 a 6 anos?', NULL),
	('076', 'Recursos Humanos', 'Cada vez que um adulto assume uma função, o grupo formaliza com ele um compromisso mútuo por um prazo determinado?', NULL),
	('077', 'Recursos Humanos', 'O grupo escoteiro proporciona aos adultos o apoio necessário para o exercício da função e avalia o desempenho de cada um deles?', NULL),
	('078', 'Recursos Humanos', 'Os escotistas e dirigentes do grupo são motivados a participar em jornadas de capacitação/aperfeiçoamento organizadas pela direção distrital/regional/nacional?', NULL),
	('080', 'Recursos Humanos', 'O grupo presta seu reconhecimento a escotistas e dirigentes que se destacam pela sua dedicação, propondo seus nomes para a concessão de diplomas e medalhas?', NULL),
	('081', 'Recursos Humanos', 'Adultos que não estejam sendo aproveitados no grupo são estimulados e orientados na abertura de novos grupos escoteiros?', NULL),
	('082', 'Recursos Humanos', 'Escotistas e dirigentes que se revelam inadequados são aconselhados, de maneira apropriada, a deixarem suas funções?', NULL),
	('083', 'Recursos Humanos', 'O crescimento pessoal dos adultos é estimulado por meio do incentivo ao cumprimento de suas responsabilidades familiares, profissionais, estudantis e sociais?', NULL),
	('084', 'Recursos Humanos', 'O grupo realiza, pelo menos uma vez a cada ano, atividades que auxiliem os pais na tarefa de atuarem como os principais educadores dos seus filhos?', NULL),
	('085', 'Gestão', 'Os dirigentes conhecem a legislação escoteira em vigor?', NULL),
	('086', 'Gestão', 'A diretoria se reúne periodicamente e cumpre as funções de coordenação das seções, administração do grupo e desenvolvimento pessoal dos adultos?', NULL),
	('087', 'Gestão', 'O Diretor de Métodos Educativos e os demais dirigentes são substituídos ao término do mandato da diretoria?', NULL),
	('088', 'Gestão', 'Existe alguém designado especialmente para acompanhar a execução do Plano de Grupo, liberando o Diretor-Presidente e o Diretor de Métodos Educativos para que cumpram as demais tarefas imediatas de coordenação?', NULL),
	('089', 'Gestão', 'As passagens de funções se fazem acompanhar da entrega ordenada da documentação pertinente?', NULL),
	('090', 'Gestão', 'Os Conselhos de Pais das seções se reúnem, pelo menos, duas vezes a cada ano?', NULL),
	('091', 'Gestão', 'Representantes dos pais são convidados a participar das reuniões de diretoria ou do Conselho de Dirigentes e Escotistas?', NULL),
	('092', 'Gestão', 'Os pais desenvolvem as funções educativas e as tarefas administrativas que cabem a eles na vida do Grupo?', NULL),
	('094', 'Gestão', 'Os pais são informados, por escrito, das principais atividades desenvolvidas pelo grupo?', NULL),
	('095', 'Gestão', 'Os pais participam ativamente da educação de seus filhos, por meio de entrevistas com os Chefes de Seção?', NULL),
	('096', 'Gestão', 'O grupo escoteiro se relaciona ativamente com a instituição patrocinadora e com os organismos e autoridades da comunidade local?', NULL),
	('097', 'Gestão', 'Os membros juvenis tomam parte das atividades desenvolvidas pela entidade patrocinadora, quando se solicita sua colaboração?', NULL),
	('098', 'Gestão', 'Os adultos do grupo dispõem de um local exclusivo para suas reuniões e para guarda de arquivos e outros documentos?', NULL),
	('099', 'Gestão', 'As seções dispõem de espaço físico adequado para suas atividades e reuniões?', NULL),
	('100', 'Gestão', 'O grupo conta com uma biblioteca ou centro de documentação para consulta dos escotistas e dirigentes, bem como dos jovens?', NULL),
	('101', 'Gestão', 'As seções dispõem de instalações, material e equipamento em quantidade e qualidade adequada às suas atividades?', NULL),
	('102', 'Gestão', 'As instalações, o material e o equipamento são mantidos limpos, seguros e em bom estado de conservação?', NULL),
	('104', 'Gestão', 'O grupo mantém sistema adequado de informação (livros-ata, fichas individuais...)?', NULL),
	('105', 'Gestão', 'Existe no grupo um sistema rápido e eficaz de comunicações internas?', NULL),
	('106', 'Gestão', 'As informações dirigidas aos escotistas, dirigentes, pais, autoridades da comunidade, da Região e do nível Nacional circulam de maneira apropriada?', NULL),
	('107', 'Gestão', 'O grupo responde tempestivamente às consultas formuladas pelos diversos níveis de direção do Movimento?', NULL),
	('108', 'Gestão', 'O grupo registra seu efetivo de maneira completa e oportuna? Tem uma participação efetiva na vida e nas atividades regionais e nacionais?', NULL),
	('109', 'Gestão', 'O grupo mantém em funcionamento um Círculo de Antigos Escoteiros ou um Clube da Flor de Lis?', NULL),
	('110', 'Gestão', 'O grupo organiza, periodicamente, atividades de divulgação do escotismo?', NULL),
	('111', 'Gestão', 'O grupo se coloca à disposição das autoridades comunitárias para prestar serviços?', NULL),
	('113', 'Gestão', 'O grupo participa das reuniões dos órgãos de direção distrital, regional e nacional do Movimento Escoteiro?', NULL),
	('114', 'Gestão', 'O grupo estimula seus escotistas e dirigentes a aceitarem cargos em outros níveis do Movimento?', NULL),
	('115', 'Finanças', 'A diretoria de grupo conta com recursos humanos adequados para apoiar a gestão financeira do grupo?', NULL),
	('116', 'Finanças', 'O grupo elabora um orçamento para fazer frente às ações previstas no Plano de Grupo? E limita suas despesas ao que consta do orçamento?', NULL),
	('118', 'Finanças', 'Os arquivos e a escrituração do grupo - inventários, comprovantes de receita e despesa, prestações de contas, etc. - são mantidos em dia?', NULL),
	('119', 'Finanças', 'Os comprovantes de receita e despesa são arquivados ordenadamente?', NULL),
	('121', 'Finanças', 'As seções contam com suprimento de fundos para despesas imediatas?', NULL),
	('122', 'Finanças', 'O grupo mantém seus fundos em conta corrente ou poupança exclusiva e bipessoal?', NULL),
	('123', 'Finanças', 'O balanço anual, com cópia do inventário, é distribuído aos membros da Assembleia de Grupo e à entidade patrocinadora?', NULL),
	('124', 'Finanças', 'O grupo obtém recursos financeiros, por meio de diversas fontes de receita, suficientes para custear as ações incluídas no Plano de Grupo?', NULL),
	('125', 'Finanças', 'O grupo destina parcela das receitas à formação de recursos humanos?', NULL),
	('126', 'Crescimento', 'O grupo tem, pelo menos, uma seção de cada ramo?', NULL),
	('127', 'Crescimento', 'As seções de todos os ramos têm o tamanho apropriado e contam com um número suficiente de escotistas? Como consequência das ações previstas neste plano, o grupo elaborou um programa de crescimento do número de jovens e adultos?', NULL),
	('130', 'Crescimento', 'O Diretor de Métodos Educativos se dedica apenas à sua função específica, sem acumular a chefia de nenhuma seção?', NULL),
	('019', 'Programa de Jovens', 'Os jovens alcançam, em média, a conclusão de uma etapa de progressão a cada ano de permanência?', '018'),
	('047', 'Programa de Jovens', 'As seções do grupo escoteiro elaboram seus calendários de atividades com a participação de seus jovens e utilizam o ciclo de programa?', '046'),
	('068', 'Recursos Humanos', 'O grupo escoteiro consegue captar adultos para atender às próprias necessidades e de acordo com o perfil indicado para o exercício de cada função?', '066'),
	('070', 'Recursos Humanos', 'Os adultos estão procurando obter melhor qualificação para o exercício de suas funções, de acordo com o previsto em seu plano pessoal de formação?', '069'),
	('071', 'Recursos Humanos', 'Os adultos estão procurando obter melhor qualificação para o exercício de suas funções, de acordo com o previsto em seu plano pessoal de formação?', '069'),
	('079', 'Recursos Humanos', 'O grupo escoteiro proporciona aos adultos o apoio necessário para o exercício da função e avalia o desempenho de cada um deles?', '077'),
	('093', 'Gestão', 'Os pais desenvolvem as funções educativas e as tarefas administrativas que cabem a eles na vida do Grupo?', '092'),
	('112', 'Gestão', 'O grupo escoteiro se relaciona ativamente com a instituição patrocinadora e com os organismos e autoridades da comunidade local?', '096'),
	('103', 'Gestão', 'As instalações, o material e o equipamento são mantidos limpos, seguros e em bom estado de conservação?', '102'),
	('057', 'Gestão', 'O grupo registra seu efetivo de maneira completa e oportuna? Tem uma participação efetiva na vida e nas atividades regionais e nacionais?', '108'),
	('117', 'Finanças', 'O grupo elabora um orçamento para fazer frente às ações previstas no Plano de Grupo? E limita suas despesas ao que consta do orçamento?', '116'),
	('120', 'Finanças', 'Os arquivos e a escrituração do grupo - inventários, comprovantes de receita e despesa, prestações de contas, etc. - são mantidos em dia?', '118'),
	('128', 'Crescimento', 'As seções de todos os ramos têm o tamanho apropriado e contam com um número suficiente de escotistas? Como consequência das ações previstas neste plano, o grupo elaborou um programa de crescimento do número de jovens e adultos?', '127'),
	('129', 'Crescimento', 'As seções de todos os ramos têm o tamanho apropriado e contam com um número suficiente de escotistas? Como consequência das ações previstas neste plano, o grupo elaborou um programa de crescimento do número de jovens e adultos?', '127'),
	('131', 'Crescimento', 'As seções de todos os ramos têm o tamanho apropriado e contam com um número suficiente de escotistas? Como consequência das ações previstas neste plano, o grupo elaborou um programa de crescimento do número de jovens e adultos?', '127'),
	('132', 'Crescimento', 'As seções de todos os ramos têm o tamanho apropriado e contam com um número suficiente de escotistas? Como consequência das ações previstas neste plano, o grupo elaborou um programa de crescimento do número de jovens e adultos?', '127'),
	('133', 'Crescimento', 'As seções de todos os ramos têm o tamanho apropriado e contam com um número suficiente de escotistas? Como consequência das ações previstas neste plano, o grupo elaborou um programa de crescimento do número de jovens e adultos?', '127');
