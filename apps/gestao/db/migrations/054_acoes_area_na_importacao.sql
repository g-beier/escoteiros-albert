-- Importação das Ações: áreas novas criadas na conciliação dos responsáveis. Uma sigla da planilha sem área (DP, DRI,
-- APFs) pode ser vinculada a `{"new_area": "DP"}`: a área é criada no mesmo lote (nome = sigla, sem membros, que o
-- Editor completa em Configurações › Áreas) e o vínculo e as ações passam a apontar para ela.

/**
 * Troca `{new_area: "DP"}` por `{area_id}` em `refs` (acoes-responsaveis) e `responsibles` (acoes), achando a área pela
 * sigla ou pelo nome (sem caixa) ou criando-a (auditada como `task_area.saved`).
 */
create function public.import_task_new_areas(p_group_id uuid, p_rows jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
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
revoke all on function public.import_task_new_areas(uuid, jsonb) from public;

create or replace function public.import_batch(p_group_id uuid, p_files jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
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
