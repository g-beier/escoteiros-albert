-- 037 — Ações: acompanhamento por etapas (apps/gestao/docs/acoes/modelo.md).
--
-- Uma ação por etapas tem as suas colunas (`task_stages`): nome curto e janela de meses (`starts_on` a `ends_on`, 1º dia
-- do mês). A coluna aparece a partir do mês em que a etapa começa; depois do fim, sem marca, fica atrasada. As linhas são
-- as mesmas de sempre (grupo, seções ou pessoas) e iguais em todas as etapas; o que não se aplica se marca "-----".
-- A marca de uma etapa aponta para ela (`task_checks.stage_id`), porque duas etapas podem ter a mesma janela.
-- "Por semestre" vira duas etapas (1º semestre jan–jul, 2º semestre ago–dez, só as marcadas), com as marcas; a cadência
-- `semestral` e a coluna `semesters` saem. Mensal, contínua e única ficam como estão.

create table public.task_stages (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  position smallint not null default 0,
  label text not null,
  starts_on date not null,
  ends_on date not null,
  constraint task_stages_label check (char_length(label) between 1 and 40),
  constraint task_stages_months check (extract(day from starts_on) = 1 and extract(day from ends_on) = 1),
  constraint task_stages_order check (ends_on >= starts_on)
);
create index task_stages_task_idx on public.task_stages(task_id, position);
create index task_stages_group_idx on public.task_stages(group_id);
alter table public.task_stages enable row level security;
create policy "tasks readers read task_stages" on public.task_stages for select using (public.can_read_tasks(group_id));
grant select on public.task_stages to authenticated;

alter table public.task_checks
  add column stage_id uuid references public.task_stages(id) on delete cascade,
  drop constraint task_checks_unique,
  add constraint task_checks_unique unique nulls not distinct (task_id, period, stage_id, section_id, associate_id),
  add constraint task_checks_stage check (stage_id is null or period is null);
create index task_checks_stage_idx on public.task_checks(stage_id);

-- Quem depende da cadência e dos semestres
drop view public.task_rows;
drop function public.task_save(uuid, uuid, uuid, public.task_kind, public.task_cadence, text, text, uuid, date, date, text,
  smallint[], uuid[], integer, text, jsonb, jsonb, text, boolean, smallint[], uuid[], text);
drop function public.task_check_set(uuid, date, uuid, text, date, text, uuid);
alter table public.tasks drop constraint tasks_mensal_start, drop constraint tasks_semestral, drop constraint tasks_semesters;

-- semestral → etapas (com as marcas)
insert into public.task_stages(task_id, group_id, position, label, starts_on, ends_on)
select t.id, t.group_id, s.n - 1, case when s.n = 1 then '1º semestre' else '2º semestre' end,
  make_date(p.year, case when s.n = 1 then 1 else 8 end, 1), make_date(p.year, case when s.n = 1 then 7 else 12 end, 1)
from public.tasks t join public.task_plans p on p.id = t.plan_id cross join lateral unnest(t.semesters) s(n)
where t.cadence = 'semestral';
update public.task_checks c set stage_id = s.id, period = null
from public.task_stages s
where s.task_id = c.task_id and c.period = s.starts_on
  and exists (select 1 from public.tasks t where t.id = c.task_id and t.cadence = 'semestral');
delete from public.task_checks c
where c.stage_id is null and exists (select 1 from public.tasks t where t.id = c.task_id and t.cadence = 'semestral');

create type public.task_cadence_new as enum ('mensal', 'continua', 'etapas', 'unica');
alter table public.tasks alter column cadence type public.task_cadence_new
  using (case cadence::text when 'semestral' then 'etapas' else cadence::text end)::public.task_cadence_new;
drop type public.task_cadence;
alter type public.task_cadence_new rename to task_cadence;
alter table public.tasks drop column semesters;
alter table public.tasks add constraint tasks_mensal_start check (cadence <> 'mensal' or starts_on is not null);

