create table public.registration_settings (
  group_id uuid primary key references public.groups(id) on delete cascade,
  amount_cents integer check (amount_cents > 0),
  expense_category_id uuid references public.categories(id) on delete set null,
  income_category_id uuid references public.categories(id) on delete set null
);

alter table public.registration_settings enable row level security;
create policy "finance readers read registration settings" on public.registration_settings
  for select using (public.can_read_finance(group_id));
grant select on public.registration_settings to authenticated;

create function public.set_registration_settings(
  p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid
) returns void language plpgsql security definer set search_path to '' as $$
declare before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then
    raise exception 'Sem permissão para alterar as configurações de registro';
  end if;
  if p_expense_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_expense_category_id and group_id = p_group_id and active and kind = 'despesa' and parent_id is not null
  ) then raise exception 'Escolha uma rubrica de despesa ativa'; end if;
  if p_income_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_income_category_id and group_id = p_group_id and active and kind = 'receita' and parent_id is not null
  ) then raise exception 'Escolha uma rubrica de receita ativa'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select to_jsonb(s) - 'group_id' into before_state from public.registration_settings s where s.group_id = p_group_id;
  insert into public.registration_settings(group_id, amount_cents, expense_category_id, income_category_id)
  values (p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id)
  on conflict (group_id) do update set amount_cents = excluded.amount_cents,
    expense_category_id = excluded.expense_category_id, income_category_id = excluded.income_category_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'registration.settings_updated', 'group', p_group_id::text,
    jsonb_build_object('before', before_state, 'after', jsonb_build_object(
      'amount_cents', p_amount_cents, 'expense_category_id', p_expense_category_id,
      'income_category_id', p_income_category_id)));
end;
$$;
revoke all on function public.set_registration_settings(uuid, integer, uuid, uuid) from public;
grant execute on function public.set_registration_settings(uuid, integer, uuid, uuid) to authenticated;
