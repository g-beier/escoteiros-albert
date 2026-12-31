-- Assistente do POP 03 (inscrição de voluntários): tabela volunteer_admissions e funções volunteer_*. O pagamento do
-- registro do POP 01 passa a usar a mesma função interna (registration_payment_write), sem mudar o que faz. Idempotente.
begin;

-- Pagamento do registro de um associado: recebido vira lançamento de receita na rubrica do registro (Configurações ›
-- Mensalidades), para revisar; o que falta vira linha de dívida. Devolve o lançamento (nulo quando só há dívida).
-- Interna: quem chama confere a inscrição e a permissão nela.
CREATE OR REPLACE FUNCTION public.registration_payment_write(p_group_id uuid, p_associate_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  person public.associates%rowtype;
  income uuid;
  entry_name text;
  new_entry uuid;
  owed jsonb := '[]'::jsonb;
begin
  if not public.has_permission(p_group_id, 'financeiro:lancar') then raise exception 'sem_permissao_para_lancar_no_financeiro'; end if;
  if p_entry_date is null then raise exception 'informe_a_data'; end if;
  if coalesce(p_paid_cents, 0) < 0 or coalesce(p_owed_cents, 0) < 0 then raise exception 'valores_do_registro_nao_podem_ser_negativos'; end if;
  if coalesce(p_paid_cents, 0) = 0 and coalesce(p_owed_cents, 0) = 0 then raise exception 'informe_o_valor_pago_ou_a_divida_do_registro'; end if;
  select * into person from public.associates where id = p_associate_id and group_id = p_group_id;
  select s.income_category_id into income from public.registration_settings s
    join public.categories c on c.id = s.income_category_id and c.active and c.kind = 'receita'
    where s.group_id = p_group_id;
  if income is null then raise exception 'configure_a_rubrica_de_receita_do_registro'; end if;
  entry_name := left('Registro escoteiro — ' || upper(person.name), 200);
  if coalesce(p_owed_cents, 0) > 0 then
    owed := jsonb_build_array(jsonb_build_object('kind', 'divida', 'category_id', income, 'associate_id', person.id,
      'description', 'Registro escoteiro', 'amount_cents', p_owed_cents));
  end if;
  if coalesce(p_paid_cents, 0) > 0 then
    if p_payment_method_id is null then raise exception 'escolha_a_forma_de_pagamento'; end if;
    new_entry := public.create_ledger_entry(p_group_id, p_entry_date, entry_name, p_payment_method_id, null, false,
      p_paid_cents, jsonb_build_array(jsonb_build_object('category_id', income, 'associate_id', person.id,
        'description', 'Registro escoteiro', 'amount_cents', p_paid_cents)) || owed,
      null, p_notes);
    update public.ledger_entries set review_status = 'para_revisar' where id = new_entry;
  else
    perform public.create_debt_lines(p_group_id, p_entry_date, owed);
  end if;
  return new_entry;
end;
$$;
REVOKE ALL ON FUNCTION public.registration_payment_write(p_group_id uuid, p_associate_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint, p_notes text) FROM PUBLIC;
CREATE OR REPLACE FUNCTION public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Pagamento do registro anotado no assistente do POP 01 (registration_payment_write), auditado na inscrição.
declare
  e public.associate_enrollments%rowtype;
  new_entry uuid;
begin
  select * into e from public.associate_enrollments where id = p_id;
  if e.id is null or not public.has_permission(e.group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if not public.has_permission(e.group_id, 'financeiro:lancar') then raise exception 'sem_permissao_para_lancar_no_financeiro'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  new_entry := public.registration_payment_write(e.group_id, e.associate_id, p_entry_date, p_payment_method_id,
    p_paid_cents, p_owed_cents, 'Anotado na inscrição (POP 01).');
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.payment', 'associate', e.associate_id::text,
    jsonb_strip_nulls(jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'entry_id', new_entry,
      'paid_cents', nullif(p_paid_cents, 0), 'owed_cents', nullif(p_owed_cents, 0))));
  return new_entry;
end;
$$;

-- Inscrição de voluntários (POP 03) ---------------------------------------------------------------------------------
-- Um registro por voluntário, da entrevista à decisão no fim do ATV de experiência. Até o cadastro no grupo, o candidato
-- existe só aqui (nome e nascimento); quem não segue é apagado. O histórico nunca leva nome nem observação de candidato.

