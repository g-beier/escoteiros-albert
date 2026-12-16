-- Prazo do registro provisório (2026-12-16): deixa de ser calculado da criação da linha (`created_at`, que muda numa
-- reimportação) e passa a ficar em "Validade do registro" com a nota "provisório", editável no Controle de dados.
-- A entrada de alguém provisório grava entrada + 30 dias; virar definitivo tira esse prazo; a renovação de um
-- provisório conta 12 meses do pagamento e limpa a nota. Os provisórios ativos ganham o prazo pela última entrada.
-- Idempotente; o schema.sql já traz o mesmo. Aplicar como dono: local `psql -f`, Azure
-- `node scripts/maintenance.mjs apply <arquivo>`.
begin;

CREATE OR REPLACE FUNCTION public.registration_provisional_controls() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Prazo do registro provisório (30 dias da entrada) guardado em "Validade do registro" com a nota "provisório",
-- editável no Controle de dados. Entrada de alguém provisório grava o prazo (sem passar por cima de uma validade
-- de verdade); ao virar definitivo, o prazo provisório sai.
declare person public.associates;
begin
  if tg_table_name = 'associate_movements' then
    if new.kind <> 'entrada' then return null; end if;
    select * into person from public.associates where id = new.associate_id;
    if person.registration <> 'provisorio' then return null; end if;
    insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, note, updated_by)
    select person.group_id, person.id, i.id, 'ok', new.movement_date, new.movement_date + 30, 'provisório', auth.uid()
    from public.control_items i
    where i.group_id = person.group_id and i.active and i.value_kind = 'data'
      and lower(trim(i.name)) = 'validade do registro'
      and public.control_item_applies(i.id, public.associate_audience_of(person.id))
    on conflict (associate_id, item_id) do update set status = excluded.status, status_date = excluded.status_date,
      valid_until = excluded.valid_until, note = excluded.note, updated_by = excluded.updated_by, updated_at = now()
    where control_statuses.valid_until is null or control_statuses.note = 'provisório';
  elsif old.registration = 'provisorio' and new.registration = 'definitivo' then
    delete from public.control_statuses s using public.control_items i
    where s.associate_id = new.id and i.id = s.item_id and i.value_kind = 'data'
      and lower(trim(i.name)) = 'validade do registro' and s.note = 'provisório';
  end if;
  return null;
end;
$$;

REVOKE ALL ON FUNCTION public.registration_provisional_controls() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.associate_provisional_due_on(p_associate_id uuid) RETURNS date
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  -- Prazo do registro provisório: "Validade do registro" (gravada na entrada com a nota "provisório", editável no
  -- Controle de dados); sem ela, a última entrada + 30 dias; sem entrada, a criação + 30. Com o RLS de quem lê.
  select coalesce(
    (select max(s.valid_until) from public.control_statuses s join public.control_items i on i.id = s.item_id
      where s.associate_id = p_associate_id and i.active and i.value_kind = 'data'
        and lower(trim(i.name)) = 'validade do registro'),
    (select max(m.movement_date) from public.associate_movements m
      where m.associate_id = p_associate_id and m.kind = 'entrada') + 30,
    (select (a.created_at at time zone 'America/Sao_Paulo')::date + 30 from public.associates a where a.id = p_associate_id));
$$;

