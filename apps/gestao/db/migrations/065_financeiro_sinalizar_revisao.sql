-- 065 — Sinalizar um lançamento para revisar. Até aqui só ficava "para revisar" o que vinha do registro rápido ou de
-- um Colaborador; agora quem lança (Colaborador ou mais) pode devolver um lançamento à revisão com um motivo
-- (ex.: "valor não bate com a nota"). O motivo fica em `ledger_entries.review_note`, aparece no aviso do lançamento e
-- no histórico (`ledger_entry.flagged`), e sai quando o Editor marca revisado. Um lançamento por vez no próprio
-- lançamento; vários de uma vez só o Administrador do Financeiro (como as outras ações em lote).
--
-- O Colaborador só apagava o que estava para revisar; como agora ele pode devolver um lançamento revisado à revisão,
-- a trava passa a olhar também o histórico: o que já foi revisado ou sinalizado alguma vez fica para o Editor.

alter table public.ledger_entries add column review_note text
  constraint ledger_entries_review_note_check check (review_note is null or char_length(review_note) between 1 and 500);

/** Devolve lançamentos à revisão com o motivo; os que já estavam para revisar ganham o motivo novo. */
create function public.flag_ledger_entries_for_review(p_group_id uuid, p_entry_ids uuid[], p_reason text)
  returns integer
  language plpgsql security definer set search_path to '' as $$
declare
  reason text := nullif(trim(p_reason), '');
  flagged record;
  total integer := 0;
begin
  if not public.can_write_finance(p_group_id) then
    raise exception 'Sem permissão para sinalizar lançamentos neste grupo';
  end if;
  if (select count(distinct x) from unnest(p_entry_ids) x) > 1 and not public.can_admin_finance(p_group_id) then
    raise exception 'Sinalizar em lote é do administrador do Financeiro: sinalize cada lançamento no próprio lançamento';
  end if;
  if reason is null then raise exception 'Escreva o motivo: o que precisa ser conferido'; end if;
  if char_length(reason) > 500 then raise exception 'Motivo longo demais (até 500 caracteres)'; end if;
  if exists (select 1 from unnest(p_entry_ids) x
             where not exists (select 1 from public.ledger_entries e where e.id = x and e.group_id = p_group_id)) then
    raise exception 'Lançamento não encontrado neste grupo';
  end if;

  for flagged in
    with before as (
      select id, review_status, review_note from public.ledger_entries
      where group_id = p_group_id and id = any(p_entry_ids)
      for update
    )
    update public.ledger_entries e set review_status = 'para_revisar', review_note = reason
    from before b
    where e.id = b.id and (b.review_status <> 'para_revisar' or b.review_note is distinct from reason)
    returning e.id, b.review_status as previous_status, b.review_note as previous_note
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.flagged', 'ledger_entry', flagged.id::text,
      jsonb_strip_nulls(jsonb_build_object(
        'reason', reason,
        'previous_note', flagged.previous_note,
        'was_reviewed', flagged.previous_status = 'revisado',
        'bulk', case when cardinality(p_entry_ids) > 1 then true end)));
    total := total + 1;
  end loop;
  return total;
end;
$$;

revoke all on function public.flag_ledger_entries_for_review(uuid, uuid[], text) from public;
grant execute on function public.flag_ledger_entries_for_review(uuid, uuid[], text) to authenticated;

/** Marca como revisados (015) e apaga o motivo da sinalização, que fica no histórico. */
create or replace function public.review_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) returns integer
  language plpgsql security definer set search_path to '' as $$
declare done record; total integer := 0;
begin
  if not public.can_edit_group(p_group_id) then raise exception 'Sem permissão para revisar lançamentos neste grupo'; end if;
  if (select count(distinct x) from unnest(p_entry_ids) x) > 1 and not public.can_admin_finance(p_group_id) then
    raise exception 'Revisar em lote é do administrador do Financeiro: marque cada lançamento no próprio lançamento';
  end if;
  for done in
    with before as (
      select id, review_note from public.ledger_entries
      where group_id = p_group_id and id = any(p_entry_ids) and review_status = 'para_revisar'
      for update
    )
    update public.ledger_entries e
    set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now(), review_note = null
    from before b where e.id = b.id
    returning e.id, b.review_note
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.reviewed', 'ledger_entry', done.id::text,
      jsonb_strip_nulls(jsonb_build_object('note', done.review_note)));
    total := total + 1;
  end loop;
  return total;
end;
$$;

/** Colaborador (003): o que grava fica para revisar; só apaga o que nunca foi revisado nem sinalizado. */
create or replace function public.ledger_entries_contributor_review() returns trigger
  language plpgsql security definer set search_path to '' as $$
begin
  if public.finance_role_of(coalesce(new.group_id, old.group_id)) <> 'contributor' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.review_status = 'revisado' or exists (
      select 1 from public.audit_events a
      where a.entity_type = 'ledger_entry' and a.entity_id = old.id::text and a.action in ('ledger_entry.reviewed', 'ledger_entry.flagged')
    ) then
      raise exception 'Lançamento já revisado: peça a um editor do Financeiro para apagar';
    end if;
    return old;
  end if;
  new.review_status := 'para_revisar';
  new.reviewed_by := null;
  new.reviewed_at := null;
  return new;
end;
$$;
