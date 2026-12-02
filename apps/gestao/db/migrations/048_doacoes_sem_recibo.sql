-- 048 — Doações sem recibo.
--
-- * Rubrica de receita marcada "doação" (`categories.donation`, vale também para as filhas; 1.8 Doações nasce marcada):
--   o que entra nela precisa de recibo. Toda doação recebe recibo, exceto a de pessoa jurídica: aí o Editor registra a
--   dispensa com o nome e o CNPJ da empresa (`donation_receipt_waivers`, uma por lançamento).
-- * `donation_pending_rows`: lançamentos com rateio em rubrica de doação ainda não cobertos por recibos válidos nem
--   dispensados. A tela de recibos lista todos; o Início acusa os de meses já fechados.
-- * O recibo também sai para CNPJ (quem quiser o recibo mesmo sem precisar): `donor_cpf` vira `donor_document` (CPF
--   ou CNPJ, só dígitos).

create function public.cnpj_valid(p text) returns boolean
  language plpgsql immutable set search_path to '' as $$
declare d int[]; w int[] := array[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; s int; r int; i int;
begin
  if p is null or p !~ '^[0-9]{14}$' or p ~ '^(.)\1{13}$' then return false; end if;
  d := array(select substr(p, g, 1)::int from generate_series(1, 14) g);
  s := 0;
  for i in 1..12 loop s := s + d[i] * w[i + 1]; end loop;
  r := s % 11;
  if (case when r < 2 then 0 else 11 - r end) <> d[13] then return false; end if;
  s := 0;
  for i in 1..13 loop s := s + d[i] * w[i]; end loop;
  r := s % 11;
  return (case when r < 2 then 0 else 11 - r end) = d[14];
end;
$$;
grant execute on function public.cnpj_valid(text) to authenticated;

-- Recibo para CPF ou CNPJ -------------------------------------------------------------------------------------------

alter table public.donation_receipts rename column donor_cpf to donor_document;
alter table public.donation_receipts drop constraint donation_receipts_donor_cpf_check;
alter table public.donation_receipts add constraint donation_receipts_donor_document_check
  check (public.cpf_valid(donor_document) or public.cnpj_valid(donor_document));

drop function public.donation_receipt_issue(uuid, text, text, bigint, date, text, text);

/** Emite o recibo de doação de um lançamento de receita para um CPF ou CNPJ (só dígitos); devolve o id. */
create function public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_document text,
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
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts where group_id = e.group_id and year = y;

  insert into public.donation_receipts(group_id, year, number, entry_id, signature_id, donor_name, donor_document,
    amount_cents, received_on, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, y, n, e.id, signature, btrim(p_donor_name), p_donor_document, p_amount_cents, p_received_on,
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

-- Dispensa: doação de pessoa jurídica ------------------------------------------------------------------------------

create table public.donation_receipt_waivers (
  entry_id uuid primary key references public.ledger_entries(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  donor_name text not null check (char_length(donor_name) between 3 and 160),
  donor_cnpj text not null check (public.cnpj_valid(donor_cnpj)),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.donation_receipt_waivers enable row level security;
create policy "finance readers read donation receipt waivers" on public.donation_receipt_waivers
  for select using (public.can_read_finance(group_id));
grant select on public.donation_receipt_waivers to authenticated;

/** Dispensa o recibo de um lançamento de receita: a doação veio de uma empresa (CNPJ, só dígitos). */
create function public.donation_waiver_set(p_entry_id uuid, p_donor_name text, p_donor_cnpj text) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.ledger_entries%rowtype;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.can_edit_group(e.group_id) then
    raise exception 'Lançamento não encontrado ou sem permissão para dispensar o recibo';
  end if;
  if e.total_cents <= 0 then raise exception 'Dispensa de recibo só para lançamento de receita'; end if;
  if exists (select 1 from public.donation_receipts where entry_id = e.id and canceled_at is null) then
    raise exception 'O lançamento já tem recibo emitido: cancele o recibo antes de dispensar';
  end if;
  if char_length(btrim(coalesce(p_donor_name, ''))) < 3 then raise exception 'Informe o nome da empresa doadora'; end if;
  if not public.cnpj_valid(p_donor_cnpj) then raise exception 'CNPJ da empresa inválido'; end if;
  insert into public.donation_receipt_waivers(entry_id, group_id, donor_name, donor_cnpj, created_by)
    values (e.id, e.group_id, btrim(p_donor_name), p_donor_cnpj, auth.uid())
  on conflict (entry_id) do update set donor_name = excluded.donor_name, donor_cnpj = excluded.donor_cnpj,
    created_by = excluded.created_by, created_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_waived', 'ledger_entry', e.id::text,
    jsonb_build_object('donor_name', btrim(p_donor_name)));
end;
$$;
revoke all on function public.donation_waiver_set(uuid, text, text) from public;
grant execute on function public.donation_waiver_set(uuid, text, text) to authenticated;

/** Desfaz a dispensa: o lançamento volta a pedir recibo. */
create function public.donation_waiver_remove(p_entry_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare w public.donation_receipt_waivers%rowtype;
begin
  select * into w from public.donation_receipt_waivers where entry_id = p_entry_id for update;
  if w.entry_id is null or not public.can_edit_group(w.group_id) then
    raise exception 'Dispensa não encontrada ou sem permissão';
  end if;
  delete from public.donation_receipt_waivers where entry_id = w.entry_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (w.group_id, auth.uid(), 'ledger_entry.receipt_waiver_removed', 'ledger_entry', w.entry_id::text,
    jsonb_build_object('donor_name', w.donor_name));
end;
$$;
revoke all on function public.donation_waiver_remove(uuid) from public;
grant execute on function public.donation_waiver_remove(uuid) to authenticated;

-- Rubricas de doação -----------------------------------------------------------------------------------------------

alter table public.categories add column donation boolean not null default false;

create or replace function public.category_snapshot(p_category_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('code', c.code, 'name', c.name, 'ledger_code', c.ledger_code, 'active', c.active, 'parent_id', c.parent_id,
    'sells_items', c.sells_items, 'transfer', c.transfer, 'donation', c.donation)
  from public.categories c where c.id = p_category_id;
$$;

-- save_category_tree grava também a marca (só receitas recebem doação)
do $$
declare
  def text := pg_get_functiondef('public.save_category_tree(uuid,jsonb,jsonb)'::regprocedure);
  set_sells constant text := 'sells_items = coalesce((node->>''sellsItems'')::boolean, false)';
  audit constant text := '-- 6. auditoria';
begin
  if position(set_sells in def) = 0 or position(audit in def) = 0 then raise exception 'save_category_tree mudou: revisar 048'; end if;
  def := replace(def, set_sells, set_sells || ',
      donation = coalesce((node->>''donation'')::boolean, false)');
  def := replace(def, audit, '-- 5c. Doações (048): só receitas
  select c.code, c.name into bad from public.categories c
  where c.group_id = p_group_id and c.donation and c.kind is distinct from ''receita'' limit 1;
  if found then raise exception ''A rubrica % % é de despesa: só receitas são doação'', bad.code, bad.name; end if;

  ' || audit);
  execute def;
end;
$$;

-- grupo novo: 1.8 Doações já marcada
do $$
declare
  def text := pg_get_functiondef('public.seed_categories(uuid)'::regprocedure);
  cols constant text := 'transfer, sells_items)';
  vals constant text := 'item.code = ''1.7'');';
begin
  if position(cols in def) = 0 or position(vals in def) = 0 then raise exception 'seed_categories mudou: revisar 048'; end if;
  def := replace(def, cols, 'transfer, sells_items, donation)');
  def := replace(def, vals, 'item.code = ''1.7'', item.code = ''1.8'');');
  execute def;
end;
$$;

-- grupos existentes: a rubrica "Doações" logo abaixo de Receitas
update public.categories c set donation = true
from public.categories root
where root.id = c.parent_id and root.parent_id is null and root.code = '1' and c.kind = 'receita'
  and lower(c.name) in ('doações', 'doacoes');

-- Doações sem recibo -----------------------------------------------------------------------------------------------

/**
 * Lançamentos de receita com rateio em rubrica de doação (marcada ou abaixo de uma marcada) ainda não cobertos por
 * recibos válidos, sem dispensa. `donation_cents` = soma desses rateios; `receipted_cents` = recibos válidos.
 */
create view public.donation_pending_rows with (security_invoker = true) as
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
  where entry_id = e.id and canceled_at is null
) r on true
where d.donation_cents > 0
  and coalesce(r.receipted_cents, 0) < d.donation_cents
  and not exists (select 1 from public.donation_receipt_waivers w where w.entry_id = e.id);
grant select on public.donation_pending_rows to authenticated;
