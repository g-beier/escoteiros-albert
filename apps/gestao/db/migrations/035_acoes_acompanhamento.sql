-- 035 — Ações: formatos de acompanhamento da entrevista sobre o Doc 04 (apps/gestao/docs/acoes/modelo.md).
--
-- Cada ação combina um PERÍODO (colunas da grade) com uma UNIDADE (linhas):
--   cadência  mensal     um período por mês, do início até o mês da data
--             continua   um período por mês do plano; os meses fora de `months` não se aplicam ("-----")
--             semestral  um período por semestre de `semesters` (1 = janeiro a julho, 2 = agosto a dezembro; a marca
--                        fica no 1º dia do semestre: AAAA-01-01 / AAAA-08-01). "A cada ciclo de programa",
--                        "Semestralmente" ou "Primeiro semestre" são só o rótulo (`date_text`)
--             unica      um período só (com prazo ou sem)
--   unidade   grupo      uma linha
--             secao      uma linha por seção de `task_sections` (+ a linha do grupo/Diretoria com `group_line`)
--             pessoa     uma linha por pessoa acompanhada (`task_people`; não é o responsável: na inscrição num curso,
--                        a DME responde e as linhas são os voluntários que vão se inscrever)
-- A antiga cadência `por_secao` vira `unica` + unidade `secao`.
--
-- Prazo: `due_kind` dia (a data), ate ("Até 10.5"), mes (ação do mês: feita dentro do mês; `due_on` = último dia).
-- Órgãos: `lead_months` = antecedência padrão da preparação (2 nos do grupo, 4 nos de fora) e `commemorative` (datas
-- comemorativas: nunca tachadas na linha do tempo).

-- Quem depende do tipo e das colunas que mudam
drop view public.task_rows;
drop function public.task_save(uuid, uuid, uuid, public.task_kind, public.task_cadence, text, text, uuid, date, date, text,
  smallint[], uuid[], integer, text, jsonb, jsonb);
drop function public.task_check_set(uuid, date, uuid, text, date, text);
drop function public.task_organizer_save(uuid, uuid, text, text, boolean);

-- Ações ---------------------------------------------------------------------------------------------------------------

alter table public.tasks
  add column unit text not null default 'grupo',
  add column group_line boolean not null default false,
  add column semesters smallint[] not null default '{}',
  add column due_kind text not null default 'dia',
  add constraint tasks_unit check (unit in ('grupo', 'secao', 'pessoa')),
  add constraint tasks_semesters check (semesters <@ array[1, 2]::smallint[]),
  add constraint tasks_due_kind check (due_kind in ('dia', 'ate', 'mes'));

update public.tasks set unit = 'secao' where cadence = 'por_secao';

create type public.task_cadence_new as enum ('mensal', 'continua', 'semestral', 'unica');
alter table public.tasks drop constraint tasks_mensal_start;
alter table public.tasks alter column cadence type public.task_cadence_new
  using (case cadence::text when 'por_secao' then 'unica' else cadence::text end)::public.task_cadence_new;
drop type public.task_cadence;
alter type public.task_cadence_new rename to task_cadence;
alter table public.tasks
  add constraint tasks_mensal_start check (cadence <> 'mensal' or starts_on is not null),
  add constraint tasks_semestral check (cadence <> 'semestral' or cardinality(semesters) > 0);

create table public.task_people (
  task_id uuid not null references public.tasks(id) on delete cascade,
  associate_id uuid not null references public.associates(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  position smallint not null default 0,
  primary key (task_id, associate_id)
);
create index task_people_associate_idx on public.task_people(associate_id);
alter table public.task_people enable row level security;
create policy "tasks readers read task_people" on public.task_people for select using (public.can_read_tasks(group_id));
grant select on public.task_people to authenticated;

-- Marcas: também por pessoa
alter table public.task_checks
  add column associate_id uuid references public.associates(id) on delete cascade,
  drop constraint task_checks_unique,
  add constraint task_checks_unique unique nulls not distinct (task_id, period, section_id, associate_id),
  add constraint task_checks_one_unit check (section_id is null or associate_id is null);

-- Órgãos ----------------------------------------------------------------------------------------------------------------

alter table public.task_organizers
  add column lead_months smallint not null default 2,
  add column commemorative boolean not null default false,
  add constraint task_organizers_lead check (lead_months between 0 and 24);
update public.task_organizers set lead_months = 4 where external;
update public.task_organizers set commemorative = true where name = 'Datas especiais';

create or replace function public.tasks_seed(p_group_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare s record; pos int := 0;
begin
  insert into public.task_organizers(group_id, name, short, external, position, lead_months, commemorative)
  select p_group_id, o.name, o.short, o.external, o.position, case when o.external then 4 else 2 end,
    o.name = 'Datas especiais'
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
  p_lead_months integer, p_commemorative boolean) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'Informe o nome do órgão'; end if;
  if p_lead_months is not null and p_lead_months not between 0 and 24 then raise exception 'Antecedência: de 0 a 24 meses'; end if;
  if p_id is null then
    insert into public.task_organizers(group_id, name, short, external, position, lead_months, commemorative)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), coalesce(p_external, true),
      (select coalesce(max(position), -1) + 1 from public.task_organizers where group_id = p_group_id),
      coalesce(p_lead_months, case when coalesce(p_external, true) then 4 else 2 end), coalesce(p_commemorative, false))
    returning id into saved;
  else
    update public.task_organizers set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short),
      external = coalesce(p_external, external), lead_months = coalesce(p_lead_months, lead_months),
      commemorative = coalesce(p_commemorative, commemorative)
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Órgão não encontrado'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_organizer.saved', 'task_organizer', saved,
    jsonb_build_object('name', p_name, 'lead_months', p_lead_months, 'commemorative', p_commemorative));
  return saved;
