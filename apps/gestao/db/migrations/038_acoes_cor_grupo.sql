create table public.task_display_settings (
  group_id uuid primary key references public.groups(id) on delete cascade,
  group_row_color text not null default 'azul'
    check (group_row_color in ('azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza'))
);

alter table public.task_display_settings enable row level security;
create policy "tasks readers read display settings" on public.task_display_settings
  for select to authenticated using (public.can_read_tasks(group_id));
grant select on public.task_display_settings to authenticated;

create function public.task_group_row_color_save(p_group_id uuid, p_color text) returns void
  language plpgsql security definer set search_path to '' as $$
begin
  perform public.tasks_require_manage(p_group_id);
  insert into public.task_display_settings(group_id, group_row_color) values (p_group_id, p_color)
  on conflict (group_id) do update set group_row_color = excluded.group_row_color;
  perform public.tasks_audit(p_group_id, 'task_group_row_color.saved', 'task_display_settings', p_group_id,
    jsonb_build_object('color', p_color));
end;
$$;

revoke execute on function public.task_group_row_color_save(uuid, text) from public, anon;
grant execute on function public.task_group_row_color_save(uuid, text) to authenticated;
