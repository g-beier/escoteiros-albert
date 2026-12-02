-- Uma transação para seção/equipe ou desligamento. As funções individuais preservam o histórico e a auditoria.
create function public.associates_bulk_edit(
  p_group_id uuid, p_ids uuid[], p_operation text, p_section_id uuid default null,
  p_patrol_id uuid default null, p_date date default null, p_reason text default null
) returns integer
  language plpgsql security definer set search_path to '' as $$
declare
  a public.associates%rowtype;
  selected_count integer := 0;
  changed_count integer := 0;
  selected_branch public.scout_branch;
begin
  if not public.can_manage_associates(p_group_id) then
    raise exception 'Só editores podem editar associados em lote';
  end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'Selecione pelo menos um associado'; end if;
  if p_operation is null or p_operation not in ('placement', 'leave') then raise exception 'Ação em lote inválida'; end if;
  if p_operation = 'placement' then
    if p_section_id is not null then
      perform 1 from public.sections where id = p_section_id and group_id = p_group_id and active for share;
      if not found then raise exception 'Escolha uma seção ativa deste grupo'; end if;
    end if;
    if p_patrol_id is not null then
      perform 1 from public.patrols where id = p_patrol_id and section_id = p_section_id and active for share;
      if not found then raise exception 'Escolha uma equipe ativa da seção'; end if;
    end if;
  end if;

  for a in
    select * from public.associates
    where group_id = p_group_id and id = any(p_ids) and deletion_due_on is null
    order by id for update
  loop
    selected_count := selected_count + 1;
    if not a.active then raise exception '% já está desligado. Revise a seleção.', a.name; end if;
    if p_operation = 'leave' then
      perform public.associates_leave(a.id, p_date, p_reason);
    else
      selected_branch := coalesce(selected_branch, a.branch);
      if a.branch = 'adulto' or a.branch <> selected_branch then
        raise exception 'Para alterar seção ou equipe, selecione jovens do mesmo ramo';
      end if;
      if a.section_id is not distinct from p_section_id and a.patrol_id is not distinct from p_patrol_id then
        continue;
      end if;
      perform public.associates_update(a.id, a.name, a.birth_date, a.promise_date, a.joined_on,
        a.notes, a.registration, a.nickname, a.branch, p_section_id, p_patrol_id);
    end if;
    changed_count := changed_count + 1;
  end loop;
  if selected_count <> cardinality(p_ids) then
    raise exception 'A seleção mudou. Atualize a página e selecione os associados novamente.';
  end if;
  return changed_count;
end;
$$;

revoke all on function public.associates_bulk_edit(uuid, uuid[], text, uuid, uuid, date, text) from public, anon;
grant execute on function public.associates_bulk_edit(uuid, uuid[], text, uuid, uuid, date, text) to authenticated;
