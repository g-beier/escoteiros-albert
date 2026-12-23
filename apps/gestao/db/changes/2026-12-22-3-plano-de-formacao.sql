-- Plano de formação de adultos (Doc 19) no Associados: tabelas e funções training_*.
begin;

CREATE OR REPLACE FUNCTION public.audit_module(p_action text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select case
    when p_action like 'inventory.%' then 'inventario'
    when p_action like 'task%' then 'acoes'
    when split_part(p_action, '.', 1) in ('ledger_entry', 'account', 'category', 'debt', 'debt_account', 'fee', 'payment_method',
      'reconciliation', 'statement', 'statement_line', 'import_profile', 'donation_signature', 'donation_receipt', 'registration',
      'finance_publication') then 'financeiro'
    when split_part(p_action, '.', 1) in ('associate', 'associates', 'relative', 'control_status', 'control_item', 'control_items', 'section',
      'patrol', 'attendance', 'enrollment', 'associates_publication', 'training') then 'associados'
    else 'geral'
  end;
$$;

--
-- Plano de formação de adultos (Doc 19): APF, situação formativa e necessidades de cada adulto (retrato atual), cursos
-- (eventos de Ações com uma linha em training_courses), a participação de cada pessoa e as ações individuais do ano.
-- Níveis (smallint): escotista e dirigente 1 = Preliminar, 2 = Intermediário, 3 = Avançado; formador 1 e 2 = CNGA-1 e 2;
-- programa 1 e 2 = CNGPE-1 e 2. 0 = nenhum.
--

CREATE TABLE IF NOT EXISTS public.training_profiles (
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    advisor_id uuid,
    notes text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_profiles_pkey PRIMARY KEY (associate_id),
    CONSTRAINT training_profiles_advisor CHECK ((advisor_id <> associate_id)),
    CONSTRAINT training_profiles_notes CHECK ((char_length(notes) <= 500)),
    CONSTRAINT training_profiles_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_profiles_advisor_id_fkey FOREIGN KEY (advisor_id) REFERENCES public.associates(id) ON DELETE SET NULL,
    CONSTRAINT training_profiles_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_profiles_advisor_idx ON public.training_profiles USING btree (advisor_id);

CREATE TABLE IF NOT EXISTS public.training_lines (
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    line text NOT NULL,
    branch public.scout_branch,
    completed smallint DEFAULT 0 NOT NULL,
    course smallint DEFAULT 0 NOT NULL,
    "position" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT training_lines_key UNIQUE NULLS NOT DISTINCT (associate_id, line, branch),
    CONSTRAINT training_lines_line CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text]))),
    CONSTRAINT training_lines_branch CHECK ((((line = 'escotista'::text) = (branch IS NOT NULL)) AND ((branch IS NULL) OR (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_lines_levels CHECK (((completed >= 0) AND (course >= 0) AND (GREATEST(completed, course) <= CASE WHEN (line = ANY (ARRAY['formador'::text, 'programa'::text])) THEN 2 ELSE 3 END) AND ((course = 0) OR (course > completed)))),
    CONSTRAINT training_lines_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_lines_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.training_needs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    line text,
    branch public.scout_branch,
    level smallint,
    title text,
    done boolean DEFAULT false NOT NULL,
    done_on date,
    "position" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT training_needs_pkey PRIMARY KEY (id),
    CONSTRAINT training_needs_what CHECK ((((title IS NOT NULL) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL)) OR ((title IS NULL) AND (level IS NOT NULL) AND (line IS NOT NULL)))),
    CONSTRAINT training_needs_line CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text]))),
    CONSTRAINT training_needs_branch CHECK (((branch IS NULL) OR ((line = 'escotista'::text) AND (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_needs_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = ANY (ARRAY['formador'::text, 'programa'::text])) THEN 2 ELSE 3 END))),
    CONSTRAINT training_needs_title CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80))),
    CONSTRAINT training_needs_done CHECK ((done OR (done_on IS NULL))),
    CONSTRAINT training_needs_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_needs_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_needs_associate_idx ON public.training_needs USING btree (associate_id);

