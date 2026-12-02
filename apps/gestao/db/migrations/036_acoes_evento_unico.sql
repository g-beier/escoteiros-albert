-- 036 — Ações: um evento é uma ação só (apps/gestao/docs/acoes/modelo.md).
--
-- O evento é a ação: preparação e inscrição deixam de ser tipos à parte. A ação do evento (`kind = evento`, sempre
-- ligada a um evento, cadastrada e editada junto com ele) é acompanhada mês a mês desde o início do acompanhamento
-- (`starts_on`; o app sugere 4 meses antes, editável em cada evento) até o mês do evento, a última coluna. Num evento de
-- outro órgão a preparação são as inscrições (em geral nominal: uma linha por pessoa). As ações de preparação e de
-- inscrição viram ações do evento, com o prazo na data do evento. A antecedência por órgão (`lead_months`) sai.

drop view public.task_rows;
drop function public.task_save(uuid, uuid, uuid, public.task_kind, public.task_cadence, text, text, uuid, date, date, text,
  smallint[], uuid[], integer, text, jsonb, jsonb, text, boolean, smallint[], uuid[], text);
alter table public.tasks drop constraint tasks_event_kind;

update public.tasks set kind = 'evento', due_on = null, due_kind = 'dia', updated_at = now()
where kind in ('preparacao', 'inscricao');

alter type public.task_kind rename to task_kind_old;
create type public.task_kind as enum ('evento', 'continua', 'sem_data', 'pontual');
alter table public.tasks alter column kind type public.task_kind using kind::text::public.task_kind;
drop type public.task_kind_old;
alter table public.tasks add constraint tasks_event_kind check (kind <> 'evento' or event_id is not null);

/**
 * Cria (sem `p_task_id`) ou altera uma ação; devolve o id. Responsáveis: `[{"associate_id": …} | {"area_id": …}]`.
 * Origens: `[{"kind": "indicador", "code": "059"} | {"kind": "calendario"} | {"kind": "documento", "label": "Doc01"}]`.
 * Mensal sem início começa no mês de hoje (ou no início do plano, se for depois). `p_due_kind = mes`: o prazo vira o
 * último dia do mês informado.
 */
create function public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind,
  p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date,
  p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text,
  p_responsibles jsonb, p_origins jsonb, p_unit text default 'grupo', p_group_line boolean default false,
  p_semesters smallint[] default '{}', p_people uuid[] default '{}', p_due_kind text default 'dia') returns uuid
  language plpgsql security definer set search_path to '' as $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on; due date := p_due_on;
  v_unit text := coalesce(p_unit, 'grupo'); v_due_kind text := coalesce(p_due_kind, 'dia');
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
  elsif p_kind = 'evento' then
    raise exception 'Escolha o evento que a ação acompanha';
  end if;
  if p_cadence = 'continua' and coalesce(cardinality(p_months), 0) = 0 then raise exception 'Marque os meses acompanhados'; end if;
  if p_cadence = 'semestral' and coalesce(cardinality(p_semesters), 0) = 0 then raise exception 'Marque os semestres acompanhados'; end if;
  if coalesce(p_semesters, '{}') <@ array[1, 2]::smallint[] is not true then raise exception 'Semestre inválido'; end if;
  if v_unit = 'secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'Escolha as seções acompanhadas'; end if;
  if v_unit = 'pessoa' and coalesce(cardinality(p_people), 0) = 0 then raise exception 'Escolha as pessoas acompanhadas'; end if;
  if v_due_kind = 'mes' and due is null then raise exception 'Escolha o mês da ação'; end if;
  if v_due_kind = 'mes' then due := (date_trunc('month', due) + interval '1 month - 1 day')::date; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if due is not null and starts is not null and due < starts then raise exception 'A data da ação deve ser depois do início'; end if;
  if jsonb_typeof(coalesce(p_responsibles, '[]')) <> 'array' or jsonb_array_length(coalesce(p_responsibles, '[]')) = 0 then
    raise exception 'Escolha pelo menos um responsável';
  end if;

  if p_task_id is null then
    insert into public.tasks(group_id, plan_id, kind, cadence, title, short, event_id, starts_on, due_on, date_text, months,
      remind_days, notes, position, created_by, unit, group_line, semesters, due_kind)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, due, public.tasks_clean(p_date_text), case when p_cadence = 'continua' then coalesce(p_months, '{}') else '{}' end,
      p_remind_days, public.tasks_clean(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid(),
      v_unit, v_unit = 'secao' and coalesce(p_group_line, false),
      case when p_cadence = 'semestral' then coalesce(p_semesters, '{}') else '{}' end, v_due_kind)
    returning id into saved;
  else
    t := public.task_for_edit(p_task_id);
    if t.group_id <> p_group_id then raise exception 'Ação não encontrada'; end if;
    before := public.task_snapshot(t.id);
    update public.tasks set plan_id = p_plan_id, kind = p_kind, cadence = p_cadence, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), event_id = p_event_id, starts_on = starts, due_on = due,
      date_text = public.tasks_clean(p_date_text),
      months = case when p_cadence = 'continua' then coalesce(p_months, '{}') else '{}' end, remind_days = p_remind_days,
      notes = public.tasks_clean(p_notes), unit = v_unit, group_line = v_unit = 'secao' and coalesce(p_group_line, false),
      semesters = case when p_cadence = 'semestral' then coalesce(p_semesters, '{}') else '{}' end, due_kind = v_due_kind,
      updated_at = now()
    where id = t.id returning id into saved;
    delete from public.task_responsibles where task_id = saved;
    delete from public.task_origins where task_id = saved;
  end if;

  for item in select value from jsonb_array_elements(p_responsibles) loop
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

  perform public.tasks_audit(p_group_id, case when before is null then 'task.created' else 'task.updated' end, 'task', saved,
    jsonb_build_object('before', before, 'after', public.task_snapshot(saved)));
  return saved;
