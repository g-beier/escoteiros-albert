-- Mensalidades sem `dividas:ver-nomes` (docs/permissoes.md): a grade mostra "Associado 3" no lugar do nome, e as tabelas de
-- mensalidade, que dizem de quem é cada mês, só abrem para quem vê os nomes. Vem depois de 2026-12-28-5.
begin;
set local check_function_bodies = false;

create or replace function public.fee_year_data(p_group_id uuid, p_year integer) returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare
  grid boolean := public.has_permission(p_group_id, 'mensalidades:ver');
  full_ boolean := grid and public.has_permission(p_group_id, 'dividas:ver-nomes');
  reads_relatives boolean := public.can_read_associates(p_group_id);
  reads_entries boolean := public.can_read_finance(p_group_id);
  salt text := gen_random_uuid()::text;
begin
  if not grid and not public.has_permission(p_group_id, 'financeiro:ver-resumo') then
    return null;
  end if;
  return (
    with people as materialized (
      select a.*, s.name as section, p.name as patrol,
        case when full_ then a.id else md5(salt || a.id)::uuid end as key,
        -- número fixo pela ordem de cadastro, que não diz quem é
        row_number() over (order by a.created_at, a.id) as number,
        row_number() over (order by a.birth_date nulls last, a.name, a.id)::int as age_rank
      from public.associates a left join public.sections s on s.id = a.section_id left join public.patrols p on p.id = a.patrol_id
      where a.group_id = p_group_id and a.deletion_due_on is null
    ), fee_categories as materialized (select public.fee_category_ids(p_group_id) as ids)
    select jsonb_build_object(
      'associates', coalesce((select jsonb_agg(jsonb_build_object('id', key, 'name', case when full_ then name when grid then 'Associado ' || number else '' end, 'branch', branch,
          'section', section, 'patrol', case when full_ then patrol end, 'active', active, 'registration', registration, 'definitiveOn', definitive_on,
          'birth_date', case when full_ then birth_date when birth_date is not null then date '1900-01-01' + age_rank end) order by case when full_ then name end, key) from people), '[]'),
      'individual', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'monthly_cents', f.monthly_cents,
          'reason', case when full_ then f.reason else '' end) order by x.key)
        from public.fee_associate_prices f join people x on x.id = f.associate_id where f.year = p_year), '[]'),
      'movements', coalesce((select jsonb_agg(jsonb_build_object('id', case when full_ then m.id else md5(salt || m.id)::uuid end, 'associate_id', x.key, 'movement_date', m.movement_date, 'kind', m.kind,
          'reason', case when full_ then m.reason end) order by m.movement_date, case when full_ then m.id end)
        from public.associate_movements m join people x on x.id = m.associate_id), '[]'),
      'records', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'month', r.month, 'status', r.status,
          'note', case when full_ then r.note end, 'split_ids', coalesce((select jsonb_agg(case when full_ then rs.split_id else md5(salt || rs.split_id)::uuid end)
            from public.fee_record_splits rs where rs.fee_record_id = r.id), '[]')) order by x.key, r.month)
        from public.fee_records r join people x on x.id = r.associate_id where r.year = p_year), '[]'),
      'exemptions', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'reason', case when full_ then f.reason else '' end) order by x.key)
        from public.fee_exemptions f join people x on x.id = f.associate_id where f.year = p_year), '[]'),
      'adult_payers', coalesce((select jsonb_agg(x.key) from public.fee_adult_payers f join people x on x.id = f.associate_id where f.year = p_year), '[]'),
      'splits', coalesce((select jsonb_agg(jsonb_build_object('split_id', case when full_ then s.id else md5(salt || s.id)::uuid end, 'associate_id', x.key,
          'entry_id', case when full_ and reads_entries then e.id end, 'entry_date', e.entry_date, 'amount_cents', s.amount_cents,
          'description', case when full_ then s.description else '' end,
          'linked_periods', coalesce((select jsonb_agg(r.year * 100 + r.month order by r.year, r.month)
            from public.fee_record_splits rs join public.fee_records r on r.id = rs.fee_record_id where rs.split_id = s.id), '[]')) order by e.entry_date, case when full_ then s.id end)
        from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id join people x on x.id = s.associate_id cross join fee_categories c
        where e.group_id = p_group_id and s.category_id = any (c.ids)
          and e.entry_date between make_date(p_year - 1, 1, 1) and make_date(p_year + 1, 12, 31)), '[]'),
      -- quem paga: agrupa irmãos para o desconto; o nome do familiar é da ficha, só para quem a lê
      'payers', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'relative_id', md5(salt || r.id)::uuid,
          'relative_name', case when full_ and reads_relatives then r.name end, 'relative_associate_id', y.key) order by case when full_ then r.name end, x.key)
        from public.relative_links l join people x on x.id = l.associate_id join public.relatives r on r.id = l.relative_id
          left join people y on y.id = r.associate_id where l.financial), '[]')
    ));
