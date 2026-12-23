begin;

create or replace function public.attendance_adult_mark_check_date() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare
  session public.attendance_sessions%rowtype;
begin
  select * into session from public.attendance_sessions where id = new.session_id for share;
  if session.day is null then
    raise exception 'frequencia_de_evento_ainda_indisponivel';
  end if;
  return new;
end;
$$;

commit;