CREATE TABLE IF NOT EXISTS public.volunteer_admissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid,
    candidate_name text,
    origin text NOT NULL,
    intended_kind public.associate_function_kind,
    intended_title text,
    interview_on date NOT NULL,
    enrolled_on date,
    checks jsonb DEFAULT '{}'::jsonb NOT NULL,
    medical_due_on date,
    board_approved_on date,
    function_id uuid,
    supervisor_id uuid,
    trial_start date,
    trial_end date,
    note text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    started_by uuid DEFAULT auth.uid(),
    finished_at timestamp with time zone,
    finished_by uuid,
    outcome text,
    CONSTRAINT volunteer_admissions_pkey PRIMARY KEY (id),
    CONSTRAINT volunteer_admissions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE,
    CONSTRAINT volunteer_admissions_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT volunteer_admissions_function_id_fkey FOREIGN KEY (function_id) REFERENCES public.associate_functions(id) ON DELETE SET NULL,
    CONSTRAINT volunteer_admissions_supervisor_id_fkey FOREIGN KEY (supervisor_id) REFERENCES public.associates(id) ON DELETE SET NULL,
    CONSTRAINT volunteer_admissions_origin_check CHECK ((origin = ANY (ARRAY['novo'::text, 'transferencia'::text, 'retorno'::text, 'pioneiro'::text, 'adulto'::text]))),
    CONSTRAINT volunteer_admissions_who_check CHECK (((associate_id IS NULL) = (candidate_name IS NOT NULL))),
    CONSTRAINT volunteer_admissions_name_check CHECK (((char_length(candidate_name) >= 2) AND (char_length(candidate_name) <= 120))),
    CONSTRAINT volunteer_admissions_title_check CHECK (((char_length(intended_title) >= 1) AND (char_length(intended_title) <= 80))),
    CONSTRAINT volunteer_admissions_enrolled_check CHECK (((enrolled_on IS NULL) OR (associate_id IS NOT NULL))),
    CONSTRAINT volunteer_admissions_trial_check CHECK (((trial_start IS NULL) = (trial_end IS NULL)) AND ((trial_start IS NULL) OR ((enrolled_on IS NOT NULL) AND (trial_end > trial_start)))),
    CONSTRAINT volunteer_admissions_outcome_check CHECK ((outcome = ANY (ARRAY['concluida'::text, 'desistencia'::text]))),
    CONSTRAINT volunteer_admissions_finished_check CHECK (((finished_at IS NULL) = (outcome IS NULL))),
    CONSTRAINT volunteer_admissions_note_check CHECK ((char_length(note) <= 500)),
    CONSTRAINT volunteer_admissions_checks_check CHECK ((jsonb_typeof(checks) = 'object'::text))
);
CREATE INDEX IF NOT EXISTS volunteer_admissions_group_idx ON public.volunteer_admissions USING btree (group_id, finished_at);
CREATE UNIQUE INDEX IF NOT EXISTS volunteer_admissions_one_open ON public.volunteer_admissions USING btree (associate_id) WHERE (finished_at IS NULL);
ALTER TABLE public.volunteer_admissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "associates readers read volunteer admissions" ON public.volunteer_admissions;
CREATE POLICY "associates readers read volunteer admissions" ON public.volunteer_admissions FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
GRANT SELECT ON TABLE public.volunteer_admissions TO authenticated;