create or replace function public.task_snapshot(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select to_jsonb(t) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object(
      'responsibles', (select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id) order by r.position), '[]')
        from public.task_responsibles r where r.task_id = t.id),
      'origins', (select coalesce(jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position), '[]')
        from public.task_origins o where o.task_id = t.id),
      'sections', (select coalesce(jsonb_agg(s.section_id), '[]') from public.task_sections s where s.task_id = t.id),
      'people', (select coalesce(jsonb_agg(p.associate_id order by p.position), '[]') from public.task_people p where p.task_id = t.id),
      'stages', (select coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on)
        order by s.position), '[]') from public.task_stages s where s.task_id = t.id))
  from public.tasks t where t.id = p_task_id;
$$;

/**
 * Cria (sem `p_task_id`) ou altera uma ação; devolve o id. Responsáveis: `[{"associate_id": …} | {"area_id": …}]`.
 * Origens: `[{"kind": "indicador", "code": "059"} | {"kind": "calendario"} | {"kind": "documento", "label": "Doc01"}]`.
 * Mensal sem início começa no mês de hoje (ou no início do plano, se for depois). `p_due_kind = mes`: o prazo vira o
 * último dia do mês informado. Etapas (`p_cadence = etapas`): `[{"id"?: …, "label": "Escolha", "starts_on": "2027-01-01",
 * "ends_on": "2027-07-01"}]`, na ordem; com `id` mantém a etapa (e as marcas dela), sem `id` cria, as que faltam somem.
 */
create function public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind,
  p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date,
  p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text,
  p_responsibles jsonb, p_origins jsonb, p_unit text default 'grupo', p_group_line boolean default false,
  p_people uuid[] default '{}', p_due_kind text default 'dia', p_stages jsonb default '[]') returns uuid
  language plpgsql security definer set search_path to '' as $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on; due date := p_due_on; stage_ids uuid[] := '{}';
  st_id uuid; st_label text; st_from date; st_to date;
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
  if jsonb_typeof(coalesce(p_stages, '[]')) <> 'array' then raise exception 'Etapas inválidas'; end if;
  if p_cadence = 'etapas' and jsonb_array_length(coalesce(p_stages, '[]')) = 0 then raise exception 'Informe as etapas'; end if;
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
      remind_days, notes, position, created_by, unit, group_line, due_kind)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, due, public.tasks_clean(p_date_text), case when p_cadence = 'continua' then coalesce(p_months, '{}') else '{}' end,
      p_remind_days, public.tasks_clean(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid(),
      v_unit, v_unit = 'secao' and coalesce(p_group_line, false), v_due_kind)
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
      due_kind = v_due_kind,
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

  -- etapas (só na cadência por etapas): mantém as que vêm com id, cria as novas, apaga as que faltam (com as marcas)
  pos := 0;
  if p_cadence = 'etapas' then
    for item in select value from jsonb_array_elements(p_stages) loop
      st_label := public.tasks_clean(item->>'label');
      st_from := date_trunc('month', nullif(item->>'starts_on', '')::date)::date;
      st_to := date_trunc('month', nullif(item->>'ends_on', '')::date)::date;
      if st_label is null or char_length(st_label) > 40 then raise exception 'Informe o nome de cada etapa (até 40 letras)'; end if;
      if st_from is null or st_to is null then raise exception 'Informe os meses da etapa %', st_label; end if;
      if st_to < st_from then raise exception 'A etapa % termina antes de começar', st_label; end if;
      if st_from < date_trunc('month', plan.starts_on)::date or st_to > make_date(plan.year, 12, 1) then
        raise exception 'A etapa % fica fora do plano', st_label;
      end if;
      st_id := nullif(item->>'id', '')::uuid;
      if st_id is not null and exists (select 1 from public.task_stages where id = st_id and task_id = saved) then
        update public.task_stages set label = st_label, starts_on = st_from, ends_on = st_to, position = pos where id = st_id;
      else
        insert into public.task_stages(task_id, group_id, position, label, starts_on, ends_on)
        values (saved, p_group_id, pos, st_label, st_from, st_to) returning id into st_id;
      end if;
      stage_ids := stage_ids || st_id;
      pos := pos + 1;
    end loop;
  end if;
  delete from public.task_stages where task_id = saved and id <> all(stage_ids);

  perform public.tasks_audit(p_group_id, case when before is null then 'task.created' else 'task.updated' end, 'task', saved,
    jsonb_build_object('before', before, 'after', public.task_snapshot(saved)));
  return saved;
