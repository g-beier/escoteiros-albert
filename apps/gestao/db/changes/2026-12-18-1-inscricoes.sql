-- Assistente do POP 01 (inscrição de jovens): andamento de cada inscrição ou efetivação do registro definitivo, com
-- os itens assinalados (quem, quando), datas que viram pendência e a conclusão. Escrita só pelas funções enrollment_*.
begin;

CREATE TABLE IF NOT EXISTS public.associate_enrollments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    flow text NOT NULL,
    modality text NOT NULL,
    origin text DEFAULT 'novo'::text NOT NULL,
    checks jsonb DEFAULT '{}'::jsonb NOT NULL,
    medical_due_on date,
    welcome_on date,
    board_approved_on date,
    note text,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    started_by uuid DEFAULT auth.uid(),
    finished_at timestamp with time zone,
    finished_by uuid,
    outcome text,
    CONSTRAINT associate_enrollments_pkey PRIMARY KEY (id),
    CONSTRAINT associate_enrollments_flow_check CHECK ((flow = ANY (ARRAY['inscricao'::text, 'efetivacao'::text]))),
    CONSTRAINT associate_enrollments_modality_check CHECK ((modality = ANY (ARRAY['provisorio'::text, 'definitivo'::text]))),
    CONSTRAINT associate_enrollments_origin_check CHECK ((origin = ANY (ARRAY['novo'::text, 'transferencia'::text, 'retorno'::text]))),
    CONSTRAINT associate_enrollments_outcome_check CHECK ((outcome = ANY (ARRAY['concluida'::text, 'desistencia'::text]))),
    CONSTRAINT associate_enrollments_finished_check CHECK (((finished_at IS NULL) = (outcome IS NULL))),
    CONSTRAINT associate_enrollments_note_check CHECK ((char_length(note) <= 500)),
    CONSTRAINT associate_enrollments_checks_check CHECK ((jsonb_typeof(checks) = 'object'::text)),
    CONSTRAINT associate_enrollments_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT associate_enrollments_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS associate_enrollments_one_open ON public.associate_enrollments USING btree (associate_id, flow) WHERE (finished_at IS NULL);
CREATE INDEX IF NOT EXISTS associate_enrollments_group_idx ON public.associate_enrollments USING btree (group_id, finished_at);

ALTER TABLE public.associate_enrollments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "associates readers read enrollments" ON public.associate_enrollments;
CREATE POLICY "associates readers read enrollments" ON public.associate_enrollments FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
GRANT SELECT ON TABLE public.associate_enrollments TO authenticated;

