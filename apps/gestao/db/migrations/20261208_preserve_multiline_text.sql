-- Aplicar como dono do banco. As funções de entrada preservam LF, normalizam CRLF/CR para LF
-- e removem apenas espaços em branco das bordas do texto.
BEGIN;

CREATE SCHEMA IF NOT EXISTS app_private;

CREATE OR REPLACE FUNCTION app_private.clean_multiline_text(p_text text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select nullif(btrim(replace(replace(coalesce(p_text, ''), E'\r\n', E'\n'), E'\r', E'\n'), E' \t\n\r'), '');
$$;

REVOKE ALL ON SCHEMA app_private FROM PUBLIC;
REVOKE ALL ON FUNCTION app_private.clean_multiline_text(text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.import_text(p_row jsonb, p_key text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case when p_key in ('notes', 'note', 'description', 'materialDescription', 'leftReason')
    then app_private.clean_multiline_text(p_row->>p_key)
    else nullif(regexp_replace(trim(coalesce(p_row->>p_key, '')), '\s+', ' ', 'g'), '') end;
$$;

DO $migration$
DECLARE
  change record;
  definition text;
  rewritten text;
BEGIN
  FOR change IN
    SELECT * FROM (VALUES
      ('public.inventory_add_lot(uuid,uuid,integer,public.inventory_condition,bigint,date,date,public.inventory_origin,text,text,text,text,boolean,bigint)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.inventory_add_unit(uuid,uuid,text,text,text,public.inventory_condition,bigint,date,public.inventory_origin,text,text,text)',
        'public.inventory_clean(p_description)', 'app_private.clean_multiline_text(p_description)'),
      ('public.inventory_add_unit(uuid,uuid,text,text,text,public.inventory_condition,bigint,date,public.inventory_origin,text,text,text)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.inventory_adjust_lot(uuid,integer,text)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.inventory_log(uuid,public.inventory_movement_kind,uuid,uuid,uuid,integer,uuid,uuid,public.inventory_condition,public.inventory_condition,public.inventory_write_off_reason,text,jsonb)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.inventory_record_count(uuid,uuid,integer,integer,text)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.inventory_review_movements(uuid,bigint[],text)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.inventory_save_location(uuid,uuid,uuid,text,text,boolean)',
        'public.inventory_clean(p_description)', 'app_private.clean_multiline_text(p_description)'),
      ('public.inventory_save_material(uuid,uuid,uuid,text,public.inventory_tracking,boolean,integer,text,boolean)',
        'public.inventory_clean(p_description)', 'app_private.clean_multiline_text(p_description)'),
      ('public.inventory_update_lot(uuid,bigint,date,date,public.inventory_origin,text,text,text,text)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.inventory_update_unit(uuid,text,text,text,bigint,date,public.inventory_origin,text,text,text)',
        'public.inventory_clean(p_description)', 'app_private.clean_multiline_text(p_description)'),
      ('public.inventory_update_unit(uuid,text,text,text,bigint,date,public.inventory_origin,text,text,text)',
        'public.inventory_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.task_event_save(uuid,uuid,uuid,uuid,text,text,date,date,text,text,text,boolean,date,text,boolean,text,uuid[])',
        'public.tasks_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.task_plan_save(uuid,uuid,integer,text,date,text,text)',
        'public.tasks_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)'),
      ('public.task_save(uuid,uuid,uuid,public.task_kind,public.task_cadence,text,text,uuid,date,date,text,smallint[],uuid[],integer,text,jsonb,jsonb,text,boolean,uuid[],text,jsonb,text[])',
        'public.tasks_clean(p_notes)', 'app_private.clean_multiline_text(p_notes)')
    ) AS replacements(signature, old_expression, new_expression)
  LOOP
    definition := pg_get_functiondef(to_regprocedure(change.signature));
    IF definition IS NULL OR strpos(definition, change.old_expression) = 0 THEN
      RAISE EXCEPTION 'Não foi possível aplicar a normalização multilinha em %', change.signature;
    END IF;
    rewritten := replace(definition, change.old_expression, change.new_expression);
    EXECUTE rewritten;
  END LOOP;
END;
$migration$;

COMMIT;
