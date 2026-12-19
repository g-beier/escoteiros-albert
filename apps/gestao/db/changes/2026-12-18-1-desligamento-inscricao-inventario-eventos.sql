-- Mudanças de 17 e 18/12/2026, numa transação só, na ordem em que foram feitas: como remover os acessos no desligamento,
-- assistente de inscrição (POP 01) e pagamento do registro, definitivo em, valor do registro provisório, converter
-- material para controle por peça, cor das divisões, unificar materiais, horário do extrato e cor dos eventos.
-- Idempotente: pode rodar de novo.
begin;

-- ===== controle-como-remover =====
-- "Como remover" nos itens de controle (assistente de desligamento): frase curta e link opcional, mostrados no
-- passo de remover os acessos. control_item_create/update ganham dois parâmetros no fim (nulo mantém; vazio apaga).

alter table public.control_items add column if not exists removal_hint text;
alter table public.control_items add column if not exists removal_url text;
alter table public.control_items drop constraint if exists control_items_removal_hint_check;
alter table public.control_items add constraint control_items_removal_hint_check CHECK ((char_length(removal_hint) <= 200));
alter table public.control_items drop constraint if exists control_items_removal_url_check;
alter table public.control_items add constraint control_items_removal_url_check CHECK (((char_length(removal_url) <= 500) AND (removal_url ~ '^https?://\S+$'::text)));

CREATE OR REPLACE FUNCTION public.control_item_check_removal(p_hint text, p_url text) RETURNS void
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
BEGIN
  -- "Como remover" do item (assistente de desligamento): frase curta e link opcional
  IF char_length(btrim(p_hint)) > 200 THEN raise exception 'como_remover_no_maximo_200_caracteres'; END IF;
  IF NULLIF(btrim(p_url), '') IS NOT NULL AND (char_length(btrim(p_url)) > 500 OR btrim(p_url) !~ '^https?://\S+$') THEN
    raise exception 'link_de_remocao_invalido';
  END IF;
END;
$$;

drop function if exists public.control_item_create(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, public.control_value_kind, boolean);
drop function if exists public.control_item_update(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, boolean, public.control_value_kind, boolean);