CREATE OR REPLACE FUNCTION public.audit_module(p_action text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select case
    when p_action like 'inventory.%' then 'inventario'
    when p_action like 'task%' then 'acoes'
    when split_part(p_action, '.', 1) in ('ledger_entry', 'account', 'category', 'debt', 'debt_account', 'fee', 'payment_method',
      'reconciliation', 'statement', 'statement_line', 'import_profile', 'donation_signature', 'donation_receipt', 'registration') then 'financeiro'
    when split_part(p_action, '.', 1) in ('associate', 'associates', 'relative', 'control_status', 'control_item', 'control_items', 'section',
      'patrol', 'attendance', 'enrollment') then 'associados'
    else 'geral'
  end;
$$;
-- audit_module é imutável e indexado: o índice precisa ser refeito quando a regra muda
REINDEX INDEX public.audit_events_module_idx;

CREATE OR REPLACE FUNCTION public.enrollment_snapshot(p_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select jsonb_build_object('flow', e.flow, 'modality', e.modality, 'origin', e.origin,
    'medical_due_on', e.medical_due_on, 'welcome_on', e.welcome_on, 'board_approved_on', e.board_approved_on, 'note', e.note)
  from public.associate_enrollments e where e.id = p_id;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_check_key(p_key text) RETURNS void
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
begin
  if p_key is null or p_key !~ '^[a-z0-9_]{1,40}$' then raise exception 'item_da_inscricao_invalido'; end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_apply_fields(p_id uuid, p_fields jsonb) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
-- Campos presentes em p_fields mudam (nulo ou vazio apaga); os ausentes ficam.
declare fields jsonb := coalesce(p_fields, '{}'::jsonb); clean_note text;
begin
  if jsonb_typeof(fields) <> 'object' then raise exception 'item_da_inscricao_invalido'; end if;
  if exists (select 1 from jsonb_object_keys(fields) k where k not in ('medical_due_on', 'welcome_on', 'board_approved_on', 'note')) then
    raise exception 'item_da_inscricao_invalido';
  end if;
  clean_note := nullif(btrim(fields->>'note'), '');
  if char_length(clean_note) > 500 then raise exception 'observacao_da_inscricao_no_maximo_500_caracteres'; end if;
  if fields ? 'board_approved_on' and nullif(fields->>'board_approved_on', '')::date > current_date then
    raise exception 'a_aprovacao_da_diretoria_nao_pode_ser_futura';
  end if;
  update public.associate_enrollments set
    medical_due_on = case when fields ? 'medical_due_on' then nullif(fields->>'medical_due_on', '')::date else medical_due_on end,
    welcome_on = case when fields ? 'welcome_on' then nullif(fields->>'welcome_on', '')::date else welcome_on end,
    board_approved_on = case when fields ? 'board_approved_on' then nullif(fields->>'board_approved_on', '')::date else board_approved_on end,
    note = case when fields ? 'note' then clean_note else note end
  where id = p_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_start(p_associate_id uuid, p_flow text, p_modality text, p_origin text, p_checks text[], p_fields jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; new_id uuid; key text; marks jsonb := '{}'::jsonb;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.can_write_associates(a.group_id) then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.branch = 'adulto' then raise exception 'a_inscricao_pelo_assistente_e_so_de_jovens'; end if;
  if p_flow not in ('inscricao', 'efetivacao') or p_modality not in ('provisorio', 'definitivo')
    or coalesce(p_origin, 'novo') not in ('novo', 'transferencia', 'retorno') then raise exception 'item_da_inscricao_invalido'; end if;
  if p_flow = 'efetivacao' and a.registration <> 'provisorio' then raise exception 'o_registro_ja_e_definitivo'; end if;
  if exists (select 1 from public.associate_enrollments where associate_id = a.id and flow = p_flow and finished_at is null) then
    raise exception 'ja_existe_uma_inscricao_em_andamento_para_este_associado';
  end if;
  if cardinality(p_checks) > 80 then raise exception 'item_da_inscricao_invalido'; end if;
  foreach key in array coalesce(p_checks, '{}'::text[]) loop
    perform public.enrollment_check_key(key);
    marks := marks || jsonb_build_object(key, jsonb_build_object('at', now(), 'by', auth.uid()));
  end loop;
  insert into public.associate_enrollments(group_id, associate_id, flow, modality, origin, checks)
  values (a.group_id, a.id, p_flow, p_modality, coalesce(p_origin, 'novo'), marks)
  returning id into new_id;
  perform public.enrollment_apply_fields(new_id, p_fields);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'enrollment.started', 'associate', a.id::text,
    public.enrollment_snapshot(new_id) || jsonb_build_object('enrollment_id', new_id, 'checks', coalesce(p_checks, '{}'::text[])));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_check(p_id uuid, p_key text, p_done boolean, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype; clean_note text := nullif(btrim(p_note), '');
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.can_write_associates(e.group_id) then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  perform public.enrollment_check_key(p_key);
  if char_length(clean_note) > 200 then raise exception 'observacao_do_item_no_maximo_200_caracteres'; end if;
  -- marcar de novo o que já está marcado (e com a mesma observação) não muda nada nem audita
  if p_done and e.checks ? p_key and (e.checks->p_key->>'note') is not distinct from clean_note then return; end if;
  if not p_done and not e.checks ? p_key then return; end if;
  update public.associate_enrollments set checks = case when p_done
      then checks || jsonb_build_object(p_key, jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', auth.uid(), 'note', clean_note)))
      else checks - p_key end
  where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), case when p_done then 'enrollment.checked' else 'enrollment.unchecked' end, 'associate',
    e.associate_id::text, jsonb_strip_nulls(jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'key', p_key, 'note', clean_note)));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_set(p_id uuid, p_fields jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype; before_state jsonb; after_state jsonb;
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.can_write_associates(e.group_id) then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  before_state := public.enrollment_snapshot(e.id);
  perform public.enrollment_apply_fields(e.id, p_fields);
  after_state := public.enrollment_snapshot(e.id);
  if after_state = before_state then return; end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.updated', 'associate', e.associate_id::text,
    jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'before', before_state, 'after', after_state));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_make_definitive(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype; a public.associates%rowtype; before_state jsonb;
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.can_write_associates(e.group_id) then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  select * into a from public.associates where id = e.associate_id for update;
  if not a.active then raise exception 'associado_desligado_reingresse_antes'; end if;
  if a.registration = 'definitivo' then raise exception 'o_registro_ja_e_definitivo'; end if;
  before_state := public.associate_snapshot(a.id);
  -- o trigger associates_registration tira o prazo do provisório do Controle de dados
  update public.associates set registration = 'definitivo', updated_at = now() where id = a.id;
  update public.associate_enrollments set modality = 'definitivo' where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'associate.updated', 'associate', a.id::text,
    jsonb_build_object('before', before_state, 'after', public.associate_snapshot(a.id), 'reason', 'efetivacao'));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_finish(p_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype;
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.can_write_associates(e.group_id) then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  if p_outcome not in ('concluida', 'desistencia') then raise exception 'item_da_inscricao_invalido'; end if;
  update public.associate_enrollments set finished_at = now(), finished_by = auth.uid(), outcome = p_outcome where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.finished', 'associate', e.associate_id::text,
    jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'outcome', p_outcome,
      'checks', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from jsonb_object_keys(e.checks) k)));
end;
$$;

-- Nome de quem assinalou (associado ligado ao acesso, senão o e-mail), para quem lê o Associados.
CREATE OR REPLACE FUNCTION public.enrollment_actor_label(p_group_id uuid, p_user_id uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when p_user_id is null then 'Sistema' else coalesce(
    (select a.name from public.memberships m join public.associates a on a.id = m.associate_id
      where m.group_id = p_group_id and m.user_id = p_user_id),
    (select u.email from auth.users u where u.id = p_user_id),
    'Usuário removido') end
  where public.can_read_associates(p_group_id);
$$;

REVOKE ALL ON FUNCTION public.enrollment_snapshot(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enrollment_check_key(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enrollment_apply_fields(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.enrollment_start(uuid, text, text, text, text[], jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.enrollment_start(uuid, text, text, text, text[], jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.enrollment_check(uuid, text, boolean, text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.enrollment_check(uuid, text, boolean, text) TO authenticated;
REVOKE ALL ON FUNCTION public.enrollment_set(uuid, jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.enrollment_set(uuid, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.enrollment_make_definitive(uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.enrollment_make_definitive(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.enrollment_finish(uuid, text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.enrollment_finish(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.enrollment_actor_label(uuid, uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.enrollment_actor_label(uuid, uuid) TO authenticated;

commit;
