-- Valor opcional do registro provisório, independente do valor anual já configurado.
begin;

alter table public.registration_settings
  add column if not exists provisional_amount_cents integer
    constraint registration_settings_provisional_amount_cents_check check (provisional_amount_cents > 0);

CREATE OR REPLACE FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid, p_provisional_amount_cents integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.can_edit_group(p_group_id) then
    raise exception 'sem_permissao_para_alterar_as_configuracoes_de_registro';
  end if;
  if p_expense_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_expense_category_id and group_id = p_group_id and active and kind = 'despesa' and parent_id is not null
  ) then raise exception 'escolha_uma_rubrica_de_despesa_ativa'; end if;
  if p_income_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_income_category_id and group_id = p_group_id and active and kind = 'receita' and parent_id is not null
  ) then raise exception 'escolha_uma_rubrica_de_receita_ativa'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select to_jsonb(s) - 'group_id' into before_state from public.registration_settings s where s.group_id = p_group_id;
  insert into public.registration_settings(group_id, amount_cents, expense_category_id, income_category_id, provisional_amount_cents)
  values (p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id, p_provisional_amount_cents)
  on conflict (group_id) do update set amount_cents = excluded.amount_cents,
    expense_category_id = excluded.expense_category_id, income_category_id = excluded.income_category_id,
    provisional_amount_cents = excluded.provisional_amount_cents;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'registration.settings_updated', 'group', p_group_id::text,
    jsonb_build_object('before', before_state, 'after', jsonb_build_object(
      'amount_cents', p_amount_cents, 'expense_category_id', p_expense_category_id,
      'income_category_id', p_income_category_id, 'provisional_amount_cents', p_provisional_amount_cents)));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare provisional_amount integer;
begin
  if not public.can_edit_group(p_group_id) then
    raise exception 'sem_permissao_para_alterar_as_configuracoes_de_registro';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select provisional_amount_cents into provisional_amount
    from public.registration_settings where group_id = p_group_id;
  perform public.set_registration_settings(
    p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id, provisional_amount);
end;
$$;

REVOKE ALL ON FUNCTION public.set_registration_settings(uuid, integer, uuid, uuid, integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_registration_settings(uuid, integer, uuid, uuid, integer) TO authenticated;

commit;
