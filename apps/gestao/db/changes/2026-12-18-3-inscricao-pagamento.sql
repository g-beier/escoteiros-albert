-- Pagamento do registro anotado no assistente do POP 01 (passo Pagamento): lança a receita e a dívida para revisar,
-- sem sair da inscrição. Idempotente.
begin;

create or replace function public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Pagamento do registro anotado no assistente do POP 01: recebido vira lançamento de receita na rubrica do registro
-- (Configurações › Mensalidades), o que falta vira linha de dívida do associado; o lançamento fica para revisar.
-- Devolve o lançamento (nulo quando só há dívida).
declare
  e public.associate_enrollments%rowtype;
  person public.associates%rowtype;
  income uuid;
  entry_name text;
  new_entry uuid;
  owed jsonb := '[]'::jsonb;
begin
  select * into e from public.associate_enrollments where id = p_id;
  if e.id is null or not public.can_write_associates(e.group_id) then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if not public.can_write_finance(e.group_id) then raise exception 'sem_permissao_para_lancar_no_financeiro'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  if p_entry_date is null then raise exception 'informe_a_data'; end if;
  if coalesce(p_paid_cents, 0) < 0 or coalesce(p_owed_cents, 0) < 0 then raise exception 'valores_do_registro_nao_podem_ser_negativos'; end if;
  if coalesce(p_paid_cents, 0) = 0 and coalesce(p_owed_cents, 0) = 0 then raise exception 'informe_o_valor_pago_ou_a_divida_do_registro'; end if;
  select * into person from public.associates where id = e.associate_id;
  select s.income_category_id into income from public.registration_settings s
    join public.categories c on c.id = s.income_category_id and c.active and c.kind = 'receita'
    where s.group_id = e.group_id;
  if income is null then raise exception 'configure_a_rubrica_de_receita_do_registro'; end if;
  entry_name := left('Registro escoteiro — ' || upper(person.name), 200);
  if coalesce(p_owed_cents, 0) > 0 then
    owed := jsonb_build_array(jsonb_build_object('kind', 'divida', 'category_id', income, 'associate_id', person.id,
      'description', 'Registro escoteiro', 'amount_cents', p_owed_cents));
  end if;
  if coalesce(p_paid_cents, 0) > 0 then
    if p_payment_method_id is null then raise exception 'escolha_a_forma_de_pagamento'; end if;
    new_entry := public.create_ledger_entry(e.group_id, p_entry_date, entry_name, p_payment_method_id, null, false,
      p_paid_cents, jsonb_build_array(jsonb_build_object('category_id', income, 'associate_id', person.id,
        'description', 'Registro escoteiro', 'amount_cents', p_paid_cents)) || owed,
      null, 'Anotado na inscrição (POP 01).');
    update public.ledger_entries set review_status = 'para_revisar' where id = new_entry;
  else
    perform public.create_debt_lines(e.group_id, p_entry_date, owed);
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.payment', 'associate', person.id::text,
    jsonb_strip_nulls(jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'entry_id', new_entry,
      'paid_cents', nullif(p_paid_cents, 0), 'owed_cents', nullif(p_owed_cents, 0))));
  return new_entry;
end;
$$;


revoke all on function public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) from public;
grant all on function public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) to authenticated;

commit;