CREATE OR REPLACE FUNCTION public.control_item_create(p_group_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_value_kind public.control_value_kind DEFAULT 'situacao'::public.control_value_kind, p_allow_no boolean DEFAULT false, p_removal_hint text DEFAULT NULL::text, p_removal_url text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  new_id uuid;
  clean_name text;
BEGIN
  IF NOT public.can_manage_associates(p_group_id) THEN
    raise exception 'sem_permissao_para_alterar_itens_de_controle_neste_grupo';
  END IF;
  clean_name := public.control_item_check(p_group_id, NULL, p_name, p_kind, p_directorate, p_audiences, p_validity_months);
  PERFORM public.control_item_check_removal(p_removal_hint, p_removal_url);
  INSERT INTO public.control_items(group_id, name, kind, value_kind, allow_no, directorate, validity_months, remove_on_leave, removal_hint, removal_url, position)
  VALUES (
    p_group_id, clean_name, p_kind, COALESCE(p_value_kind, 'situacao'), COALESCE(p_allow_no, false), p_directorate,
    p_validity_months, COALESCE(p_remove_on_leave, false), NULLIF(btrim(p_removal_hint), ''), NULLIF(btrim(p_removal_url), ''),
    (SELECT COALESCE(max(position), 0) + 1 FROM public.control_items WHERE group_id = p_group_id AND directorate = p_directorate)
  )
  RETURNING id INTO new_id;
  PERFORM public.control_item_save_audiences(new_id, p_group_id, p_audiences);
  INSERT INTO public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  VALUES (p_group_id, auth.uid(), 'control_item.created', 'control_item', new_id::text, public.control_item_snapshot(new_id));
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.control_item_update(p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_active boolean, p_value_kind public.control_value_kind DEFAULT NULL::public.control_value_kind, p_allow_no boolean DEFAULT NULL::boolean, p_removal_hint text DEFAULT NULL::text, p_removal_url text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  item public.control_items%rowtype;
  before_state jsonb;
  clean_name text;
  old_audiences public.control_audience[];
  new_audiences public.control_audience[];
  aud public.control_audience;
  dropped int := 0;
  created int := 0;
BEGIN
  SELECT * INTO item FROM public.control_items WHERE id = p_item_id FOR UPDATE;
  IF item.id IS NULL OR NOT public.can_manage_associates(item.group_id) THEN
    raise exception 'item_nao_encontrado_ou_sem_permissao';
  END IF;
  clean_name := public.control_item_check(
    item.group_id, item.id, p_name, p_kind, p_directorate, p_audiences, p_validity_months
  );
  PERFORM public.control_item_check_removal(p_removal_hint, p_removal_url);
  before_state := public.control_item_snapshot(item.id);
  old_audiences := array(SELECT audience FROM public.control_item_audiences WHERE item_id = item.id);
  UPDATE public.control_items
  SET name = clean_name,
      kind = p_kind,
      value_kind = COALESCE(p_value_kind, value_kind),
      allow_no = true,
      directorate = p_directorate,
      validity_months = p_validity_months,
      remove_on_leave = COALESCE(p_remove_on_leave, remove_on_leave),
      -- como remover: nulo mantém, vazio apaga
      removal_hint = CASE WHEN p_removal_hint IS NULL THEN removal_hint ELSE NULLIF(btrim(p_removal_hint), '') END,
      removal_url = CASE WHEN p_removal_url IS NULL THEN removal_url ELSE NULLIF(btrim(p_removal_url), '') END,
      active = COALESCE(p_active, active),
      position = CASE
        WHEN p_directorate = item.directorate THEN position
        ELSE (
          SELECT COALESCE(max(position), 0) + 1
          FROM public.control_items
          WHERE group_id = item.group_id AND directorate = p_directorate
        )
      END,
      updated_at = now()
  WHERE id = item.id;
  PERFORM public.control_item_save_audiences(item.id, item.group_id, p_audiences);
  new_audiences := array(SELECT audience FROM public.control_item_audiences WHERE item_id = item.id);
  FOREACH aud IN ARRAY old_audiences LOOP
    IF NOT aud = ANY(new_audiences) THEN
      dropped := dropped + public.control_statuses_drop_audience(item.id, aud);
    END IF;
  END LOOP;
  FOREACH aud IN ARRAY new_audiences LOOP
    IF NOT aud = ANY(old_audiences) THEN
      created := created + public.control_statuses_init_audience(item.id, aud);
    END IF;
  END LOOP;
  IF p_directorate <> item.directorate THEN
    PERFORM public.control_items_renumber(item.group_id, item.directorate);
  END IF;
  INSERT INTO public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  VALUES (
    item.group_id, auth.uid(), 'control_item.updated', 'control_item', item.id::text,
    jsonb_build_object('before', before_state, 'after', public.control_item_snapshot(item.id))
      || CASE WHEN dropped + created > 0
        THEN jsonb_build_object('statuses_dropped', dropped, 'statuses_created', created)
        ELSE '{}'::jsonb END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.control_item_snapshot(p_item_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT jsonb_build_object(
    'name', i.name,
    'value_kind', i.value_kind,
    'allow_no', i.allow_no,
    'kind', i.kind,
    'directorate', i.directorate,
    'audiences', (
      SELECT COALESCE(
        jsonb_agg(jsonb_build_object('audience', a.audience, 'initial_status', a.initial_status) ORDER BY a.audience),
        '[]'::jsonb
      )
      FROM public.control_item_audiences a
      WHERE a.item_id = i.id
    ),
    'validity_months', i.validity_months,
    'remove_on_leave', i.remove_on_leave,
    'removal_hint', i.removal_hint,
    'removal_url', i.removal_url,
    'active', i.active,
    'position', i.position
  )
  FROM public.control_items i
  WHERE i.id = p_item_id;
$$;

CREATE OR REPLACE FUNCTION public.import_control_items(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  r jsonb;
  line int;
  item public.control_items%rowtype;
  placed jsonb := '[]'::jsonb;
  item_id uuid;
  created int := 0;
  updated int := 0;
BEGIN
  IF NOT public.can_manage_associates(p_group_id) THEN raise exception 'sem_permissao_para_importar_no_associados'; END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    line := (r->>'line')::int;
    BEGIN
      item := NULL;
      IF r ? 'itemId' THEN
        SELECT * INTO item FROM public.control_items WHERE id = (r->>'itemId')::uuid AND group_id = p_group_id;
        IF item.id IS NULL THEN raise exception 'item_nao_encontrado'; END IF;
      ELSE
        SELECT * INTO item FROM public.control_items
        WHERE group_id = p_group_id AND public.import_name_key(name) = public.import_name_key(r->>'name');
      END IF;
      IF item.id IS NULL THEN
        item_id := public.control_item_create(
          p_group_id, r->>'name', (r->>'kind')::public.control_item_kind,
          (r->>'directorate')::public.directorate, r->'audiences', (r->>'validityMonths')::int,
          COALESCE((r->>'removeOnLeave')::boolean, false),
          COALESCE((r->>'valueKind')::public.control_value_kind, 'situacao'),
          COALESCE((r->>'allowNo')::boolean, false),
          r->>'removalHint', r->>'removalUrl'
        );
        IF (r->>'active')::boolean IS FALSE THEN
          SELECT * INTO item FROM public.control_items WHERE id = item_id;
          PERFORM public.control_item_update(item.id, item.name, item.kind, item.directorate, r->'audiences',
            item.validity_months, item.remove_on_leave, false, item.value_kind, item.allow_no);
        END IF;
        created := created + 1;
      ELSE
        PERFORM public.control_item_update(
          item.id, item.name, COALESCE((r->>'kind')::public.control_item_kind, item.kind),
          COALESCE((r->>'directorate')::public.directorate, item.directorate), r->'audiences',
          COALESCE((r->>'validityMonths')::int, item.validity_months),
          COALESCE((r->>'removeOnLeave')::boolean, item.remove_on_leave), COALESCE((r->>'active')::boolean, item.active),
          COALESCE((r->>'valueKind')::public.control_value_kind, item.value_kind),
          COALESCE((r->>'allowNo')::boolean, item.allow_no),
          r->>'removalHint', r->>'removalUrl'
        );
        updated := updated + 1;
        item_id := item.id;
      END IF;
      IF r ? 'position' THEN
        placed := placed || jsonb_build_array(jsonb_build_object('id', item_id, 'position', (r->>'position')::int, 'line', line));
      END IF;
    EXCEPTION WHEN OTHERS THEN
      raise exception '%', public.err('itens_controle_csv_linha', jsonb_build_array(line, SQLERRM));
    END;
  END LOOP;
  -- Ordem: da menor posição para a maior, cada item no seu lugar (os anteriores já estão certos).
  FOR r IN SELECT value FROM jsonb_array_elements(placed) ORDER BY (value->>'position')::int, (value->>'line')::int LOOP
    BEGIN
      PERFORM public.control_item_place((r->>'id')::uuid, (r->>'position')::int);
    EXCEPTION WHEN OTHERS THEN
      raise exception '%', public.err('itens_controle_csv_linha', jsonb_build_array(r->>'line', SQLERRM));
    END;
  END LOOP;
  RETURN jsonb_build_object('created', created, 'updated', updated);
END;
$$;

GRANT ALL ON FUNCTION public.control_item_create(p_group_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_value_kind public.control_value_kind, p_allow_no boolean, p_removal_hint text, p_removal_url text) TO authenticated;
GRANT ALL ON FUNCTION public.control_item_update(p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_active boolean, p_value_kind public.control_value_kind, p_allow_no boolean, p_removal_hint text, p_removal_url text) TO authenticated;

-- ===== inscricoes =====
-- Assistente do POP 01 (inscrição de jovens): andamento de cada inscrição ou efetivação do registro definitivo, com
-- os itens assinalados (quem, quando), datas que viram pendência e a conclusão. Escrita só pelas funções enrollment_*.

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
-- só leitura: as escritas passam pelas funções enrollment_* (os privilégios padrão dariam também insert/update/delete)
REVOKE ALL ON TABLE public.associate_enrollments FROM authenticated;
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

-- ===== definitivo-em =====
-- Data em que o registro passou a definitivo: as mensalidades contam a partir do mês dela (antes, provisório, não
-- se cobra). Nula = definitivo desde a entrada (cadastros antigos, definitivo direto). Idempotente.

alter table public.associates add column if not exists definitive_on date;
comment on column public.associates.definitive_on is
  'Dia em que o registro passou de provisório a definitivo (mensalidades contam a partir do mês). Nulo = desde a entrada.';

create or replace function public.associates_definitive_on() returns trigger
    language plpgsql
    set search_path to ''
    as $$
begin
  if new.registration = 'provisorio' then
    new.definitive_on := null;
  elsif old.registration = 'provisorio' and new.definitive_on is null
    -- criado nesta mesma transação (definitivo direto, importação): conta desde a entrada
    and old.created_at < now()
    and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    new.definitive_on := (now() at time zone 'America/Sao_Paulo')::date;
  end if;
  return new;
end;
$$;

drop trigger if exists associates_definitive_on on public.associates;
create trigger associates_definitive_on before update of registration on public.associates
  for each row execute function public.associates_definitive_on();

-- importação: coluna "definitivo em" de pessoas.csv
CREATE OR REPLACE FUNCTION public.import_people(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  a public.associates%rowtype;
  person_id uuid;
  branch public.scout_branch;
  section_id uuid;
  patrol_id uuid;
  created int := 0;
  updated int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person_id := public.import_find_associate(p_group_id, (r->>'id')::uuid, r->>'name', public.import_date(r, 'birth'));

      if person_id is null then
        branch := (r->>'branch')::public.scout_branch;
        if branch is null then raise exception 'ramo_e_obrigatorio_para_cadastrar'; end if;
        section_id := case when public.import_text(r, 'section') is not null then public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
        patrol_id := case when section_id is not null and public.import_text(r, 'patrol') is not null then public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
        perform public.import_set_id('associates', (r->>'presetId')::uuid);
        person_id := public.associates_create(p_group_id, r->>'name', branch, section_id, patrol_id,
          public.import_date(r, 'birth'), public.import_date(r, 'promise'), public.import_date(r, 'joined'), public.import_text(r, 'notes'));
        perform public.import_set_id('associates', null);
        if public.import_text(r, 'nickname') is not null or r ? 'registration' then
          select * into a from public.associates where id = person_id;
          perform public.associates_update(person_id, a.name, a.birth_date, a.promise_date, a.joined_on, a.notes,
            coalesce((r->>'registration')::public.associate_registration, a.registration), public.import_text(r, 'nickname'));
        end if;
        if r ? 'definitiveOn' then
          update public.associates set definitive_on = case when registration = 'definitivo' then public.import_date(r, 'definitiveOn') end
          where id = person_id;
        end if;
        if public.import_date(r, 'transitionStarted') is not null and r->>'situation' is distinct from 'desligado' then
          perform public.associates_set_transition(person_id, public.import_date(r, 'transitionStarted'));
        end if;
        if r->>'situation' = 'desligado' then
          perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
        end if;
        created := created + 1;
        continue;
      end if;

      select * into a from public.associates where id = person_id;
      branch := coalesce((r->>'branch')::public.scout_branch, a.branch);
      -- Seção e patrulha: a pré-visualização sempre manda as duas chaves (null = sem); sem a chave, ficam as atuais.
      section_id := case
        when not r ? 'section' then a.section_id
        when public.import_text(r, 'section') is null then null
        else public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
      patrol_id := case
        when not r ? 'patrol' then a.patrol_id
        when public.import_text(r, 'patrol') is null or section_id is null then null
        else public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
      perform public.associates_update(person_id,
        coalesce(public.import_text(r, 'name'), a.name),
        coalesce(public.import_date(r, 'birth'), a.birth_date),
        coalesce(public.import_date(r, 'promise'), a.promise_date),
        coalesce(public.import_date(r, 'joined'), a.joined_on),
        coalesce(public.import_text(r, 'notes'), a.notes),
        coalesce((r->>'registration')::public.associate_registration, a.registration),
        coalesce(public.import_text(r, 'nickname'), a.nickname),
        branch, section_id, patrol_id);
      if r ? 'definitiveOn' then
        update public.associates set definitive_on = case when registration = 'definitivo' then public.import_date(r, 'definitiveOn') end
        where id = person_id;
      end if;
      -- Com uma única movimentação (a entrada do cadastro), ela acompanha a data de entrada corrigida.
      if public.import_date(r, 'joined') is not null
        and (select count(*) from public.associate_movements where associate_id = person_id) = 1 then
        update public.associate_movements set movement_date = public.import_date(r, 'joined')
        where associate_id = person_id and kind = 'entrada' and movement_date <> public.import_date(r, 'joined');
      end if;
      if public.import_date(r, 'transitionStarted') is not null
        and public.import_date(r, 'transitionStarted') is distinct from a.transition_started_on then
        perform public.associates_set_transition(person_id, public.import_date(r, 'transitionStarted'));
      end if;
      if r->>'situation' = 'desligado' and a.active then
        perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
      end if;
      updated := updated + 1;
    exception when others then
      raise exception '%', public.err('pessoas_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;

-- ===== inscricao-pagamento =====
-- Pagamento do registro anotado no assistente do POP 01 (passo Pagamento): lança a receita e a dívida para revisar,
-- sem sair da inscrição. Idempotente.

create or replace function public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Pagamento do registro anotado no assistente do POP 01: recebido vira lançamento de receita na rubrica do registro
-- (Configurações › Mensalidades), o que falta vira linha de dívida do associado; o lançamento fica para revisar.
-- Devolve o lançamento (nulo quando só há dívida).
declare
  e public.associate_enrollments%rowtype;
  person public.associates%rowtype;
  income uuid;
  entry_name text;
  new_entry uuid;
  owed jsonb := '[]'::jsonb;
begin
  select * into e from public.associate_enrollments where id = p_id;
  if e.id is null or not public.can_write_associates(e.group_id) then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if not public.can_write_finance(e.group_id) then raise exception 'sem_permissao_para_lancar_no_financeiro'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  if p_entry_date is null then raise exception 'informe_a_data'; end if;
  if coalesce(p_paid_cents, 0) < 0 or coalesce(p_owed_cents, 0) < 0 then raise exception 'valores_do_registro_nao_podem_ser_negativos'; end if;
  if coalesce(p_paid_cents, 0) = 0 and coalesce(p_owed_cents, 0) = 0 then raise exception 'informe_o_valor_pago_ou_a_divida_do_registro'; end if;
  select * into person from public.associates where id = e.associate_id;
  select s.income_category_id into income from public.registration_settings s
    join public.categories c on c.id = s.income_category_id and c.active and c.kind = 'receita'
    where s.group_id = e.group_id;
  if income is null then raise exception 'configure_a_rubrica_de_receita_do_registro'; end if;
  entry_name := left('Registro escoteiro — ' || upper(person.name), 200);
  if coalesce(p_owed_cents, 0) > 0 then
    owed := jsonb_build_array(jsonb_build_object('kind', 'divida', 'category_id', income, 'associate_id', person.id,
      'description', 'Registro escoteiro', 'amount_cents', p_owed_cents));
  end if;
  if coalesce(p_paid_cents, 0) > 0 then
    if p_payment_method_id is null then raise exception 'escolha_a_forma_de_pagamento'; end if;
    new_entry := public.create_ledger_entry(e.group_id, p_entry_date, entry_name, p_payment_method_id, null, false,
      p_paid_cents, jsonb_build_array(jsonb_build_object('category_id', income, 'associate_id', person.id,
        'description', 'Registro escoteiro', 'amount_cents', p_paid_cents)) || owed,
      null, 'Anotado na inscrição (POP 01).');
    update public.ledger_entries set review_status = 'para_revisar' where id = new_entry;
  else
    perform public.create_debt_lines(e.group_id, p_entry_date, owed);
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.payment', 'associate', person.id::text,
    jsonb_strip_nulls(jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'entry_id', new_entry,
      'paid_cents', nullif(p_paid_cents, 0), 'owed_cents', nullif(p_owed_cents, 0))));
  return new_entry;
end;
$$;


revoke all on function public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) from public;
grant all on function public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) to authenticated;

-- ===== valor-registro-provisorio =====
-- Valor opcional do registro provisório, independente do valor anual já configurado.

alter table public.registration_settings
  add column if not exists provisional_amount_cents integer
    constraint registration_settings_provisional_amount_cents_check check (provisional_amount_cents > 0);

CREATE OR REPLACE FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid, p_provisional_amount_cents integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then
    raise exception 'sem_permissao_para_alterar_as_configuracoes_de_registro';
  end if;
  if p_expense_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_expense_category_id and group_id = p_group_id and active and kind = 'despesa' and parent_id is not null
  ) then raise exception 'escolha_uma_rubrica_de_despesa_ativa'; end if;
  if p_income_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_income_category_id and group_id = p_group_id and active and kind = 'receita' and parent_id is not null
  ) then raise exception 'escolha_uma_rubrica_de_receita_ativa'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select to_jsonb(s) - 'group_id' into before_state from public.registration_settings s where s.group_id = p_group_id;
  insert into public.registration_settings(group_id, amount_cents, expense_category_id, income_category_id, provisional_amount_cents)
  values (p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id, p_provisional_amount_cents)
  on conflict (group_id) do update set amount_cents = excluded.amount_cents,
    expense_category_id = excluded.expense_category_id, income_category_id = excluded.income_category_id,
    provisional_amount_cents = excluded.provisional_amount_cents;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'registration.settings_updated', 'group', p_group_id::text,
    jsonb_build_object('before', before_state, 'after', jsonb_build_object(
      'amount_cents', p_amount_cents, 'expense_category_id', p_expense_category_id,
      'income_category_id', p_income_category_id, 'provisional_amount_cents', p_provisional_amount_cents)));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare provisional_amount integer;
