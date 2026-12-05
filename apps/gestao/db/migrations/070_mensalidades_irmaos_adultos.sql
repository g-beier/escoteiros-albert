-- 070 — Desconto de irmãos e adulto isento por padrão nas mensalidades.
--
-- Irmãos = jovens ativos com o mesmo responsável financeiro (069). No valor do ano (Configurações › Mensalidades) ficam
-- o percentual e a partir de qual irmão ele vale (`sibling_discount_from`: 2 = do segundo em diante). Os irmãos são
-- contados do mais velho para o mais novo (nascimento; sem data por último, depois nome), sem os isentos no ano. O valor
-- individual do associado continua valendo por cima de tudo. A conta está em `fee_month_cents` (usada na dívida do mês
-- "Não pago") e espelhada em `siblingDiscounts` (lib/finance/fees.ts), que a grade usa no previsto e no em aberto.
--
-- Adulto: isento por padrão. Quem quiser pagar entra em `fee_adult_payers` (por ano), pelo menu da linha na grade.

alter table public.fee_year_settings
  add column sibling_discount_pct numeric(5,2) not null default 0
    constraint fee_year_settings_sibling_discount_pct_check check (sibling_discount_pct between 0 and 100),
  add column sibling_discount_from integer not null default 2
    constraint fee_year_settings_sibling_discount_from_check check (sibling_discount_from between 2 and 10);

drop function public.set_fee_year_settings(uuid, integer, bigint, numeric, date);
create function public.set_fee_year_settings(p_group_id uuid, p_year integer, p_monthly_cents bigint, p_discount_pct numeric,
  p_deadline date, p_sibling_pct numeric default 0, p_sibling_from integer default 2) returns void
  language plpgsql security definer set search_path to '' as $$
declare before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para alterar as configurações de mensalidade'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if coalesce(p_monthly_cents, 0) <= 0 then raise exception 'Informe o valor da mensalidade'; end if;
  if coalesce(p_discount_pct, 0) not between 0 and 100 then raise exception 'Desconto entre 0 e 100%%'; end if;
  if coalesce(p_discount_pct, 0) > 0 and p_deadline is null then raise exception 'Informe a data-limite do desconto'; end if;
  if coalesce(p_sibling_pct, 0) not between 0 and 100 then raise exception 'Desconto de irmãos entre 0 e 100%%'; end if;
  if coalesce(p_sibling_from, 2) not between 2 and 10 then raise exception 'O desconto de irmãos começa do 2º ao 10º irmão'; end if;
  select to_jsonb(s) - 'group_id' - 'updated_by' - 'updated_at' into before_state from public.fee_year_settings s where s.group_id = p_group_id and s.year = p_year;
  insert into public.fee_year_settings(group_id, year, monthly_cents, annual_discount_pct, annual_deadline, sibling_discount_pct,
    sibling_discount_from, updated_by)
  values (p_group_id, p_year, p_monthly_cents, coalesce(p_discount_pct, 0), p_deadline, coalesce(p_sibling_pct, 0),
    coalesce(p_sibling_from, 2), auth.uid())
  on conflict (group_id, year) do update set monthly_cents = excluded.monthly_cents, annual_discount_pct = excluded.annual_discount_pct,
    annual_deadline = excluded.annual_deadline, sibling_discount_pct = excluded.sibling_discount_pct,
    sibling_discount_from = excluded.sibling_discount_from, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'fee.year_settings_updated', 'group', p_group_id::text,
    jsonb_build_object('year', p_year, 'before', before_state,
      'after', jsonb_build_object('monthly_cents', p_monthly_cents, 'annual_discount_pct', coalesce(p_discount_pct, 0),
        'annual_deadline', p_deadline, 'sibling_discount_pct', coalesce(p_sibling_pct, 0), 'sibling_discount_from', coalesce(p_sibling_from, 2))));
end;
$$;
revoke all on function public.set_fee_year_settings(uuid, integer, bigint, numeric, date, numeric, integer) from public;
grant execute on function public.set_fee_year_settings(uuid, integer, bigint, numeric, date, numeric, integer) to authenticated;