end;
$$;

create or replace function public.my_group_ids(p_check text) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(m.group_id), '{}'::uuid[])
  from public.memberships m
  where m.user_id = auth.uid() and case p_check
    when 'read_finance' then public.can_read_finance(m.group_id)
    when 'read_tasks' then public.can_read_tasks(m.group_id)
    when 'read_spaces' then public.can_read_tasks(m.group_id) or public.has_permission(m.group_id, 'espacos:configurar')
      or public.has_permission(m.group_id, 'espacos:confirmar-reservas') or public.has_permission(m.group_id, 'espacos:reservar-para-todos')
    when 'read_associates' then public.can_read_associates(m.group_id)
    when 'list_associates' then public.has_permission(m.group_id, 'associados:ver-lista')
    when 'read_functions' then public.has_permission(m.group_id, 'associados:ver-lista') or public.has_permission(m.group_id, 'formacao:ver')
    when 'read_people_dates' then public.can_read_associates(m.group_id) or public.has_permission(m.group_id, 'frequencia:ver')
    when 'read_relatives' then public.can_read_associates(m.group_id) or public.has_permission(m.group_id, 'controle:ver')
    when 'read_controls' then public.has_permission(m.group_id, 'controle:ver')
    when 'read_attendance' then public.has_permission(m.group_id, 'frequencia:ver')
    when 'read_training' then public.has_permission(m.group_id, 'formacao:ver')
    when 'read_inventory' then public.can_read_inventory(m.group_id)
    when 'open_finance' then public.can_open_finance(m.group_id)
    when 'finance_summary' then public.has_permission(m.group_id, 'financeiro:ver-resumo')
    when 'finance_people' then public.can_read_finance(m.group_id) or public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'reconcile' then public.has_permission(m.group_id, 'extrato:conciliar')
    when 'read_receipts' then public.has_permission(m.group_id, 'recibos:ver')
    -- as tabelas dizem de quem é; sem os nomes, a grade vem de `fee_year_data`
    when 'read_fees' then public.has_permission(m.group_id, 'mensalidades:ver') and public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'read_debtors' then public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'publish_finance' then public.has_permission(m.group_id, 'site:publicar-contas')
    when 'member' then true
  end;
$$;

create or replace function public.fee_month_cents(p_associate_id uuid, p_year integer) RETURNS bigint
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  individual bigint;
  settings public.fee_year_settings;
  rank integer;
begin
  select monthly_cents into individual from public.fee_associate_prices p
  where p.associate_id = p_associate_id and p.year = p_year and public.has_permission(p.group_id, 'mensalidades:ver')
    and public.has_permission(p.group_id, 'dividas:ver-nomes');
  if individual is not null then return individual; end if;
  select s.* into settings from public.fee_year_settings s join public.associates a on a.group_id = s.group_id
  where a.id = p_associate_id and s.year = p_year;
  if settings.group_id is null or not public.has_permission(settings.group_id, 'mensalidades:ver')
    or not public.has_permission(settings.group_id, 'dividas:ver-nomes') then return null; end if;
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

update public.permissions set requires = '{mensalidades:ver,dividas:ver-nomes}' where code = 'mensalidades:editar';

commit;
