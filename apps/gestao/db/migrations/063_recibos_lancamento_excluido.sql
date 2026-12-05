-- 063 — Recibos apontam para o lançamento mesmo depois de excluído.
--
-- O QR code do recibo leva a /financeiro/lancamentos/<id>. Um lançamento só é excluído (ou agrupado em outro) depois
-- de cancelados os recibos válidos dele, mas o recibo cancelado continua existindo e o papel pode reaparecer: o id
-- precisa continuar valendo. Até aqui `entry_id` virava nulo na exclusão (on delete set null); agora fica o id, sem
-- chave estrangeira, e a página do lançamento mostra "Lançamento excluído" com o que a auditoria guardou (o snapshot de
-- `ledger_entry.deleted` ou de `ledger_entry.merged`).
--
-- `ledger_entry_history` passa a responder também por um lançamento que não existe mais: o grupo vem do evento de
-- exclusão/agrupamento, e só quem lê o Financeiro do grupo vê.

alter table public.donation_receipts drop constraint donation_receipts_entry_id_fkey;
comment on column public.donation_receipts.entry_id is
  'Lançamento de origem; continua com o id depois de o lançamento ser excluído ou agrupado (sem chave estrangeira).';

create or replace function public.ledger_entry_history(p_entry_id uuid)
  returns table(id bigint, created_at timestamptz, action text, actor_email text, details jsonb)
  language plpgsql stable security definer set search_path to '' as $$
declare entry_group uuid;
begin
  select e.group_id into entry_group from public.ledger_entries e where e.id = p_entry_id;
  if entry_group is null then
    -- excluído ou agrupado: o grupo vem do próprio evento, e só para quem lê o Financeiro dele
    select ev.group_id into entry_group from public.audit_events ev
    where ev.entity_type = 'ledger_entry' and ev.entity_id = p_entry_id::text
      and ev.action in ('ledger_entry.deleted', 'ledger_entry.merged')
      and public.can_read_finance(ev.group_id)
    order by ev.created_at desc limit 1;
    if entry_group is null then return; end if;
  elsif not public.can_read_finance(entry_group) then
    return;
  end if;
  return query
  select ev.id, ev.created_at, ev.action, u.email::text, ev.details
  from public.audit_events ev
  left join auth.users u on u.id = ev.actor_id
  where ev.group_id = entry_group
    and (
      (ev.entity_type = 'ledger_entry' and ev.entity_id = p_entry_id::text)
      or (ev.entity_type = 'reconciliation' and ev.details->'ledger_entry_ids' ? p_entry_id::text)
      or (ev.action = 'reconciliation.suggestion_rejected' and ev.details->>'ledger_entry_id' = p_entry_id::text)
    )
  order by ev.created_at desc, ev.id desc
  limit 500;
end;
$$;
