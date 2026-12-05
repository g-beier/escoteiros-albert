-- Corrige a entrada inicial exibida na Vida Escoteira e a data do cadastro na mesma transação.
create function public.associates_correct_entry(p_associate_id uuid, p_date date) returns void
language plpgsql security definer set search_path to '' as $$
declare
  a public.associates%rowtype;
  entry public.associate_movements%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_manage_associates(a.group_id) then
    raise exception 'Associado não encontrado ou sem permissão';
  end if;
  if p_date is null then raise exception 'Informe a data de entrada'; end if;
  perform public.associates_check_details(a.name, a.birth_date, a.promise_date, p_date, a.notes);

  select * into entry from public.associate_movements
    where associate_id = a.id and kind = 'entrada'
    order by movement_date, created_at, id limit 1 for update;
  if entry.id is null then raise exception 'Entrada inicial não encontrada'; end if;
  if exists (
    select 1 from public.associate_movements
    where associate_id = a.id and id <> entry.id and movement_date < p_date
  ) then
    raise exception 'A entrada inicial precisa vir antes dos outros movimentos do associado';
  end if;
  if entry.movement_date = p_date and a.joined_on is not distinct from p_date then return; end if;

  update public.associate_movements set movement_date = p_date where id = entry.id;
  update public.associates set joined_on = p_date, updated_at = now() where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (a.group_id, auth.uid(), 'associate.entry_corrected', 'associate', a.id::text,
      jsonb_build_object('movement_id', entry.id, 'previous_movement_date', entry.movement_date,
        'previous_joined_on', a.joined_on, 'date', p_date));
end;
$$;
revoke all on function public.associates_correct_entry(uuid, date) from public;
grant execute on function public.associates_correct_entry(uuid, date) to authenticated;
