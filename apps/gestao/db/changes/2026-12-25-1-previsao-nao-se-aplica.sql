-- Previsão de presença (2026-12-25): aceita também "–" (não se aplica), marcado à mão como SIM e NÃO. Nada vem da frequência.
-- Idempotente; o schema.sql já traz o mesmo. Aplicar como dono: local `psql -f`, Azure
-- `node scripts/maintenance.mjs apply <arquivo>`.
begin;

alter table public.attendance_adult_forecasts drop constraint if exists attendance_adult_forecasts_mark_check;
alter table public.attendance_adult_forecasts add constraint attendance_adult_forecasts_mark_check
  check (mark in ('sim', 'nao', 'na'));

create or replace function public.attendance_forecast_set(p_group_id uuid, p_session_id uuid, p_associate_id uuid,
  p_date_revision integer, p_mark text, p_note text) returns void
language plpgsql security definer set search_path to ''
as $$
declare
  session public.attendance_sessions%rowtype;
  can_admin boolean;
  clean_note text := nullif(trim(p_note), '');
begin
  if not public.is_group_member(p_group_id) then raise exception 'sem_permissao_previsao'; end if;
  select * into session from public.attendance_sessions
    where id = p_session_id and group_id = p_group_id for update;
  if not found then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  can_admin := public.associates_role_of(p_group_id) = 'admin' or public.tasks_role_of(p_group_id) = 'admin';
  if not can_admin and not exists (
      select 1 from public.memberships m
      where m.group_id = p_group_id and m.user_id = auth.uid() and m.associate_id = p_associate_id
    ) then raise exception 'sem_permissao_previsao'; end if;
  if not exists (select 1 from public.associates a where a.id = p_associate_id and a.group_id = p_group_id
      and a.branch = 'adulto' and a.deletion_due_on is null) then raise exception 'sem_permissao_previsao'; end if;
  if session.day is null or session.date_revision is distinct from p_date_revision then
    raise exception 'data_da_previsao_mudou';
  end if;
  if not can_admin and session.day < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'previsao_passada';
  end if;
  -- sem marca = limpar: a célula volta a "sem resposta"
  if p_mark is null then
    delete from public.attendance_adult_forecasts f
    where f.session_id = session.id and f.associate_id = p_associate_id;
    if found then
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'attendance.forecast_cleared', 'attendance_session', session.id::text,
        jsonb_build_object('associate_id', p_associate_id, 'day', session.day));
    end if;
    return;
  end if;
  if p_mark not in ('sim', 'nao', 'na') or char_length(clean_note) > 500 then
    raise exception 'resposta_de_previsao_invalida';
  end if;
  insert into public.attendance_adult_forecasts as f (session_id, associate_id, mark, note)
  values (session.id, p_associate_id, p_mark, clean_note)
  on conflict (session_id, associate_id) do update
    set mark = excluded.mark, note = excluded.note, review_status = 'revisado'
    where (f.mark, f.note, f.review_status) is distinct from (excluded.mark, excluded.note, 'revisado');
  if found then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.forecast_set', 'attendance_session', session.id::text,
      jsonb_build_object('associate_id', p_associate_id, 'mark', p_mark, 'day', session.day));
  end if;
end;
$$;

commit;
