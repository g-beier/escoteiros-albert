-- Controle de dados: o início do estágio, enquanto pendente, pode ter data futura. Idempotente.
begin;

CREATE OR REPLACE FUNCTION public.control_status_check(p_group_id uuid, p_item_id uuid, p_audience public.control_audience, p_who text, p_status public.control_status, p_status_date date, p_valid_until date, p_note text, p_value_year integer, OUT o_status public.control_status, OUT o_valid_until date) RETURNS record
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  -- Importação (exportar tudo → importar): OK sem data, de antes da regra, volta como estava.
  restoring boolean := current_setting('geas.importing', true) = 'on';
  item public.control_items%rowtype;
BEGIN
  SELECT * INTO item FROM public.control_items WHERE id = p_item_id AND group_id = p_group_id;
  IF item.id IS NULL THEN raise exception 'item_de_controle_nao_encontrado'; END IF;
  IF NOT item.active THEN raise exception '%', public.err('o_item_esta_desativado', jsonb_build_array(item.name)); END IF;
  IF p_audience IS NULL OR NOT public.control_item_applies(item.id, p_audience) THEN
    raise exception '%', public.err('o_item_nao_se_aplica_a_este', jsonb_build_array(item.name, p_who));
  END IF;
  IF p_status = 'nao' AND NOT item.allow_no THEN
    raise exception '%', public.err('o_item_nao_permite_o_valor_nao', jsonb_build_array(item.name));
  END IF;
  IF p_value_year IS NOT NULL AND item.value_kind <> 'ano' THEN
    raise exception '%', public.err('o_item_nao_guarda_ano', jsonb_build_array(item.name));
  END IF;
  IF p_value_year NOT BETWEEN 1900 AND 2100 THEN raise exception 'ano_de_1900_a_2100'; END IF;

  o_status := COALESCE(
    p_status,
    CASE
      WHEN item.value_kind = 'ano' AND p_value_year IS NOT NULL THEN 'ok'::public.control_status
      WHEN item.value_kind = 'data' AND p_valid_until IS NOT NULL THEN 'ok'::public.control_status
      WHEN item.value_kind = 'data_registro' AND p_status_date IS NOT NULL THEN 'ok'::public.control_status
      WHEN item.value_kind = 'data_etapa' AND p_status_date IS NOT NULL THEN 'pendente'::public.control_status
    END
  );
  IF o_status IS NULL THEN
    RAISE EXCEPTION '%', CASE item.value_kind
      WHEN 'ano' THEN 'informe_o_ano_ou_escolha_a_situacao'
      WHEN 'data' THEN 'informe_a_data_ou_escolha_a_situacao'
      WHEN 'data_registro' THEN 'informe_a_data_ou_escolha_a_situacao'
      WHEN 'data_etapa' THEN 'informe_a_data_de_inicio_ou_escolha_a_situacao'
      ELSE 'escolha_a_situacao'
    END;
  END IF;
  -- início de estágio pode estar marcado para depois (volta das atividades em fevereiro); concluído, não
  IF p_status_date > CURRENT_DATE AND NOT (item.value_kind = 'data_etapa' AND o_status = 'pendente') THEN
    raise exception 'a_data_da_situacao_nao_pode_ser_futura';
  END IF;
  IF item.value_kind = 'data_registro' AND o_status = 'ok' AND p_status_date IS NULL AND NOT restoring THEN
    raise exception 'informe_a_data_do_registro';
  END IF;
  IF item.value_kind = 'data' AND o_status = 'ok' AND p_valid_until IS NULL AND NOT restoring THEN
    raise exception 'informe_a_data';
  END IF;
  IF item.value_kind = 'data_etapa' AND o_status = 'ok' AND p_status_date IS NULL AND NOT restoring THEN
    raise exception 'informe_a_data_de_inicio_do_estagio';
  END IF;
  IF char_length(p_note) > 200 THEN raise exception 'observacao_no_maximo_200_caracteres'; END IF;

  o_valid_until := p_valid_until;
  IF o_status = 'ok' AND o_valid_until IS NULL AND item.validity_months IS NOT NULL THEN
    o_valid_until := (COALESCE(p_status_date, CURRENT_DATE) + make_interval(months => item.validity_months))::date;
  END IF;
  IF item.value_kind NOT IN ('data', 'data_registro') AND o_valid_until < p_status_date THEN
    raise exception 'a_validade_nao_pode_ser_antes_da_data';
  END IF;
END;
$$;

commit;
