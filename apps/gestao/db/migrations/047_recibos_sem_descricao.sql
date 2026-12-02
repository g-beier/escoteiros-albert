-- 047 — Recibos de doação: sem "referente a". O texto termina em "a título de doação."; a descrição sai do recibo e da
-- emissão (a referência ao lançamento continua no bloco de uso interno).

drop function public.donation_receipt_issue(uuid, text, text, bigint, date, text, text, text);
alter table public.donation_receipts drop column description;

/** Emite o recibo de doação de um lançamento de receita; devolve o id. */
create function public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_cpf text,
  p_amount_cents bigint, p_received_on date, p_payment_kind text, p_payment_other text default null)
  returns uuid
  language plpgsql security definer set search_path to '' as $$
declare e public.ledger_entries%rowtype; signature uuid; used bigint; y int; n int; new_id uuid;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.can_edit_group(e.group_id) then
    raise exception 'Lançamento não encontrado ou sem permissão para emitir recibos';
  end if;
  if e.total_cents <= 0 then raise exception 'Recibo de doação só para lançamento de receita'; end if;
  if char_length(btrim(coalesce(p_donor_name, ''))) < 3 then raise exception 'Informe o nome completo do doador'; end if;
  if not public.cpf_valid(p_donor_cpf) then raise exception 'CPF do doador inválido'; end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'Informe o valor da doação'; end if;
  if p_received_on is null then raise exception 'Informe a data do recebimento'; end if;
  if p_payment_kind is null or p_payment_kind not in ('pix', 'transferencia', 'dinheiro', 'outra') then
    raise exception 'Escolha a forma de pagamento';
  end if;
  if p_payment_kind = 'outra' and char_length(btrim(coalesce(p_payment_other, ''))) < 2 then
    raise exception 'Especifique a outra forma de pagamento';
  end if;
  select coalesce(sum(amount_cents), 0) into used from public.donation_receipts
    where entry_id = e.id and canceled_at is null;
  if used + p_amount_cents > e.total_cents then
    raise exception 'O valor passa do total do lançamento (R$ % já em outros recibos)', public.brl(used);
  end if;
  select id into signature from public.donation_signatures where group_id = e.group_id
    order by created_at desc, id desc limit 1;
  if signature is null then
    raise exception 'Cadastre a assinatura do presidente em Configurações › Recibos antes de emitir';
  end if;

  y := extract(year from p_received_on)::int;
  -- numeração sem buracos nem repetição: uma emissão por vez por grupo e ano
  perform pg_advisory_xact_lock(hashtextextended('donation_receipt:' || e.group_id || ':' || y, 0));
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts where group_id = e.group_id and year = y;

  insert into public.donation_receipts(group_id, year, number, entry_id, signature_id, donor_name, donor_cpf,
    amount_cents, received_on, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, y, n, e.id, signature, btrim(p_donor_name), p_donor_cpf, p_amount_cents, p_received_on,
    p_payment_kind, case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'number', n, 'year', y, 'donor_name', btrim(p_donor_name),
      'amount_cents', p_amount_cents));
  return new_id;
end;
$$;
revoke all on function public.donation_receipt_issue(uuid, text, text, bigint, date, text, text) from public;
grant execute on function public.donation_receipt_issue(uuid, text, text, bigint, date, text, text) to authenticated;