end;
$$;

/**
 * Marca uma célula da grade: o período (`p_period`: qualquer dia do mês na mensal/contínua; nulo na única e nas
 * etapas, que usam `p_stage_id`) × a unidade (`p_section_id` numa seção, `p_associate_id` numa
 * pessoa, ambos nulos no grupo ou na linha do grupo). Tudo vazio apaga a marca. Editor marca qualquer ação; Colaborador,
 * as que ele ou uma área dele responde.
 */
create function public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date,
  p_note text, p_associate_id uuid default null, p_stage_id uuid default null) returns void
  language plpgsql security definer set search_path to '' as $$
declare
  t public.tasks%rowtype; plan_year int; m date := date_trunc('month', p_period)::date; before jsonb;
  clean_note text := public.tasks_clean(p_note);
begin
  select * into t from public.tasks where id = p_task_id;
  if t.id is null or not public.can_write_tasks(t.group_id) then raise exception 'Ação não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(t.group_id) and not public.task_is_mine(t.id) then
    raise exception 'Só quem responde pela ação ou um Editor das Ações marca o acompanhamento';
  end if;
  select year into plan_year from public.task_plans where id = t.plan_id;
  if p_value is not null and p_value not in ('ok', 'nao', 'na') then raise exception 'Marca inválida'; end if;

  -- período
  if t.cadence in ('mensal', 'continua') and m is null then raise exception 'Informe o mês'; end if;
  if t.cadence = 'continua' and extract(month from m)::smallint <> all(t.months) then
    raise exception 'A ação não é acompanhada nesse mês';
  end if;
  if t.cadence = 'etapas' then
    if p_stage_id is null or not exists (select 1 from public.task_stages where id = p_stage_id and task_id = t.id) then
      raise exception 'Informe a etapa';
    end if;
    m := null;
  elsif p_stage_id is not null then
    raise exception 'A ação não é acompanhada por etapas';
  end if;
  if t.cadence = 'unica' then m := null; end if;

  -- unidade
  if p_section_id is not null and p_associate_id is not null then raise exception 'Marque uma seção ou uma pessoa'; end if;
  if t.unit = 'grupo' and (p_section_id is not null or p_associate_id is not null) then
    raise exception 'A ação é acompanhada pelo grupo';
  end if;
  if t.unit = 'secao' then
    if p_associate_id is not null then raise exception 'A ação é acompanhada por seção'; end if;
    if p_section_id is null and not t.group_line then raise exception 'Escolha a seção'; end if;
    if p_section_id is not null and not exists (select 1 from public.task_sections where task_id = t.id and section_id = p_section_id) then
      raise exception 'A ação não é acompanhada nessa seção';
    end if;
  end if;
  if t.unit = 'pessoa' then
    if p_section_id is not null then raise exception 'A ação é acompanhada por pessoa'; end if;
    if p_associate_id is null or not exists (select 1 from public.task_people where task_id = t.id and associate_id = p_associate_id) then
      raise exception 'A pessoa não é acompanhada nesta ação';
    end if;
  end if;
  if p_done_on > public.tasks_today() then raise exception 'A data feita não pode ser futura'; end if;

  select to_jsonb(c) - 'id' - 'group_id' into before from public.task_checks c
  where c.task_id = t.id and c.period is not distinct from m and c.stage_id is not distinct from p_stage_id
    and c.section_id is not distinct from p_section_id and c.associate_id is not distinct from p_associate_id;
  if p_value is null and p_done_on is null and clean_note is null then
    delete from public.task_checks
    where task_id = t.id and period is not distinct from m and stage_id is not distinct from p_stage_id
      and section_id is not distinct from p_section_id and associate_id is not distinct from p_associate_id;
  else
    insert into public.task_checks(task_id, group_id, period, stage_id, section_id, associate_id, value, done_on, note,
      updated_by, updated_at)
    values (t.id, t.group_id, m, p_stage_id, p_section_id, p_associate_id, p_value, p_done_on, clean_note, auth.uid(), now())
    on conflict on constraint task_checks_unique do update set value = excluded.value, done_on = excluded.done_on,
      note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  perform public.tasks_audit(t.group_id, 'task.checked', 'task', t.id, jsonb_build_object('period', m, 'stage_id', p_stage_id,
    'section_id', p_section_id, 'associate_id', p_associate_id, 'before', before,
    'after', jsonb_build_object('value', p_value, 'done_on', p_done_on, 'note', clean_note)));
