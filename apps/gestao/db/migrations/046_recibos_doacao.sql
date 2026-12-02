-- 046 — Financeiro: recibos de doação.
--
-- Um recibo nasce de um lançamento de receita (a doação recebida): o Editor do Financeiro informa nome e CPF do
-- doador, o valor (até o total do lançamento, somados os outros recibos válidos dele), a data do recebimento, a
-- descrição e a forma de pagamento. O número é sequencial por grupo e ano do recebimento ("Nº 3/2027") e nunca se
-- reaproveita: um recibo errado é cancelado (com motivo) e outro é emitido.
--
-- O PDF leva a assinatura do presidente (PNG) com o nome e o CPF dele. Cada troca grava uma versão nova em
-- `donation_signatures` (só o Administrador do Financeiro), e o recibo aponta para a versão usada na emissão: a 2ª via
-- sai idêntica mesmo depois de trocar a diretoria. O CPF do doador fica guardado no recibo (exceção à regra de deixar
-- documentos no Paxtu: o recibo é documento fiscal do grupo e precisa ser reemitido igual), visível só a quem lê o
-- Financeiro.

create function public.cpf_valid(p text) returns boolean
  language plpgsql immutable set search_path to '' as $$
declare d int[]; s int; r int; i int;
begin
  if p is null or p !~ '^[0-9]{11}$' or p ~ '^(.)\1{10}$' then return false; end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 11) g);
  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  if r <> d[10] then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  return r = d[11];
end;
$$;
grant execute on function public.cpf_valid(text) to authenticated;

create table public.donation_signatures (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  president_name text not null check (char_length(president_name) between 3 and 120),
  president_cpf text not null check (public.cpf_valid(president_cpf)),
  png bytea not null check (octet_length(png) between 100 and 1048576),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index donation_signatures_group_idx on public.donation_signatures(group_id, created_at desc);
alter table public.donation_signatures enable row level security;
create policy "finance readers read donation signatures" on public.donation_signatures
  for select using (public.can_read_finance(group_id));
grant select on public.donation_signatures to authenticated;

create table public.donation_receipts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  year int not null check (year between 2000 and 2100),
  number int not null check (number > 0),
  -- some só se o lançamento for apagado depois de o recibo ser cancelado (válido, o lançamento não pode ser apagado)
  entry_id uuid references public.ledger_entries(id) on delete set null,
  signature_id uuid not null references public.donation_signatures(id),
  donor_name text not null check (char_length(donor_name) between 3 and 160),
  donor_cpf text not null check (public.cpf_valid(donor_cpf)),
  amount_cents bigint not null check (amount_cents > 0),
  received_on date not null,
  description text not null check (char_length(description) between 3 and 300),
  payment_kind text not null check (payment_kind in ('pix', 'transferencia', 'dinheiro', 'outra')),
  payment_other text check (char_length(payment_other) <= 60),
  -- referência do lançamento no momento da emissão ("02/12/2026 · Doação Fulano"), para o bloco de uso interno
  entry_reference text not null check (char_length(entry_reference) <= 260),
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  canceled_at timestamptz,
  canceled_by uuid references auth.users(id) on delete set null,
  cancel_reason text check (char_length(cancel_reason) <= 300),
  unique (group_id, year, number),
  constraint donation_receipts_payment_other check ((payment_kind = 'outra') = (payment_other is not null)),
  constraint donation_receipts_cancel check ((canceled_at is null) = (cancel_reason is null))
);
create index donation_receipts_entry_idx on public.donation_receipts(entry_id);
alter table public.donation_receipts enable row level security;
create policy "finance readers read donation receipts" on public.donation_receipts
  for select using (public.can_read_finance(group_id));
grant select on public.donation_receipts to authenticated;

/** Nova versão da assinatura do presidente. Sem `p_png`, reaproveita a imagem da versão atual (troca nome/CPF). */
create function public.donation_signature_set(p_group_id uuid, p_president_name text, p_president_cpf text,
  p_png bytea default null) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare image bytea := p_png; previous public.donation_signatures%rowtype; new_id uuid;