begin
  if not public.can_edit_group(p_group_id) then
    raise exception 'sem_permissao_para_alterar_as_configuracoes_de_registro';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select provisional_amount_cents into provisional_amount
    from public.registration_settings where group_id = p_group_id;
  perform public.set_registration_settings(
    p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id, provisional_amount);
end;
$$;

REVOKE ALL ON FUNCTION public.set_registration_settings(uuid, integer, uuid, uuid, integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_registration_settings(uuid, integer, uuid, uuid, integer) TO authenticated;

-- ===== converter-material-por-peca =====
-- Serializa a escrita de saldo com a troca de controle. Lotes históricos continuam no banco.
create or replace function public.inventory_require_lot_tracking() returns trigger
language plpgsql security definer set search_path to '' as $$
declare tracking public.inventory_tracking;
begin
  if new.quantity = 0 and not new.for_sale then return new; end if;
  select m.tracking into tracking from public.inventory_materials m where m.id = new.material_id for share;
  if tracking is distinct from 'lot' then
    raise exception 'este_material_e_controlado_por_peca_cadastre_as_pecas';
  end if;
  return new;
end;
$$;
revoke all on function public.inventory_require_lot_tracking() from public;

drop trigger if exists inventory_require_lot_tracking on public.inventory_lots;
create trigger inventory_require_lot_tracking
before insert or update of material_id, quantity, for_sale on public.inventory_lots
for each row execute function public.inventory_require_lot_tracking();

-- O snapshot é o saldo que a pessoa conferiu. As peças e a mudança de controle são confirmadas juntas.
create or replace function public.inventory_convert_to_units(p_material_id uuid, p_expected jsonb) returns integer
language plpgsql security definer set search_path to '' as $$
declare
  material public.inventory_materials;
  snapshot jsonb;
  converted integer;
begin
  select * into material from public.inventory_materials where id = p_material_id for update;
  if material.id is null or not public.can_edit_inventory(material.group_id) then
    raise exception 'material_nao_encontrado_ou_sem_permissao';
  end if;
  if material.tracking <> 'lot' then raise exception 'material_ja_controlado_por_peca'; end if;

  perform 1 from public.inventory_lots where material_id = p_material_id order by id for update;
  -- Uma venda vigente ainda pode devolver saldo ao lote via Financeiro.
  if exists (select 1 from public.entry_sale_draws where material_id = p_material_id) then
    raise exception 'conversao_material_com_venda_vigente';
  end if;

  select coalesce(jsonb_object_agg(id, jsonb_build_array(location_id, quantity)), '{}'::jsonb),
         coalesce(sum(quantity), 0)::integer
  into snapshot, converted
  from public.inventory_lots where material_id = p_material_id and quantity > 0;
  if snapshot is distinct from p_expected then raise exception 'saldo_mudou_antes_da_conversao'; end if;

  insert into public.inventory_units(group_id, material_id, location_id, description, condition,
    unit_value_cents, acquired_on, origin, supplier, invoice, notes)
  select l.group_id, l.material_id, l.location_id, l.variant, l.condition,
    l.unit_value_cents, l.acquired_on, l.origin, l.supplier, l.invoice, l.notes
  from public.inventory_lots l cross join lateral generate_series(1, l.quantity)
  where l.material_id = p_material_id and l.quantity > 0;

  update public.inventory_lots set quantity = 0, for_sale = false, sale_price_cents = null, updated_at = now()
  where material_id = p_material_id and (quantity > 0 or for_sale);
  update public.inventory_materials set tracking = 'unit', consumable = false, updated_at = now()
  where id = p_material_id;

  perform public.inventory_log(material.group_id, 'edicao', p_material_id, null, null, converted,
    null, null, null, null, null, null,
    jsonb_build_object('action', 'material_converted_to_units', 'lots', snapshot,
      'before', jsonb_build_object('tracking', 'lot', 'consumable', material.consumable),
      'after', jsonb_build_object('tracking', 'unit', 'consumable', false)));
  return converted;
end;
$$;
revoke all on function public.inventory_convert_to_units(uuid, jsonb) from public;
grant execute on function public.inventory_convert_to_units(uuid, jsonb) to authenticated;

-- ===== cor-das-divisoes =====
-- Cor da divisão (mesma paleta das áreas das Ações). Vazia = herda a da divisão de cima; usada nas faixas da folha
-- de conferência e na lista de divisões.
alter table public.inventory_locations add column if not exists color text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'inventory_locations_color_check') then
    alter table public.inventory_locations add constraint inventory_locations_color_check
      check (color = any (array['azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
  end if;
end;
$$;

create or replace view public.inventory_location_paths with (security_invoker = 'true') as
 with recursive tree as (
         select inventory_locations.id,
            inventory_locations.group_id,
            inventory_locations.parent_id,
            inventory_locations.name,
            inventory_locations.active,
            inventory_locations.name as path,
            0 as depth,
            array[inventory_locations.id] as ancestors,
            array[inventory_locations."position"] as sort_key,
            inventory_locations.color
           from public.inventory_locations
          where (inventory_locations.parent_id is null)
        union all
         select l.id,
            l.group_id,
            l.parent_id,
            l.name,
            l.active,
            ((tree_1.path || ' › '::text) || l.name),
            (tree_1.depth + 1),
            (tree_1.ancestors || l.id),
            (tree_1.sort_key || l."position"),
            l.color
           from (public.inventory_locations l
             join tree tree_1 on ((l.parent_id = tree_1.id)))
        )
 select id,
    group_id,
    parent_id,
    name,
    active,
    path,
    depth,
    ancestors,
    sort_key,
    color
   from tree;

-- Cor de uma divisão (Editor do Inventário). Vazia volta a herdar a de cima.
create or replace function public.inventory_set_location_color(p_id uuid, p_color text) returns void
language plpgsql security definer set search_path to '' as $$
declare loc public.inventory_locations; clean text := nullif(trim(coalesce(p_color, '')), '');
begin
  select * into loc from public.inventory_locations where id = p_id for update;
  if loc.id is null then raise exception 'divisao_nao_encontrada'; end if;
  if not public.can_manage_inventory(loc.group_id) then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if clean is not null and clean <> all (array['azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_divisao_invalida';
  end if;
  if loc.color is not distinct from clean then return; end if;
  update public.inventory_locations set color = clean where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.location_color', 'inventory_location', p_id::text,
    jsonb_build_object('name', loc.name, 'from_color', loc.color, 'to_color', clean));
end;
$$;
revoke all on function public.inventory_set_location_color(uuid, text) from public;
grant all on function public.inventory_set_location_color(uuid, text) to authenticated;

-- Importação: a coluna "cor" do inventario-divisoes.csv.
create or replace function public.import_inventory_divisions(p_group_id uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  r jsonb;
  loc public.inventory_locations%rowtype;
  loc_id uuid;
  created int := 0;
begin
  if not public.can_manage_inventory(p_group_id) then raise exception 'sem_permissao_para_importar_no_inventario'; end if;
  perform public.import_inventory_wipe(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      -- Na ordem do arquivo: cada divisão nova vai para o fim das irmãs (a ordem da tela).
      loc_id := public.import_inventory_location(p_group_id, r->>'location');
      select * into loc from public.inventory_locations where id = loc_id;
      if loc.description is distinct from public.import_text(r, 'description') or loc.active is distinct from coalesce((r->>'active')::boolean, true) then
        perform public.inventory_save_location(p_group_id, loc.id, loc.parent_id, loc.name, public.import_text(r, 'description'),
          coalesce((r->>'active')::boolean, true));
      end if;
      if public.import_text(r, 'color') is not null then
        perform public.inventory_set_location_color(loc_id, public.import_text(r, 'color'));
      end if;
      created := created + 1;
    exception when others then
      raise exception '%', public.err('inventario_divisoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('divisions', created);
end;
$$;

-- ===== unificar-materiais =====
-- Unifica dois materiais com o mesmo controle (Editor do Inventário): lotes, peças, contagens, movimentações, posições
-- e itens vendidos do repetido (`p_drop`) passam para o que fica (`p_keep`), como estão (lotes não se juntam); contagens
-- do mesmo ano e divisão somam. O cadastro do que fica não muda; o repetido é excluído. Devolve o nome do excluído.
create or replace function public.inventory_merge_materials(p_keep uuid, p_drop uuid) returns text
language plpgsql security definer set search_path to '' as $$
declare
  keep public.inventory_materials;
  dropped public.inventory_materials;
  lots int;
  units int;
begin
  if p_keep is null or p_drop is null or p_keep = p_drop then raise exception 'escolha_dois_materiais_diferentes'; end if;
  -- trava os dois na mesma ordem (sem deadlock com outra unificação ao contrário)
  perform 1 from public.inventory_materials where id in (p_keep, p_drop) order by id for update;
  select * into keep from public.inventory_materials where id = p_keep;
  select * into dropped from public.inventory_materials where id = p_drop;
  if keep.id is null or dropped.id is null or keep.group_id <> dropped.group_id then raise exception 'material_nao_encontrado'; end if;
  if not public.can_manage_inventory(keep.group_id) then raise exception 'sem_permissao_para_unificar_materiais'; end if;
  if keep.tracking <> dropped.tracking then raise exception 'unifique_materiais_com_o_mesmo_controle'; end if;

  update public.inventory_counts k set quantity = k.quantity + d.quantity,
    notes = nullif(left(concat_ws(' · ', k.notes, d.notes), 500), '')
  from public.inventory_counts d
  where k.material_id = p_keep and d.material_id = p_drop and k.group_id = d.group_id and k.year = d.year and k.location_id = d.location_id;
  delete from public.inventory_counts d where d.material_id = p_drop and exists (
    select 1 from public.inventory_counts k where k.material_id = p_keep and k.group_id = d.group_id and k.year = d.year and k.location_id = d.location_id);
  update public.inventory_counts set material_id = p_keep where material_id = p_drop;

  delete from public.inventory_material_positions d where d.material_id = p_drop and exists (
    select 1 from public.inventory_material_positions k where k.material_id = p_keep and k.location_id = d.location_id);
  update public.inventory_material_positions set material_id = p_keep where material_id = p_drop;

  update public.inventory_lots set material_id = p_keep where material_id = p_drop;
  get diagnostics lots = row_count;
  update public.inventory_units set material_id = p_keep where material_id = p_drop;
  get diagnostics units = row_count;
  update public.inventory_movements set material_id = p_keep where material_id = p_drop;
  update public.entry_sale_items set material_id = p_keep where material_id = p_drop;
  update public.entry_sale_draws set material_id = p_keep where material_id = p_drop;

  perform public.inventory_log(keep.group_id, 'edicao', p_keep, null, null, null, null, null, null, null, null, null,
    jsonb_build_object('action', 'material_merged', 'merged_name', dropped.name, 'merged_id', p_drop, 'lots', lots, 'units', units));
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (keep.group_id, auth.uid(), 'inventory.material_merged', 'inventory_material', p_keep::text,
    jsonb_build_object('name', keep.name, 'merged_name', dropped.name, 'merged_id', p_drop, 'lots', lots, 'units', units));
  delete from public.inventory_materials where id = p_drop;
  return dropped.name;
end;
$$;
revoke all on function public.inventory_merge_materials(uuid, uuid) from public;
grant all on function public.inventory_merge_materials(uuid, uuid) to authenticated;

-- Unifica vários materiais em um (ações em lote da lista): cada um de `p_drops` passa para `p_keep`, numa transação só.
create or replace function public.inventory_merge_materials_many(p_keep uuid, p_drops uuid[]) returns integer
language plpgsql security definer set search_path to '' as $$
declare drop_id uuid; merged int := 0;
begin
  if coalesce(cardinality(p_drops), 0) = 0 then raise exception 'escolha_dois_materiais_diferentes'; end if;
  foreach drop_id in array (select array_agg(distinct d) from unnest(p_drops) d where d is distinct from p_keep) loop
    perform public.inventory_merge_materials(p_keep, drop_id);
    merged := merged + 1;
  end loop;
  if merged = 0 then raise exception 'escolha_dois_materiais_diferentes'; end if;
  return merged;
end;
$$;
revoke all on function public.inventory_merge_materials_many(uuid, uuid[]) from public;
grant all on function public.inventory_merge_materials_many(uuid, uuid[]) to authenticated;

-- ===== horario-do-extrato =====
-- Horário e ordem do extrato: cada linha importada guarda a hora informada pelo banco (`line_time`, São Paulo; nula
-- quando o arquivo não traz hora de verdade) e a ordem do extrato (`seq`, crescente na ordem em que os movimentos
-- aconteceram, gravada pela importação na ordem `position` que o navegador calcula). Os lançamentos herdam hora e
-- ordem da linha vinculada (`entry_bank_moment`, colunas `bank_time`/`bank_seq` nas listas), para ordenar como no banco.

alter table public.statement_lines add column if not exists line_time time without time zone;

do $do$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'statement_lines' and column_name = 'seq') then
    alter table public.statement_lines add column seq bigint;
    -- linhas já importadas: ordem por importação, depois data e a ordem em que foram gravadas
    update public.statement_lines l set seq = n.seq
    from (select l2.id, row_number() over (order by i.imported_at, l2.line_date, l2.created_at, l2.id) as seq
          from public.statement_lines l2 join public.statement_imports i on i.id = l2.import_id) n
    where n.id = l.id;
    alter table public.statement_lines alter column seq set not null;
    alter table public.statement_lines alter column seq add generated by default as identity;
    perform setval(pg_get_serial_sequence('public.statement_lines', 'seq'),
      coalesce((select max(seq) from public.statement_lines), 0) + 1, false);
  end if;
end;
$do$;

CREATE OR REPLACE FUNCTION public.entry_bank_moment(p_entry_id uuid) RETURNS TABLE(bank_time time without time zone, bank_seq bigint)
    LANGUAGE sql STABLE ROWS 1
    SET search_path TO ''
    AS $$
  -- hora e ordem no extrato da linha mais antiga vinculada ao lançamento (nada quando não está conciliado)
  select l.line_time, l.seq
  from public.reconciliation_links rl
  join public.statement_lines l on l.id = rl.statement_line_id
  where rl.ledger_entry_id = p_entry_id
  order by l.line_date, l.line_time nulls last, l.seq
  limit 1;
$$;

revoke all on function public.entry_bank_moment(p_entry_id uuid) from public;
grant all on function public.entry_bank_moment(p_entry_id uuid) to authenticated;

create or replace function public.import_statement_lines(p_account_id uuid, p_profile_id uuid, p_profile_settings jsonb, p_file_name text, p_period_from date, p_period_to date, p_opening_balance_cents bigint, p_closing_balance_cents bigint, p_lines jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  account_group uuid;
  account_active boolean;
  used_settings jsonb := p_profile_settings;
  line jsonb;
  idx bigint;
  total int;
  inserted int;
  skipped int;
  first_date date;
  last_date date;
  new_import_id uuid;
begin
  select group_id, active into account_group, account_active from public.accounts where id = p_account_id;
  if account_group is null or not public.can_edit_group(account_group) then raise exception 'conta_nao_encontrada_ou_sem_permissao'; end if;
  if not account_active then raise exception 'a_conta_esta_inativa'; end if;

  if p_profile_id is not null then
    select coalesce(used_settings, p.settings) into used_settings from public.import_profiles p where p.id = p_profile_id and p.group_id = account_group;
    if not found then raise exception 'perfil_de_importacao_invalido'; end if;
  end if;
  if used_settings is not null and jsonb_typeof(used_settings) <> 'object' then raise exception 'configuracoes_do_perfil_invalidas'; end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'nenhuma_linha_para_importar'; end if;
  total := jsonb_array_length(p_lines);
  if total > 10000 then raise exception 'arquivo_grande_demais_importe_no_maximo_10_000_linhas_por'; end if;

  for line, idx in select value, ordinality from jsonb_array_elements(p_lines) with ordinality
  loop
    if jsonb_typeof(line) <> 'object' then raise exception '%', public.err('linha_formato_invalido', jsonb_build_array(idx)); end if;
    if jsonb_typeof(line->'date') is distinct from 'string' or (line->>'date') !~ '^\d{4}-\d{2}-\d{2}$'
      or not pg_input_is_valid(line->>'date', 'date') then
      raise exception '%', public.err('linha_data_invalida', jsonb_build_array(idx));
    end if;
    if (case when jsonb_typeof(line->'amountCents') = 'number' and pg_input_is_valid(line->>'amountCents', 'bigint')
      then (line->>'amountCents')::bigint = 0 else true end) then
      raise exception '%', public.err('linha_valor_invalido_centavos_inteiros_diferente_de_zero', jsonb_build_array(idx));
    end if;
    if jsonb_typeof(line->'description') is distinct from 'string' or char_length(trim(line->>'description')) not between 1 and 500 then
      raise exception '%', public.err('linha_historico_obrigatorio_ate_500_caracteres', jsonb_build_array(idx));
    end if;
    if exists (select 1 from unnest(array['kind', 'counterparty', 'externalId', 'payee']) k
      where line ? k and jsonb_typeof(line->k) <> 'null' and (jsonb_typeof(line->k) <> 'string' or char_length(line->>k) > 200)) then
      raise exception '%', public.err('linha_tipo_favorecido_ou_identificador_invalido_texto_de_ate', jsonb_build_array(idx));
    end if;
    if exists (select 1 from unnest(array['trnType', 'checkNumber', 'reference']) k
      where line ? k and jsonb_typeof(line->k) <> 'null' and (jsonb_typeof(line->k) <> 'string' or char_length(line->>k) > case k when 'trnType' then 20 else 60 end)) then
      raise exception '%', public.err('linha_trntype_checknum_ou_refnum_invalido', jsonb_build_array(idx));
    end if;
    if line ? 'time' and jsonb_typeof(line->'time') <> 'null'
      and (jsonb_typeof(line->'time') <> 'string' or (line->>'time') !~ '^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$') then
      raise exception '%', public.err('linha_hora_invalida', jsonb_build_array(idx));
    end if;
    if line ? 'position' and jsonb_typeof(line->'position') <> 'null'
      and (jsonb_typeof(line->'position') <> 'number' or not pg_input_is_valid(line->>'position', 'integer') or (line->>'position')::int < 0) then
      raise exception '%', public.err('linha_posicao_invalida', jsonb_build_array(idx));
    end if;
    if line ? 'skip' and jsonb_typeof(line->'skip') not in ('boolean', 'null') then raise exception '%', public.err('linha_skip_invalido', jsonb_build_array(idx)); end if;
    if line ? 'balanceCents' and jsonb_typeof(line->'balanceCents') <> 'null'
      and (jsonb_typeof(line->'balanceCents') <> 'number' or not pg_input_is_valid(line->>'balanceCents', 'bigint')) then
      raise exception '%', public.err('linha_saldo_invalido_centavos_inteiros', jsonb_build_array(idx));
    end if;
  end loop;

  select min((value->>'date')::date), max((value->>'date')::date) into first_date, last_date from jsonb_array_elements(p_lines);
  if coalesce(p_period_from, first_date) > coalesce(p_period_to, last_date) then raise exception 'periodo_invalido'; end if;

  insert into public.statement_imports(group_id, account_id, profile_id, profile_settings, file_name, imported_by,
    period_from, period_to, opening_balance_cents, closing_balance_cents)
  values (account_group, p_account_id, p_profile_id, used_settings, coalesce(nullif(trim(p_file_name), ''), 'extrato'), auth.uid(),
    coalesce(p_period_from, first_date), coalesce(p_period_to, last_date), p_opening_balance_cents, p_closing_balance_cents)
  returning id into new_import_id;

  with input as (
    select t.ord,
      (t.v->>'date')::date as line_date,
      (t.v->>'time')::time as line_time,
      (t.v->>'position')::int as position,
      (t.v->>'amountCents')::bigint as amount_cents,
      trim(t.v->>'description') as description,
      nullif(trim(t.v->>'kind'), '') as kind,
      nullif(trim(t.v->>'counterparty'), '') as counterparty,
      nullif(trim(t.v->>'externalId'), '') as external_id,
      (t.v->>'balanceCents')::bigint as balance_cents,
      upper(nullif(trim(t.v->>'trnType'), '')) as trn_type,
      nullif(trim(t.v->>'checkNumber'), '') as check_number,
      nullif(trim(t.v->>'reference'), '') as reference,
      nullif(trim(t.v->>'payee'), '') as payee,
      coalesce((t.v->>'skip')::boolean, false) as skip
    from jsonb_array_elements(p_lines) with ordinality as t(v, ord)
  ), numbered as (
    select input.*, row_number() over (
      partition by line_date, amount_cents, public.statement_description_key(description) order by ord) as occurrence
    from input
  )
  insert into public.statement_lines(group_id, account_id, import_id, line_date, description, kind, counterparty,
    external_id, amount_cents, balance_cents, fingerprint, trn_type, check_number, reference, payee, line_time)
  select account_group, p_account_id, new_import_id, line_date, description, kind, counterparty,
    external_id, amount_cents, balance_cents,
    public.statement_line_fingerprint(p_account_id, line_date, amount_cents, description, occurrence::int),
    trn_type, check_number, reference, payee, line_time
  -- na ordem do extrato (`position`, do mais antigo ao mais novo), que `seq` guarda
  from numbered where not skip order by position nulls last, ord
  on conflict do nothing;
  get diagnostics inserted = row_count;
  select count(*) into skipped from jsonb_array_elements(p_lines) v where coalesce((v->>'skip')::boolean, false);

  update public.statement_imports set line_count = inserted, duplicate_count = total - skipped - inserted where id = new_import_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account_group, auth.uid(), 'statement.imported', 'statement_import', new_import_id::text,
    jsonb_build_object('account_id', p_account_id, 'profile_id', p_profile_id, 'file_name', p_file_name,
      'period_from', coalesce(p_period_from, first_date), 'period_to', coalesce(p_period_to, last_date),
      'inserted', inserted, 'skipped_duplicates', total - skipped - inserted, 'skipped_by_user', skipped));

  return jsonb_build_object('import_id', new_import_id, 'inserted', inserted, 'skipped_duplicates', total - skipped - inserted,
    'skipped_by_user', skipped);
end;
$_$;

CREATE OR REPLACE VIEW public.entry_split_rows WITH (security_invoker='true') AS
 SELECT s.id AS split_id,
    e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.name AS entry_name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    COALESCE(( SELECT ('NF '::text || i.number)
           FROM public.revenue_invoices i
          WHERE (i.id = s.revenue_invoice_id)), s.document) AS document,
    ((s.revenue_invoice_id IS NOT NULL) OR s.document_filed) AS document_filed,
    e.total_cents AS entry_total_cents,
    s.amount_cents,
    s.description,
    s.category_id,
    c.code AS category_code,
    c.name AS category_name,
    c.kind AS category_kind,
    c.ledger_code AS category_ledger_code,
    s.associate_id,
    a.name AS associate_name,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, s.description, array_to_string(x.external_ids, ' '::text), e.notes, a.name) AS search_text,
    e.review_status,
    s.revenue_invoice_id,
    b.bank_time,
    b.bank_seq
   FROM (((((((public.entry_splits s
     JOIN public.ledger_entries e ON ((e.id = s.entry_id)))
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     JOIN public.categories c ON ((c.id = s.category_id)))
     LEFT JOIN public.associates a ON ((a.id = s.associate_id)))
     CROSS JOIN LATERAL ( SELECT public.entry_external_ids(e.id) AS external_ids) x)
     LEFT JOIN LATERAL public.entry_bank_moment(e.id) b(bank_time, bank_seq) ON (true));

CREATE OR REPLACE VIEW public.ledger_entry_rows WITH (security_invoker='true') AS
 SELECT e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.created_at,
    e.name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    CASE WHEN count(s.document) = count(s.id) AND min(s.document) = max(s.document) THEN min(s.document) END AS document,
    COALESCE(bool_and(((s.revenue_invoice_id IS NOT NULL) OR s.document_filed)) FILTER (WHERE (s.id IS NOT NULL)), e.document_filed) AS document_filed,
    e.total_cents,
    (count(s.id))::integer AS split_count,
    COALESCE(array_agg(DISTINCT s.category_id) FILTER (WHERE (s.category_id IS NOT NULL)), '{}'::uuid[]) AS category_ids,
    COALESCE(array_agg(DISTINCT s.associate_id) FILTER (WHERE (s.associate_id IS NOT NULL)), '{}'::uuid[]) AS associate_ids,
    COALESCE(bool_or((s.associate_id IS NULL)), false) AS has_split_without_associate,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, string_agg(s.description, ' '::text), array_to_string(x.external_ids, ' '::text), e.notes, string_agg(DISTINCT a.name, ' '::text)) AS search_text,
    e.review_status,
    b.bank_time,
    b.bank_seq
   FROM ((((((public.ledger_entries e
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     LEFT JOIN public.entry_splits s ON ((s.entry_id = e.id)))
     LEFT JOIN public.associates a ON ((a.id = s.associate_id)))
     CROSS JOIN LATERAL ( SELECT public.entry_external_ids(e.id) AS external_ids) x)
     LEFT JOIN LATERAL public.entry_bank_moment(e.id) b(bank_time, bank_seq) ON (true))
  GROUP BY e.id, pm.name, acc.name, acc.ledger_code, x.external_ids, b.bank_time, b.bank_seq;

CREATE OR REPLACE VIEW public.reconciliation_link_rows WITH (security_invoker='true') AS
 SELECT rl.id AS link_id,
    rl.link_set_id,
    l.group_id,
    l.account_id,
    rl.statement_line_id,
    l.line_date,
    l.description AS line_description,
    l.kind AS line_kind,
    l.counterparty AS line_counterparty,
    l.amount_cents AS line_amount_cents,
    l.external_id AS line_external_id,
    l.trn_type AS line_trn_type,
    rl.ledger_entry_id,
    e.entry_date,
    e.name AS entry_name,
    e.total_cents AS entry_total_cents,
    rl.amount_cents,
    rl.created_at,
    l.line_time,
    l.seq AS line_seq
   FROM ((public.reconciliation_links rl
     JOIN public.statement_lines l ON ((l.id = rl.statement_line_id)))
     JOIN public.ledger_entries e ON ((e.id = rl.ledger_entry_id)));

-- ===== cor-dos-eventos =====
-- Cor do evento no Calendário (mesma paleta das áreas). Vazia = a do responsável pela ação do evento.
alter table public.task_events add column if not exists color text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'task_events_color') then
    alter table public.task_events add constraint task_events_color
      check (color = any (array['azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
  end if;
end;
$$;

create or replace view public.task_event_rows WITH (security_invoker='true') AS
 SELECT e.id,
    e.group_id,
    e.plan_id,
    p.year AS plan_year,
    e.organizer_id,
    o.name AS organizer_name,
    o.short AS organizer_short,
    o.external,
    o."position" AS organizer_position,
    e.title,
    e.short,
    e.starts_on,
    e.ends_on,
    e.time_text,
    e.location,
    e.theme,
    e.highlight,
    e.registration_until,
    e.link,
    e.attendance,
    e.notes,
    e.created_by,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_event_sections s
          WHERE (s.event_id = e.id)), '{}'::uuid[]) AS section_ids,
    e.pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS parts,
    e.review_status,
    e.outcome,
    e.color
   FROM ((public.task_events e
     JOIN public.task_plans p ON ((p.id = e.plan_id)))
     JOIN public.task_organizers o ON ((o.id = e.organizer_id)));

create or replace function public.task_event_color_set(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Cor do evento no Calendário; vazia = a do responsável pela ação do evento. Função própria (não task_event_save):
-- salvar o evento ou reimportar o CSV sem a coluna não apaga a cor escolhida.
declare clean text := nullif(trim(coalesce(p_color, '')), ''); e public.task_events%rowtype;
begin
  if clean is not null and clean <> all (array['azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_evento_invalida';
  end if;
  e := public.task_event_for_edit(p_id);
  if e.color is not distinct from clean then return; end if;
  update public.task_events set color = clean, updated_at = now() where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
    jsonb_build_object('before', jsonb_build_object('color', e.color), 'after', jsonb_build_object('color', clean)));
end;
$$;
revoke all on function public.task_event_color_set(uuid, text) from public;
grant all on function public.task_event_color_set(uuid, text) to authenticated;

-- Importação: a coluna "cor" do acoes-eventos.csv.
create or replace function public.import_task_events(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_organizer uuid;
  v_event uuid;
  v_saved uuid;
  v_code text;
  created integer := 0;
  updated integer := 0;
  organizers integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_eventos'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception '%', public.err('nao_ha_programa_de_grupo_de', jsonb_build_array(r->>'year')); end if;
      select id into v_organizer from public.task_organizers
      where group_id = p_group_id and lower(name) = lower(trim(r->>'organizer'));
      if v_organizer is null then
        v_organizer := public.task_organizer_save(p_group_id, null, trim(r->>'organizer'), null, true, false);
        organizers := organizers + 1;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_event := nullif(r->>'id', '')::uuid;
      -- id de outro banco (exportar tudo → importar): o evento novo nasce com ele
      perform public.import_set_id('task_events', (r->>'presetId')::uuid);
      if v_event is null and v_code is not null then
        select e.id into v_event from public.task_events e where e.plan_id = v_plan and lower(e.import_code) = lower(v_code);
      end if;
      if v_event is null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(trim(r->>'title')) and e.starts_on = (r->>'starts_on')::date
          and (v_code is null or e.import_code is null);
      end if;
      v_saved := public.task_event_save(p_group_id, v_event, v_plan, v_organizer, r->>'title', r->>'short',
        (r->>'starts_on')::date, nullif(r->>'ends_on', '')::date, r->>'time_text', r->>'location', r->>'theme',
        coalesce((r->>'highlight')::boolean, false), nullif(r->>'registration_until', '')::date, r->>'link',
        coalesce((r->>'attendance')::boolean, false), r->>'notes',
        public.import_task_section_ids(p_group_id, r->'section_ids'));
      if v_code is not null then
        update public.task_events set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      perform public.import_set_id('task_events', null);
      if r ? 'parts' then perform public.task_event_parts_set(v_saved, r->'parts'); end if;
      if r ? 'alternatives' then perform public.task_event_alternatives_set(v_saved, r->'alternatives'); end if;
      if r ? 'pending_fields' then
        perform public.task_pending_set('evento', v_saved, array(select jsonb_array_elements_text(r->'pending_fields')));
      end if;
      if r ? 'outcome' then perform public.task_event_outcome_set(v_saved, nullif(r->>'outcome', '')); end if;
      if r ? 'color' then perform public.task_event_color_set(v_saved, nullif(r->>'color', '')); end if;
      if v_event is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception '%', public.err('acoes_eventos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
end;
$$;

commit;
