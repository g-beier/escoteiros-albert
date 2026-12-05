-- 062 — Financeiro: recibos de pagamento.
--
-- Além do recibo de doação (o grupo recebe), o recibo de pagamento: alguém recebe um valor do grupo e assina
-- ("Eu, …, declaro que recebi … do Grupo Escoteiro Albert Schweitzer … referente a …"). Sai de qualquer lançamento de
-- despesa, numerado à parte por grupo e ano do recebimento ("Recibo de pagamento nº 3/2027"); o número entra como uma
-- linha da observação do lançamento e, ao cancelar, a linha ganha " (cancelado)".
--
-- Mesma tabela dos recibos de doação (`donation_receipts`, agora com `kind`): cancelamento, PDF, lista do ano e a trava
-- de exclusão do lançamento valem para os dois. O de pagamento não leva a assinatura do presidente (assina quem
-- recebe, à mão) e leva a descrição ("referente a …").

alter table public.donation_receipts
  add column kind text not null default 'doacao' check (kind in ('doacao', 'pagamento')),
  add column description text check (char_length(description) between 3 and 300),
  alter column signature_id drop not null;
alter table public.donation_receipts
  add constraint donation_receipts_kind_shape check (
    case kind
      when 'doacao' then signature_id is not null and description is null
      else signature_id is null and description is not null
    end);
alter table public.donation_receipts drop constraint donation_receipts_group_id_year_number_key;
alter table public.donation_receipts add constraint donation_receipts_number_key unique (group_id, kind, year, number);

comment on table public.donation_receipts is
  'Recibos emitidos pelo grupo: doação (kind doacao, o grupo recebe) e pagamento (kind pagamento, alguém recebe do grupo).';

/** "Recibo de pagamento nº 3/2027": a linha que o recibo deixa na observação do lançamento. */
create function public.receipt_notes_line(p_number int, p_year int) returns text
  language sql immutable set search_path to '' as $$
  select 'Recibo de pagamento nº ' || p_number || '/' || p_year;
$$;

-- Doação: numeração só entre os recibos de doação --------------------------------------------------------------------

create or replace function public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_document text,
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
  if exists (select 1 from public.donation_receipt_waivers where entry_id = e.id) then
    raise exception 'Este lançamento está dispensado de recibo (doação de empresa): desfaça a dispensa antes';
  end if;
  if char_length(btrim(coalesce(p_donor_name, ''))) < 3 then raise exception 'Informe o nome completo do doador'; end if;
  if not (public.cpf_valid(p_donor_document) or public.cnpj_valid(p_donor_document)) then
    raise exception 'CPF ou CNPJ do doador inválido';
  end if;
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
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts
    where group_id = e.group_id and kind = 'doacao' and year = y;

  insert into public.donation_receipts(group_id, kind, year, number, entry_id, signature_id, donor_name, donor_document,
    amount_cents, received_on, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, 'doacao', y, n, e.id, signature, btrim(p_donor_name), p_donor_document, p_amount_cents,
    p_received_on, p_payment_kind, case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'kind', 'doacao', 'number', n, 'year', y,
      'donor_name', btrim(p_donor_name), 'amount_cents', p_amount_cents));
  return new_id;
end;
$$;

-- Pagamento ----------------------------------------------------------------------------------------------------------

/**
 * Emite o recibo de pagamento de um lançamento de despesa para quem recebeu (CPF ou CNPJ, só dígitos); devolve o id.
 * O valor vai até o total da despesa, somados os outros recibos válidos dela. Acrescenta "Recibo de pagamento nº n/ano"
 * como uma linha da observação do lançamento.
 */
create function public.payment_receipt_issue(p_entry_id uuid, p_payee_name text, p_payee_document text,
  p_amount_cents bigint, p_received_on date, p_description text, p_payment_kind text, p_payment_other text default null)
  returns uuid
  language plpgsql security definer set search_path to '' as $$