begin
  if not public.can_admin_finance(p_group_id) then
    raise exception 'Sem permissão: a assinatura dos recibos é do administrador do Financeiro';
  end if;
  if char_length(btrim(coalesce(p_president_name, ''))) < 3 then raise exception 'Informe o nome do presidente'; end if;
  if not public.cpf_valid(p_president_cpf) then raise exception 'CPF do presidente inválido'; end if;
  select * into previous from public.donation_signatures where group_id = p_group_id
    order by created_at desc, id desc limit 1;
  if image is null then
    if previous.id is null then raise exception 'Envie a imagem da assinatura (PNG)'; end if;
    image := previous.png;
  end if;
  if substring(image from 1 for 8) <> '\x89504e470d0a1a0a'::bytea then raise exception 'A assinatura precisa ser um PNG'; end if;
  if octet_length(image) > 1048576 then raise exception 'Assinatura: no máximo 1 MB'; end if;
  insert into public.donation_signatures(group_id, president_name, president_cpf, png, created_by)
    values (p_group_id, btrim(p_president_name), p_president_cpf, image, auth.uid()) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'donation_signature.updated', 'group', p_group_id::text,
    jsonb_build_object('signature_id', new_id,
      'before', case when previous.id is null then null else jsonb_build_object('president_name', previous.president_name) end,
      'after', jsonb_build_object('president_name', btrim(p_president_name)),
      'image_changed', p_png is not null));
  return new_id;
end;
$$;
revoke all on function public.donation_signature_set(uuid, text, text, bytea) from public;
grant execute on function public.donation_signature_set(uuid, text, text, bytea) to authenticated;

/** Emite o recibo de doação de um lançamento de receita; devolve o id. */
create function public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_cpf text,
  p_amount_cents bigint, p_received_on date, p_description text, p_payment_kind text, p_payment_other text default null)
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
  if char_length(btrim(coalesce(p_description, ''))) < 3 then raise exception 'Informe a que se refere a doação'; end if;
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
    amount_cents, received_on, description, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, y, n, e.id, signature, btrim(p_donor_name), p_donor_cpf, p_amount_cents, p_received_on,
    btrim(p_description), p_payment_kind,
    case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'number', n, 'year', y, 'donor_name', btrim(p_donor_name),
      'amount_cents', p_amount_cents));
  return new_id;
end;
$$;
revoke all on function public.donation_receipt_issue(uuid, text, text, bigint, date, text, text, text) from public;
grant execute on function public.donation_receipt_issue(uuid, text, text, bigint, date, text, text, text) to authenticated;

/** Cancela um recibo (o número não volta); o motivo aparece na 2ª via, marcada como cancelada. */
create function public.donation_receipt_cancel(p_receipt_id uuid, p_reason text) returns void
  language plpgsql security definer set search_path to '' as $$
declare r public.donation_receipts%rowtype;
begin
  select * into r from public.donation_receipts where id = p_receipt_id for update;
  if r.id is null or not public.can_edit_group(r.group_id) then
    raise exception 'Recibo não encontrado ou sem permissão para cancelar';
  end if;
  if r.canceled_at is not null then raise exception 'Recibo já cancelado'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Informe o motivo do cancelamento'; end if;
  update public.donation_receipts set canceled_at = now(), canceled_by = auth.uid(), cancel_reason = btrim(p_reason)
    where id = r.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (r.group_id, auth.uid(), 'ledger_entry.receipt_canceled', 'ledger_entry', coalesce(r.entry_id::text, ''),
    jsonb_build_object('receipt_id', r.id, 'number', r.number, 'year', r.year, 'reason', btrim(p_reason)));
end;
$$;
revoke all on function public.donation_receipt_cancel(uuid, text) from public;
grant execute on function public.donation_receipt_cancel(uuid, text) to authenticated;

-- lançamento com recibo válido não é apagado (nem agrupado em outro): cancele o recibo antes
create function public.ledger_entry_receipt_guard() returns trigger
  language plpgsql security definer set search_path to '' as $$
declare r public.donation_receipts%rowtype;
begin
  select * into r from public.donation_receipts where entry_id = old.id and canceled_at is null
    order by year, number limit 1;
  if r.id is not null then
    raise exception 'Lançamento com recibo de doação nº %/% emitido: cancele o recibo antes', r.number, r.year;
  end if;
  return old;
end;
$$;
revoke all on function public.ledger_entry_receipt_guard() from public;
create trigger ledger_entries_receipt_guard before delete on public.ledger_entries
  for each row execute function public.ledger_entry_receipt_guard();