REVOKE ALL ON FUNCTION public.associate_provisional_due_on(p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associate_provisional_due_on(p_associate_id uuid) TO authenticated;

DROP TRIGGER IF EXISTS associate_movements_registration ON public.associate_movements;
CREATE TRIGGER associate_movements_registration AFTER INSERT ON public.associate_movements FOR EACH ROW EXECUTE FUNCTION public.registration_provisional_controls();
DROP TRIGGER IF EXISTS associates_registration ON public.associates;
CREATE TRIGGER associates_registration AFTER UPDATE OF registration ON public.associates FOR EACH ROW EXECUTE FUNCTION public.registration_provisional_controls();

CREATE OR REPLACE FUNCTION public.registration_renew(p_request_id uuid, p_group_id uuid, p_associate_id uuid, p_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  person public.associates;
  validity_id uuid;
  validity_directorate public.directorate;
  year_id uuid;
  old_validity jsonb;
  old_year jsonb;
  new_date date;
  new_year integer := extract(year from now() at time zone 'America/Sao_Paulo');
  new_entry uuid;
  previous_request public.registration_renewal_reviews;
begin
  if not public.can_write_finance(p_group_id) then raise exception 'sem_permissao_para_registrar_a_renovacao'; end if;
  select * into person from public.associates where id = p_associate_id and group_id = p_group_id and active for update;
  if not found then raise exception 'associado_ativo_nao_encontrado'; end if;
  select * into previous_request from public.registration_renewal_reviews where id = p_request_id;
  if found then
    if previous_request.associate_id <> person.id or previous_request.created_by is distinct from auth.uid()
      or previous_request.entry_id is null then raise exception 'esta_renovacao_ja_foi_registrada'; end if;
    return previous_request.entry_id;
  end if;
  if exists (select 1 from public.registration_renewal_reviews where associate_id = person.id and decision is null) then
    raise exception 'ja_existe_uma_renovacao_para_revisar_na_ficha_do_associado';
  end if;
  if p_total_cents >= 0 or not exists (
    select 1 from jsonb_array_elements(p_splits) s
    join public.categories c on c.id = (s->>'category_id')::uuid
    where c.group_id = p_group_id and c.kind = 'despesa'
      and not exists (
        select 1 from public.registration_settings r where r.group_id = p_group_id
          and r.expense_category_id is not null and r.expense_category_id <> c.id
      )
      and (s->>'associate_id')::uuid = person.id and (s->>'amount_cents')::bigint < 0
  ) then raise exception 'vincule_ao_associado_um_rateio_de_despesa_da_renovacao'; end if;

  select i.id, i.directorate into validity_id, validity_directorate
  from public.control_items i
  left join public.control_statuses s on s.item_id = i.id and s.associate_id = person.id
  where i.group_id = p_group_id and i.active and i.value_kind = 'data'
    and lower(trim(i.name)) = 'validade do registro'
    and public.control_item_applies(i.id, public.associate_audience_of(person.id))
  order by s.valid_until desc nulls last, i.position, i.id
  limit 1;
  select id into year_id from public.control_items
  where group_id = p_group_id and active and value_kind = 'ano' and lower(trim(name)) = 'ano-base do registro'
    and public.control_item_applies(id, public.associate_audience_of(person.id))
  order by (directorate = validity_directorate) desc, position, id
  limit 1;
  if validity_id is null or year_id is null
  then raise exception 'configure_a_validade_e_o_ano_base_do_registro_no_controle_de'; end if;

  perform 1 from public.control_statuses where associate_id = person.id and item_id in (validity_id, year_id)
    order by item_id for update;
  old_validity := public.control_status_snapshot(person.id, validity_id);
  old_year := public.control_status_snapshot(person.id, year_id);
  -- Provisório: a validade gravada é a do prazo de 30 dias (nota "provisório"); o ano conta do pagamento.
  new_date := ((case when person.registration = 'provisorio'
      and (old_validity->>'valid_until' is null or old_validity->>'note' = 'provisório') then p_date
    else (old_validity->>'valid_until')::date end) + interval '12 months')::date;
  if new_date is null then raise exception 'informe_a_validade_anterior_no_controle_de_dados_antes_de'; end if;

  new_entry := public.create_ledger_entry(p_group_id, p_date, p_name, p_payment_method_id, p_document,
    p_document_filed, p_total_cents, p_splits, p_account_id, p_notes);

  insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, value_year, updated_by)
  values (p_group_id, person.id, validity_id, 'ok', p_date, new_date, null, auth.uid()),
    (p_group_id, person.id, year_id, 'ok', p_date, null, new_year, auth.uid())
  on conflict (associate_id, item_id) do update set status = excluded.status, status_date = excluded.status_date,
    valid_until = excluded.valid_until, value_year = excluded.value_year,
    note = case when control_statuses.note = 'provisório' then null else control_statuses.note end,
    updated_by = excluded.updated_by, updated_at = now();

  insert into public.registration_renewal_reviews(id, group_id, associate_id, entry_id, validity_item_id, year_item_id,
    previous_validity, previous_year, next_validity, next_year)
  values (p_request_id, p_group_id, person.id, new_entry, validity_id, year_id, old_validity, old_year,
    public.control_status_snapshot(person.id, validity_id), public.control_status_snapshot(person.id, year_id));

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associate.registration_renewed', 'associate', person.id::text,
    jsonb_build_object('entry_id', new_entry, 'valid_until', new_date, 'value_year', new_year, 'review_id', p_request_id));
  return new_entry;
end;
$$;

-- Provisórios ativos sem validade gravada: prazo = última entrada (ou criação) + 30 dias.
insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, note)
select a.group_id, a.id, i.id, 'ok', d.entry_on, d.entry_on + 30, 'provisório'
from public.associates a
cross join lateral (
  select coalesce(
    (select max(m.movement_date) from public.associate_movements m where m.associate_id = a.id and m.kind = 'entrada'),
    (a.created_at at time zone 'America/Sao_Paulo')::date) as entry_on
) d
join public.control_items i on i.group_id = a.group_id and i.active and i.value_kind = 'data'
  and lower(trim(i.name)) = 'validade do registro'
  and public.control_item_applies(i.id, public.associate_audience_of(a.id))
where a.active and a.registration = 'provisorio'
on conflict (associate_id, item_id) do update set status = excluded.status, status_date = excluded.status_date,
  valid_until = excluded.valid_until, note = excluded.note, updated_at = now()
where control_statuses.valid_until is null;

commit;
