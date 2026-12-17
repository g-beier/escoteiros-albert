-- "Como remover" nos itens de controle (assistente de desligamento): frase curta e link opcional, mostrados no
-- passo de remover os acessos. control_item_create/update ganham dois parâmetros no fim (nulo mantém; vazio apaga).
begin;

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

commit;
