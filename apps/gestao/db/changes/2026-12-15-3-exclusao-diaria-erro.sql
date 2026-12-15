-- Exclusão diária (pg_cron): qualquer erro sai com a chave `exclusao_diaria_falhou`, que o alerta
-- exclusao-diaria-falhou procura no log do Postgres (o erro de dentro da função não cita o nome dela e o log do
-- Azure não traz a linha STATEMENT). Idempotente (create or replace), para bancos já inicializados; o schema.sql já
-- traz o mesmo. Aplicar como dono: local `psql -f`, Azure `node scripts/maintenance.mjs apply <arquivo>`.
begin;

CREATE OR REPLACE FUNCTION public.associates_purge_due() RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; relative_ids uuid[]; purged int := 0;
begin
  for a in select * from public.associates where deletion_due_on <= current_date order by deletion_due_on for update skip locked loop
    if exists (select 1 from public.entry_splits where associate_id = a.id) or exists (select 1 from public.debts where associate_id = a.id)
      or exists (select 1 from public.memberships where associate_id = a.id) then
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (a.group_id, null, 'associate.purge_skipped', 'associate', a.id::text,
        jsonb_build_object('name', a.name, 'why', 'lançamento, dívida ou acesso ligado'));
      continue;
    end if;
    relative_ids := array(select relative_id from public.relative_links where associate_id = a.id);
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (a.group_id, null, 'associate.deleted', 'associate', a.id::text,
      public.associate_snapshot(a.id) || jsonb_build_object('reason', a.deletion_reason, 'requested_at', a.deletion_requested_at,
        'requested_by', a.deletion_requested_by));
    delete from public.associates where id = a.id;
    delete from public.relatives r where r.id = any(relative_ids)
      and not exists (select 1 from public.relative_links l where l.relative_id = r.id);
    purged := purged + 1;
  end loop;
  return purged;
-- roda sem ninguém olhando (pg_cron): qualquer erro sai com a chave, que o alerta procura no log do Postgres
exception when others then
  raise exception '%', public.err('exclusao_diaria_falhou', jsonb_build_array(sqlerrm));
end;
$$;

commit;