exception when unique_violation then raise exception 'Já existe um órgão com esse nome';
end;
$$;

-- Salvar a ação ---------------------------------------------------------------------------------------------------------

create or replace function public.task_snapshot(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select to_jsonb(t) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object(
      'responsibles', (select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id) order by r.position), '[]')
        from public.task_responsibles r where r.task_id = t.id),
      'origins', (select coalesce(jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position), '[]')
        from public.task_origins o where o.task_id = t.id),
      'sections', (select coalesce(jsonb_agg(s.section_id), '[]') from public.task_sections s where s.task_id = t.id),
      'people', (select coalesce(jsonb_agg(p.associate_id order by p.position), '[]') from public.task_people p where p.task_id = t.id))
  from public.tasks t where t.id = p_task_id;
$$;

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
  elsif p_kind in ('preparacao', 'inscricao') then
    raise exception 'Escolha o evento que a ação prepara ou acompanha';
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

-- Marcar o acompanhamento ---------------------------------------------------------------------------------------------

/**
 * Marca uma célula da grade: o período (`p_period`: qualquer dia do mês na mensal/contínua; o 1º dia do semestre,
 * AAAA-01-01 ou AAAA-08-01, na semestral; nulo na única) × a unidade (`p_section_id` numa seção, `p_associate_id` numa
 * pessoa, ambos nulos no grupo ou na linha do grupo). Tudo vazio apaga a marca. Editor marca qualquer ação; Colaborador,
 * as que ele ou uma área dele responde.
 */
create function public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date,
  p_note text, p_associate_id uuid default null) returns void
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
  if t.cadence = 'semestral' then
    if m is distinct from make_date(plan_year, 1, 1) and m is distinct from make_date(plan_year, 8, 1) then
      raise exception 'Informe o semestre';
    end if;
    if (case when extract(month from m) = 1 then 1 else 2 end)::smallint <> all(t.semesters) then
      raise exception 'A ação não é acompanhada nesse semestre';
    end if;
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
  where c.task_id = t.id and c.period is not distinct from m and c.section_id is not distinct from p_section_id
    and c.associate_id is not distinct from p_associate_id;
  if p_value is null and p_done_on is null and clean_note is null then
    delete from public.task_checks
    where task_id = t.id and period is not distinct from m and section_id is not distinct from p_section_id
      and associate_id is not distinct from p_associate_id;
  else
    insert into public.task_checks(task_id, group_id, period, section_id, associate_id, value, done_on, note, updated_by, updated_at)
    values (t.id, t.group_id, m, p_section_id, p_associate_id, p_value, p_done_on, clean_note, auth.uid(), now())
    on conflict on constraint task_checks_unique do update set value = excluded.value, done_on = excluded.done_on,
      note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  perform public.tasks_audit(t.group_id, 'task.checked', 'task', t.id, jsonb_build_object('period', m,
    'section_id', p_section_id, 'associate_id', p_associate_id, 'before', before,
    'after', jsonb_build_object('value', p_value, 'done_on', p_done_on, 'note', clean_note)));
end;
$$;

-- Visão -------------------------------------------------------------------------------------------------------------------

/** Pessoas acompanhadas de uma ação (nominal), com nome e apelido: também para quem não lê o Associados. */
create function public.task_people_json(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('associate_id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''))
    order by p.position), '[]')
  from public.task_people p join public.associates a on a.id = p.associate_id
  where p.task_id = p_task_id and public.can_read_tasks(p.group_id) and a.deletion_due_on is null;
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

-- Importação (034) com os campos novos ------------------------------------------------------------------------------------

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
        coalesce(array(select jsonb_array_elements_text(r->'semesters'))::smallint[], '{}'),
        coalesce(array(select jsonb_array_elements_text(r->'people'))::uuid[], '{}'),
        coalesce(nullif(r->>'due_kind', ''), 'dia'));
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
  foreach fn in array array['task_people_json(uuid)',
    'task_organizer_save(uuid,uuid,text,text,boolean,integer,boolean)',
    'task_save(uuid,uuid,uuid,public.task_kind,public.task_cadence,text,text,uuid,date,date,text,smallint[],uuid[],integer,text,jsonb,jsonb,text,boolean,smallint[],uuid[],text)',
    'task_check_set(uuid,date,uuid,text,date,text,uuid)'] loop
    execute format('revoke all on function public.%s from public', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
  revoke all on function public.import_tasks(uuid, jsonb) from public;
end;
$$;