-- Posição do jovem entre os irmãos (1 = o mais velho), ou nulo sem responsável financeiro / adulto / inativo / isento.
create function public.fee_sibling_rank(p_associate_id uuid, p_year integer) returns integer
  language sql stable security definer set search_path to '' as $$
  with family as (
    select l.associate_id, a.birth_date, a.name
    from public.relative_links l
    join public.associates a on a.id = l.associate_id
    where l.financial and a.active and a.branch <> 'adulto'
      and l.relative_id = (select relative_id from public.relative_links where associate_id = p_associate_id and financial)
      and not exists (select 1 from public.fee_exemptions e where e.associate_id = l.associate_id and e.year = p_year)
  ), ranked as (
    select associate_id, row_number() over (order by birth_date nulls last, name, associate_id) as n from family
  )
  select n::integer from ranked where associate_id = p_associate_id;
$$;
revoke all on function public.fee_sibling_rank(uuid, integer) from public;

-- Valor do mês do associado no ano: o individual; senão o do ano, com o desconto de irmãos quando couber.
create function public.fee_month_cents(p_associate_id uuid, p_year integer) returns bigint
  language plpgsql stable security definer set search_path to '' as $$
declare
  individual bigint;
  settings public.fee_year_settings;
  rank integer;
begin
  select monthly_cents into individual from public.fee_associate_prices p
  where p.associate_id = p_associate_id and p.year = p_year and public.can_read_finance(p.group_id);
  if individual is not null then return individual; end if;
  select s.* into settings from public.fee_year_settings s join public.associates a on a.group_id = s.group_id
  where a.id = p_associate_id and s.year = p_year;
  if settings.group_id is null or not public.can_read_finance(settings.group_id) then return null; end if;
  if settings.monthly_cents is null then return null; end if;
  if settings.sibling_discount_pct > 0 then
    rank := public.fee_sibling_rank(p_associate_id, p_year);
    if rank >= settings.sibling_discount_from then
      return round(settings.monthly_cents * (100 - settings.sibling_discount_pct) / 100);
    end if;
  end if;
  return settings.monthly_cents;
end;
$$;
revoke all on function public.fee_month_cents(uuid, integer) from public;
grant execute on function public.fee_month_cents(uuid, integer) to authenticated;

-- A dívida do mês "Não pago" passa a usar o valor com o desconto de irmãos.
do $$
declare def text;
begin
  select pg_get_functiondef('public.set_fee_record(uuid, integer, integer, public.fee_status, text, uuid[])'::regprocedure) into def;
  if position('coalesce(
        (select monthly_cents from public.fee_associate_prices where associate_id = p_associate_id and year = p_year),
        (select monthly_cents from public.fee_year_settings where group_id = associate_group and year = p_year)) into month_cents' in def) = 0 then
    raise exception 'set_fee_record: trecho do valor do mês não encontrado';
  end if;
  execute replace(def, 'coalesce(
        (select monthly_cents from public.fee_associate_prices where associate_id = p_associate_id and year = p_year),
        (select monthly_cents from public.fee_year_settings where group_id = associate_group and year = p_year)) into month_cents',
    'public.fee_month_cents(p_associate_id, p_year) into month_cents');
end;
$$;

-- Adulto que paga mensalidade no ano (o padrão do adulto é isento).
create table public.fee_adult_payers (
  group_id uuid not null references public.groups(id) on delete cascade,
  associate_id uuid not null references public.associates(id) on delete cascade,
  year integer not null constraint fee_adult_payers_year_check check (year between 2000 and 2100),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (associate_id, year)
);
create index fee_adult_payers_group_idx on public.fee_adult_payers(group_id, year);
alter table public.fee_adult_payers enable row level security;
create policy "finance readers read adult payers" on public.fee_adult_payers for select using (public.can_read_finance(group_id));

create function public.set_fee_adult_pays(p_associate_id uuid, p_year integer, p_pays boolean) returns void
  language plpgsql security definer set search_path to '' as $$
declare a public.associates;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.can_edit_group(a.group_id) then raise exception 'Associado não encontrado ou sem permissão'; end if;
  if a.branch <> 'adulto' then raise exception 'Só adultos são isentos por padrão'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if p_pays then
    insert into public.fee_adult_payers(group_id, associate_id, year, updated_by) values (a.group_id, a.id, p_year, auth.uid())
    on conflict (associate_id, year) do nothing;
  else
    delete from public.fee_adult_payers where associate_id = a.id and year = p_year;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'fee.adult_pays_set', 'associate', a.id::text, jsonb_build_object('year', p_year, 'pays', p_pays));
end;
$$;
revoke all on function public.set_fee_adult_pays(uuid, integer, boolean) from public;
grant execute on function public.set_fee_adult_pays(uuid, integer, boolean) to authenticated;
