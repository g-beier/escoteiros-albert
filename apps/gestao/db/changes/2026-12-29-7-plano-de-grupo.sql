-- Plano de Grupo (Doc 02): indicadores por grupo (cópia editável do catálogo), um plano por ano com metas trienais,
-- diagnóstico, metas e registros de resultado; a permissão de corrigir o plano aprovado; a origem
-- das ações passa a apontar para o indicador do grupo. O app anterior continua funcionando.
begin;

-- Plano de Grupo (Doc 02) ---------------------------------------------------------------------------------------------
-- Indicadores do grupo (cópia editável de planning_indicators, mais os próprios G01…); um plano por ano, com as ações
-- só daquele ano, os indicadores escolhidos (texto da época, diagnóstico) e as metas, cada uma com o ano em que vence, a forma
-- de verificação e os resultados registrados no caminho. No plano seguinte, a meta continua a anterior (`continues_id`).

CREATE TABLE IF NOT EXISTS public.group_indicators (
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    code text NOT NULL,
    area text NOT NULL,
    text text NOT NULL,
    merged_into text,
    -- 1 máxima, 2 média, 3 sem prioridade; nulo = não classificado
    priority smallint,
    -- número na nova edição do Façamos um Plano de Grupo ("15", "27-28")
    edition text,
    active boolean DEFAULT true NOT NULL,
    PRIMARY KEY (group_id, code),
    FOREIGN KEY (group_id, merged_into) REFERENCES public.group_indicators(group_id, code),
    CONSTRAINT group_indicators_code CHECK (code ~ '^([0-9]{3}|G[0-9]{2})$'),
    CONSTRAINT group_indicators_area CHECK (area = ANY (ARRAY['Valores', 'Programa de Jovens', 'Recursos Humanos', 'Gestão', 'Finanças', 'Crescimento'])),
    CONSTRAINT group_indicators_text CHECK (char_length(text) BETWEEN 5 AND 600),
    CONSTRAINT group_indicators_priority CHECK (priority BETWEEN 1 AND 3),
    CONSTRAINT group_indicators_edition CHECK (char_length(edition) BETWEEN 1 AND 10)
);

CREATE TABLE IF NOT EXISTS public.group_plans (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    -- o ano planejado (as ações são deste ano); as metas novas vencem no fim do terceiro
    start_year integer NOT NULL,
    status text DEFAULT 'rascunho' NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (group_id, start_year),
    UNIQUE (id, group_id),
    CONSTRAINT group_plans_year CHECK (start_year BETWEEN 2000 AND 2100),
    CONSTRAINT group_plans_status CHECK (status = ANY (ARRAY['rascunho', 'aprovado', 'encerrado']))
);

CREATE TABLE IF NOT EXISTS public.group_plan_indicators (
    plan_id uuid NOT NULL,
    group_id uuid NOT NULL,
    code text NOT NULL,
    area text NOT NULL,
    text text NOT NULL,
    answer text,
    situation text,
    PRIMARY KEY (plan_id, code),
    FOREIGN KEY (plan_id, group_id) REFERENCES public.group_plans(id, group_id) ON DELETE CASCADE,
    FOREIGN KEY (group_id, code) REFERENCES public.group_indicators(group_id, code),
    CONSTRAINT group_plan_indicators_answer CHECK (answer = ANY (ARRAY['sim', 'parcial', 'nao'])),
    CONSTRAINT group_plan_indicators_texts CHECK (char_length(situation) <= 2000)
);
CREATE INDEX IF NOT EXISTS group_plan_indicators_code_idx ON public.group_plan_indicators USING btree (group_id, code);

CREATE TABLE IF NOT EXISTS public.group_plan_goals (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    group_id uuid NOT NULL,
    plan_id uuid NOT NULL,
    -- *entre asteriscos*: o percentual ou a quantidade e o que será medido (lib/tasks/group-plan.ts)
    statement text NOT NULL,
    area_id uuid REFERENCES public.task_areas(id) ON DELETE SET NULL,
    -- a meta vence no fim deste ano; o resultado só existe a partir dele
    due_year integer NOT NULL,
    verification text,
    -- a mesma meta no plano anterior
    continues_id uuid REFERENCES public.group_plan_goals(id) ON DELETE SET NULL,
    outcome text,
    "position" integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (id, plan_id),
    FOREIGN KEY (plan_id, group_id) REFERENCES public.group_plans(id, group_id) ON DELETE CASCADE,
    CONSTRAINT group_plan_goals_statement CHECK (char_length(statement) BETWEEN 5 AND 1000),
    CONSTRAINT group_plan_goals_due_year CHECK (due_year BETWEEN 2000 AND 2110),
    CONSTRAINT group_plan_goals_verification CHECK (char_length(verification) <= 1000),
    CONSTRAINT group_plan_goals_outcome CHECK (outcome = ANY (ARRAY['atingida', 'nao_atingida']))
);
CREATE INDEX IF NOT EXISTS group_plan_goals_plan_idx ON public.group_plan_goals USING btree (plan_id);
CREATE INDEX IF NOT EXISTS group_plan_goals_continues_idx ON public.group_plan_goals USING btree (continues_id);
CREATE INDEX IF NOT EXISTS group_plan_goals_area_idx ON public.group_plan_goals USING btree (area_id);
CREATE OR REPLACE TRIGGER group_plan_goals_00_import_id BEFORE INSERT ON public.group_plan_goals FOR EACH ROW EXECUTE FUNCTION public.import_preset_id();

