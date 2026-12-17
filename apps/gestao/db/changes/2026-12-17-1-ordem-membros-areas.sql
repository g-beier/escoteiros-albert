begin;

alter table public.task_area_members add column if not exists position integer not null default 0;
alter table public.task_areas add column if not exists member_order uuid[] not null default '{}';

CREATE OR REPLACE FUNCTION public.task_area_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'informe_o_nome_da_area'; end if;
  if public.tasks_clean(p_short) is null then raise exception 'informe_a_sigla_da_area'; end if;
  if exists (select 1 from unnest(coalesce(p_member_ids, '{}')) m(id)
    where not exists (select 1 from public.associates a where a.id = m.id and a.group_id = p_group_id and a.branch = 'adulto')) then
    raise exception 'so_adultos_do_grupo_podem_ser_membros_de_uma_area';
  end if;
  if p_id is null then
    insert into public.task_areas(group_id, name, short, color, position)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), p_color,
      (select coalesce(max(position), -1) + 1 from public.task_areas where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_areas set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short), color = p_color
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'area_nao_encontrada_2'; end if;
  end if;
  -- Diretoria e Escotistas: os membros vêm das funções; não há lista para gravar
  if exists (select 1 from public.task_areas where id = saved and members_from is not null) then p_member_ids := '{}'; end if;
  delete from public.task_area_members where area_id = saved and associate_id <> all(coalesce(p_member_ids, '{}'));
  insert into public.task_area_members(area_id, associate_id, group_id, position)
  select saved, m.id, p_group_id, min(m.ordinality)::integer
  from unnest(p_member_ids) with ordinality m(id, ordinality)
  group by m.id
  on conflict (area_id, associate_id) do update set position = excluded.position
  where task_area_members.position is distinct from excluded.position;
  perform public.tasks_audit(p_group_id, 'task_area.saved', 'task_area', saved,
    jsonb_build_object('name', p_name, 'short', p_short, 'members', p_member_ids));
  return saved;
exception when unique_violation then raise exception 'ja_existe_uma_area_com_essa_sigla';
end;
$$;

CREATE OR REPLACE FUNCTION public.task_area_save_member_order(p_group_id uuid, p_id uuid, p_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  previous uuid[];
  selected uuid[];
begin
  perform public.tasks_require_manage(p_group_id);
  select member_order into previous from public.task_areas
  where id = p_id and group_id = p_group_id and (section_id is not null or members_from is not null)
  for update;
  if not found then raise exception 'area_nao_encontrada_2'; end if;

  -- O formulário pode ter sido aberto antes de uma mudança nas funções. Só ordena membros atuais
  -- e mantém as posições relativas já registradas para quem estiver fora da lista atual.
  select coalesce(array_agg(m.id order by m.position), '{}') into selected
  from (
    select i.id, min(i.position) as position
    from unnest(p_ids) with ordinality i(id, position)
    join public.task_area_people(p_group_id) p on p.area_id = p_id and p.associate_id = i.id
    group by i.id
  ) m;
  selected := selected || array(
    select i.id from unnest(previous) i(id) where i.id <> all(selected)
  );
  if previous is distinct from selected then
    update public.task_areas set member_order = selected where id = p_id;
    perform public.tasks_audit(p_group_id, 'task_area.member_order_saved', 'task_area', p_id,
      jsonb_build_object('before', previous, 'after', selected));
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_areas(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; a public.task_areas; members uuid[]; saved uuid; done int := 0;
begin
  perform public.tasks_require_manage(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      a := null;
      if nullif(r->>'id', '') is not null then
        select * into a from public.task_areas where id = (r->>'id')::uuid and group_id = p_group_id;
      elsif r ? 'section' then
        select * into a from public.task_areas where group_id = p_group_id and section_id = public.import_task_section(p_group_id, r);
        if a.id is null then raise exception '%', public.err('a_secao_nao_tem_area', jsonb_build_array(r->>'section')); end if;
      end if;
      -- Área de seção: os membros são os escotistas dela; Diretoria e Escotistas: pelas funções (a lista do arquivo não vale).
      if a.section_id is not null then
        select coalesce(array_agg(associate_id order by position, associate_id), '{}') into members from public.task_area_members where area_id = a.id;
      elsif a.members_from is not null then
        members := '{}';
      else
        members := coalesce(array(select jsonb_array_elements_text(r->'members'))::uuid[], '{}');
      end if;
      saved := public.task_area_save_home_settings(p_group_id, a.id, r->>'name', r->>'short', nullif(r->>'color', ''), members,
        coalesce(array(select jsonb_array_elements_text(r->'directorates'))::public.directorate[], '{}'),
        coalesce(array(select jsonb_array_elements_text(r->'alerts')), '{}'));
      -- A ordem do arquivo é a ordem das áreas (a da tela e da linha do tempo).
      update public.task_areas set position = (r->>'line')::int - 2
      where id = saved and position is distinct from (r->>'line')::int - 2;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_areas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('áreas', done);
end;
$$;

REVOKE ALL ON FUNCTION public.task_area_save_member_order(p_group_id uuid, p_id uuid, p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_area_save_member_order(p_group_id uuid, p_id uuid, p_ids uuid[]) TO authenticated;

commit;