CREATE TABLE IF NOT EXISTS public.training_courses (
    event_id uuid NOT NULL,
    group_id uuid NOT NULL,
    category text NOT NULL,
    line text,
    branch public.scout_branch,
    price_cents integer,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_courses_pkey PRIMARY KEY (event_id),
    CONSTRAINT training_courses_category CHECK ((category = ANY (ARRAY['preliminar'::text, 'intermediario'::text, 'avancado'::text, 'cnga1'::text, 'cnga2'::text, 'cngpe1'::text, 'cngpe2'::text, 'encontro'::text, 'tecnico'::text, 'ead'::text]))),
    CONSTRAINT training_courses_line CHECK (((line IS NULL) OR ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text])) AND (category = ANY (ARRAY['preliminar'::text, 'intermediario'::text, 'avancado'::text]))))),
    CONSTRAINT training_courses_branch CHECK (((branch IS NULL) OR ((line = 'escotista'::text) AND (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_courses_price CHECK (((price_cents >= 0) AND (price_cents <= 100000000))),
    CONSTRAINT training_courses_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE CASCADE,
    CONSTRAINT training_courses_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);

-- Sem vínculo com task_people: task_save apaga e regrava aquela lista a cada edição do evento.
CREATE TABLE IF NOT EXISTS public.training_participations (
    event_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    status text DEFAULT 'previsto'::text NOT NULL,
    reason text,
    funded boolean DEFAULT false NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_participations_pkey PRIMARY KEY (event_id, associate_id),
    CONSTRAINT training_participations_status CHECK ((status = ANY (ARRAY['previsto'::text, 'inscrito'::text, 'realizado'::text, 'nao_realizado'::text]))),
    CONSTRAINT training_participations_reason CHECK (((status = 'nao_realizado'::text) = (reason IS NOT NULL)) AND (char_length(reason) <= 300)),
    CONSTRAINT training_participations_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.training_courses(event_id) ON DELETE CASCADE,
    CONSTRAINT training_participations_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_participations_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_participations_associate_idx ON public.training_participations USING btree (associate_id);

CREATE TABLE IF NOT EXISTS public.training_actions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    line text,
    branch public.scout_branch,
    level smallint,
    year smallint NOT NULL,
    month smallint,
    status text DEFAULT 'previsto'::text NOT NULL,
    reason text,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_actions_pkey PRIMARY KEY (id),
    CONSTRAINT training_actions_kind CHECK ((kind = ANY (ARRAY['concluir'::text, 'curso'::text, 'averiguar'::text, 'outra'::text]))),
    CONSTRAINT training_actions_title CHECK (((char_length(title) >= 2) AND (char_length(title) <= 200))),
    CONSTRAINT training_actions_target CHECK ((((kind = 'concluir'::text) AND (level IS NOT NULL) AND (line IS NOT NULL)) OR ((kind <> 'concluir'::text) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL)))),
    CONSTRAINT training_actions_line CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text]))),
    CONSTRAINT training_actions_branch CHECK (((branch IS NULL) OR ((line = 'escotista'::text) AND (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_actions_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = ANY (ARRAY['formador'::text, 'programa'::text])) THEN 2 ELSE 3 END))),
    CONSTRAINT training_actions_when CHECK (((year >= 2000) AND (year <= 2100) AND ((month IS NULL) OR ((month >= 1) AND (month <= 12))))),
    CONSTRAINT training_actions_status CHECK ((status = ANY (ARRAY['previsto'::text, 'realizado'::text, 'nao_realizado'::text]))),
    CONSTRAINT training_actions_reason CHECK (((status = 'nao_realizado'::text) = (reason IS NOT NULL)) AND (char_length(reason) <= 300)),
    CONSTRAINT training_actions_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_actions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_actions_group_year_idx ON public.training_actions USING btree (group_id, year);
CREATE INDEX IF NOT EXISTS training_actions_associate_idx ON public.training_actions USING btree (associate_id);

ALTER TABLE public.training_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_needs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_participations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_actions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "associates readers read training profiles" ON public.training_profiles;
CREATE POLICY "associates readers read training profiles" ON public.training_profiles FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training lines" ON public.training_lines;
CREATE POLICY "associates readers read training lines" ON public.training_lines FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training needs" ON public.training_needs;
CREATE POLICY "associates readers read training needs" ON public.training_needs FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training participations" ON public.training_participations;
CREATE POLICY "associates readers read training participations" ON public.training_participations FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training actions" ON public.training_actions;
CREATE POLICY "associates readers read training actions" ON public.training_actions FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
-- O diálogo do evento (Ações) também lê o tipo de curso.
DROP POLICY IF EXISTS "associates and tasks readers read training courses" ON public.training_courses;
CREATE POLICY "associates and tasks readers read training courses" ON public.training_courses FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) OR (group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[]))));
GRANT SELECT ON TABLE public.training_profiles, public.training_lines, public.training_needs, public.training_courses,
  public.training_participations, public.training_actions TO authenticated;