CREATE TABLE IF NOT EXISTS public.group_plan_goal_indicators (
    goal_id uuid NOT NULL,
    plan_id uuid NOT NULL,
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    code text NOT NULL,
    PRIMARY KEY (goal_id, code),
    FOREIGN KEY (goal_id, plan_id) REFERENCES public.group_plan_goals(id, plan_id) ON DELETE CASCADE,
    FOREIGN KEY (plan_id, code) REFERENCES public.group_plan_indicators(plan_id, code) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS group_plan_goal_indicators_code_idx ON public.group_plan_goal_indicators USING btree (plan_id, code);

-- Como a meta está: um registro por dia. A meta que continua a de outro plano mostra também os dela.
CREATE TABLE IF NOT EXISTS public.group_plan_goal_results (
    goal_id uuid NOT NULL REFERENCES public.group_plan_goals(id) ON DELETE CASCADE,
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    noted_on date NOT NULL,
    result text NOT NULL,
    comment text,
    PRIMARY KEY (goal_id, noted_on),
    CONSTRAINT group_plan_goal_results_result CHECK (char_length(result) BETWEEN 1 AND 80),
    CONSTRAINT group_plan_goal_results_comment CHECK (char_length(comment) <= 1000)
);

-- Versões do plano: a de cada aprovação e as que o grupo guarda no caminho. `content` = group_plan_snapshot, sem nome de
-- pessoa (só o id), para a exclusão de um associado valer aqui também.
CREATE TABLE IF NOT EXISTS public.group_plan_versions (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    plan_id uuid NOT NULL,
    group_id uuid NOT NULL,
    number integer NOT NULL,
    label text NOT NULL,
    content jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    UNIQUE (plan_id, number),
    FOREIGN KEY (plan_id, group_id) REFERENCES public.group_plans(id, group_id) ON DELETE CASCADE,
    CONSTRAINT group_plan_versions_label CHECK (char_length(label) BETWEEN 1 AND 80)
);

ALTER TABLE public.group_indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_plan_indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_plan_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_plan_goal_indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_plan_goal_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_plan_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tasks readers read group_indicators" ON public.group_indicators;
CREATE POLICY "tasks readers read group_indicators" ON public.group_indicators FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read group_plans" ON public.group_plans;
CREATE POLICY "tasks readers read group_plans" ON public.group_plans FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read group_plan_indicators" ON public.group_plan_indicators;
CREATE POLICY "tasks readers read group_plan_indicators" ON public.group_plan_indicators FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read group_plan_goals" ON public.group_plan_goals;
CREATE POLICY "tasks readers read group_plan_goals" ON public.group_plan_goals FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read group_plan_goal_indicators" ON public.group_plan_goal_indicators;
CREATE POLICY "tasks readers read group_plan_goal_indicators" ON public.group_plan_goal_indicators FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read group_plan_goal_results" ON public.group_plan_goal_results;
CREATE POLICY "tasks readers read group_plan_goal_results" ON public.group_plan_goal_results FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
DROP POLICY IF EXISTS "tasks readers read group_plan_versions" ON public.group_plan_versions;
CREATE POLICY "tasks readers read group_plan_versions" ON public.group_plan_versions FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
GRANT SELECT ON TABLE public.group_indicators, public.group_plans, public.group_plan_indicators, public.group_plan_goals, public.group_plan_goal_indicators, public.group_plan_goal_results, public.group_plan_versions TO authenticated;

-- Catálogo do grupo: o global com os textos, a prioridade e o número da nova edição da lista do grupo (07/12/2026).
CREATE OR REPLACE FUNCTION public.group_indicators_seed(p_group_id uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.group_indicators(group_id, code, area, text, merged_into, priority, edition)
  select p_group_id, i.code, i.area, coalesce(t.text, i.text), i.merged_into,
    case when i.merged_into is not null then null
      when i.code = any(string_to_array('001 002 003 005 006 008 009 010 011 012 013 014 015 020 026 032 033 039 043 044 046 049 050 051 053 055 059 060 061 062 063 066 067 069 077 078 085 086 091 094 096 101 102 104 105 106 110 111 115 116 118 119 124 125 126 127 130', ' ')) then 1
      when i.code = any(string_to_array('004 007 016 017 018 022 024 025 027 031 034 036 038 041 042 045 048 052 056 058 064 065 073 075 080 082 083 084 090 092 097 098 099 100 108 113 121', ' ')) then 2
      when i.code = any(string_to_array('021 023 028 029 030 037 040 054 072 074 076 081 087 088 089 107 109 114 122 123', ' ')) then 3 end,
    e.edition
  from public.planning_indicators i
  left join (values ('002', '02'), ('003', '03'), ('004', '04'), ('008', '01'), ('011', '05'), ('013', '08'), ('015', '12'), ('018', '09'),
    ('027', '10'), ('032', '11'), ('046', '06'), ('050', '07'), ('066', '13'), ('069', '15'), ('076', '14'), ('077', '16'), ('086', '17'),
    ('092', '18'), ('096', '23'), ('101', '20'), ('102', '21'), ('106', '19'), ('108', '22'), ('116', '24'), ('118', '26'), ('124', '25'),
    ('127', '27-28')) e(code, edition) on e.code = i.code
  left join (values
    ('013', 'As seções oferecem atividades e experiências nos quatro eixos da progressão pessoal, considerando os interesses, as necessidades e o percurso de cada jovem?'),
    ('069', 'Os adultos estão procurando obter melhor qualificação para o exercício de suas funções, de acordo com o previsto em seu Plano Pessoal de Formação?'),
    ('127', 'As seções de todos os ramos têm o tamanho apropriado e contam com um número suficiente de escotistas? Como consequência das ações previstas no Plano de Grupo, o grupo elaborou um programa de crescimento do número de jovens e adultos?')
    ) t(code, text) on t.code = coalesce(i.merged_into, i.code)
  on conflict do nothing;
$$;

-- Novo (p_code nulo): o próximo G01… A importação cria com o código do arquivo.
CREATE OR REPLACE FUNCTION public.group_indicator_save(p_group_id uuid, p_code text, p_area text, p_text text, p_priority integer, p_edition text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved text := p_code; clean text := public.tasks_clean(p_text); n int; old text;
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  if clean is null or char_length(clean) not between 5 and 600 then raise exception 'escreva_o_indicador'; end if;
  if p_area is null or p_area <> all (array['Valores', 'Programa de Jovens', 'Recursos Humanos', 'Gestão', 'Finanças', 'Crescimento']) then
    raise exception 'escolha_a_area_do_indicador';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('group_indicators:' || p_group_id, 0));
  if saved is null then
    select coalesce(max(substr(code, 2)::int), 0) + 1 into n from public.group_indicators where group_id = p_group_id and code like 'G%';
    if n > 99 then raise exception 'limite_de_indicadores_do_grupo'; end if;
    saved := 'G' || lpad(n::text, 2, '0');
  end if;
  select text into old from public.group_indicators where group_id = p_group_id and code = saved;
  update public.group_indicators set area = p_area, text = clean, priority = p_priority, edition = public.tasks_clean(p_edition)
  where group_id = p_group_id and code = saved and merged_into is null;
  if found then
    -- o rascunho acompanha; o plano aprovado guarda o texto com que foi aprovado
    update public.group_plan_indicators i set area = p_area, text = clean
    from public.group_plans p where p.id = i.plan_id and p.status = 'rascunho' and i.group_id = p_group_id and i.code = saved;
  else
    if p_code is not null and (p_code !~ '^G[0-9]{2}$' or coalesce(current_setting('geas.importing', true), '') <> 'on') then
      raise exception 'indicador_nao_encontrado';
    end if;
    insert into public.group_indicators(group_id, code, area, text, priority, edition)
    values (p_group_id, saved, p_area, clean, p_priority, public.tasks_clean(p_edition));
  end if;
  perform public.tasks_audit(p_group_id, 'group_indicator.saved', 'group_indicator', null, jsonb_build_object('code', saved, 'text', clean) || case when old <> clean then jsonb_build_object('before', old) else '{}' end);
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.group_indicator_set_active(p_group_id uuid, p_code text, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  update public.group_indicators set active = p_active where group_id = p_group_id and code = p_code and merged_into is null;
  if not found then raise exception 'indicador_nao_encontrado'; end if;
  perform public.tasks_audit(p_group_id, case when p_active then 'group_indicator.reactivated' else 'group_indicator.retired' end,
    'group_indicator', null, jsonb_build_object('code', p_code));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_indicator_delete(p_group_id uuid, p_code text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  if p_code !~ '^G[0-9]{2}$' then raise exception 'indicador_do_catalogo_nao_se_apaga'; end if;
  if exists (select 1 from public.task_origins where group_id = p_group_id and indicator_code = p_code)
    or exists (select 1 from public.group_plan_indicators where group_id = p_group_id and code = p_code) then
    raise exception 'indicador_em_uso_aposente';
  end if;
  delete from public.group_indicators where group_id = p_group_id and code = p_code;
  if not found then raise exception 'indicador_nao_encontrado'; end if;
  perform public.tasks_audit(p_group_id, 'group_indicator.deleted', 'group_indicator', null, jsonb_build_object('code', p_code));
end;
$$;

-- O plano, para mudar: em rascunho, quem planeja; aprovado, quem corrige o Plano de Grupo; encerrado, ninguém (a importação
-- grava também o que já vem aprovado).
CREATE OR REPLACE FUNCTION public.group_plan_for_edit(p_plan_id uuid) RETURNS public.group_plans
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans;
begin
  select * into p from public.group_plans where id = p_plan_id for update;
  if p.id is null or not public.can_read_tasks(p.group_id) then raise exception 'plano_de_grupo_nao_encontrado'; end if;
  if coalesce(current_setting('geas.importing', true), '') = 'on' then
    perform public.tasks_require(p.group_id, 'acoes:planejar');
  elsif p.status = 'encerrado' then
    raise exception 'plano_de_grupo_encerrado';
  elsif p.status = 'aprovado' then
    if not public.has_permission(p.group_id, 'acoes:corrigir-plano-de-grupo') then raise exception 'sem_permissao_para_corrigir_o_plano_de_grupo'; end if;
  else
    perform public.tasks_require(p.group_id, 'acoes:planejar');
  end if;
  return p;
end;
$$;

-- Plano de um ano, com os indicadores escolhidos (nulo = os do plano de partida que não foram aposentados). A partir de outro,
-- as metas que ainda não venceram continuam, com o mesmo prazo e a forma de verificação; o diagnóstico é feito de novo.
CREATE OR REPLACE FUNCTION public.group_plan_create(p_group_id uuid, p_start_year integer, p_copy_from uuid DEFAULT NULL::uuid, p_codes text[] DEFAULT NULL::text[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; g record; copied uuid; c text;
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  if p_start_year is null or p_start_year not between 2000 and 2100 then raise exception 'informe_o_primeiro_ano_do_plano'; end if;
  if p_copy_from is not null and not exists (select 1 from public.group_plans where id = p_copy_from and group_id = p_group_id) then
    raise exception 'plano_de_grupo_nao_encontrado';
  end if;
  begin
    insert into public.group_plans(group_id, start_year) values (p_group_id, p_start_year) returning id into saved;
  exception when unique_violation then raise exception 'ja_existe_plano_de_grupo_nesse_ano';
  end;
  for c in select distinct code from unnest(coalesce(p_codes, array(select o.code from public.group_plan_indicators o
    join public.group_indicators i on i.group_id = o.group_id and i.code = o.code where o.plan_id = p_copy_from and i.active))) code order by code loop
    perform public.group_plan_indicator_set(saved, c, true);
  end loop;
  if p_copy_from is not null then
    for g in select * from public.group_plan_goals where plan_id = p_copy_from and outcome is null and due_year >= p_start_year order by position, id loop
      continue when not exists (select 1 from public.group_plan_goal_indicators x join public.group_plan_indicators n
        on n.plan_id = saved and n.code = x.code where x.goal_id = g.id);
      insert into public.group_plan_goals(group_id, plan_id, statement, area_id, position, due_year, verification, continues_id)
      values (p_group_id, saved, g.statement, g.area_id, g.position, g.due_year, g.verification, g.id) returning id into copied;
      insert into public.group_plan_goal_indicators(goal_id, plan_id, group_id, code)
      select copied, saved, p_group_id, x.code from public.group_plan_goal_indicators x
      join public.group_plan_indicators n on n.plan_id = saved and n.code = x.code where x.goal_id = g.id;
    end loop;
  end if;
  perform public.tasks_audit(p_group_id, 'group_plan.created', 'group_plan', saved,
    jsonb_build_object('start_year', p_start_year, 'copy_from', p_copy_from));
  return saved;
end;
$$;

-- O plano inteiro como está agora: indicadores com o diagnóstico, metas e as ações do ano que têm indicador na origem.
CREATE OR REPLACE FUNCTION public.group_plan_snapshot(p_plan_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans;
begin
  select * into p from public.group_plans where id = p_plan_id;
  if p.id is null or not public.can_read_tasks(p.group_id) then raise exception 'plano_de_grupo_nao_encontrado'; end if;
  return jsonb_build_object(
    'indicators', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'area', i.area, 'text', i.text, 'answer', i.answer,
      'situation', i.situation) order by i.code) from public.group_plan_indicators i where i.plan_id = p.id), '[]'),
    'goals', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'statement', g.statement, 'dueYear', g.due_year,
      'verification', g.verification, 'areaId', g.area_id, 'outcome', g.outcome,
      'codes', (select jsonb_agg(x.code order by x.code) from public.group_plan_goal_indicators x where x.goal_id = g.id))
      order by g.position, g.id) from public.group_plan_goals g where g.plan_id = p.id), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'kind', t.kind, 'cadence', t.cadence,
      'startsOn', t.starts_on, 'dueOn', t.due_on, 'dueKind', t.due_kind, 'dateText', t.date_text, 'months', t.months,
      'eventStartsOn', e.starts_on, 'eventEndsOn', e.ends_on, 'eventRegistrationUntil', e.registration_until, 'eventDateLabel', t.event_date_label,
      'stages', coalesce((select jsonb_agg(jsonb_build_object('label', s.label, 'startsOn', s.starts_on, 'endsOn', s.ends_on) order by s.position, s.id)
        from public.task_stages s where s.task_id = t.id), '[]'),
      'responsibles', coalesce((select jsonb_agg(jsonb_build_object('areaId', r.area_id, 'associateId', r.associate_id, 'service', r.service)
        order by r.position, r.id) from public.task_responsibles r where r.task_id = t.id), '[]'),
      'codes', (select jsonb_agg(distinct coalesce(i.merged_into, i.code)) from public.task_origins o
        join public.group_indicators i on i.group_id = o.group_id and i.code = o.indicator_code where o.task_id = t.id))
      order by lower(t.title), t.id)
      from public.tasks t join public.task_plans y on y.id = t.plan_id left join public.task_events e on e.id = t.event_id
      where t.group_id = p.group_id and y.year = p.start_year
        and exists (select 1 from public.task_origins o where o.task_id = t.id and o.kind = 'indicador')), '[]'));
