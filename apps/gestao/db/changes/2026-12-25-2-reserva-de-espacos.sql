-- Reserva de espaços (2026-12-25): tela comum /espacos. O escotista reserva pela sua seção e o dirigente pela Diretoria, mesmo sem
-- papel nas Ações; vale na hora, menos nos espaços "pedir" (pedido até um Editor confirmar, também o do Editor; já segura o
-- horário), que ganham o link do formulário do pedido. Só sábados.
-- Reserva sem espaço = "Fora da sede".
-- Aplicar ANTES do deploy do app: o Início novo já lê task_bookings_data. O app anterior segue funcionando com ela aplicada.
-- Idempotente; o schema.sql já traz o mesmo. Aplicar como dono: local `psql -f`, Azure
-- `node scripts/maintenance.mjs apply <arquivo>`.
begin;

alter table public.task_space_bookings alter column space_id drop not null;

-- Formulário em que se faz o pedido a quem cede o espaço.
alter table public.task_spaces add column if not exists request_url text;
alter table public.task_spaces drop constraint if exists task_spaces_request_url;
alter table public.task_spaces add constraint task_spaces_request_url
  check (request_url ~ '^https://[^[:space:]]+$' and char_length(request_url) <= 500);

-- Parâmetro novo: a versão de quatro argumentos sai, senão as duas ficariam ambíguas (o app anterior chama com quatro e segue valendo).
drop function if exists public.task_space_save(uuid, uuid, text, boolean);
CREATE OR REPLACE FUNCTION public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean, p_request_url text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- p_request_url: nulo = não muda; vazio = tira o link
declare saved uuid; url text := nullif(trim(p_request_url), '');
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'informe_o_nome_do_espaco'; end if;
  if url !~ '^https://[^[:space:]]+$' or char_length(url) > 500 then raise exception 'link_do_pedido_invalido'; end if;
  if p_id is null then
    insert into public.task_spaces(group_id, name, needs_request, request_url, position)
    values (p_group_id, public.tasks_clean(p_name), coalesce(p_needs_request, false), url,
      (select coalesce(max(position), -1) + 1 from public.task_spaces where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_spaces set name = public.tasks_clean(p_name), needs_request = coalesce(p_needs_request, needs_request),
      request_url = case when p_request_url is null then request_url else url end
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'espaco_nao_encontrado_2'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_space.saved', 'task_space', saved, jsonb_build_object('name', p_name));
  return saved;
exception when unique_violation then raise exception 'ja_existe_um_espaco_com_esse_nome';
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_spaces(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; done int := 0;
begin
  perform public.tasks_require_manage(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      perform public.task_space_save(p_group_id, nullif(r->>'id', '')::uuid, r->>'name', (r->>'needsRequest')::boolean,
        r->>'requestUrl');
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_espacos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('espaços', done);
end;
$$;

-- Por quem a pessoa reserva: Editor das Ações, por todos; os demais, pela seção em que são escotistas ou pela Diretoria.
CREATE OR REPLACE FUNCTION public.task_booking_can(p_group_id uuid, p_section_id uuid, p_area_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.can_manage_tasks(p_group_id) or exists (
    select 1
    from public.memberships m
    join public.task_area_people(p_group_id) p on p.associate_id = m.associate_id
    join public.task_areas a on a.id = p.area_id
    where m.group_id = p_group_id and m.user_id = auth.uid()
      and case when p_area_id is null then a.section_id = p_section_id
        else p_section_id is null and a.id = p_area_id and a.members_from = 'dirigente' end);
$$;

CREATE OR REPLACE FUNCTION public.task_booking_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  clash record;
  -- "Fora da sede" não ocupa espaço: só não repete a mesma seção ou área no mesmo horário
  owner text := coalesce(new.space_id, new.section_id, new.area_id, new.group_id)::text;
begin
  perform pg_advisory_xact_lock(hashtextextended(owner || new.booked_on::text, 0));
  select b.starts_at, b.ends_at into clash from public.task_space_bookings b
  where b.group_id = new.group_id and b.booked_on = new.booked_on and b.id <> new.id
    and b.space_id is not distinct from new.space_id
    and (new.space_id is not null
      or (b.section_id is not distinct from new.section_id and b.area_id is not distinct from new.area_id))
    and (b.starts_at is null or new.starts_at is null
      or (b.starts_at < new.ends_at and new.starts_at < b.ends_at))
  limit 1;
  if found then
    raise exception '%', public.err(case when new.space_id is null then 'ja_esta_fora_da_sede_nesse_horario'
      else 'o_espaco_ja_esta_reservado_nesse_horario' end, jsonb_build_array(coalesce(to_char(clash.starts_at, 'HH24:MI') || '–'
      || to_char(clash.ends_at, 'HH24:MI'), 'o dia todo')));
  end if;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_booking_save(p_group_id uuid, p_booking_id uuid, p_space_id uuid, p_booked_on date, p_starts_at time without time zone, p_ends_at time without time zone, p_event_id uuid, p_section_id uuid, p_area_id uuid, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- p_space_id nulo = "Fora da sede"
declare
  saved uuid; b public.task_space_bookings%rowtype; manager boolean := public.can_manage_tasks(p_group_id);
  on_request boolean; new_status text;
begin
  if not public.is_group_member(p_group_id) then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  if not public.task_booking_can(p_group_id, p_section_id, p_area_id) then raise exception 'reserva_so_pela_sua_secao'; end if;
  if p_space_id is not null then
    select needs_request into on_request from public.task_spaces where id = p_space_id and group_id = p_group_id;
    if not found then raise exception 'escolha_o_espaco'; end if;
  end if;
  if p_booked_on is null then raise exception 'informe_a_data'; end if;
  if (p_starts_at is null) <> (p_ends_at is null) then raise exception 'informe_inicio_e_fim_ou_deixe_os_dois_vazios_dia_todo'; end if;
  if p_ends_at <= p_starts_at then raise exception 'o_fim_deve_ser_depois_do_inicio'; end if;
  perform public.tasks_section_of_group(p_group_id, p_section_id);
  if p_event_id is not null and not exists (select 1 from public.task_events where id = p_event_id and group_id = p_group_id) then
    raise exception 'evento_nao_encontrado_3';
  end if;
  if p_area_id is not null and not exists (select 1 from public.task_areas where id = p_area_id and group_id = p_group_id) then
    raise exception 'area_nao_encontrada_2';
  end if;
  if p_booking_id is not null then
    select * into b from public.task_space_bookings where id = p_booking_id and group_id = p_group_id for update;
    if b.id is null then raise exception 'reserva_nao_encontrada'; end if;
    if not public.task_booking_can(p_group_id, b.section_id, b.area_id) then raise exception 'reserva_so_pela_sua_secao'; end if;
  end if;
  if p_booked_on is distinct from b.booked_on and extract(isodow from p_booked_on) <> 6 then
    raise exception 'reserva_so_aos_sabados';
  end if;
  if not manager and least(p_booked_on, b.booked_on) < public.tasks_today() then raise exception 'reserva_de_sabado_passado'; end if;

  -- nos espaços "pedir", quem cede é que confirma: também a reserva de um Editor nasce como pedido. O que já foi confirmado
  -- continua assim enquanto espaço, dia e horário não mudam
  new_status := case
    when not coalesce(on_request, false) then 'confirmado'
    when b.id is not null and (b.space_id, b.booked_on, b.starts_at, b.ends_at)
      is not distinct from (p_space_id, p_booked_on, p_starts_at, p_ends_at) then b.status
    else 'pedido' end;
  if b.id is null then
    insert into public.task_space_bookings(group_id, space_id, booked_on, starts_at, ends_at, event_id, section_id, area_id,
      status, notes, created_by)
    values (p_group_id, p_space_id, p_booked_on, p_starts_at, p_ends_at, p_event_id, p_section_id, p_area_id,
      new_status, public.tasks_clean(p_notes), auth.uid())
    returning id into saved;
  else
    update public.task_space_bookings set space_id = p_space_id, booked_on = p_booked_on, starts_at = p_starts_at,
      ends_at = p_ends_at, event_id = p_event_id, section_id = p_section_id, area_id = p_area_id,
      notes = public.tasks_clean(p_notes), status = new_status
    where id = b.id returning id into saved;
  end if;
  perform public.tasks_audit(p_group_id, case when b.id is null then 'task_booking.created' else 'task_booking.updated' end,
    'task_booking', saved, jsonb_build_object('space_id', p_space_id, 'booked_on', p_booked_on, 'starts_at', p_starts_at,
    'ends_at', p_ends_at));
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_booking_delete(p_booking_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare b public.task_space_bookings%rowtype;
begin
  select * into b from public.task_space_bookings where id = p_booking_id for update;
  if b.id is null or not public.is_group_member(b.group_id) then raise exception 'reserva_nao_encontrada_ou_sem_permissao'; end if;
  if not public.task_booking_can(b.group_id, b.section_id, b.area_id) then raise exception 'reserva_so_pela_sua_secao'; end if;
  if not public.can_manage_tasks(b.group_id) and b.booked_on < public.tasks_today() then
    raise exception 'reserva_de_sabado_passado';
  end if;
  delete from public.task_space_bookings where id = b.id;
  perform public.tasks_audit(b.group_id, 'task_booking.deleted', 'task_booking', b.id,
    jsonb_build_object('space_id', b.space_id, 'booked_on', b.booked_on));
end;
$$;

-- Tudo o que a tela /espacos lê, para qualquer membro do grupo (quem reserva pode não ter acesso às Ações).
CREATE OR REPLACE FUNCTION public.task_bookings_data(p_group_id uuid, p_from date, p_to date) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with enabled as (select public.is_group_member(p_group_id) as ok)
  select jsonb_build_object(
    'spaces', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'needsRequest', s.needs_request,
        'requestUrl', s.request_url, 'position', s.position) order by s.position, s.name)
      from public.task_spaces s, enabled where enabled.ok and s.group_id = p_group_id), '[]'),
    'sections', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'branch', s.branch, 'active', s.active,
        'mine', public.task_booking_can(p_group_id, s.id, null)))
      from public.sections s, enabled where enabled.ok and s.group_id = p_group_id), '[]'),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'short', a.short, 'color', a.color,
        -- das áreas, só a Diretoria reserva; as outras vêm para dar nome às reservas antigas ou importadas
        'mine', a.members_from is not distinct from 'dirigente' and public.task_booking_can(p_group_id, null, a.id)) order by a.position, a.short)
      from public.task_areas a, enabled where enabled.ok and a.group_id = p_group_id and a.section_id is null), '[]'),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'spaceId', b.space_id, 'bookedOn', b.booked_on,
        'startsAt', to_char(b.starts_at, 'HH24:MI'), 'endsAt', to_char(b.ends_at, 'HH24:MI'), 'eventId', b.event_id,
        'sectionId', b.section_id, 'areaId', b.area_id, 'status', b.status, 'notes', b.notes)
        order by b.booked_on, b.starts_at nulls first, b.id)
      from public.task_space_bookings b, enabled
      where enabled.ok and b.group_id = p_group_id and b.booked_on between p_from and p_to), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', coalesce(e.short, e.title),
        'startsOn', e.starts_on, 'endsOn', e.ends_on, 'timeText', e.time_text) order by e.starts_on, e.title)
      from public.task_events e join public.task_organizers o on o.id = e.organizer_id cross join enabled
      where enabled.ok and e.group_id = p_group_id and not o.external and not o.commemorative
        and e.outcome is distinct from 'cancelado' and not ('data' = any(e.pending_fields))
        and e.starts_on <= p_to and coalesce(e.ends_on, e.starts_on) >= p_from), '[]')
  );
