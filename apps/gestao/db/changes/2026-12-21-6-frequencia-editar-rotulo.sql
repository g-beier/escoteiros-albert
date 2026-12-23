begin;

CREATE OR REPLACE FUNCTION public.attendance_session_save(p_group_id uuid, p_id uuid, p_day date, p_label text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- rótulo sempre em maiúsculas ("CDE", "REUNIÃO DE CHEFIA"): tela, importação e PDF iguais
declare s public.attendance_sessions%rowtype; clean_label text := nullif(upper(trim(coalesce(p_label, ''))), ''); new_id uuid;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  if char_length(clean_label) > 40 then raise exception 'rotulo_do_lancamento_longo'; end if;
  if p_id is null then
    if p_day is null then raise exception 'informe_a_data'; end if;
    insert into public.attendance_sessions (group_id, day, label, position, created_by)
    values (p_group_id, p_day, clean_label,
      coalesce((select max(position) + 1 from public.attendance_sessions where group_id = p_group_id and day = p_day), 0),
      auth.uid())
    returning id into new_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.session_created', 'attendance_session', new_id::text,
      jsonb_build_object('day', p_day, 'label', clean_label));
    return new_id;
  end if;
  select * into s from public.attendance_sessions where id = p_id and group_id = p_group_id for update;
  if s.id is null then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  p_day := coalesce(p_day, s.day);
  if s.event_id is not null and s.day is distinct from p_day then
    raise exception 'altere_a_data_no_evento';
  end if;
  if s.day is not distinct from p_day and s.label is not distinct from clean_label then return s.id; end if;
  update public.attendance_sessions set day = p_day, label = clean_label
  where id = s.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.session_updated', 'attendance_session', s.id::text,
    jsonb_build_object('before', jsonb_build_object('day', s.day, 'label', s.label),
                       'after', jsonb_build_object('day', p_day, 'label', clean_label)));
  return s.id;
end;
$$;

commit;