end;
$$;

create view public.task_rows with (security_invoker = true) as
select t.id, t.group_id, t.plan_id, p.year as plan_year, t.kind, t.cadence, t.title, t.short, t.event_id,
  e.title as event_title, e.short as event_short, e.starts_on as event_starts_on, e.ends_on as event_ends_on,
  e.registration_until as event_registration_until, e.organizer_id as event_organizer_id,
  t.starts_on, t.due_on, t.date_text, t.months, t.remind_days, t.notes, t.position, t.created_by, t.created_at,
  t.updated_at, r.responsibles, t.unit, t.group_line, t.due_kind,
  coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on)
    order by s.position) from public.task_stages s where s.task_id = t.id), '[]') as stages,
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

create or replace function public.import_tasks(p_group_id uuid, p_rows jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
declare
  r jsonb;
  v_plan uuid;
  v_event uuid;
  v_task uuid;
  created integer := 0;
  updated integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam ações'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception 'não há Programa de Grupo de %', r->>'year'; end if;
      v_event := nullif(r->>'event_id', '')::uuid;
      if v_event is null and nullif(r->>'event_title', '') is not null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(r->>'event_title') and e.starts_on = (r->>'event_starts_on')::date;
        if v_event is null then raise exception 'evento "%" não encontrado', r->>'event_title'; end if;
      end if;
      v_task := nullif(r->>'id', '')::uuid;
      if v_task is null then
        select t.id into v_task from public.tasks t
        where t.plan_id = v_plan and t.kind = (r->>'kind')::public.task_kind and lower(t.title) = lower(trim(r->>'title'))
          and t.event_id is not distinct from v_event
        limit 1;
      end if;
      perform public.task_save(p_group_id, v_task, v_plan, (r->>'kind')::public.task_kind,
        (r->>'cadence')::public.task_cadence, r->>'title', r->>'short', v_event, nullif(r->>'starts_on', '')::date,
        nullif(r->>'due_on', '')::date, r->>'date_text',
        coalesce(array(select jsonb_array_elements_text(r->'months'))::smallint[], '{}'),
        coalesce(array(select jsonb_array_elements_text(r->'section_ids'))::uuid[], '{}'),
        nullif(r->>'remind_days', '')::int, r->>'notes', r->'responsibles', coalesce(r->'origins', '[]'),
        coalesce(nullif(r->>'unit', ''), 'grupo'), coalesce((r->>'group_line')::boolean, false),
        coalesce(array(select jsonb_array_elements_text(r->'people'))::uuid[], '{}'),
        coalesce(nullif(r->>'due_kind', ''), 'dia'), coalesce(r->'stages', '[]'));
      if v_task is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception 'acoes.csv, linha %: %', r->>'line', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('ações novas', created, 'ações atualizadas', updated);
end;
$$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'task_save(uuid,uuid,uuid,public.task_kind,public.task_cadence,text,text,uuid,date,date,text,smallint[],uuid[],integer,text,jsonb,jsonb,text,boolean,uuid[],text,jsonb)',
    'task_check_set(uuid,date,uuid,text,date,text,uuid,uuid)'] loop
    execute format('revoke all on function public.%s from public', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
  revoke all on function public.import_tasks(uuid, jsonb) from public;
end;
$$;