$$;

CREATE OR REPLACE FUNCTION public.import_task_bookings(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; space uuid; area uuid; saved uuid; done int := 0;
begin
  perform public.tasks_require_manage(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      space := null;
      if lower(trim(r->>'space')) is distinct from 'fora da sede' then
        select id into space from public.task_spaces where group_id = p_group_id and lower(name) = lower(trim(r->>'space'));
        if space is null then raise exception '%', public.err('espaco_nao_encontrado', jsonb_build_array(r->>'space')); end if;
      end if;
      area := null;
      if nullif(r->>'area', '') is not null then
        select id into area from public.task_areas where group_id = p_group_id and lower(short) = lower(trim(r->>'area'));
        if area is null then raise exception '%', public.err('area_nao_encontrada', jsonb_build_array(r->>'area')); end if;
      end if;
      saved := public.task_booking_save(p_group_id, nullif(r->>'id', '')::uuid, space, (r->>'date')::date,
        nullif(r->>'startsAt', '')::time, nullif(r->>'endsAt', '')::time, nullif(r->>'eventId', '')::uuid,
        public.import_task_section(p_group_id, r), area, r->>'notes');
      if (select status from public.task_space_bookings where id = saved) is distinct from r->>'status' then
        perform public.task_booking_set_status(saved, r->>'status');
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_reservas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('reservas', done);
end;
$$;

REVOKE ALL ON FUNCTION public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean, p_request_url text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean, p_request_url text) TO authenticated;
REVOKE ALL ON FUNCTION public.task_booking_can(p_group_id uuid, p_section_id uuid, p_area_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_bookings_data(p_group_id uuid, p_from date, p_to date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_bookings_data(p_group_id uuid, p_from date, p_to date) TO authenticated;

commit;
