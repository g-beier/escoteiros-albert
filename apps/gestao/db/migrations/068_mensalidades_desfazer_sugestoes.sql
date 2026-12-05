-- 068 — Desfazer sugestões de mensalidade confirmadas. A tela Mensalidades › Controle passa a mostrar as sugestões
-- antes de gravar (diálogo "Revisar sugestões") e oferece "Desfazer" logo depois de confirmar. Desfazer limpa cada mês
-- confirmado, pela mesma `set_fee_record` (auditada), mas só se ele continua como a sugestão gravou: mesmo status e
-- vinculado só àquele rateio. Um mês mexido depois (outro status, outro rateio, nota trocada) fica como está.

create function public.undo_fee_suggestions(p_items jsonb) returns integer
  language plpgsql security definer set search_path to '' as $$
declare
  item jsonb;
  rec public.fee_records;
  splits uuid[];
  done int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Nenhuma sugestão'; end if;
  if jsonb_array_length(p_items) > 5000 then raise exception 'Sugestões demais de uma vez'; end if;
  for item in select value from jsonb_array_elements(p_items)
  loop
    select * into rec from public.fee_records
    where associate_id = (item->>'associateId')::uuid and year = (item->>'year')::int and month = (item->>'month')::int;
    if rec.id is null then continue; end if;
    select coalesce(array_agg(split_id), '{}') into splits from public.fee_record_splits where fee_record_id = rec.id;
    if rec.status::text <> coalesce(item->>'status', 'pago')
      or splits <> array[(item->>'splitId')::uuid]
      or coalesce(rec.note, '') <> coalesce(left(item->>'note', 200), '') then
      continue;
    end if;
    -- set_fee_record confere a permissão (Editor do Financeiro do grupo do associado) e audita
    perform public.set_fee_record(rec.associate_id, rec.year, rec.month, null, null, '{}');
    done := done + 1;
  end loop;
  return done;
end;
$$;

revoke all on function public.undo_fee_suggestions(jsonb) from public;
grant execute on function public.undo_fee_suggestions(jsonb) to authenticated;
