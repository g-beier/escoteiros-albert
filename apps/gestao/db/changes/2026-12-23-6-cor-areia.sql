-- Paleta de escolha com areia: eventos e áreas das Ações, linha Grupo e divisões do Inventário.
-- Roda depois de 2026-12-23-5-nome-curto-do-curso.sql.
begin;

alter table public.task_events drop constraint if exists task_events_color;
alter table public.task_events add constraint task_events_color
  check (color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
alter table public.task_areas drop constraint if exists task_areas_color;
alter table public.task_areas add constraint task_areas_color
  check (color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
alter table public.task_display_settings drop constraint if exists task_display_settings_group_row_color_check;
alter table public.task_display_settings add constraint task_display_settings_group_row_color_check
  check (group_row_color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
alter table public.inventory_locations drop constraint if exists inventory_locations_color_check;
alter table public.inventory_locations add constraint inventory_locations_color_check
  check (color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));

CREATE OR REPLACE FUNCTION public.inventory_set_location_color(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare loc public.inventory_locations; clean text := nullif(trim(coalesce(p_color, '')), '');
begin
  select * into loc from public.inventory_locations where id = p_id for update;
  if loc.id is null then raise exception 'divisao_nao_encontrada'; end if;
  if not public.can_manage_inventory(loc.group_id) then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if clean is not null and clean <> all (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_divisao_invalida';
  end if;
  if loc.color is not distinct from clean then return; end if;
  update public.inventory_locations set color = clean where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.location_color', 'inventory_location', p_id::text,
    jsonb_build_object('name', loc.name, 'from_color', loc.color, 'to_color', clean));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_color_set(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Cor do evento no Calendário; vazia = a do responsável pela ação do evento. Função própria (não task_event_save):
-- salvar o evento ou reimportar o CSV sem a coluna não apaga a cor escolhida.
declare clean text := nullif(trim(coalesce(p_color, '')), ''); e public.task_events%rowtype;
begin
  if clean is not null and clean <> all (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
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