end;
$$;

create view public.task_rows with (security_invoker = true) as
select t.id, t.group_id, t.plan_id, p.year as plan_year, t.kind, t.cadence, t.title, t.short, t.event_id,
  e.title as event_title, e.short as event_short, e.starts_on as event_starts_on, e.ends_on as event_ends_on,
  e.registration_until as event_registration_until, e.organizer_id as event_organizer_id,
  t.starts_on, t.due_on, t.date_text, t.months, t.remind_days, t.notes, t.position, t.created_by, t.created_at,
  t.updated_at, r.responsibles, t.unit, t.group_line, t.semesters, t.due_kind,
  public.task_people_json(t.id) as people,
  coalesce((select jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position)
    from public.task_origins o where o.task_id = t.id), '[]') as origins,
  coalesce((select array_agg(s.section_id) from public.task_sections s where s.task_id = t.id), '{}') as section_ids,
  public.task_is_mine(t.id) as mine,
  public.inventory_search_normalize(concat_ws(' ', t.title, t.short, e.title, e.short, t.notes,
    (select string_agg(concat_ws(' ', x->>'label', x->>'name'), ' ') from jsonb_array_elements(r.responsibles) x)))
    as search_text
from public.tasks t
join public.task_plans p on p.id = t.plan_id
left join public.task_events e on e.id = t.event_id
cross join lateral (select public.task_responsibles_json(t.id) as responsibles) r;
grant select on public.task_rows to authenticated;

-- antecedência por órgão: sai (a sugestão de início é a mesma em todo evento e se ajusta no próprio evento)
drop function public.task_organizer_save(uuid, uuid, text, text, boolean, integer, boolean);
alter table public.task_organizers drop column lead_months;

create or replace function public.tasks_seed(p_group_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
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

create function public.task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean,
  p_commemorative boolean) returns uuid
  language plpgsql security definer set search_path to '' as $$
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

do $$
declare fn text;
begin
  foreach fn in array array[
    'task_save(uuid,uuid,uuid,public.task_kind,public.task_cadence,text,text,uuid,date,date,text,smallint[],uuid[],integer,text,jsonb,jsonb,text,boolean,smallint[],uuid[],text)',
    'task_organizer_save(uuid,uuid,text,text,boolean,boolean)'] loop
    execute format('revoke all on function public.%s from public', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end;
$$;