--
-- Name: training_audit; Type: FUNCTION; Schema: public; Owner: -
-- Uso interno das funções training_* (sem acesso pelo app).
--

CREATE OR REPLACE FUNCTION public.training_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), p_action, p_type, p_id::text, p_details);
$$;
REVOKE ALL ON FUNCTION public.training_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb) FROM PUBLIC;

-- Adulto do grupo que o Editor do Associados pode alterar no plano (com trava).
CREATE OR REPLACE FUNCTION public.training_adult_for_edit(p_associate_id uuid) RETURNS public.associates
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_manage_associates(a.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if a.branch <> 'adulto' or a.deletion_due_on is not null then raise exception 'formacao_so_de_adultos'; end if;
  return a;
end;
$$;
REVOKE ALL ON FUNCTION public.training_adult_for_edit(p_associate_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_adult_snapshot(p_associate_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'advisor', (select x.name from public.training_profiles p join public.associates x on x.id = p.advisor_id where p.associate_id = p_associate_id),
    'notes', (select p.notes from public.training_profiles p where p.associate_id = p_associate_id),
    'training_lines', coalesce((select jsonb_agg(concat_ws(' ', l.line, l.branch, 'nível ' || l.completed, case when l.course > 0 then 'curso ' || l.course end)
      order by l.position) from public.training_lines l where l.associate_id = p_associate_id), '[]'::jsonb),
    'training_needs', coalesce((select jsonb_agg(concat_ws(' ', coalesce(n.title, concat_ws(' ', n.line, n.branch, 'nível ' || n.level)), case when n.done then '(realizado)' end)
      order by n.position) from public.training_needs n where n.associate_id = p_associate_id), '[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION public.training_adult_snapshot(p_associate_id uuid) FROM PUBLIC;

--
-- Name: training_adult_save; Type: FUNCTION; Schema: public; Owner: -
-- Grava de uma vez APF, observação, situação por linha/ramo e necessidades (as listas substituem as anteriores).
--

CREATE OR REPLACE FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before jsonb; after jsonb;
begin
  a := public.training_adult_for_edit(p_associate_id);
  if p_advisor_id = a.id then raise exception 'apf_de_si_mesmo'; end if;
  if p_advisor_id is not null and not exists (
    select 1 from public.associates x where x.id = p_advisor_id and x.group_id = a.group_id and x.branch = 'adulto' and x.deletion_due_on is null
  ) then
    raise exception 'apf_nao_encontrado';
  end if;
  before := public.training_adult_snapshot(a.id);
  insert into public.training_profiles(associate_id, group_id, advisor_id, notes, updated_by)
  values (a.id, a.group_id, p_advisor_id, nullif(trim(coalesce(p_notes, '')), ''), auth.uid())
  on conflict (associate_id) do update
    set advisor_id = excluded.advisor_id, notes = excluded.notes, updated_by = excluded.updated_by, updated_at = now();
  begin
    delete from public.training_lines where associate_id = a.id;
    insert into public.training_lines(associate_id, group_id, line, branch, completed, course, position)
    select a.id, a.group_id, v->>'line', nullif(v->>'branch', '')::public.scout_branch,
      coalesce((v->>'completed')::smallint, 0), coalesce((v->>'course')::smallint, 0), (o - 1)::smallint
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality x(v, o);
    delete from public.training_needs where associate_id = a.id;
    insert into public.training_needs(associate_id, group_id, line, branch, level, title, done, done_on, position)
    select a.id, a.group_id, nullif(v->>'line', ''), nullif(v->>'branch', '')::public.scout_branch, (v->>'level')::smallint,
      nullif(trim(coalesce(v->>'title', '')), ''), coalesce((v->>'done')::boolean, false), nullif(v->>'done_on', '')::date, (o - 1)::smallint
    from jsonb_array_elements(coalesce(p_needs, '[]'::jsonb)) with ordinality x(v, o);
  exception
    when unique_violation then raise exception 'linha_de_formacao_repetida';
    when check_violation or invalid_text_representation or not_null_violation then raise exception 'situacao_formativa_invalida';
  end;
  after := public.training_adult_snapshot(a.id);
  if before is distinct from after then
    perform public.training_audit(a.group_id, 'training.adult_saved', 'associate', a.id, jsonb_build_object('before', before, 'after', after));
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb) TO authenticated;

-- Tira do plano o que foi registrado do adulto (APF, situação e necessidades); cursos e ações ficam.
CREATE OR REPLACE FUNCTION public.training_adult_remove(p_associate_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before jsonb;
begin
  a := public.training_adult_for_edit(p_associate_id);
  before := public.training_adult_snapshot(a.id);
  delete from public.training_lines where associate_id = a.id;
  delete from public.training_needs where associate_id = a.id;
  delete from public.training_profiles where associate_id = a.id;
  if found then
    perform public.training_audit(a.group_id, 'training.adult_removed', 'associate', a.id, jsonb_build_object('before', before));
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.training_adult_remove(p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_adult_remove(p_associate_id uuid) TO authenticated;

-- Um curso com participação realizada não deixa de ser curso nem sai com o evento (o grupo inteiro pode ser apagado).
CREATE OR REPLACE FUNCTION public.training_courses_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.groups where id = old.group_id)
     and exists (select 1 from public.training_participations where event_id = old.event_id and status = 'realizado') then
    raise exception 'curso_com_participacao_realizada';
  end if;
  return old;
end;
$$;
REVOKE ALL ON FUNCTION public.training_courses_guard() FROM PUBLIC;
CREATE OR REPLACE TRIGGER training_courses_guard BEFORE DELETE ON public.training_courses FOR EACH ROW EXECUTE FUNCTION public.training_courses_guard();

--
-- Name: training_course_set; Type: FUNCTION; Schema: public; Owner: -
-- Quem edita o evento (Ações) diz que ele é um curso e de quê; sem categoria, deixa de ser.
--

CREATE OR REPLACE FUNCTION public.training_course_set(p_event_id uuid, p_category text, p_line text, p_branch text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; old public.training_courses%rowtype; cat text := nullif(p_category, ''); before jsonb; after jsonb;
begin
  e := public.task_event_for_edit(p_event_id);
  select * into old from public.training_courses where event_id = e.id for update;
  if cat is null then
    if old.event_id is null then return; end if;
    delete from public.training_courses where event_id = e.id;
  else
    if old.event_id is not null and old.category = cat and old.line is not distinct from nullif(p_line, '')
       and old.branch::text is not distinct from nullif(p_branch, '') then
      return;
    end if;
    begin
      insert into public.training_courses(event_id, group_id, category, line, branch, updated_by)
      values (e.id, e.group_id, cat, nullif(p_line, ''), nullif(p_branch, '')::public.scout_branch, auth.uid())
      on conflict (event_id) do update
        set category = excluded.category, line = excluded.line, branch = excluded.branch, updated_by = excluded.updated_by, updated_at = now();
    exception when check_violation or invalid_text_representation then raise exception 'curso_de_formacao_invalido';
    end;
    after := jsonb_build_object('training_category', cat, 'training_line', nullif(p_line, ''), 'branch', nullif(p_branch, ''));
  end if;
  if old.event_id is not null then
    before := jsonb_build_object('training_category', old.category, 'training_line', old.line, 'branch', old.branch);
  end if;
  perform public.training_audit(e.group_id, 'training.course_set', 'task_event', e.id,
    jsonb_build_object('name', e.title, 'before', before, 'after', after));
end;
$$;
REVOKE ALL ON FUNCTION public.training_course_set(p_event_id uuid, p_category text, p_line text, p_branch text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_course_set(p_event_id uuid, p_category text, p_line text, p_branch text) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_course_price_set(p_event_id uuid, p_price_cents integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.training_courses%rowtype;
begin
  select * into c from public.training_courses where event_id = p_event_id for update;
  if c.event_id is null or not public.can_manage_associates(c.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if p_price_cents < 0 or p_price_cents > 100000000 then raise exception 'curso_de_formacao_invalido'; end if;
  if c.price_cents is not distinct from p_price_cents then return; end if;
  update public.training_courses set price_cents = p_price_cents, updated_by = auth.uid(), updated_at = now() where event_id = c.event_id;
  perform public.training_audit(c.group_id, 'training.price_set', 'task_event', c.event_id, jsonb_build_object(
    'name', (select title from public.task_events where id = c.event_id),
    'before', jsonb_build_object('price_cents', c.price_cents), 'after', jsonb_build_object('price_cents', p_price_cents)));
end;
$$;
REVOKE ALL ON FUNCTION public.training_course_price_set(p_event_id uuid, p_price_cents integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_course_price_set(p_event_id uuid, p_price_cents integer) TO authenticated;

--
-- Name: training_participation_set; Type: FUNCTION; Schema: public; Owner: -
-- Situação e custeio de uma pessoa no curso. Só de quem está na lista do evento, ou de quem já tinha registro.
--

CREATE OR REPLACE FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.training_courses%rowtype; old public.training_participations%rowtype; why text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into c from public.training_courses where event_id = p_event_id;
  if c.event_id is null or not public.can_manage_associates(c.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if p_status is null or p_status <> all (array['previsto', 'inscrito', 'realizado', 'nao_realizado']) then
    raise exception 'situacao_de_curso_invalida';
  end if;
  if p_status <> 'nao_realizado' then why := null;
  elsif why is null or char_length(why) > 300 then raise exception 'informe_por_que_nao_realizou';
  end if;
  select * into old from public.training_participations where event_id = c.event_id and associate_id = p_associate_id for update;
  if old.event_id is null and not exists (
    select 1 from public.task_people p join public.tasks t on t.id = p.task_id
    join public.associates a on a.id = p.associate_id and a.deletion_due_on is null
    where t.event_id = c.event_id and t.kind = 'evento' and p.associate_id = p_associate_id
  ) then
    raise exception 'pessoa_fora_do_curso';
  end if;
  if coalesce(old.status, 'previsto') = p_status and old.reason is not distinct from why and coalesce(old.funded, false) = coalesce(p_funded, false) then
    return;
  end if;
  insert into public.training_participations(event_id, associate_id, group_id, status, reason, funded, updated_by)
  values (c.event_id, p_associate_id, c.group_id, p_status, why, coalesce(p_funded, false), auth.uid())
  on conflict (event_id, associate_id) do update
    set status = excluded.status, reason = excluded.reason, funded = excluded.funded, updated_by = excluded.updated_by, updated_at = now();
  perform public.training_audit(c.group_id, 'training.participation_set', 'associate', p_associate_id, jsonb_build_object(
    'course', (select title from public.task_events where id = c.event_id),
    'before', jsonb_build_object('training_status', coalesce(old.status, 'previsto'), 'reason', old.reason, 'funded', coalesce(old.funded, false)),
    'after', jsonb_build_object('training_status', p_status, 'reason', why, 'funded', coalesce(p_funded, false))));
end;
$$;
REVOKE ALL ON FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_action_snapshot(p_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('title', x.title, 'year', x.year, 'month', x.month, 'training_status', x.status, 'reason', x.reason)
  from public.training_actions x where x.id = p_id;
$$;
REVOKE ALL ON FUNCTION public.training_action_snapshot(p_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_action_save(p_id uuid, p_associate_id uuid, p_kind text, p_title text, p_line text, p_branch text, p_level integer, p_year integer, p_month integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; saved uuid := p_id; before jsonb;
begin
  a := public.training_adult_for_edit(p_associate_id);
  begin
    if p_id is null then
      insert into public.training_actions(group_id, associate_id, kind, title, line, branch, level, year, month, updated_by)
      values (a.group_id, a.id, p_kind, trim(p_title), nullif(p_line, ''), nullif(p_branch, '')::public.scout_branch, p_level, p_year, p_month, auth.uid())
      returning id into saved;
    else
      if not exists (select 1 from public.training_actions where id = p_id and associate_id = a.id) then
        raise exception 'acao_de_formacao_nao_encontrada';
      end if;
      before := public.training_action_snapshot(p_id);
      update public.training_actions set kind = p_kind, title = trim(p_title), line = nullif(p_line, ''),
        branch = nullif(p_branch, '')::public.scout_branch, level = p_level, year = p_year, month = p_month,
        updated_by = auth.uid(), updated_at = now()
      where id = p_id;
    end if;
  exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'acao_de_formacao_invalida';
  end;
  perform public.training_audit(a.group_id, 'training.action_saved', 'associate', a.id,
    jsonb_build_object('before', before, 'after', public.training_action_snapshot(saved)));
  return saved;
end;
$$;
REVOKE ALL ON FUNCTION public.training_action_save(p_id uuid, p_associate_id uuid, p_kind text, p_title text, p_line text, p_branch text, p_level integer, p_year integer, p_month integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_action_save(p_id uuid, p_associate_id uuid, p_kind text, p_title text, p_line text, p_branch text, p_level integer, p_year integer, p_month integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_action_status_set(p_id uuid, p_status text, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare x public.training_actions%rowtype; before jsonb; why text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into x from public.training_actions where id = p_id for update;
  if x.id is null or not public.can_manage_associates(x.group_id) then raise exception 'acao_de_formacao_nao_encontrada'; end if;
  if p_status is null or p_status <> all (array['previsto', 'realizado', 'nao_realizado']) then raise exception 'situacao_de_curso_invalida'; end if;
  if p_status <> 'nao_realizado' then why := null;
  elsif why is null or char_length(why) > 300 then raise exception 'informe_por_que_nao_realizou';
  end if;
  if x.status = p_status and x.reason is not distinct from why then return; end if;
  before := public.training_action_snapshot(x.id);
  update public.training_actions set status = p_status, reason = why, updated_by = auth.uid(), updated_at = now() where id = x.id;
  perform public.training_audit(x.group_id, 'training.action_status', 'associate', x.associate_id,
    jsonb_build_object('before', before, 'after', public.training_action_snapshot(x.id)));
end;
$$;
REVOKE ALL ON FUNCTION public.training_action_status_set(p_id uuid, p_status text, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_action_status_set(p_id uuid, p_status text, p_reason text) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_action_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare x public.training_actions%rowtype; before jsonb;
begin
  select * into x from public.training_actions where id = p_id for update;
  if x.id is null or not public.can_manage_associates(x.group_id) then raise exception 'acao_de_formacao_nao_encontrada'; end if;
  before := public.training_action_snapshot(x.id);
  delete from public.training_actions where id = x.id;
  perform public.training_audit(x.group_id, 'training.action_deleted', 'associate', x.associate_id, jsonb_build_object('before', before));
end;
$$;
REVOKE ALL ON FUNCTION public.training_action_delete(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_action_delete(p_id uuid) TO authenticated;

--
-- Name: training_year; Type: FUNCTION; Schema: public; Owner: -
-- Cursos do ano com as pessoas, para quem lê o Associados mesmo sem acesso às Ações. A pessoa vem da lista do evento
-- (sem registro = previsto) ou, se saiu dela, do registro que deixou de ser só previsto.
--

CREATE OR REPLACE FUNCTION public.training_year(p_group_id uuid, p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_on', e.starts_on, 'ends_on', e.ends_on, 'location', e.location,
    'registration_until', e.registration_until, 'date_pending', 'data' = any(e.pending_fields), 'outcome', e.outcome,
    'alternatives', coalesce((select jsonb_agg(jsonb_build_object('starts_on', x.starts_on, 'ends_on', x.ends_on) order by x.starts_on)
      from public.task_event_alternatives x where x.event_id = e.id), '[]'::jsonb),
    'category', c.category, 'line', c.line, 'branch', c.branch, 'price_cents', c.price_cents,
    'people', coalesce((select jsonb_agg(jsonb_build_object('associate_id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''),
        'status', coalesce(k.status, 'previsto'), 'reason', k.reason, 'funded', coalesce(k.funded, false), 'listed', l.associate_id is not null) order by a.name)
      from public.associates a
      left join (select distinct p.associate_id from public.task_people p join public.tasks t on t.id = p.task_id
        where t.event_id = e.id and t.kind = 'evento') l on l.associate_id = a.id
      left join public.training_participations k on k.event_id = e.id and k.associate_id = a.id
      where a.group_id = e.group_id and a.deletion_due_on is null
        and (l.associate_id is not null or k.status in ('realizado', 'nao_realizado'))), '[]'::jsonb)
  ) order by e.starts_on, e.title), '[]'::jsonb)
  from public.training_courses c join public.task_events e on e.id = c.event_id
  where c.group_id = p_group_id and extract(year from e.starts_on) = p_year
    and (select public.can_read_associates(p_group_id));
$$;
REVOKE ALL ON FUNCTION public.training_year(p_group_id uuid, p_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_year(p_group_id uuid, p_year integer) TO authenticated;

commit;
