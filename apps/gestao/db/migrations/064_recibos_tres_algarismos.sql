-- 064 — Número dos recibos com três algarismos: "003/2027" (mil em diante, como for: "1234/2027"). Vale para a linha
-- que o recibo de pagamento deixa na observação do lançamento e para a mensagem da trava de exclusão; telas, PDF e
-- histórico formatam do mesmo jeito (`receiptNumber` em lib/finance/receipts.ts).

/** "003/2027" */
create function public.receipt_number(p_number int, p_year int) returns text
  language sql immutable set search_path to '' as $$
  select lpad(p_number::text, greatest(3, char_length(p_number::text)), '0') || '/' || p_year;
$$;
grant execute on function public.receipt_number(int, int) to authenticated;

/** "Recibo de pagamento nº 003/2027": a linha que o recibo deixa na observação do lançamento. */
create or replace function public.receipt_notes_line(p_number int, p_year int) returns text
  language sql immutable set search_path to '' as $$
  select 'Recibo de pagamento nº ' || public.receipt_number(p_number, p_year);
$$;

-- observações já gravadas no formato antigo ("nº 3/2027") passam ao novo, para o cancelamento achar a linha
update public.ledger_entries e
set notes = array_to_string(array(
      select coalesce((
        select public.receipt_notes_line(r.number, r.year) || case when l like '% (cancelado)' then ' (cancelado)' else '' end
        from public.donation_receipts r
        where r.entry_id = e.id and r.kind = 'pagamento'
          and l in ('Recibo de pagamento nº ' || r.number || '/' || r.year,
                    'Recibo de pagamento nº ' || r.number || '/' || r.year || ' (cancelado)')), l)
      from unnest(string_to_array(e.notes, E'\n')) with ordinality as u(l, i) order by i), E'\n')
where exists (select 1 from public.donation_receipts r where r.entry_id = e.id and r.kind = 'pagamento');

create or replace function public.ledger_entry_receipt_guard() returns trigger
  language plpgsql security definer set search_path to '' as $$
declare r public.donation_receipts%rowtype;
begin
  select * into r from public.donation_receipts where entry_id = old.id and canceled_at is null
    order by year, number limit 1;
  if r.id is not null then
    raise exception 'Lançamento com recibo de % nº % emitido: cancele o recibo antes',
      case r.kind when 'pagamento' then 'pagamento' else 'doação' end, public.receipt_number(r.number, r.year);
  end if;
  return old;
end;
$$;