-- Voluntário em andamento, com trava, para quem conduz inscrições.
CREATE OR REPLACE FUNCTION public.volunteer_for_edit(p_id uuid) RETURNS public.volunteer_admissions
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v public.volunteer_admissions%rowtype;
begin
  select * into v from public.volunteer_admissions where id = p_id for update;
  if v.id is null or not public.has_permission(v.group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if v.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  return v;
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_for_edit(p_id uuid) FROM PUBLIC;

-- Datas e escolhas, para o histórico (sem nome nem observação).
CREATE OR REPLACE FUNCTION public.volunteer_snapshot(p_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('origin', v.origin, 'function_kind', v.intended_kind, 'interview_on', v.interview_on,
    'medical_due_on', v.medical_due_on, 'board_approved_on', v.board_approved_on, 'trial_start', v.trial_start,
    'trial_end', v.trial_end)
  from public.volunteer_admissions v where v.id = p_id;
$$;
REVOKE ALL ON FUNCTION public.volunteer_snapshot(p_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.volunteer_audit(p_id uuid, p_action text, p_details jsonb) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  select v.group_id, auth.uid(), 'enrollment.' || p_action, 'associate', v.associate_id::text,
    jsonb_build_object('admission_id', v.id) || p_details
  from public.volunteer_admissions v where v.id = p_id;
$$;
REVOKE ALL ON FUNCTION public.volunteer_audit(p_id uuid, p_action text, p_details jsonb) FROM PUBLIC;

-- Abre o andamento na entrevista. `p_associate_id`: quem já tem cadastro (retorno, pioneiro, adulto sem função).
CREATE OR REPLACE FUNCTION public.volunteer_start(p_group_id uuid, p_associate_id uuid, p_name text, p_origin text, p_kind public.associate_function_kind, p_title text, p_interview_on date, p_checks text[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; new_id uuid; key text; marks jsonb := '{}'::jsonb; clean_name text;
begin
  if not public.has_permission(p_group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if p_origin is null or p_origin not in ('novo', 'transferencia', 'retorno', 'pioneiro', 'adulto') then raise exception 'item_da_inscricao_invalido'; end if;
  if p_interview_on is null then raise exception 'informe_a_data_da_entrevista'; end if;
  if p_interview_on > current_date then raise exception 'a_entrevista_nao_pode_ser_futura'; end if;
  if char_length(trim(p_title)) > 80 then raise exception 'cargo_no_maximo_80_caracteres'; end if;
  if (p_associate_id is null) <> (p_origin in ('novo', 'transferencia')) then raise exception 'escolha_o_cadastro_do_voluntario'; end if;
  if p_associate_id is not null then
    select * into a from public.associates where id = p_associate_id and group_id = p_group_id and deletion_due_on is null;
    if a.id is null then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
    if (p_origin = 'retorno' and a.active) or (p_origin <> 'retorno' and not a.active)
      or (p_origin = 'pioneiro' and a.branch <> 'pioneiro') or (p_origin = 'adulto' and a.branch <> 'adulto') then
      raise exception 'o_cadastro_nao_corresponde_a_situacao_escolhida';
    end if;
    -- o pioneiro e quem volta são conferidos ao cadastrar
    if p_origin = 'adulto' and a.birth_date + interval '18 years' > current_date then raise exception 'o_voluntario_precisa_ter_18_anos'; end if;
    if exists (select 1 from public.volunteer_admissions where associate_id = a.id and finished_at is null) then
      raise exception 'ja_existe_uma_inscricao_em_andamento_para_este_associado';
    end if;
  else
    clean_name := public.associates_check_details(p_name, null, null, null, null);
  end if;
  if cardinality(p_checks) > 80 then raise exception 'item_da_inscricao_invalido'; end if;
  foreach key in array coalesce(p_checks, '{}'::text[]) loop
    perform public.enrollment_check_key(key);
    marks := marks || jsonb_build_object(key, jsonb_build_object('at', now(), 'by', auth.uid()));
  end loop;
  insert into public.volunteer_admissions(group_id, associate_id, candidate_name, origin, intended_kind,
    intended_title, interview_on, enrolled_on, checks)
  values (p_group_id, a.id, clean_name, p_origin, p_kind,
    nullif(trim(p_title), ''), p_interview_on, case when p_origin = 'adulto' then current_date end, marks)
  returning id into new_id;
  perform public.volunteer_audit(new_id, 'volunteer_started', public.volunteer_snapshot(new_id)
    || jsonb_build_object('checks', coalesce(p_checks, '{}'::text[])));
  return new_id;
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_start(p_group_id uuid, p_associate_id uuid, p_name text, p_origin text, p_kind public.associate_function_kind, p_title text, p_interview_on date, p_checks text[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.volunteer_start(p_group_id uuid, p_associate_id uuid, p_name text, p_origin text, p_kind public.associate_function_kind, p_title text, p_interview_on date, p_checks text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.volunteer_check(p_id uuid, p_key text, p_done boolean, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v public.volunteer_admissions%rowtype; clean_note text := nullif(btrim(p_note), '');
begin
  v := public.volunteer_for_edit(p_id);
  perform public.enrollment_check_key(p_key);
  if char_length(clean_note) > 200 then raise exception 'observacao_do_item_no_maximo_200_caracteres'; end if;
  if p_done and v.checks ? p_key and (v.checks->p_key->>'note') is not distinct from clean_note then return; end if;
  if not p_done and not v.checks ? p_key then return; end if;
  update public.volunteer_admissions set checks = case when p_done
      then checks || jsonb_build_object(p_key, jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', auth.uid(), 'note', clean_note)))
      else checks - p_key end
  where id = v.id;
  perform public.volunteer_audit(v.id, case when p_done then 'volunteer_checked' else 'volunteer_unchecked' end,
    jsonb_build_object('key', p_key));
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_check(p_id uuid, p_key text, p_done boolean, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.volunteer_check(p_id uuid, p_key text, p_done boolean, p_note text) TO authenticated;

-- Campos presentes em p_fields mudam (nulo ou vazio apaga); os ausentes ficam.
CREATE OR REPLACE FUNCTION public.volunteer_set(p_id uuid, p_fields jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v public.volunteer_admissions%rowtype; fields jsonb := coalesce(p_fields, '{}'::jsonb); before_state jsonb; after_state jsonb;
begin
  v := public.volunteer_for_edit(p_id);
  if jsonb_typeof(fields) <> 'object' or exists (select 1 from jsonb_object_keys(fields) k
    where k not in ('medical_due_on', 'board_approved_on', 'note')) then
    raise exception 'item_da_inscricao_invalido';
  end if;
  if char_length(btrim(fields->>'note')) > 500 then raise exception 'observacao_da_inscricao_no_maximo_500_caracteres'; end if;
  if nullif(fields->>'board_approved_on', '')::date > current_date then raise exception 'a_aprovacao_da_diretoria_nao_pode_ser_futura'; end if;
  before_state := public.volunteer_snapshot(v.id);
  update public.volunteer_admissions set
    medical_due_on = case when fields ? 'medical_due_on' then nullif(fields->>'medical_due_on', '')::date else medical_due_on end,
    board_approved_on = case when fields ? 'board_approved_on' then nullif(fields->>'board_approved_on', '')::date else board_approved_on end,
    note = case when fields ? 'note' then nullif(btrim(fields->>'note'), '') else note end
  where id = v.id;
  after_state := public.volunteer_snapshot(v.id);
  if after_state = before_state then return; end if;
  perform public.volunteer_audit(v.id, 'volunteer_updated', jsonb_build_object('before', before_state, 'after', after_state));
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_set(p_id uuid, p_fields jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.volunteer_set(p_id uuid, p_fields jsonb) TO authenticated;

-- Liga o andamento ao cadastro que acabou de ser criado, reingressado ou passado a adulto (mesma transação). O nome do
-- candidato sai daqui: passa a valer o do cadastro.
CREATE OR REPLACE FUNCTION public.volunteer_enroll(p_id uuid, p_associate_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v public.volunteer_admissions%rowtype;
begin
  v := public.volunteer_for_edit(p_id);
  if v.enrolled_on is not null then raise exception 'o_voluntario_ja_esta_cadastrado'; end if;
  -- a data da decisão de ingresso é a da entrada no grupo
  if v.board_approved_on is null then raise exception 'informe_a_data_da_decisao_de_ingresso'; end if;
  if v.associate_id is not null and v.associate_id is distinct from p_associate_id then raise exception 'item_da_inscricao_invalido'; end if;
  if not exists (select 1 from public.associates where id = p_associate_id and group_id = v.group_id and active
    and branch = 'adulto' and deletion_due_on is null) then
    raise exception 'associado_nao_encontrado_ou_sem_permissao';
  end if;
  if not exists (select 1 from public.associates where id = p_associate_id and birth_date + interval '18 years' <= v.board_approved_on) then
    raise exception 'o_voluntario_precisa_ter_18_anos';
  end if;
  if exists (select 1 from public.volunteer_admissions where associate_id = p_associate_id and finished_at is null and id <> v.id) then
    raise exception 'ja_existe_uma_inscricao_em_andamento_para_este_associado';
  end if;
  update public.volunteer_admissions set associate_id = p_associate_id, candidate_name = null,
    enrolled_on = current_date, medical_due_on = coalesce(medical_due_on, current_date + 30)
  where id = v.id;
  perform public.volunteer_audit(v.id, 'volunteer_enrolled', '{}'::jsonb);
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_enroll(p_id uuid, p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.volunteer_enroll(p_id uuid, p_associate_id uuid) TO authenticated;

-- Experiência do ATV: função, quem acompanha e datas. O término dela, o novo ATV e a decisão ficam no Controle de dados.
CREATE OR REPLACE FUNCTION public.volunteer_trial(p_id uuid, p_function_id uuid, p_supervisor_id uuid, p_start date, p_end date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v public.volunteer_admissions%rowtype; before_state jsonb;
begin
  v := public.volunteer_for_edit(p_id);
  if v.enrolled_on is null then raise exception 'cadastre_o_voluntario_antes_da_experiencia'; end if;
  if p_start is null or p_end is null then raise exception 'informe_o_inicio_e_o_termino_da_experiencia'; end if;
  if p_end <= p_start then raise exception 'o_termino_da_experiencia_e_depois_do_inicio'; end if;
  -- início marcado para depois: a função só entra quando a experiência começar (daria acesso à seção antes da hora)
  if not (p_function_id is null and p_start > current_date) and not exists (select 1 from public.associate_functions
    where id = p_function_id and associate_id = v.associate_id and (ended_on is null or ended_on > current_date)) then
    raise exception 'funcao_nao_encontrada_ou_sem_permissao';
  end if;
  if p_supervisor_id = v.associate_id then raise exception 'escolha_outra_pessoa_para_acompanhar'; end if;
  if not exists (select 1 from public.associates where id = p_supervisor_id and group_id = v.group_id and active
    and branch = 'adulto' and deletion_due_on is null) then
    raise exception 'escolha_quem_acompanha_a_experiencia';
  end if;
  before_state := public.volunteer_snapshot(v.id);
  update public.volunteer_admissions set function_id = p_function_id, supervisor_id = p_supervisor_id, trial_start = p_start,
    trial_end = p_end
  where id = v.id;
  perform public.volunteer_audit(v.id, 'volunteer_trial', jsonb_build_object('before', before_state, 'after', public.volunteer_snapshot(v.id)));
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_trial(p_id uuid, p_function_id uuid, p_supervisor_id uuid, p_start date, p_end date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.volunteer_trial(p_id uuid, p_function_id uuid, p_supervisor_id uuid, p_start date, p_end date) TO authenticated;

-- Conclui (exige a experiência começada, com a função) ou registra que não seguiu. Candidato sem cadastro que não segue é apagado: o grupo não guarda
-- dado de quem não entrou.
CREATE OR REPLACE FUNCTION public.volunteer_finish(p_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v public.volunteer_admissions%rowtype;
begin
  v := public.volunteer_for_edit(p_id);
  if p_outcome is null or p_outcome not in ('concluida', 'desistencia') then raise exception 'item_da_inscricao_invalido'; end if;
  if p_outcome = 'concluida' and (v.trial_start is null or v.function_id is null) then raise exception 'registre_a_experiencia_antes_de_concluir'; end if;
  perform public.volunteer_audit(v.id, 'volunteer_finished', jsonb_build_object('outcome', p_outcome));
  if v.associate_id is null then
    delete from public.volunteer_admissions where id = v.id;
  else
    update public.volunteer_admissions set finished_at = now(), finished_by = auth.uid(), outcome = p_outcome where id = v.id;
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_finish(p_id uuid, p_outcome text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.volunteer_finish(p_id uuid, p_outcome text) TO authenticated;

CREATE OR REPLACE FUNCTION public.volunteer_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v public.volunteer_admissions%rowtype; new_entry uuid;
begin
  v := public.volunteer_for_edit(p_id);
  if v.enrolled_on is null then raise exception 'cadastre_o_voluntario_antes_do_pagamento'; end if;
  new_entry := public.registration_payment_write(v.group_id, v.associate_id, p_entry_date, p_payment_method_id,
    p_paid_cents, p_owed_cents, 'Anotado na inscrição (POP 03).');
  perform public.volunteer_audit(v.id, 'payment', jsonb_strip_nulls(jsonb_build_object('entry_id', new_entry,
    'paid_cents', nullif(p_paid_cents, 0), 'owed_cents', nullif(p_owed_cents, 0))));
  return new_entry;
end;
$$;
REVOKE ALL ON FUNCTION public.volunteer_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.volunteer_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) TO authenticated;

commit;
