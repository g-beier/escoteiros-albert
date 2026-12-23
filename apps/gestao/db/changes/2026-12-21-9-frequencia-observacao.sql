-- Frequência dos adultos: observação que acompanha a marca (tela e frequencia-adultos.csv).
begin;

alter table public.attendance_adult_marks add column if not exists note text;
alter table public.attendance_adult_marks drop constraint if exists attendance_adult_marks_note_check;
alter table public.attendance_adult_marks
  add constraint attendance_adult_marks_note_check check (char_length(note) <= 500);

create or replace function public.attendance_adult_note(p_group_id uuid, p_session_id uuid, p_associate_id uuid,
  p_mark text, p_note text) returns void
language plpgsql security definer set search_path to ''
as $$
declare clean_note text := nullif(trim(p_note), '');
begin
  -- a observação acompanha a marca; permissão, célula e marca são conferidas em attendance_adult_set
  if p_mark is null then raise exception 'marca_de_frequencia_invalida'; end if;
  if char_length(clean_note) > 500 then raise exception 'observacao_de_frequencia_longa'; end if;
  perform public.attendance_adult_set(p_group_id,
    jsonb_build_array(jsonb_build_object('session_id', p_session_id, 'associate_id', p_associate_id)), p_mark);
  update public.attendance_adult_marks set note = clean_note, updated_by = auth.uid(), updated_at = now()
  where session_id = p_session_id and associate_id = p_associate_id and note is distinct from clean_note;
  if found then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    select p_group_id, auth.uid(), 'attendance.adult_note', 'attendance', p_group_id::text, jsonb_build_object(
      'mark', p_mark, 'count', 1,
      'sessions', jsonb_build_array(jsonb_build_object('day', s.day, 'label', s.label)),
      'names', jsonb_build_array(a.name))
    from public.attendance_sessions s, public.associates a
    where s.id = p_session_id and a.id = p_associate_id;
  end if;
end;
$$;

revoke all on function public.attendance_adult_note(uuid, uuid, uuid, text, text) from public;
grant execute on function public.attendance_adult_note(uuid, uuid, uuid, text, text) to authenticated;

CREATE OR REPLACE FUNCTION public.import_attendance_adult(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb; v_session uuid; v_day date; v_label text; v_person uuid; v_mark text;
  cells jsonb := '{}'::jsonb; notes jsonb := '[]'::jsonb; chunk jsonb; marks int := 0; created int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_day := (r->>'date')::date;
      if v_day is null then raise exception 'informe_a_data'; end if;
      v_label := nullif(trim(coalesce(r->>'label', '')), '');
      select s.id into v_session from public.attendance_sessions s
        where s.group_id = p_group_id and s.day = v_day
          and lower(coalesce(s.label, '')) = lower(coalesce(v_label, ''))
        order by s.position limit 1;
      if v_session is null then
        v_session := public.attendance_session_save(p_group_id, null, v_day, v_label);
        created := created + 1;
      end if;
      v_mark := nullif(r->>'mark', '');
      if v_mark is not null then
        if v_mark not in ('sim', 'nao', 'na') then raise exception 'marca_de_frequencia_invalida'; end if;
        v_person := public.import_cited_associate(p_group_id, r);
        cells := jsonb_set(cells, array[v_mark], coalesce(cells->v_mark, '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('session_id', v_session, 'associate_id', v_person)));
        -- observação vazia não muda a que está no app
        if nullif(trim(r->>'note'), '') is not null then
          if char_length(trim(r->>'note')) > 500 then raise exception 'observacao_de_frequencia_longa'; end if;
          notes := notes || jsonb_build_array(jsonb_build_object('session_id', v_session, 'associate_id', v_person, 'note', trim(r->>'note')));
        end if;
      end if;
    exception when others then
      raise exception '%', public.err('frequencia_adultos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  for v_mark in select jsonb_object_keys(cells) loop
    for chunk in
      select jsonb_agg(value) from (select value, (ordinality - 1) / 5000 as part
        from jsonb_array_elements(cells->v_mark) with ordinality) x group by part
    loop
      marks := marks + public.attendance_adult_set(p_group_id, chunk, v_mark);
    end loop;
  end loop;
  update public.attendance_adult_marks m set note = n.note, updated_by = auth.uid(), updated_at = now()
  from jsonb_to_recordset(notes) as n(session_id uuid, associate_id uuid, note text)
  where m.group_id = p_group_id and m.session_id = n.session_id and m.associate_id = n.associate_id
    and m.note is distinct from n.note;
  return jsonb_build_object('lancamentos', created, 'marcas', marks);
end;
$$;

commit;
