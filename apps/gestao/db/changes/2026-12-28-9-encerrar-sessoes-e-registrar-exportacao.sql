-- Encerrar as sessões de uma pessoa e registrar no histórico cada exportação de dados. Vem depois de 2026-12-28-8.
-- No fim, encerra TODAS as sessões: os logs HTTP do App Service guardavam o cookie inteiro (15 a 28/12/2026). Aplicar só
-- depois de desligar AppServiceHTTPLogs em produção, senão as sessões novas voltam a ser gravadas. Reaplicar só faz
-- todos entrarem de novo com o Google.
begin;

-- Encerra as sessões abertas de uma pessoa (celular perdido, conta sob suspeita); devolve quantas valiam. O acesso
-- continua: ela entra de novo com o Google.
create or replace function public.admin_end_sessions(p_group_id uuid, p_user_id uuid) returns integer
language plpgsql security definer set search_path to ''
as $$
declare ended integer;
begin
  if not public.has_permission(p_group_id, 'usuarios:gerenciar') then raise exception 'sem_permissao_para_ajustar_permissoes'; end if;
  if not exists (select 1 from public.memberships where group_id = p_group_id and user_id = p_user_id) then
    raise exception 'usuario_nao_encontrado_no_grupo';
  end if;
  with gone as (delete from auth.sessions where user_id = p_user_id returning expires_at)
  select count(*) filter (where expires_at > now()) into ended from gone;
  if ended > 0 then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'user.sessions_ended', 'user', p_user_id::text, jsonb_build_object('count', ended));
  end if;
  return ended;
end;
$$;
revoke all on function public.admin_end_sessions(uuid, uuid) from public;
grant execute on function public.admin_end_sessions(uuid, uuid) to authenticated;

-- Registra quem baixou dados do grupo e quais arquivos (nunca o conteúdo). Chamada antes de entregar o arquivo.
create or replace function public.data_export_record(p_group_id uuid, p_files text[], p_period text default null) returns void
language plpgsql security definer set search_path to ''
as $$
begin
  if not public.has_permission(p_group_id, 'dados:exportar') then raise exception 'sem_permissao_para_exportar_dados'; end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'data.exported', 'group', p_group_id::text,
    jsonb_strip_nulls(jsonb_build_object('files', p_files[1:100], 'period', left(p_period, 60))));
end;
$$;
revoke all on function public.data_export_record(uuid, text[], text) from public;
grant execute on function public.data_export_record(uuid, text[], text) to authenticated;

delete from auth.sessions;
commit;