end;
$$;

-- Guarda a versão de agora (a aprovação guarda sozinha).
CREATE OR REPLACE FUNCTION public.group_plan_version_save(p_plan_id uuid, p_label text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans; clean text := public.tasks_clean(p_label);
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p.status = 'rascunho' then raise exception 'aprove_o_plano_de_grupo_antes'; end if;
  if clean is null or char_length(clean) > 80 then raise exception 'de_um_nome_a_versao_do_plano'; end if;
  insert into public.group_plan_versions(plan_id, group_id, number, label, content, created_by)
  values (p.id, p.group_id, (select coalesce(max(number), 0) + 1 from public.group_plan_versions where plan_id = p.id), clean,
    public.group_plan_snapshot(p.id), auth.uid());
  perform public.tasks_audit(p.group_id, 'group_plan.version_saved', 'group_plan', p.id, jsonb_build_object('start_year', p.start_year, 'label', clean));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_set_status(p_plan_id uuid, p_status text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans;
begin
  select * into p from public.group_plans where id = p_plan_id for update;
  if p.id is null or not public.can_read_tasks(p.group_id) then raise exception 'plano_de_grupo_nao_encontrado'; end if;
  perform public.tasks_require(p.group_id, 'acoes:revisar-acoes');
  if p_status is null or p_status <> all (array['rascunho', 'aprovado', 'encerrado']) then raise exception 'situacao_do_plano_de_grupo_invalida'; end if;
  if p_status = p.status then return; end if;
  if p_status = 'encerrado' and p.status <> 'aprovado' and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    raise exception 'aprove_o_plano_de_grupo_antes_de_encerrar';
  end if;
  if p_status <> 'rascunho' and not exists (select 1 from public.group_plan_indicators where plan_id = p.id) then
    raise exception 'escolha_os_indicadores_antes_de_aprovar';
  end if;
  if p_status = 'rascunho' and exists (select 1 from public.group_plan_goals where plan_id = p.id and outcome is not null) then
    raise exception 'metas_com_resultado_impedem_reabrir';
  end if;
  update public.group_plans set status = p_status, updated_at = now() where id = p.id;
  if p.status = 'rascunho' then
    insert into public.group_plan_versions(plan_id, group_id, number, label, content, created_by)
    values (p.id, p.group_id, (select coalesce(max(number), 0) + 1 from public.group_plan_versions where plan_id = p.id), 'Plano aprovado',
      public.group_plan_snapshot(p.id), auth.uid());
  end if;
  perform public.tasks_audit(p.group_id, 'group_plan.status_set', 'group_plan', p.id,
    jsonb_build_object('start_year', p.start_year, 'from', p.status, 'to', p_status));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_delete(p_plan_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p.status <> 'rascunho' then raise exception 'plano_de_grupo_nao_esta_em_rascunho'; end if;
  delete from public.group_plans where id = p.id;
  perform public.tasks_audit(p.group_id, 'group_plan.deleted', 'group_plan', p.id, jsonb_build_object('start_year', p.start_year));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_indicator_set(p_plan_id uuid, p_code text, p_selected boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans; i public.group_indicators;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p_selected then
    if exists (select 1 from public.group_plan_indicators where plan_id = p.id and code = p_code) then return; end if;
    select * into i from public.group_indicators where group_id = p.group_id and code = p_code and merged_into is null;
    if i.code is null then raise exception 'indicador_nao_encontrado'; end if;
    if not i.active and coalesce(current_setting('geas.importing', true), '') <> 'on' then raise exception 'indicador_aposentado'; end if;
    if (select count(*) from public.group_plan_indicators where plan_id = p.id) >= 30 then raise exception 'limite_de_indicadores_do_plano'; end if;
    insert into public.group_plan_indicators(plan_id, group_id, code, area, text) values (p.id, p.group_id, i.code, i.area, i.text);
  else
    -- meta sem nenhum indicador não existe: quem tira decide antes o que fazer com ela
    if exists (select 1 from public.group_plan_goal_indicators x where x.plan_id = p.id and x.code = p_code
      and not exists (select 1 from public.group_plan_goal_indicators y where y.goal_id = x.goal_id and y.code <> p_code)) then
      raise exception 'indicador_tem_metas_so_dele';
    end if;
    delete from public.group_plan_indicators where plan_id = p.id and code = p_code;
    if not found then return; end if;
  end if;
  update public.group_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, case when p_selected then 'group_plan.indicator_added' else 'group_plan.indicator_removed' end,
    'group_plan', p.id, jsonb_build_object('start_year', p.start_year, 'code', p_code));
end;
$$;

-- Os indicadores do plano passam a ser estes, tudo ou nada. Os que ficam guardam o diagnóstico e o texto da época.
CREATE OR REPLACE FUNCTION public.group_plan_indicators_replace(p_plan_id uuid, p_codes text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans; c text;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if coalesce(cardinality(p_codes), 0) = 0 then raise exception 'escolha_os_indicadores_do_plano'; end if;
  for c in select code from public.group_plan_indicators where plan_id = p.id and code <> all (p_codes) order by code loop
    perform public.group_plan_indicator_set(p.id, c, false);
  end loop;
  for c in select distinct code from unnest(p_codes) code order by code loop
    perform public.group_plan_indicator_set(p.id, c, true);
  end loop;
end;
$$;

-- `p_refresh`: o plano aprovado passa a usar o texto e a área de hoje do cadastro (correção).
CREATE OR REPLACE FUNCTION public.group_plan_diagnosis_save(p_plan_id uuid, p_code text, p_answer text, p_situation text, p_refresh boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p_answer is not null and p_answer <> all (array['sim', 'parcial', 'nao']) then raise exception 'resposta_do_diagnostico_invalida'; end if;
  update public.group_plan_indicators set answer = p_answer, situation = app_private.clean_multiline_text(p_situation)
  where plan_id = p.id and code = p_code;
  if not found then raise exception 'indicador_fora_do_plano'; end if;
  if p_refresh then
    update public.group_plan_indicators o set text = i.text, area = i.area from public.group_indicators i
    where o.plan_id = p.id and o.code = p_code and i.group_id = o.group_id and i.code = o.code;
  end if;
  update public.group_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, 'group_plan.diagnosis_saved', 'group_plan', p.id,
    jsonb_build_object('start_year', p.start_year, 'code', p_code, 'answer', p_answer, 'situation', app_private.clean_multiline_text(p_situation)));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_save(p_plan_id uuid, p_id uuid, p_statement text, p_codes text[], p_area_id uuid, p_due_year integer DEFAULT NULL::integer, p_verification text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.group_plans; saved uuid; clean text := app_private.clean_multiline_text(p_statement);
  checking text := app_private.clean_multiline_text(p_verification); due int; old text;
begin
  p := public.group_plan_for_edit(p_plan_id);
  due := coalesce(p_due_year, p.start_year + 2);
  if clean is null or char_length(clean) not between 5 and 1000 then raise exception 'escreva_a_meta'; end if;
  if due not between p.start_year and p.start_year + 10 then raise exception 'prazo_da_meta_fora_do_plano'; end if;
  if coalesce(cardinality(p_codes), 0) = 0 then raise exception 'ligue_a_meta_a_um_indicador'; end if;
  if exists (select 1 from unnest(p_codes) c(code) where not exists (select 1 from public.group_plan_indicators i where i.plan_id = p.id and i.code = c.code)) then
    raise exception 'indicador_fora_do_plano';
  end if;
  if p_area_id is not null and not exists (select 1 from public.task_areas where id = p_area_id and group_id = p.group_id) then
    raise exception 'area_nao_encontrada_2';
  end if;
  if p_id is null then
    insert into public.group_plan_goals(group_id, plan_id, statement, area_id, due_year, verification, position)
    values (p.group_id, p.id, clean, p_area_id, due, checking, (select coalesce(max(position), -1) + 1 from public.group_plan_goals where plan_id = p.id))
    returning id into saved;
  else
    select statement into old from public.group_plan_goals where id = p_id and plan_id = p.id;
    update public.group_plan_goals set statement = clean, area_id = p_area_id, due_year = due, verification = checking, updated_at = now()
    where id = p_id and plan_id = p.id returning id into saved;
    if saved is null then raise exception 'meta_nao_encontrada'; end if;
    delete from public.group_plan_goal_indicators where goal_id = saved and code <> all (p_codes);
  end if;
  insert into public.group_plan_goal_indicators(goal_id, plan_id, group_id, code)
  select distinct saved, p.id, p.group_id, c.code from unnest(p_codes) c(code) on conflict do nothing;
  update public.group_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, 'group_plan_goal.saved', 'group_plan_goal', saved,
    jsonb_build_object('start_year', p.start_year, 'statement', clean, 'codes', p_codes, 'due_year', due)
      || case when old <> clean then jsonb_build_object('before', old) else '{}' end);
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; p public.group_plans;
begin
  select * into g from public.group_plan_goals where id = p_id;
  if g.id is null then raise exception 'meta_nao_encontrada'; end if;
  p := public.group_plan_for_edit(g.plan_id);
  delete from public.group_plan_goals where id = g.id;
  perform public.tasks_audit(p.group_id, 'group_plan_goal.deleted', 'group_plan_goal', g.id,
    jsonb_build_object('start_year', p.start_year, 'statement', g.statement));
end;
$$;

-- Atingida ou não: só a partir do ano em que a meta vence, com o plano aprovado ou encerrado. Nulo desfaz.
CREATE OR REPLACE FUNCTION public.group_plan_goal_set_outcome(p_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; p public.group_plans;
begin
  select * into g from public.group_plan_goals where id = p_id for update;
  if g.id is null or not public.can_read_tasks(g.group_id) then raise exception 'meta_nao_encontrada'; end if;
  perform public.tasks_require(g.group_id, 'acoes:planejar');
  select * into p from public.group_plans where id = g.plan_id;
  if p.status = 'rascunho' then raise exception 'aprove_o_plano_de_grupo_antes'; end if;
  if g.due_year > extract(year from now() at time zone 'America/Sao_Paulo') and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    raise exception 'meta_ainda_no_prazo';
  end if;
  if p_outcome is not null and p_outcome <> all (array['atingida', 'nao_atingida']) then raise exception 'resultado_da_meta_invalido'; end if;
  update public.group_plan_goals set outcome = p_outcome, updated_at = now() where id = g.id;
  perform public.tasks_audit(g.group_id, 'group_plan_goal.outcome_set', 'group_plan_goal', g.id,
    jsonb_build_object('start_year', p.start_year, 'statement', g.statement, 'outcome', p_outcome));
end;
$$;

-- Registro de como a meta está; outro no mesmo dia substitui.
CREATE OR REPLACE FUNCTION public.group_plan_goal_result_save(p_goal_id uuid, p_noted_on date, p_result text, p_comment text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; clean text := public.tasks_clean(p_result);
begin
  select * into g from public.group_plan_goals where id = p_goal_id for update;
  if g.id is null or not public.can_read_tasks(g.group_id) then raise exception 'meta_nao_encontrada'; end if;
  perform public.tasks_require(g.group_id, 'acoes:planejar');
  if (select status from public.group_plans where id = g.plan_id) = 'rascunho' and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    raise exception 'aprove_o_plano_de_grupo_antes';
  end if;
  if p_noted_on is null or p_noted_on > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'data_do_resultado_invalida'; end if;
  if clean is null or char_length(clean) > 80 then raise exception 'escreva_o_resultado_da_meta'; end if;
  insert into public.group_plan_goal_results(goal_id, group_id, noted_on, result, comment)
  values (g.id, g.group_id, p_noted_on, clean, app_private.clean_multiline_text(p_comment))
  on conflict (goal_id, noted_on) do update set result = excluded.result, comment = excluded.comment;
  perform public.tasks_audit(g.group_id, 'group_plan_goal.result_saved', 'group_plan_goal', g.id,
    jsonb_build_object('statement', g.statement, 'date', p_noted_on, 'result', clean));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_result_delete(p_goal_id uuid, p_noted_on date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; gone text;
begin
  select * into g from public.group_plan_goals where id = p_goal_id;
  if g.id is null or not public.can_read_tasks(g.group_id) then raise exception 'meta_nao_encontrada'; end if;
  perform public.tasks_require(g.group_id, 'acoes:planejar');
  delete from public.group_plan_goal_results where goal_id = g.id and noted_on = p_noted_on returning result into gone;
  if gone is null then return; end if;
  perform public.tasks_audit(g.group_id, 'group_plan_goal.result_deleted', 'group_plan_goal', g.id,
    jsonb_build_object('statement', g.statement, 'date', p_noted_on, 'result', gone));
end;
$$;

CREATE OR REPLACE FUNCTION public.import_group_indicators(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; saved text; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      saved := public.group_indicator_save(p_group_id, r->>'code', r->>'area', r->>'text', (r->>'priority')::int, r->>'edition');
      if (select active from public.group_indicators where group_id = p_group_id and code = saved) is distinct from (r->>'active')::boolean then
        perform public.group_indicator_set_active(p_group_id, saved, (r->>'active')::boolean);
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('indicadores_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('indicadores', done);
end;
$$;

-- Uma linha por indicador do plano; sem código, só o plano. A situação do plano vem por último (depois dos indicadores).
CREATE OR REPLACE FUNCTION public.import_group_plans(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; plan uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into plan from public.group_plans where group_id = p_group_id and start_year = (r->>'startYear')::int;
      if plan is null then plan := public.group_plan_create(p_group_id, (r->>'startYear')::int); end if;
      if nullif(r->>'code', '') is not null then
        perform public.group_plan_indicator_set(plan, r->>'code', true);
        update public.group_plan_indicators set area = coalesce(r->>'area', area), text = coalesce(r->>'text', text) where plan_id = plan and code = r->>'code';
        perform public.group_plan_diagnosis_save(plan, r->>'code', r->>'answer', r->>'situation');
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('plano_de_grupo_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  for r in select distinct on (value->>'startYear') value from jsonb_array_elements(p_rows) where value->>'status' is not null order by value->>'startYear' loop
    begin
      select id into plan from public.group_plans where group_id = p_group_id and start_year = (r->>'startYear')::int;
      perform public.group_plan_set_status(plan, r->>'status');
    exception when others then
      raise exception '%', public.err('plano_de_grupo_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('indicadores do plano', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_group_plan_goals(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; plan uuid; area uuid; existing uuid; saved uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      plan := null; area := null; existing := null;
      select id into plan from public.group_plans where group_id = p_group_id and start_year = (r->>'startYear')::int;
      if plan is null then raise exception 'plano_de_grupo_nao_encontrado'; end if;
      if nullif(r->>'area', '') is not null then
        select id into area from public.task_areas where group_id = p_group_id and lower(short) = lower(trim(r->>'area'));
        if area is null then raise exception 'area_nao_encontrada_2'; end if;
      end if;
      if nullif(r->>'id', '') is not null then
        select id into existing from public.group_plan_goals where id = (r->>'id')::uuid and group_id = p_group_id;
        if existing is null then perform set_config('geas.import_id.group_plan_goals', r->>'id', true); end if;
      end if;
      saved := public.group_plan_goal_save(plan, existing, r->>'statement', array(select jsonb_array_elements_text(r->'codes')), area,
        (r->>'dueYear')::int, r->>'verification');
      if nullif(r->>'continues', '') is not null then
        update public.group_plan_goals set continues_id = (select id from public.group_plan_goals where id = (r->>'continues')::uuid and group_id = p_group_id)
        where id = saved;
      end if;
      if (select outcome from public.group_plan_goals where id = saved) is distinct from nullif(r->>'outcome', '') then
        perform public.group_plan_goal_set_outcome(saved, nullif(r->>'outcome', ''));
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('plano_metas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('metas', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_group_plan_results(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      if not exists (select 1 from public.group_plan_goals where id = (r->>'goal')::uuid and group_id = p_group_id) then raise exception 'meta_nao_encontrada'; end if;
      perform public.group_plan_goal_result_save((r->>'goal')::uuid, (r->>'date')::date, r->>'result', r->>'comment');
      done := done + 1;
    exception when others then
      raise exception '%', public.err('plano_resultados_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('resultados', done);
end;
$$;

REVOKE ALL ON FUNCTION public.group_indicators_seed(p_group_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.group_indicator_save(p_group_id uuid, p_code text, p_area text, p_text text, p_priority integer, p_edition text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_indicator_save(p_group_id uuid, p_code text, p_area text, p_text text, p_priority integer, p_edition text) TO authenticated;
REVOKE ALL ON FUNCTION public.group_indicator_set_active(p_group_id uuid, p_code text, p_active boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_indicator_set_active(p_group_id uuid, p_code text, p_active boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.group_indicator_delete(p_group_id uuid, p_code text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_indicator_delete(p_group_id uuid, p_code text) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_for_edit(p_plan_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.group_plan_create(p_group_id uuid, p_start_year integer, p_copy_from uuid, p_codes text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_create(p_group_id uuid, p_start_year integer, p_copy_from uuid, p_codes text[]) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_set_status(p_plan_id uuid, p_status text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_set_status(p_plan_id uuid, p_status text) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_delete(p_plan_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_delete(p_plan_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_indicator_set(p_plan_id uuid, p_code text, p_selected boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_indicator_set(p_plan_id uuid, p_code text, p_selected boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_diagnosis_save(p_plan_id uuid, p_code text, p_answer text, p_situation text, p_refresh boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_diagnosis_save(p_plan_id uuid, p_code text, p_answer text, p_situation text, p_refresh boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_goal_save(p_plan_id uuid, p_id uuid, p_statement text, p_codes text[], p_area_id uuid, p_due_year integer, p_verification text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_goal_save(p_plan_id uuid, p_id uuid, p_statement text, p_codes text[], p_area_id uuid, p_due_year integer, p_verification text) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_goal_delete(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_goal_delete(p_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_goal_set_outcome(p_id uuid, p_outcome text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_goal_set_outcome(p_id uuid, p_outcome text) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_snapshot(p_plan_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_snapshot(p_plan_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_version_save(p_plan_id uuid, p_label text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_version_save(p_plan_id uuid, p_label text) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_indicators_replace(p_plan_id uuid, p_codes text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_indicators_replace(p_plan_id uuid, p_codes text[]) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_goal_result_save(p_goal_id uuid, p_noted_on date, p_result text, p_comment text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_goal_result_save(p_goal_id uuid, p_noted_on date, p_result text, p_comment text) TO authenticated;
REVOKE ALL ON FUNCTION public.group_plan_goal_result_delete(p_goal_id uuid, p_noted_on date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_goal_result_delete(p_goal_id uuid, p_noted_on date) TO authenticated;
REVOKE ALL ON FUNCTION public.import_group_plan_results(p_group_id uuid, p_rows jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.import_group_indicators(p_group_id uuid, p_rows jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.import_group_plans(p_group_id uuid, p_rows jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.import_group_plan_goals(p_group_id uuid, p_rows jsonb) FROM PUBLIC;

-- Permissão de corrigir o plano aprovado: começa com quem hoje planeja e revisa as Ações. Só na primeira aplicação, para não
-- devolver a quem perdeu depois.
do $do$
begin
  if exists (select 1 from public.permissions where code = 'acoes:corrigir-plano-de-grupo') then return; end if;
  update public.permissions set position = position + 1 where position >= 44;
  insert into public.permissions(code, position, requires) values ('acoes:corrigir-plano-de-grupo', 44, '{acoes:planejar}');
  insert into public.membership_permissions(group_id, user_id, permission)
  select a.group_id, a.user_id, 'acoes:corrigir-plano-de-grupo' from public.membership_permissions a
  join public.membership_permissions b on b.group_id = a.group_id and b.user_id = a.user_id and b.permission = 'acoes:revisar-acoes'
  where a.permission = 'acoes:planejar';
  update public.permission_presets set permissions = permissions || '{acoes:corrigir-plano-de-grupo}'::text[]
  where permissions @> '{acoes:planejar,acoes:revisar-acoes}';
end $do$;

-- os grupos que já existem recebem o catálogo antes da nova chave das origens
select public.group_indicators_seed(id) from public.groups;
ALTER TABLE public.task_origins DROP CONSTRAINT IF EXISTS task_origins_indicator_code_fkey;
ALTER TABLE public.task_origins DROP CONSTRAINT IF EXISTS task_origins_indicator_fkey;
ALTER TABLE ONLY public.task_origins
    ADD CONSTRAINT task_origins_indicator_fkey FOREIGN KEY (group_id, indicator_code) REFERENCES public.group_indicators(group_id, code);

CREATE OR REPLACE FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  f jsonb;
  kind text;
  rows jsonb;
  result jsonb := '{}'::jsonb;
  done jsonb;
begin
  if not public.has_permission(p_group_id, 'dados:importar') then raise exception 'sem_permissao_para_importar_dados'; end if;
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then raise exception 'nada_para_importar'; end if;
  -- A carga do inventário limpa uma vez por envio (import_inventory_wipe).
  perform set_config('geas.inventory_wiped', '', true);
  perform set_config('geas.import_inactive', '', true);
  -- Durante o envio, regras novas não barram dados antigos que voltam como estavam (control_status_check).
  perform set_config('geas.importing', 'on', true);
  for f in select value from jsonb_array_elements(p_files) loop
    kind := f->>'kind';
    rows := coalesce(f->'rows', '[]'::jsonb);
    if jsonb_typeof(rows) <> 'array' then raise exception '%', public.err('linhas_invalidas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) > 50000 then raise exception '%', public.err('csv_no_maximo_50_000_linhas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) = 0 then continue; end if;
    if kind in ('acoes', 'acoes-responsaveis') then rows := public.import_task_new_areas(p_group_id, rows); end if;
    if kind in ('acoes-eventos', 'acoes') then perform public.import_task_plans(p_group_id, rows); end if;
    done := case kind
      when 'secoes' then public.import_sections(p_group_id, rows)
      when 'itens-controle' then public.import_control_items(p_group_id, rows)
      when 'pessoas' then public.import_people(p_group_id, rows)
      when 'movimentacoes' then public.import_movements(p_group_id, rows)
      when 'funcoes' then public.import_functions(p_group_id, rows)
      when 'responsaveis' then public.import_relatives(p_group_id, rows)
      when 'controle' then public.import_controls(p_group_id, rows)
      when 'vida-escoteira' then public.import_life(p_group_id, rows)
      when 'frequencia-jovens' then public.import_attendance_youth(p_group_id, rows)
      when 'frequencia-adultos' then public.import_attendance_adult(p_group_id, rows)
      when 'frequencia-config' then public.import_attendance_config(p_group_id, rows)
      when 'inventario-familias' then public.import_inventory_families(p_group_id, rows)
      when 'inventario-divisoes' then public.import_inventory_divisions(p_group_id, rows)
      when 'inventario-lotes' then public.import_inventory_lots(p_group_id, rows)
      when 'inventario-pecas' then public.import_inventory_units(p_group_id, rows)
      when 'rubricas' then public.import_categories(p_group_id, rows)
      when 'contas' then public.import_accounts(p_group_id, rows)
      when 'formas-pagamento' then public.import_payment_methods(p_group_id, rows)
      when 'mensalidades-config' then public.import_fee_config(p_group_id, rows)
      when 'mensalidades-associados' then public.import_fee_people(p_group_id, rows)
      when 'mensalidades' then public.import_fee_records(p_group_id, rows)
      when 'dividas' then public.import_debts(p_group_id, rows)
      when 'lancamentos' then public.import_ledger_entries(p_group_id, rows)
      when 'lojinha-vendas' then public.import_sale_items(p_group_id, rows)
      when 'acoes-plano' then public.import_task_plan_rows(p_group_id, rows)
      when 'acoes-orgaos' then public.import_task_organizers(p_group_id, rows)
      when 'acoes-areas' then public.import_task_areas(p_group_id, rows)
      when 'acoes-espacos' then public.import_task_spaces(p_group_id, rows)
      when 'indicadores' then public.import_group_indicators(p_group_id, rows)
      when 'plano-de-grupo' then public.import_group_plans(p_group_id, rows)
      when 'plano-metas' then public.import_group_plan_goals(p_group_id, rows)
      when 'plano-resultados' then public.import_group_plan_results(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      when 'acoes-acompanhamento' then public.import_task_checks(p_group_id, rows)
      when 'acoes-reservas' then public.import_task_bookings(p_group_id, rows)
      when 'frequencia-previsao' then public.import_attendance_forecast(p_group_id, rows)
      when 'formacao' then public.import_training(p_group_id, rows)
      when 'formacao-necessidades' then public.import_training_needs(p_group_id, rows)
      when 'formacao-cursos' then public.import_training_courses(p_group_id, rows)
      else null end;
    if done is null then raise exception '%', public.err('a_importacao_de_csv_nao_esta_disponivel', jsonb_build_array(kind)); end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  perform public.import_finish_inactive(p_group_id);
  perform set_config('geas.importing', '', true);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text DEFAULT 'grupo'::text, p_group_line boolean DEFAULT false, p_people uuid[] DEFAULT '{}'::uuid[], p_due_kind text DEFAULT 'dia'::text, p_stages jsonb DEFAULT '[]'::jsonb, p_pending_fields text[] DEFAULT NULL::text[], p_event_date_label text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on; due date := p_due_on; stage_ids uuid[] := '{}';
  st_id uuid; st_label text; st_from date; st_to date;
  v_unit text := coalesce(p_unit, 'grupo'); v_due_kind text := coalesce(p_due_kind, 'dia'); v_pending text[];
  v_months smallint[] := '{}';
begin
  -- mudar uma ação: task_for_edit confere
  if not public.has_permission(p_group_id, 'acoes:criar') then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  select * into plan from public.task_plans where id = p_plan_id and group_id = p_group_id;
  if plan.id is null then raise exception 'plano_nao_encontrado'; end if;
  if p_kind is null then raise exception 'escolha_o_tipo_da_acao'; end if;
  if p_cadence is null then raise exception 'escolha_como_a_acao_e_acompanhada'; end if;
  if v_unit not in ('grupo', 'secao', 'pessoa') then raise exception 'escolha_por_onde_a_acao_e_acompanhada'; end if;
  if v_due_kind not in ('dia', 'ate', 'mes') then raise exception 'prazo_invalido'; end if;
  if public.tasks_clean(p_title) is null then raise exception 'informe_o_que_e_a_acao'; end if;
  if p_event_id is not null then
    select * into ev from public.task_events where id = p_event_id and group_id = p_group_id;
    if ev.id is null then raise exception 'evento_nao_encontrado_3'; end if;
  elsif p_kind = 'evento' and not exists (
    select 1 from public.tasks
    where id = p_task_id and group_id = p_group_id and kind = 'evento' and event_id is null
  ) then
    raise exception 'escolha_o_evento_que_a_acao_acompanha';
  end if;
  if p_cadence = 'continua' or (p_kind = 'sem_data' and p_cadence = 'unica') then
    v_months := array(select distinct m from unnest(p_months) m where m between 1 and 12 order by m);
  end if;
  if p_cadence = 'continua' and cardinality(v_months) = 0 then raise exception 'marque_os_meses_acompanhados'; end if;
  -- sem data fixa feita uma vez: os meses marcados fazem o papel do prazo (e do início); nenhum = todos
  if p_kind = 'sem_data' and p_cadence = 'unica' and cardinality(v_months) = 0 then
    v_months := array(select generate_series(1, 12))::smallint[];
  end if;
  if jsonb_typeof(coalesce(p_stages, '[]')) <> 'array' then raise exception 'etapas_invalidas'; end if;
  if p_cadence = 'etapas' and jsonb_array_length(coalesce(p_stages, '[]')) = 0 then raise exception 'informe_as_etapas'; end if;
  if v_unit = 'secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'escolha_as_secoes_acompanhadas'; end if;
  if v_unit = 'pessoa' and coalesce(cardinality(p_people), 0) = 0 then raise exception 'escolha_as_pessoas_acompanhadas'; end if;
  if v_due_kind = 'mes' and due is null then raise exception 'escolha_o_mes_da_acao'; end if;
  if v_due_kind = 'mes' then due := (date_trunc('month', due) + interval '1 month - 1 day')::date; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if due is not null and starts is not null and due < starts then raise exception 'a_data_da_acao_deve_ser_depois_do_inicio'; end if;
  -- campos a definir (043): nulo mantém os de antes
  if p_pending_fields is null then
    select pending_fields into v_pending from public.tasks where id = p_task_id;
    v_pending := coalesce(v_pending, '{}');
  else
    v_pending := array(select distinct f from unnest(p_pending_fields) f order by f);
    if not v_pending <@ array['data', 'responsavel'] then raise exception 'campo_a_definir_invalido'; end if;
  end if;
  if jsonb_typeof(coalesce(p_responsibles, '[]')) <> 'array' then raise exception 'responsaveis_invalidos'; end if;
  -- sem responsável só com o responsável marcado a definir
  if jsonb_array_length(coalesce(p_responsibles, '[]')) = 0 and not 'responsavel' = any(v_pending) then
    raise exception 'escolha_pelo_menos_um_responsavel_ou_marque_o_responsavel';
  end if;

  if p_task_id is null then
    insert into public.tasks(group_id, plan_id, kind, cadence, title, short, event_id, starts_on, due_on, date_text, months,
      remind_days, notes, position, created_by, unit, group_line, due_kind, pending_fields, event_date_label)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, due, public.tasks_clean(p_date_text), v_months,
      p_remind_days, app_private.clean_multiline_text(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid(),
      v_unit, v_unit = 'secao' and coalesce(p_group_line, false), v_due_kind, v_pending, case when p_kind = 'evento' and p_event_id is not null then public.tasks_clean(p_event_date_label) end)
    returning id into saved;
  else
    t := public.task_for_edit(p_task_id);
    if t.group_id <> p_group_id then raise exception 'acao_nao_encontrada_2'; end if;
    before := public.task_snapshot(t.id);
    update public.tasks set plan_id = p_plan_id, kind = p_kind, cadence = p_cadence, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), event_id = p_event_id, starts_on = starts, due_on = due,
      date_text = public.tasks_clean(p_date_text),
      months = v_months, remind_days = p_remind_days,
      notes = app_private.clean_multiline_text(p_notes), unit = v_unit, group_line = v_unit = 'secao' and coalesce(p_group_line, false),
      due_kind = v_due_kind, pending_fields = v_pending,
      event_date_label = case
        when p_kind <> 'evento' or p_event_id is null then null
        when p_event_date_label is null then t.event_date_label
        else public.tasks_clean(p_event_date_label)
      end,
      updated_at = now()
    where id = t.id returning id into saved;
    delete from public.task_responsibles where task_id = saved;
    delete from public.task_origins where task_id = saved;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_responsibles, '[]')) loop
    if item ? 'associate_id' and nullif(item->>'associate_id', '') is not null then
      if not exists (select 1 from public.associates where id = (item->>'associate_id')::uuid and group_id = p_group_id
        and branch = 'adulto') then
        raise exception 'so_adultos_do_grupo_podem_ser_responsaveis';
      end if;
      insert into public.task_responsibles(task_id, group_id, associate_id, position)
      values (saved, p_group_id, (item->>'associate_id')::uuid, pos) on conflict do nothing;
    elsif item ? 'area_id' and nullif(item->>'area_id', '') is not null then
      if not exists (select 1 from public.task_areas where id = (item->>'area_id')::uuid and group_id = p_group_id) then
        raise exception 'area_nao_encontrada_2';
      end if;
      insert into public.task_responsibles(task_id, group_id, area_id, position)
      values (saved, p_group_id, (item->>'area_id')::uuid, pos) on conflict do nothing;
    elsif coalesce((item->>'service')::boolean, false) then
      insert into public.task_responsibles(task_id, group_id, service, position)
      values (saved, p_group_id, true, pos) on conflict do nothing;
    else
      raise exception 'responsavel_invalido';
    end if;
    pos := pos + 1;
  end loop;

  pos := 0;
  for item in select value from jsonb_array_elements(coalesce(p_origins, '[]')) loop
    if item->>'kind' = 'indicador' then
      if not exists (select 1 from public.group_indicators where group_id = p_group_id and code = item->>'code') then
        raise exception '%', public.err('indicador_nao_existe_no_catalogo', jsonb_build_array(item->>'code'));
      end if;
      insert into public.task_origins(task_id, group_id, kind, indicator_code, position)
      values (saved, p_group_id, 'indicador', item->>'code', pos);
    elsif item->>'kind' = 'calendario' then
      insert into public.task_origins(task_id, group_id, kind, position) values (saved, p_group_id, 'calendario', pos);
    elsif item->>'kind' = 'documento' then
      if public.tasks_clean(item->>'label') is null then raise exception 'informe_o_documento_de_origem'; end if;
      insert into public.task_origins(task_id, group_id, kind, label, position)
      values (saved, p_group_id, 'documento', left(public.tasks_clean(item->>'label'), 40), pos);
    else
      raise exception 'origem_invalida';
    end if;
    pos := pos + 1;
  end loop;

  -- seções (unidade seção) e pessoas (unidade pessoa); o resto some
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'secao_nao_encontrada_no_grupo';
  end if;
  delete from public.task_sections where task_id = saved
    and (v_unit <> 'secao' or section_id <> all(coalesce(p_section_ids, '{}')));
  if v_unit = 'secao' then
    insert into public.task_sections(task_id, section_id, group_id)
    select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  end if;
  if exists (select 1 from unnest(coalesce(p_people, '{}')) p(id)
    where not exists (select 1 from public.associates a where a.id = p.id and a.group_id = p_group_id)) then
    raise exception 'pessoa_nao_encontrada_no_grupo';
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
      if st_label is null or char_length(st_label) > 40 then raise exception 'informe_o_nome_de_cada_etapa_ate_40_letras'; end if;
      if st_from is null or st_to is null then raise exception '%', public.err('informe_os_meses_da_etapa', jsonb_build_array(st_label)); end if;
      if st_to < st_from then raise exception '%', public.err('a_etapa_termina_antes_de_comecar', jsonb_build_array(st_label)); end if;
      if st_from < date_trunc('month', plan.starts_on)::date or st_to > make_date(plan.year, 12, 1) then
        raise exception '%', public.err('a_etapa_fica_fora_do_plano', jsonb_build_array(st_label));
      end if;
      st_id := nullif(item->>'id', '')::uuid;
      if st_id is null then
        -- reimportação: a etapa de mesmo nome continua a mesma (mantém as marcas)
        select s.id into st_id from public.task_stages s where s.task_id = saved and lower(s.label) = lower(st_label)
          and s.id <> all(stage_ids);
      end if;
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

CREATE OR REPLACE FUNCTION public.tasks_seed(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s record; pos int := 0;
begin
  insert into public.task_organizers(group_id, name, short, external, position, commemorative, courses)
  select p_group_id, o.name, o.short, o.external, o.position, o.name = 'Datas especiais', o.name = 'Cursos'
  from (values ('GEAS', 'GEAS', false, 0), ('Diretoria', 'Dir.', false, 1), ('Comunidade e entorno', 'CML', true, 2),
    ('Distrito', 'Distr.', true, 3), ('Região', 'Reg.', true, 4), ('Cursos', 'Cursos', true, 5),
    ('Nacional', 'Nac.', true, 6), ('Mundial', 'Mund.', true, 7), ('Datas especiais', 'Datas', true, 8))
    as o(name, short, external, position)
  on conflict do nothing;

  insert into public.task_areas(group_id, name, short, color, position, members_from)
  select p_group_id, a.name, a.short, a.color, a.position, a.members_from
  from (values ('Presidência', 'Presidente', 'azul', 0, null), ('Diretoria', 'Diretoria', 'azul', 1, 'dirigente'),
    ('Diretoria de Métodos Educativos', 'DME', 'azul', 2, null), ('Diretoria Administrativa', 'DA', 'azul', 3, null),
    ('Diretoria Financeira', 'DF', 'azul', 4, null), ('Diretoria de Comunicação', 'Comunicação', 'azul', 5, null),
    ('Chefias de seção', 'Chefias', 'lilas', 6, null), ('Escotistas', 'Escotistas', 'lilas', 7, 'escotista'))
    as a(name, short, color, position, members_from)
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

  perform public.group_indicators_seed(p_group_id);
end;
$$;

commit;
