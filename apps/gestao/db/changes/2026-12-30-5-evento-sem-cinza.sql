-- Ações: no Calendário, cinza é só o evento cancelado. Quem estava em cinza volta à cor do responsável.
begin;

update public.task_events set color = null where color = 'cinza';
alter table public.task_events drop constraint if exists task_events_color;
alter table public.task_events add CONSTRAINT task_events_color CHECK ((color = ANY (ARRAY['azul'::text, 'lilas'::text, 'areia'::text, 'laranja'::text, 'amarelo'::text, 'verde'::text, 'grena'::text, 'vermelho'::text])));

CREATE OR REPLACE FUNCTION public.task_event_color_set(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Cor do evento no Calendário; vazia = a do responsável pela ação do evento. Cinza não se escolhe: é o cancelado. Função própria (não task_event_save):
-- salvar o evento ou reimportar o CSV sem a coluna não apaga a cor escolhida.
declare clean text := nullif(trim(coalesce(p_color, '')), ''); e public.task_events%rowtype;
begin
  if clean is not null and clean <> all (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho']) then
    raise exception 'cor_de_evento_invalida';
  end if;
  e := public.task_event_for_edit(p_id);
  if e.color is not distinct from clean then return; end if;
  update public.task_events set color = clean, updated_at = now() where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
    jsonb_build_object('before', jsonb_build_object('color', e.color), 'after', jsonb_build_object('color', clean)));
end;
$$;

commit;