declare e public.ledger_entries%rowtype; used bigint; y int; n int; new_id uuid; line text; new_notes text;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.can_edit_group(e.group_id) then
    raise exception 'Lançamento não encontrado ou sem permissão para emitir recibos';
  end if;
  if e.total_cents >= 0 then raise exception 'Recibo de pagamento só para lançamento de despesa'; end if;
  if char_length(btrim(coalesce(p_payee_name, ''))) < 3 then raise exception 'Informe o nome completo de quem recebeu'; end if;
  if not (public.cpf_valid(p_payee_document) or public.cnpj_valid(p_payee_document)) then
    raise exception 'CPF ou CNPJ de quem recebeu inválido';
  end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'Informe o valor pago'; end if;
  if p_received_on is null then raise exception 'Informe a data do recebimento'; end if;
  if char_length(btrim(coalesce(p_description, ''))) < 3 then raise exception 'Informe a que se refere o pagamento'; end if;
  if char_length(btrim(p_description)) > 300 then raise exception 'Descrição: no máximo 300 caracteres'; end if;
  if p_payment_kind is null or p_payment_kind not in ('pix', 'transferencia', 'dinheiro', 'outra') then
    raise exception 'Escolha a forma de pagamento';
  end if;
  if p_payment_kind = 'outra' and char_length(btrim(coalesce(p_payment_other, ''))) < 2 then
    raise exception 'Especifique a outra forma de pagamento';
  end if;
  select coalesce(sum(amount_cents), 0) into used from public.donation_receipts
    where entry_id = e.id and canceled_at is null;
  if used + p_amount_cents > -e.total_cents then
    raise exception 'O valor passa do total do lançamento (R$ % já em outros recibos)', public.brl(used);
  end if;

  y := extract(year from p_received_on)::int;
  -- numeração própria dos recibos de pagamento, sem buracos nem repetição
  perform pg_advisory_xact_lock(hashtextextended('payment_receipt:' || e.group_id || ':' || y, 0));
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts
    where group_id = e.group_id and kind = 'pagamento' and year = y;

  line := public.receipt_notes_line(n, y);
  new_notes := case when coalesce(btrim(e.notes), '') = '' then line else rtrim(e.notes, E'\n ') || E'\n' || line end;
  if char_length(new_notes) > 2000 then
    raise exception 'A observação do lançamento está cheia: encurte-a para caber o número do recibo';
  end if;

  insert into public.donation_receipts(group_id, kind, year, number, entry_id, donor_name, donor_document,
    amount_cents, received_on, description, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, 'pagamento', y, n, e.id, btrim(p_payee_name), p_payee_document, p_amount_cents, p_received_on,
    btrim(p_description), p_payment_kind, case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  update public.ledger_entries set notes = new_notes, updated_at = now() where id = e.id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'kind', 'pagamento', 'number', n, 'year', y,
      'donor_name', btrim(p_payee_name), 'amount_cents', p_amount_cents, 'notes_line', line));
  return new_id;
end;
$$;
revoke all on function public.payment_receipt_issue(uuid, text, text, bigint, date, text, text, text) from public;
grant execute on function public.payment_receipt_issue(uuid, text, text, bigint, date, text, text, text) to authenticated;

-- Cancelar: vale para os dois; o de pagamento marca a linha da observação ---------------------------------------------

create or replace function public.donation_receipt_cancel(p_receipt_id uuid, p_reason text) returns void
  language plpgsql security definer set search_path to '' as $$
declare r public.donation_receipts%rowtype; line text;
begin
  select * into r from public.donation_receipts where id = p_receipt_id for update;
  if r.id is null or not public.can_edit_group(r.group_id) then
    raise exception 'Recibo não encontrado ou sem permissão para cancelar';
  end if;
  if r.canceled_at is not null then raise exception 'Recibo já cancelado'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Informe o motivo do cancelamento'; end if;
  update public.donation_receipts set canceled_at = now(), canceled_by = auth.uid(), cancel_reason = btrim(p_reason)
    where id = r.id;
  if r.kind = 'pagamento' and r.entry_id is not null then
    line := public.receipt_notes_line(r.number, r.year);
    -- só a linha exata do recibo; se alguém a apagou ou mudou, a observação fica como está
    update public.ledger_entries e
    set notes = array_to_string(array(
          select case when l = line and char_length(e.notes) + 12 <= 2000 then l || ' (cancelado)' else l end
          from unnest(string_to_array(e.notes, E'\n')) with ordinality as u(l, i) order by i), E'\n'),
        updated_at = now()
    where e.id = r.entry_id and line = any(string_to_array(e.notes, E'\n'));
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (r.group_id, auth.uid(), 'ledger_entry.receipt_canceled', 'ledger_entry', coalesce(r.entry_id::text, ''),
    jsonb_build_object('receipt_id', r.id, 'kind', r.kind, 'number', r.number, 'year', r.year,
      'reason', btrim(p_reason)));
end;
$$;

create or replace function public.ledger_entry_receipt_guard() returns trigger
  language plpgsql security definer set search_path to '' as $$
declare r public.donation_receipts%rowtype;
begin
  select * into r from public.donation_receipts where entry_id = old.id and canceled_at is null
    order by year, number limit 1;
  if r.id is not null then
    raise exception 'Lançamento com recibo de % nº %/% emitido: cancele o recibo antes',
      case r.kind when 'pagamento' then 'pagamento' else 'doação' end, r.number, r.year;
  end if;
  return old;
end;
$$;

-- Doações sem recibo: só recibos de doação cobrem doação ------------------------------------------------------------

create or replace view public.donation_pending_rows with (security_invoker = true) as
with recursive donation_categories as (
  select id from public.categories where donation and kind = 'receita'
  union
  select c.id from public.categories c join donation_categories d on c.parent_id = d.id
),
donations as (
  select s.entry_id, sum(s.amount_cents)::bigint as donation_cents
  from public.entry_splits s join donation_categories d on d.id = s.category_id
  group by s.entry_id
)
select e.id as entry_id, e.group_id, e.entry_date, e.name, d.donation_cents,
  coalesce(r.receipted_cents, 0)::bigint as receipted_cents
from donations d
join public.ledger_entries e on e.id = d.entry_id and e.total_cents > 0
left join lateral (
  select sum(amount_cents) as receipted_cents from public.donation_receipts
  where entry_id = e.id and kind = 'doacao' and canceled_at is null
) r on true
where d.donation_cents > 0
  and coalesce(r.receipted_cents, 0) < d.donation_cents
  and not exists (select 1 from public.donation_receipt_waivers w where w.entry_id = e.id);
