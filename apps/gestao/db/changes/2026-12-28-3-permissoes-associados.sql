-- Permissões por escopo, etapa 5 (docs/permissoes.md): Associados, Controle de dados, frequência e formação passam a obedecer às
-- permissões da pessoa, não mais ao nível. Quem só tem associados:ver-lista recebe as linhas sem nascimento, promessa nem
-- observações. Vem depois de 2026-12-28-2.
begin;
set local check_function_bodies = false;

CREATE OR REPLACE FUNCTION public.associate_undo_review(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a public.associates;
  change record;
  previous jsonb;
  current_state jsonb;
begin
  select * into a from public.associates where id = p_id for update;
  if not found or not public.has_permission(a.group_id, 'associados:revisar-cadastro') or a.review_status <> 'para_revisar' then
    raise exception 'cadastro_fora_da_revisao_ou_sem_permissao';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  select id, details, created_at into change from public.audit_events
  where group_id = a.group_id and entity_id = a.id::text and action = 'associate.updated'
  order by id desc limit 1;
  current_state := public.associate_snapshot(a.id);
  if not found or change.created_at is distinct from a.updated_at or change.details->'after' is distinct from current_state
    or change.created_at <= a.reviewed_at then
    raise exception 'sem_versao_anterior_confirmada_corrija_o_cadastro_na_ficha';
  end if;
  previous := change.details->'before';
  if previous is null or previous->'active' is distinct from current_state->'active'
    or previous->'branch' is distinct from current_state->'branch' then
    raise exception 'esta_alteracao_requer_correcao_na_ficha_do_associado';
  end if;
  perform public.associates_update(a.id, previous->>'name', (previous->>'birth_date')::date,
    (previous->>'promise_date')::date, (previous->>'joined_on')::date, previous->>'notes',
    (previous->>'registration')::public.associate_registration, previous->>'nickname',
    (previous->>'branch')::public.scout_branch, (previous->>'section_id')::uuid, (previous->>'patrol_id')::uuid);
  perform public.associates_review(a.group_id, array[a.id]);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.review_undone', 'associate', a.id::text,
    jsonb_build_object('reason', trim(p_reason), 'audit_id', change.id));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_add_function(p_associate_id uuid, p_kind public.associate_function_kind, p_title text, p_started_on date, p_section_id uuid DEFAULT NULL::uuid, p_elected boolean DEFAULT false) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; new_id uuid; clean_title text := nullif(regexp_replace(trim(coalesce(p_title, '')), '\s+', ' ', 'g'), '');
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:editar-cadastro') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.branch <> 'adulto' then raise exception 'so_adultos_tem_funcao'; end if;
  if not a.active then raise exception 'associado_desligado_reingresse_antes_de_adicionar_funcao'; end if;
  if p_kind is null then raise exception 'escolha_o_tipo_da_funcao'; end if;
  perform public.associates_check_function_section(a.group_id, p_kind, p_section_id, null);
  if coalesce(p_elected, false) and p_kind <> 'dirigente' then raise exception 'so_a_funcao_de_diretor_e_eleita'; end if;
  if char_length(clean_title) > 80 then raise exception 'cargo_no_maximo_80_caracteres'; end if;
  if p_started_on > current_date then raise exception 'o_inicio_da_funcao_nao_pode_ser_futuro'; end if;
  if public.associates_function_taken(a.id, p_kind, p_section_id, clean_title, null) then raise exception 'o_associado_ja_tem_esta_funcao_ativa'; end if;
  insert into public.associate_functions(group_id, associate_id, kind, section_id, title, started_on, elected, created_by)
  values (a.group_id, a.id, p_kind, p_section_id, clean_title, p_started_on, coalesce(p_elected, false), auth.uid())
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.function_added', 'associate', a.id::text, public.associate_function_snapshot(new_id));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_bulk_edit(p_group_id uuid, p_ids uuid[], p_operation text, p_section_id uuid DEFAULT NULL::uuid, p_patrol_id uuid DEFAULT NULL::uuid, p_date date DEFAULT NULL::date, p_reason text DEFAULT NULL::text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a public.associates%rowtype;
  selected_count integer := 0;
  changed_count integer := 0;
  selected_branch public.scout_branch;
begin
  if not public.has_permission(p_group_id, 'associados:revisar-cadastro') then
    raise exception 'so_editores_podem_editar_associados_em_lote';
  end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'selecione_pelo_menos_um_associado'; end if;
  if p_operation is null or p_operation not in ('placement', 'leave') then raise exception 'acao_em_lote_invalida'; end if;
  if p_operation = 'placement' then
    if p_section_id is not null then
      perform 1 from public.sections where id = p_section_id and group_id = p_group_id and active for share;
      if not found then raise exception 'escolha_uma_secao_ativa_deste_grupo'; end if;
    end if;
    if p_patrol_id is not null then
      perform 1 from public.patrols where id = p_patrol_id and section_id = p_section_id and active for share;
      if not found then raise exception 'escolha_uma_equipe_ativa_da_secao'; end if;
    end if;
  end if;

  for a in
    select * from public.associates
    where group_id = p_group_id and id = any(p_ids) and deletion_due_on is null
    order by id for update
  loop
    selected_count := selected_count + 1;
    if not a.active then raise exception '%', public.err('ja_esta_desligado_revise_a_selecao', jsonb_build_array(a.name)); end if;
    if p_operation = 'leave' then
      perform public.associates_leave(a.id, p_date, p_reason);
    else
      selected_branch := coalesce(selected_branch, a.branch);
      if a.branch = 'adulto' or a.branch <> selected_branch then
        raise exception 'para_alterar_secao_ou_equipe_selecione_jovens_do_mesmo_ramo';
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
    raise exception 'a_selecao_mudou_atualize_a_pagina_e_selecione_os_associados';
  end if;
  return changed_count;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_cancel_deletion(p_associate_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:excluir') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.deletion_due_on is null then raise exception 'este_associado_nao_esta_na_lista_de_exclusao'; end if;
  update public.associates set deletion_due_on = null, deletion_requested_at = null, deletion_requested_by = null, deletion_reason = null,
    updated_at = now()
  where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.deletion_canceled', 'associate', a.id::text,
    jsonb_build_object('name', a.name, 'reason', a.deletion_reason, 'due_on', a.deletion_due_on));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_contributor_review() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if public.associates_writes_for_review(new.group_id) then
    new.review_status := 'para_revisar';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_contributor_touch() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r record; target_group uuid; targets uuid[];
begin
  r := coalesce(new, old);
  target_group := r.group_id;
  if not public.associates_writes_for_review(target_group) then return null; end if;
  if tg_table_name = 'relatives' then
    targets := array(select l.associate_id from public.relative_links l where l.relative_id = r.id);
  elsif tg_table_name = 'control_statuses' and r.associate_id is null then
    targets := array(select l.associate_id from public.relative_links l where l.relative_id = r.relative_id);
  else
    targets := array[r.associate_id];
  end if;
  update public.associates set review_status = 'para_revisar', reviewed_by = null, reviewed_at = null
  where id = any(targets) and review_status <> 'para_revisar';
  return null;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_correct_entry(p_associate_id uuid, p_date date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a public.associates%rowtype;
  entry public.associate_movements%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:revisar-cadastro') then
    raise exception 'associado_nao_encontrado_ou_sem_permissao';
  end if;
  if p_date is null then raise exception 'informe_a_data_de_entrada'; end if;
  perform public.associates_check_details(a.name, a.birth_date, a.promise_date, p_date, a.notes);

  select * into entry from public.associate_movements
    where associate_id = a.id and kind = 'entrada'
    order by movement_date, created_at, id limit 1 for update;
  if entry.id is null then raise exception 'entrada_inicial_nao_encontrada'; end if;
  if exists (
    select 1 from public.associate_movements
    where associate_id = a.id and id <> entry.id and movement_date < p_date
  ) then
    raise exception 'a_entrada_inicial_precisa_vir_antes_dos_outros_movimentos_do';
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

CREATE OR REPLACE FUNCTION public.associates_create(p_group_id uuid, p_name text, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid; clean_name text;
begin
  if not public.has_permission(p_group_id, 'associados:editar-cadastro') then raise exception 'sem_permissao_para_cadastrar_associados_neste_grupo'; end if;
  clean_name := public.associates_check_details(p_name, p_birth_date, p_promise_date, p_joined_on, p_notes);
  perform public.associates_check_placement(p_group_id, p_branch, p_section_id, p_patrol_id);
  insert into public.associates(group_id, name, branch, section_id, patrol_id, active, birth_date, promise_date, joined_on, notes)
  values (p_group_id, clean_name, p_branch, p_section_id, p_patrol_id, true, p_birth_date, p_promise_date, p_joined_on, nullif(trim(p_notes), ''))
  returning id into new_id;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (p_group_id, new_id, coalesce(p_joined_on, current_date), 'entrada', 'Cadastro', auth.uid());
  perform public.control_statuses_init(p_group_id, new_id, null, public.associate_audience_of(new_id));
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associate.created', 'associate', new_id::text, public.associate_snapshot(new_id));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_delete_function(p_function_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare f public.associate_functions%rowtype; before_state jsonb;
begin
  select * into f from public.associate_functions where id = p_function_id for update;
  if f.id is null or not public.has_permission(f.group_id, 'associados:editar-cadastro') then raise exception 'funcao_nao_encontrada_ou_sem_permissao'; end if;
  before_state := public.associate_function_snapshot(f.id);
  delete from public.associate_functions where id = f.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (f.group_id, auth.uid(), 'associate.function_deleted', 'associate', f.associate_id::text, before_state);
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_end_function(p_function_id uuid, p_ended_on date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare f public.associate_functions%rowtype;
begin
  select * into f from public.associate_functions where id = p_function_id for update;
  if f.id is null or not public.has_permission(f.group_id, 'associados:editar-cadastro') then raise exception 'funcao_nao_encontrada_ou_sem_permissao'; end if;
  if f.ended_on is not null then raise exception 'a_funcao_ja_esta_encerrada'; end if;
  if p_ended_on is null then raise exception 'informe_a_data_de_termino'; end if;
  if p_ended_on > current_date then raise exception 'o_termino_da_funcao_nao_pode_ser_futuro'; end if;
  if p_ended_on < f.started_on then raise exception '%', public.err('o_termino_nao_pode_ser_antes_do_inicio', jsonb_build_array(to_char(f.started_on, 'DD/MM/YYYY'))); end if;
  update public.associate_functions set ended_on = p_ended_on where id = f.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (f.group_id, auth.uid(), 'associate.function_ended', 'associate', f.associate_id::text, public.associate_function_snapshot(f.id));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_leave(p_associate_id uuid, p_date date, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; last_entry date; to_remove int;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:movimentar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if not a.active then raise exception 'o_associado_ja_esta_desligado'; end if;
  if p_date is null then raise exception 'informe_a_data_do_desligamento'; end if;
  if p_date > current_date then raise exception 'a_data_do_desligamento_nao_pode_ser_futura'; end if;
  if char_length(trim(p_reason)) > 120 then raise exception 'motivo_no_maximo_120_caracteres'; end if;
  select max(movement_date) into last_entry from public.associate_movements where associate_id = a.id and kind = 'entrada';
  if p_date < last_entry then raise exception '%', public.err('o_desligamento_nao_pode_ser_antes_da_ultima_entrada', jsonb_build_array(to_char(last_entry, 'DD/MM/YYYY'))); end if;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (a.group_id, a.id, p_date, 'saida', nullif(trim(p_reason), ''), auth.uid());
  update public.associates set active = false, updated_at = now() where id = a.id;
  -- O trigger da saída já marcou "a remover"; conta o que ele marcou nesta transação.
  select count(*) into to_remove from public.control_statuses
  where (associate_id = a.id or relative_id in (select relative_id from public.relative_links where associate_id = a.id))
    and status = 'a_remover' and updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.left', 'associate', a.id::text,
    jsonb_build_object('date', p_date, 'reason', nullif(trim(p_reason), ''), 'to_remove', to_remove));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_move(p_associate_id uuid, p_date date, p_branch public.scout_branch, p_section_id uuid, p_patrol_id uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; new_id uuid; next_branch public.scout_branch;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:movimentar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.branch = 'adulto' then raise exception 'passagem_e_so_de_jovens'; end if;
  if not a.active then raise exception 'associado_desligado_reingresse_antes_da_passagem'; end if;
  if p_date is null then raise exception 'informe_a_data_da_passagem'; end if;
  if p_date > current_date then raise exception 'a_data_da_passagem_nao_pode_ser_futura'; end if;
  next_branch := public.associates_next_branch(a.branch);
  if p_branch is distinct from next_branch then
    raise exception '%', public.err('a_passagem_e_para_o_ramo_seguinte_para_corrigir_ramo_secao', jsonb_build_array(next_branch));
  end if;
  perform public.associates_check_placement(a.group_id, p_branch, p_section_id, p_patrol_id);
  insert into public.associate_moves(group_id, associate_id, move_date, from_branch, to_branch, from_section_id, to_section_id, to_patrol_id, created_by)
  values (a.group_id, a.id, p_date, a.branch, p_branch, a.section_id, p_section_id, p_patrol_id, auth.uid())
  returning id into new_id;
  update public.associates set branch = p_branch, section_id = p_section_id, patrol_id = p_patrol_id, updated_at = now() where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.moved', 'associate', a.id::text,
    jsonb_build_object('date', p_date, 'from_branch', a.branch, 'to_branch', p_branch, 'from_section_id', a.section_id,
      'to_section_id', p_section_id, 'from_patrol_id', a.patrol_id, 'to_patrol_id', p_patrol_id));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_my_control_directorates(p_group_id uuid) RETURNS public.directorate[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(distinct d.directorate order by d.directorate), '{}'::public.directorate[])
  from public.task_areas a
  cross join lateral unnest(a.control_directorates) d(directorate)
  where public.has_permission(p_group_id, 'controle:ver') and a.group_id = p_group_id
    and a.id = any((select public.tasks_my_areas(p_group_id))::uuid[]);
$$;

CREATE OR REPLACE FUNCTION public.associates_quarantine(p_group_id uuid) RETURNS TABLE(id uuid, name text, branch public.scout_branch, active boolean, deletion_due_on date, deletion_requested_at timestamp with time zone, requested_by text, deletion_reason text)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_permission(p_group_id, 'associados:excluir') then raise exception 'sem_permissao'; end if;
  return query
    select a.id, a.name, a.branch, a.active, a.deletion_due_on, a.deletion_requested_at, u.email::text, a.deletion_reason
    from public.associates a left join auth.users u on u.id = a.deletion_requested_by
    where a.group_id = p_group_id and a.deletion_due_on is not null
    order by a.deletion_due_on, a.name;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_rejoin(p_associate_id uuid, p_date date, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; last_exit date;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not (public.has_permission(a.group_id, 'associados:movimentar') or public.has_permission(a.group_id, 'associados:inscrever')) then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.active then raise exception 'o_associado_ja_esta_ativo'; end if;
  if p_date is null then raise exception 'informe_a_data_do_reingresso'; end if;
  if p_date > current_date then raise exception 'a_data_do_reingresso_nao_pode_ser_futura'; end if;
  if char_length(trim(p_reason)) > 120 then raise exception 'motivo_no_maximo_120_caracteres'; end if;
  select max(movement_date) into last_exit from public.associate_movements where associate_id = a.id and kind = 'saida';
  if p_date < last_exit then raise exception '%', public.err('o_reingresso_nao_pode_ser_antes_do_ultimo_desligamento', jsonb_build_array(to_char(last_exit, 'DD/MM/YYYY'))); end if;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (a.group_id, a.id, p_date, 'entrada', nullif(trim(p_reason), ''), auth.uid());
  update public.associates set active = true, updated_at = now() where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.rejoined', 'associate', a.id::text,
    jsonb_build_object('date', p_date, 'reason', nullif(trim(p_reason), '')));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_request_deletion(p_associate_id uuid, p_reason text) RETURNS date
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; clean_reason text := nullif(regexp_replace(trim(coalesce(p_reason, '')), '\s+', ' ', 'g'), ''); due date;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:excluir') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.deletion_due_on is not null then raise exception 'a_exclusao_deste_associado_ja_foi_pedida'; end if;
  if clean_reason is null then raise exception 'informe_o_motivo_da_exclusao'; end if;
  if char_length(clean_reason) > 200 then raise exception 'motivo_no_maximo_200_caracteres'; end if;
  if exists (select 1 from public.entry_splits where associate_id = a.id) or exists (select 1 from public.debts where associate_id = a.id) then
    raise exception 'tem_lancamentos_ou_dividas_no_financeiro_mova_os_para_o';
  end if;
  if exists (select 1 from public.memberships where associate_id = a.id) then
    raise exception 'esta_ligado_a_um_acesso_desvincule_em_usuarios_antes_de';
  end if;
  due := current_date + public.associates_deletion_days();
  update public.associates set deletion_due_on = due, deletion_requested_at = now(), deletion_requested_by = auth.uid(),
    deletion_reason = clean_reason, updated_at = now()
  where id = a.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.deletion_requested', 'associate', a.id::text,
    public.associate_snapshot(a.id) || jsonb_build_object('reason', clean_reason, 'due_on', due));
  return due;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_review(p_group_id uuid, p_associate_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare done_id uuid; total integer := 0;
begin
  if not public.has_permission(p_group_id, 'associados:revisar-cadastro') then raise exception 'sem_permissao_para_revisar_associados_neste_grupo'; end if;
  for done_id in
    update public.associates set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
    where group_id = p_group_id and id = any(p_associate_ids) and review_status = 'para_revisar'
    returning id
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'associate.reviewed', 'associate', done_id::text, '{}'::jsonb);
    total := total + 1;
  end loop;
  return total;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_seed_control_items(p_group_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare created int;
begin
  if not public.has_permission(p_group_id, 'controle:configurar') then raise exception 'sem_permissao_para_alterar_itens_de_controle_neste_grupo'; end if;
  created := public.control_items_seed(p_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'control_items.seeded', 'control_item', p_group_id::text, jsonb_build_object('created', created));
  return created;
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_set_transition(p_associate_id uuid, p_date date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:movimentar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.branch = 'adulto' then raise exception 'adultos_nao_tem_transicao_de_ramo'; end if;
  if not a.active then raise exception 'o_associado_esta_desligado'; end if;
  if p_date > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'a_data_de_inicio_nao_pode_ser_no_futuro'; end if;
  update public.associates set transition_started_on = p_date, updated_at = now() where id = p_associate_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), case when p_date is null then 'associate.transition_cleared' else 'associate.transition_started' end,
    'associate', p_associate_id::text, jsonb_build_object('branch', a.branch, 'before', a.transition_started_on, 'after', p_date));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_update(p_associate_id uuid, p_name text, p_birth_date date, p_promise_date date, p_joined_on date, p_notes text, p_registration public.associate_registration, p_nickname text, p_branch public.scout_branch DEFAULT NULL::public.scout_branch, p_section_id uuid DEFAULT NULL::uuid, p_patrol_id uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before_state jsonb; clean_name text; clean_nickname text := nullif(trim(coalesce(p_nickname, '')), '');
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:editar-cadastro') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  clean_name := public.associates_check_details(p_name, p_birth_date, p_promise_date, p_joined_on, p_notes);
  if p_registration is null then raise exception 'escolha_o_registro_provisorio_ou_definitivo'; end if;
  if char_length(clean_nickname) > 8 then raise exception 'apelido_no_maximo_8_caracteres'; end if;
  if p_branch is not null then
    perform public.associates_check_placement(a.group_id, p_branch, p_section_id, p_patrol_id);
    if a.branch = 'adulto' and p_branch <> 'adulto' and exists (
      select 1 from public.associate_functions f where f.associate_id = a.id and (f.ended_on is null or f.ended_on > current_date)) then
      raise exception 'adulto_com_funcao_ativa_encerre_as_funcoes_antes_de_mudar_o';
    end if;
  end if;
  before_state := public.associate_snapshot(p_associate_id);
  update public.associates set name = clean_name, birth_date = p_birth_date, promise_date = p_promise_date,
    joined_on = p_joined_on, notes = nullif(trim(p_notes), ''), registration = p_registration, nickname = clean_nickname,
    branch = coalesce(p_branch, branch),
    section_id = case when p_branch is null then section_id else p_section_id end,
    patrol_id = case when p_branch is null then patrol_id else p_patrol_id end,
    updated_at = now()
  where id = p_associate_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'associate.updated', 'associate', p_associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.associate_snapshot(p_associate_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_update_function(p_function_id uuid, p_kind public.associate_function_kind, p_section_id uuid, p_title text, p_started_on date, p_ended_on date, p_elected boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare f public.associate_functions%rowtype; a public.associates%rowtype; before_state jsonb;
  clean_title text := nullif(regexp_replace(trim(coalesce(p_title, '')), '\s+', ' ', 'g'), '');
begin
  select * into f from public.associate_functions where id = p_function_id for update;
  if f.id is null or not public.has_permission(f.group_id, 'associados:editar-cadastro') then raise exception 'funcao_nao_encontrada_ou_sem_permissao'; end if;
  select * into a from public.associates where id = f.associate_id;
  if a.branch <> 'adulto' then raise exception 'so_adultos_tem_funcao'; end if;
  if p_kind is null then raise exception 'escolha_o_tipo_da_funcao'; end if;
  perform public.associates_check_function_section(f.group_id, p_kind, p_section_id, f.section_id);
  if coalesce(p_elected, false) and p_kind <> 'dirigente' then raise exception 'so_a_funcao_de_diretor_e_eleita'; end if;
  if char_length(clean_title) > 80 then raise exception 'cargo_no_maximo_80_caracteres'; end if;
  if p_started_on > current_date then raise exception 'o_inicio_da_funcao_nao_pode_ser_futuro'; end if;
  if p_ended_on > current_date then raise exception 'o_termino_da_funcao_nao_pode_ser_futuro'; end if;
  if p_ended_on < p_started_on then raise exception '%', public.err('o_termino_nao_pode_ser_antes_do_inicio', jsonb_build_array(to_char(p_started_on, 'DD/MM/YYYY'))); end if;
  if (p_ended_on is null or p_ended_on > current_date) and public.associates_function_taken(a.id, p_kind, p_section_id, clean_title, f.id) then
    raise exception 'o_associado_ja_tem_esta_funcao_ativa';
  end if;
  before_state := public.associate_function_snapshot(f.id);
  update public.associate_functions set kind = p_kind, section_id = p_section_id, title = clean_title, started_on = p_started_on,
    ended_on = p_ended_on, elected = coalesce(p_elected, false)
  where id = f.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (f.group_id, auth.uid(), 'associate.function_updated', 'associate', f.associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.associate_function_snapshot(f.id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.associates_writes_for_review(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select auth.uid() is not null and not public.has_permission(p_group_id, 'associados:revisar-cadastro')
    and (public.has_permission(p_group_id, 'associados:editar-cadastro') or public.has_permission(p_group_id, 'associados:movimentar')
      or public.has_permission(p_group_id, 'controle:editar'));
$$;

CREATE OR REPLACE FUNCTION public.can_import_associates(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select bool_and(public.has_permission(p_group_id, code)) from unnest(array['associados:revisar-cadastro', 'associados:movimentar',
    'associados:configurar', 'associados:editar-vida-escoteira', 'controle:editar', 'controle:configurar', 'frequencia:lancar',
    'frequencia:configurar']) code;
$$;

CREATE OR REPLACE FUNCTION public.can_read_associates(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.has_permission(p_group_id, 'associados:ver-fichas');
$$;

CREATE OR REPLACE FUNCTION public.can_read_audit(p_group_id uuid, p_module text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_module
    when 'financeiro' then (public.has_permission(p_group_id, 'financeiro:revisar-lancamentos') or public.has_permission(p_group_id, 'financeiro:configurar'))
      -- a auditoria do módulo traz lançamentos, mensalidades e dívidas com nome
      and public.can_read_finance(p_group_id) and public.has_permission(p_group_id, 'mensalidades:ver')
      and public.has_permission(p_group_id, 'dividas:ver-nomes')
    when 'inventario' then public.can_manage_inventory(p_group_id)
    when 'associados' then (public.has_permission(p_group_id, 'associados:revisar-cadastro') or public.has_permission(p_group_id, 'associados:configurar'))
      -- a auditoria do módulo traz fichas, Controle de dados, frequência e formação com nome
      and public.can_read_associates(p_group_id) and public.has_permission(p_group_id, 'controle:ver')
      and public.has_permission(p_group_id, 'frequencia:ver') and public.has_permission(p_group_id, 'formacao:ver')
    when 'acoes' then (public.has_permission(p_group_id, 'acoes:revisar-acoes') or public.has_permission(p_group_id, 'acoes:configurar'))
    else public.is_any_module_admin(p_group_id)
  end;
$$;

CREATE OR REPLACE FUNCTION public.client_submission_allowed(p_group_id uuid, p_kind text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_kind
    when 'lancamento' then public.has_permission(p_group_id, 'financeiro:lancar')
    when 'retirada' then public.can_edit_inventory(p_group_id)
    when 'material' then public.can_edit_inventory(p_group_id)
    when 'associado' then public.has_permission(p_group_id, 'associados:editar-cadastro')
    else false end;
$$;

CREATE OR REPLACE FUNCTION public.control_item_create(p_group_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_value_kind public.control_value_kind DEFAULT 'situacao'::public.control_value_kind, p_allow_no boolean DEFAULT false, p_removal_hint text DEFAULT NULL::text, p_removal_url text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  new_id uuid;
  clean_name text;
BEGIN
  IF NOT public.has_permission(p_group_id, 'controle:configurar') THEN
    raise exception 'sem_permissao_para_alterar_itens_de_controle_neste_grupo';
  END IF;
  clean_name := public.control_item_check(p_group_id, NULL, p_name, p_kind, p_directorate, p_audiences, p_validity_months);
  PERFORM public.control_item_check_removal(p_removal_hint, p_removal_url);
  INSERT INTO public.control_items(group_id, name, kind, value_kind, allow_no, directorate, validity_months, remove_on_leave, removal_hint, removal_url, position)
  VALUES (
    p_group_id, clean_name, p_kind, COALESCE(p_value_kind, 'situacao'), COALESCE(p_allow_no, false), p_directorate,
    p_validity_months, COALESCE(p_remove_on_leave, false), NULLIF(btrim(p_removal_hint), ''), NULLIF(btrim(p_removal_url), ''),
    (SELECT COALESCE(max(position), 0) + 1 FROM public.control_items WHERE group_id = p_group_id AND directorate = p_directorate)
  )
  RETURNING id INTO new_id;
  PERFORM public.control_item_save_audiences(new_id, p_group_id, p_audiences);
  INSERT INTO public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  VALUES (p_group_id, auth.uid(), 'control_item.created', 'control_item', new_id::text, public.control_item_snapshot(new_id));
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.control_item_place(p_item_id uuid, p_position integer, p_directorate public.directorate DEFAULT NULL::public.directorate) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare item public.control_items%rowtype; target_dir public.directorate; total int; target int; old_position int;
begin
  select * into item from public.control_items where id = p_item_id for update;
  if item.id is null or not public.has_permission(item.group_id, 'controle:configurar') then raise exception 'item_nao_encontrado_ou_sem_permissao'; end if;
  if p_position is null then raise exception 'informe_a_posicao'; end if;
  target_dir := coalesce(p_directorate, item.directorate);
  perform public.control_items_renumber(item.group_id, item.directorate);
  select position into old_position from public.control_items where id = item.id;
  if target_dir = item.directorate then
    select count(*) into total from public.control_items where group_id = item.group_id and directorate = item.directorate;
    target := least(greatest(p_position, 1), total);
    if target = old_position then return; end if;
    if target < old_position then
      update public.control_items set position = position + 1
      where group_id = item.group_id and directorate = item.directorate and position >= target and position < old_position;
    else
      update public.control_items set position = position - 1
      where group_id = item.group_id and directorate = item.directorate and position > old_position and position <= target;
    end if;
    update public.control_items set position = target, updated_at = now() where id = item.id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (item.group_id, auth.uid(), 'control_item.placed', 'control_item', item.id::text,
      jsonb_build_object('from', old_position, 'to', target));
    return;
  end if;
  -- outra diretoria: sai da antiga (que se renumera) e abre espaço na nova
  perform public.control_items_renumber(item.group_id, target_dir);
  select count(*) into total from public.control_items where group_id = item.group_id and directorate = target_dir;
  target := least(greatest(p_position, 1), total + 1);
  update public.control_items set position = position + 1
  where group_id = item.group_id and directorate = target_dir and position >= target;
  update public.control_items set directorate = target_dir, position = target, updated_at = now() where id = item.id;
  perform public.control_items_renumber(item.group_id, item.directorate);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (item.group_id, auth.uid(), 'control_item.placed', 'control_item', item.id::text,
    jsonb_build_object('from', old_position, 'to', target,
      'from_directorate', item.directorate, 'to_directorate', target_dir));
end;
$$;

CREATE OR REPLACE FUNCTION public.control_item_update(p_item_id uuid, p_name text, p_kind public.control_item_kind, p_directorate public.directorate, p_audiences jsonb, p_validity_months integer, p_remove_on_leave boolean, p_active boolean, p_value_kind public.control_value_kind DEFAULT NULL::public.control_value_kind, p_allow_no boolean DEFAULT NULL::boolean, p_removal_hint text DEFAULT NULL::text, p_removal_url text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  item public.control_items%rowtype;
  before_state jsonb;
  clean_name text;
  old_audiences public.control_audience[];
  new_audiences public.control_audience[];
  aud public.control_audience;
  dropped int := 0;
  created int := 0;
BEGIN
  SELECT * INTO item FROM public.control_items WHERE id = p_item_id FOR UPDATE;
  IF item.id IS NULL OR NOT public.has_permission(item.group_id, 'controle:configurar') THEN
    raise exception 'item_nao_encontrado_ou_sem_permissao';
  END IF;
  clean_name := public.control_item_check(
    item.group_id, item.id, p_name, p_kind, p_directorate, p_audiences, p_validity_months
  );
  PERFORM public.control_item_check_removal(p_removal_hint, p_removal_url);
  before_state := public.control_item_snapshot(item.id);
  old_audiences := array(SELECT audience FROM public.control_item_audiences WHERE item_id = item.id);
  UPDATE public.control_items
  SET name = clean_name,
      kind = p_kind,
      value_kind = COALESCE(p_value_kind, value_kind),
      allow_no = true,
      directorate = p_directorate,
      validity_months = p_validity_months,
      remove_on_leave = COALESCE(p_remove_on_leave, remove_on_leave),
      -- como remover: nulo mantém, vazio apaga
      removal_hint = CASE WHEN p_removal_hint IS NULL THEN removal_hint ELSE NULLIF(btrim(p_removal_hint), '') END,
      removal_url = CASE WHEN p_removal_url IS NULL THEN removal_url ELSE NULLIF(btrim(p_removal_url), '') END,
      active = COALESCE(p_active, active),
      position = CASE
        WHEN p_directorate = item.directorate THEN position
        ELSE (
          SELECT COALESCE(max(position), 0) + 1
          FROM public.control_items
          WHERE group_id = item.group_id AND directorate = p_directorate
        )
      END,
      updated_at = now()
  WHERE id = item.id;
  PERFORM public.control_item_save_audiences(item.id, item.group_id, p_audiences);
  new_audiences := array(SELECT audience FROM public.control_item_audiences WHERE item_id = item.id);
  FOREACH aud IN ARRAY old_audiences LOOP
    IF NOT aud = ANY(new_audiences) THEN
      dropped := dropped + public.control_statuses_drop_audience(item.id, aud);
    END IF;
  END LOOP;
  FOREACH aud IN ARRAY new_audiences LOOP
    IF NOT aud = ANY(old_audiences) THEN
      created := created + public.control_statuses_init_audience(item.id, aud);
    END IF;
  END LOOP;
  IF p_directorate <> item.directorate THEN
    PERFORM public.control_items_renumber(item.group_id, item.directorate);
  END IF;
  INSERT INTO public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  VALUES (
    item.group_id, auth.uid(), 'control_item.updated', 'control_item', item.id::text,
    jsonb_build_object('before', before_state, 'after', public.control_item_snapshot(item.id))
      || CASE WHEN dropped + created > 0
        THEN jsonb_build_object('statuses_dropped', dropped, 'statuses_created', created)
        ELSE '{}'::jsonb END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.control_status_standardize(p_item_id uuid, p_people jsonb, p_status public.control_status, p_status_date date, p_valid_until date, p_value_year integer) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
DECLARE
  item public.control_items%rowtype;
  person jsonb;
  person_id uuid;
  is_relative boolean;
  changed integer := 0;
BEGIN
  IF p_people IS NULL OR jsonb_typeof(p_people) <> 'array' OR jsonb_array_length(p_people) NOT BETWEEN 1 AND 1000 THEN
    raise exception 'a_lista_de_pessoas_e_invalida';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_people) x(value)
    WHERE jsonb_typeof(value) <> 'object'
      OR COALESCE(jsonb_typeof(value->'id'), '') <> 'string'
      OR COALESCE(value->>'id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR COALESCE(jsonb_typeof(value->'relative'), '') <> 'boolean'
  ) THEN raise exception 'a_lista_de_pessoas_e_invalida'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_people) x(value)
    GROUP BY value->>'id', value->>'relative' HAVING count(*) > 1
  ) THEN raise exception 'pessoa_repetida_na_lista'; END IF;

  SELECT * INTO item FROM public.control_items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND OR NOT item.active THEN raise exception 'item_de_controle_nao_encontrado_ou_inativo'; END IF;
  IF NOT public.has_permission(item.group_id, 'controle:configurar') THEN
    raise exception 'sem_permissao_para_padronizar_o_controle';
  END IF;
  IF p_status = 'nao' AND NOT item.allow_no THEN
    raise exception 'o_item_nao_permite_o_valor_nao_2';
  END IF;
  IF p_value_year IS NOT NULL AND item.value_kind <> 'ano' THEN
    raise exception 'o_item_nao_guarda_ano_2';
  END IF;

  CASE item.value_kind
    WHEN 'situacao' THEN
      IF p_status IS NULL OR p_valid_until IS NOT NULL OR p_value_year IS NOT NULL THEN
        raise exception 'informe_uma_situacao_compativel_com_a_coluna';
      END IF;
    WHEN 'ano' THEN
      IF p_valid_until IS NOT NULL OR
        (p_status = 'nao' AND p_value_year IS NOT NULL) OR
        (p_status IS NULL OR p_status = 'ok') AND (p_value_year IS NULL OR p_value_year NOT BETWEEN 1900 AND 2100) OR
        p_status NOT IN ('nao', 'ok') AND p_value_year IS NOT NULL THEN
        raise exception 'informe_um_ano_compativel_com_a_coluna';
      END IF;
    WHEN 'data' THEN
      IF p_value_year IS NOT NULL OR
        (p_status = 'nao' AND p_valid_until IS NOT NULL) OR
        (p_status IS NULL OR p_status = 'ok') AND p_valid_until IS NULL OR
        p_status NOT IN ('nao', 'ok') AND p_valid_until IS NOT NULL THEN
        raise exception 'informe_uma_data_compativel_com_a_coluna';
      END IF;
    WHEN 'data_registro' THEN
      IF p_value_year IS NOT NULL OR p_valid_until IS NOT NULL OR
        (p_status = 'nao' AND p_status_date IS NOT NULL) OR
        (p_status IS NULL OR p_status = 'ok') AND p_status_date IS NULL OR
        p_status NOT IN ('nao', 'ok') AND p_status_date IS NOT NULL THEN
        raise exception 'informe_uma_data_ou_situacao_compativel_com_a_coluna';
      END IF;
    WHEN 'data_etapa' THEN
      IF p_value_year IS NOT NULL OR p_valid_until IS NOT NULL OR
        p_status IN ('pendente', 'ok') AND p_status_date IS NULL OR
        p_status NOT IN ('pendente', 'ok') AND p_status_date IS NOT NULL OR
        p_status IS NULL AND p_status_date IS NULL THEN
        raise exception 'informe_a_data_de_inicio_ou_uma_situacao_compativel_com_a';
      END IF;
  END CASE;

  FOR person IN SELECT value FROM jsonb_array_elements(p_people) LOOP
    person_id := (person->>'id')::uuid;
    is_relative := (person->>'relative')::boolean;
    IF is_relative THEN
      PERFORM public.control_status_set_relative(person_id, p_item_id, p_status, p_status_date, p_valid_until, NULL, p_value_year);
    ELSE
      PERFORM public.control_status_set(person_id, p_item_id, p_status, p_status_date, p_valid_until, NULL, p_value_year);
    END IF;
    changed := changed + 1;
  END LOOP;
  RETURN changed;
END;
$_$;

CREATE OR REPLACE FUNCTION public.create_patrol(p_section_id uuid, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare section_group uuid; section_branch public.scout_branch; new_id uuid;
  clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select group_id, branch into section_group, section_branch from public.sections where id = p_section_id;
  if section_group is null or not public.has_permission(section_group, 'associados:configurar') then raise exception 'secao_nao_encontrada_ou_sem_permissao'; end if;
  if section_branch not in ('lobinho', 'escoteiro', 'senior') then raise exception 'esta_secao_nao_se_divide_em_equipes'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'informe_um_nome_de_equipe_com_2_a_60_caracteres'; end if;
  if exists (select 1 from public.patrols where section_id = p_section_id and lower(name) = lower(clean_name)) then
    raise exception '%', public.err('ja_existe_a_equipe_nesta_secao', jsonb_build_array(clean_name));
  end if;
  insert into public.patrols(group_id, section_id, name) values (section_group, p_section_id, clean_name) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (section_group, auth.uid(), 'patrol.created', 'patrol', new_id::text, public.patrol_snapshot(new_id));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.create_section(p_group_id uuid, p_branch public.scout_branch, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid; clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not public.has_permission(p_group_id, 'associados:configurar') then raise exception 'sem_permissao_para_alterar_secoes_neste_grupo'; end if;
  if p_branch is null then raise exception 'escolha_o_ramo_da_secao'; end if;
  if p_branch = 'adulto' then raise exception 'adultos_nao_tem_secao_sao_so_o_ramo'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'informe_um_nome_de_secao_com_2_a_60_caracteres'; end if;
  if exists (select 1 from public.sections where group_id = p_group_id and lower(name) = lower(clean_name)) then
    raise exception '%', public.err('ja_existe_a_secao', jsonb_build_array(clean_name));
  end if;
  insert into public.sections(group_id, branch, name) values (p_group_id, p_branch, clean_name) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'section.created', 'section', new_id::text, public.section_snapshot(new_id));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_check(p_id uuid, p_key text, p_done boolean, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype; clean_note text := nullif(btrim(p_note), '');
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  perform public.enrollment_check_key(p_key);
  if char_length(clean_note) > 200 then raise exception 'observacao_do_item_no_maximo_200_caracteres'; end if;
  -- marcar de novo o que já está marcado (e com a mesma observação) não muda nada nem audita
  if p_done and e.checks ? p_key and (e.checks->p_key->>'note') is not distinct from clean_note then return; end if;
  if not p_done and not e.checks ? p_key then return; end if;
  update public.associate_enrollments set checks = case when p_done
      then checks || jsonb_build_object(p_key, jsonb_strip_nulls(jsonb_build_object('at', now(), 'by', auth.uid(), 'note', clean_note)))
      else checks - p_key end
  where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), case when p_done then 'enrollment.checked' else 'enrollment.unchecked' end, 'associate',
    e.associate_id::text, jsonb_strip_nulls(jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'key', p_key, 'note', clean_note)));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) RETURNS uuid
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
  if e.id is null or not public.has_permission(e.group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if not public.has_permission(e.group_id, 'financeiro:lancar') then raise exception 'sem_permissao_para_lancar_no_financeiro'; end if;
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

CREATE OR REPLACE FUNCTION public.enrollment_finish(p_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype;
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  if p_outcome not in ('concluida', 'desistencia') then raise exception 'item_da_inscricao_invalido'; end if;
  update public.associate_enrollments set finished_at = now(), finished_by = auth.uid(), outcome = p_outcome where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.finished', 'associate', e.associate_id::text,
    jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'outcome', p_outcome,
      'checks', (select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from jsonb_object_keys(e.checks) k)));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_make_definitive(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype; a public.associates%rowtype; before_state jsonb;
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  select * into a from public.associates where id = e.associate_id for update;
  if not a.active then raise exception 'associado_desligado_reingresse_antes'; end if;
  if a.registration = 'definitivo' then raise exception 'o_registro_ja_e_definitivo'; end if;
  before_state := public.associate_snapshot(a.id);
  -- o trigger associates_registration tira o prazo do provisório do Controle de dados
  update public.associates set registration = 'definitivo', updated_at = now() where id = a.id;
  update public.associate_enrollments set modality = 'definitivo' where id = e.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'associate.updated', 'associate', a.id::text,
    jsonb_build_object('before', before_state, 'after', public.associate_snapshot(a.id), 'reason', 'efetivacao'));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_set(p_id uuid, p_fields jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.associate_enrollments%rowtype; before_state jsonb; after_state jsonb;
begin
  select * into e from public.associate_enrollments where id = p_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'associados:inscrever') then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  before_state := public.enrollment_snapshot(e.id);
  perform public.enrollment_apply_fields(e.id, p_fields);
  after_state := public.enrollment_snapshot(e.id);
  if after_state = before_state then return; end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.updated', 'associate', e.associate_id::text,
    jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'before', before_state, 'after', after_state));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_start(p_associate_id uuid, p_flow text, p_modality text, p_origin text, p_checks text[], p_fields jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; new_id uuid; key text; marks jsonb := '{}'::jsonb;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.has_permission(a.group_id, 'associados:inscrever') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.branch = 'adulto' then raise exception 'a_inscricao_pelo_assistente_e_so_de_jovens'; end if;
  if p_flow not in ('inscricao', 'efetivacao') or p_modality not in ('provisorio', 'definitivo')
    or coalesce(p_origin, 'novo') not in ('novo', 'transferencia', 'retorno') then raise exception 'item_da_inscricao_invalido'; end if;
  if p_flow = 'efetivacao' and a.registration <> 'provisorio' then raise exception 'o_registro_ja_e_definitivo'; end if;
  if exists (select 1 from public.associate_enrollments where associate_id = a.id and flow = p_flow and finished_at is null) then
    raise exception 'ja_existe_uma_inscricao_em_andamento_para_este_associado';
  end if;
  if cardinality(p_checks) > 80 then raise exception 'item_da_inscricao_invalido'; end if;
  foreach key in array coalesce(p_checks, '{}'::text[]) loop
    perform public.enrollment_check_key(key);
    marks := marks || jsonb_build_object(key, jsonb_build_object('at', now(), 'by', auth.uid()));
  end loop;
  insert into public.associate_enrollments(group_id, associate_id, flow, modality, origin, checks)
  values (a.group_id, a.id, p_flow, p_modality, coalesce(p_origin, 'novo'), marks)
  returning id into new_id;
  perform public.enrollment_apply_fields(new_id, p_fields);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'enrollment.started', 'associate', a.id::text,
    public.enrollment_snapshot(new_id) || jsonb_build_object('enrollment_id', new_id, 'checks', coalesce(p_checks, '{}'::text[])));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_control_items(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  r jsonb;
  line int;
  item public.control_items%rowtype;
  placed jsonb := '[]'::jsonb;
  item_id uuid;
  created int := 0;
  updated int := 0;
BEGIN
  IF NOT public.can_import_associates(p_group_id) THEN raise exception 'sem_permissao_para_importar_no_associados'; END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    line := (r->>'line')::int;
    BEGIN
      item := NULL;
      IF r ? 'itemId' THEN
        SELECT * INTO item FROM public.control_items WHERE id = (r->>'itemId')::uuid AND group_id = p_group_id;
        IF item.id IS NULL THEN raise exception 'item_nao_encontrado'; END IF;
      ELSE
        SELECT * INTO item FROM public.control_items
        WHERE group_id = p_group_id AND public.import_name_key(name) = public.import_name_key(r->>'name');
      END IF;
      IF item.id IS NULL THEN
        item_id := public.control_item_create(
          p_group_id, r->>'name', (r->>'kind')::public.control_item_kind,
          (r->>'directorate')::public.directorate, r->'audiences', (r->>'validityMonths')::int,
          COALESCE((r->>'removeOnLeave')::boolean, false),
          COALESCE((r->>'valueKind')::public.control_value_kind, 'situacao'),
          COALESCE((r->>'allowNo')::boolean, false),
          r->>'removalHint', r->>'removalUrl'
        );
        IF (r->>'active')::boolean IS FALSE THEN
          SELECT * INTO item FROM public.control_items WHERE id = item_id;
          PERFORM public.control_item_update(item.id, item.name, item.kind, item.directorate, r->'audiences',
            item.validity_months, item.remove_on_leave, false, item.value_kind, item.allow_no);
        END IF;
        created := created + 1;
      ELSE
        PERFORM public.control_item_update(
          item.id, item.name, COALESCE((r->>'kind')::public.control_item_kind, item.kind),
          COALESCE((r->>'directorate')::public.directorate, item.directorate), r->'audiences',
          COALESCE((r->>'validityMonths')::int, item.validity_months),
          COALESCE((r->>'removeOnLeave')::boolean, item.remove_on_leave), COALESCE((r->>'active')::boolean, item.active),
          COALESCE((r->>'valueKind')::public.control_value_kind, item.value_kind),
          COALESCE((r->>'allowNo')::boolean, item.allow_no),
          r->>'removalHint', r->>'removalUrl'
        );
        updated := updated + 1;
        item_id := item.id;
      END IF;
      IF r ? 'position' THEN
        placed := placed || jsonb_build_array(jsonb_build_object('id', item_id, 'position', (r->>'position')::int, 'line', line));
      END IF;
    EXCEPTION WHEN OTHERS THEN
      raise exception '%', public.err('itens_controle_csv_linha', jsonb_build_array(line, SQLERRM));
    END;
  END LOOP;
  -- Ordem: da menor posição para a maior, cada item no seu lugar (os anteriores já estão certos).
  FOR r IN SELECT value FROM jsonb_array_elements(placed) ORDER BY (value->>'position')::int, (value->>'line')::int LOOP
    BEGIN
      PERFORM public.control_item_place((r->>'id')::uuid, (r->>'position')::int);
    EXCEPTION WHEN OTHERS THEN
      raise exception '%', public.err('itens_controle_csv_linha', jsonb_build_array(r->>'line', SQLERRM));
    END;
  END LOOP;
  RETURN jsonb_build_object('created', created, 'updated', updated);
END;
$$;

CREATE OR REPLACE FUNCTION public.import_controls(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  r jsonb;
  c jsonb;
  line int;
  person uuid;
  relative uuid;
  item public.control_items%rowtype;
  cur public.control_statuses%rowtype;
  status public.control_status;
  keeps boolean;
  cells int := 0;
  people int := 0;
BEGIN
  IF NOT public.can_import_associates(p_group_id) THEN raise exception 'sem_permissao_para_importar_no_associados'; END IF;
  FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    line := (r->>'line')::int;
    BEGIN
      person := NULL;
      relative := NULL;
      IF r->>'audience' = 'responsavel' THEN relative := public.import_control_relative(p_group_id, r);
      ELSE person := public.import_cited_associate(p_group_id, r);
      END IF;
      FOR c IN SELECT value FROM jsonb_array_elements(COALESCE(r->'cells', '[]'::jsonb)) LOOP
        item := NULL;
        IF c ? 'itemId' THEN
          SELECT * INTO item FROM public.control_items WHERE id = (c->>'itemId')::uuid AND group_id = p_group_id;
        ELSE
          SELECT * INTO item FROM public.control_items
          WHERE group_id = p_group_id AND public.import_name_key(name) = public.import_name_key(c->>'item');
        END IF;
        IF item.id IS NULL THEN raise exception '%', public.err('item_nao_encontrado_2', jsonb_build_array(c->>'item')); END IF;
        cur := NULL;
        SELECT * INTO cur FROM public.control_statuses
        WHERE item_id = item.id AND (associate_id = person OR relative_id = relative);
        status := (c->>'status')::public.control_status;
        keeps := status IS NULL OR status = 'ok';
        BEGIN
          -- `vazio`: sem situação no item (apaga a que houver, inclusive a inicial do cadastro)
          IF (c->>'clear')::boolean THEN
            IF person IS NOT NULL THEN PERFORM public.control_status_clear(person, item.id);
            ELSE PERFORM public.control_status_clear_relative(relative, item.id);
            END IF;
          ELSIF person IS NOT NULL THEN
            PERFORM public.control_status_set(person, item.id, status,
              COALESCE(
                public.import_date(c, 'statusDate'),
                CASE
                  WHEN item.value_kind = 'data_etapa' AND status = 'ok' THEN cur.status_date
                  WHEN status IS NOT DISTINCT FROM cur.status THEN cur.status_date
                END
              ),
              CASE WHEN c ? 'validUntil' THEN public.import_date(c, 'validUntil')
                WHEN item.value_kind = 'data' AND keeps THEN cur.valid_until END,
              COALESCE(public.import_text(c, 'note'), cur.note),
              COALESCE((c->>'year')::int, CASE WHEN keeps THEN cur.value_year END));
          ELSE
            PERFORM public.control_status_set_relative(relative, item.id, status,
              COALESCE(
                public.import_date(c, 'statusDate'),
                CASE
                  WHEN item.value_kind = 'data_etapa' AND status = 'ok' THEN cur.status_date
                  WHEN status IS NOT DISTINCT FROM cur.status THEN cur.status_date
                END
              ),
              CASE WHEN c ? 'validUntil' THEN public.import_date(c, 'validUntil')
                WHEN item.value_kind = 'data' AND keeps THEN cur.valid_until END,
              COALESCE(public.import_text(c, 'note'), cur.note),
              COALESCE((c->>'year')::int, CASE WHEN keeps THEN cur.value_year END));
          END IF;
        EXCEPTION WHEN OTHERS THEN
          raise exception '%', public.err('item_com_erro', jsonb_build_array(item.name, SQLERRM));
        END;
        cells := cells + 1;
      END LOOP;
      people := people + 1;
    EXCEPTION WHEN OTHERS THEN
      raise exception '%', public.err('controle_csv_linha', jsonb_build_array(line, SQLERRM));
    END;
  END LOOP;
  RETURN jsonb_build_object('updated', people, 'cells', cells);
END;
$$;

CREATE OR REPLACE FUNCTION public.import_functions(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  person uuid;
  section_id uuid;
  kind public.associate_function_kind;
  f public.associate_functions%rowtype;
  new_id uuid;
  created int := 0;
  updated int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person := public.import_cited_associate(p_group_id, r);
      kind := (r->>'kind')::public.associate_function_kind;
      section_id := case when public.import_text(r, 'section') is not null then public.import_section_by_name(p_group_id, public.import_text(r, 'section')) end;
      if r ? 'functionId' then
        select * into f from public.associate_functions where id = (r->>'functionId')::uuid and associate_id = person;
        if f.id is null then raise exception 'funcao_nao_encontrada'; end if;
        perform public.associates_update_function(f.id, f.kind, f.section_id, coalesce(public.import_text(r, 'title'), f.title),
          coalesce(public.import_date(r, 'started'), f.started_on), coalesce(public.import_date(r, 'ended'), f.ended_on),
          coalesce((r->>'elected')::boolean, f.elected));
        updated := updated + 1;
      else
        new_id := public.associates_add_function(person, kind, public.import_text(r, 'title'), public.import_date(r, 'started'),
          section_id, coalesce((r->>'elected')::boolean, false));
        if public.import_date(r, 'ended') is not null then
          perform public.associates_update_function(new_id, kind, section_id, public.import_text(r, 'title'), public.import_date(r, 'started'),
            public.import_date(r, 'ended'), coalesce((r->>'elected')::boolean, false));
        end if;
        created := created + 1;
      end if;
    exception when others then
      raise exception '%', public.err('funcoes_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_life(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  x jsonb;
  line int;
  person uuid;
  old record;
  people int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person := public.import_cited_associate(p_group_id, r);

      if r ? 'periods' then
        for old in select id from public.associate_life_periods where associate_id = person loop
          perform public.life_period_delete(old.id);
        end loop;
        if jsonb_array_length(r->'periods') > 0 then perform public.life_periods_add(person, r->'periods', 'planilha'); end if;
      end if;

      if r ? 'exclusions' then
        for old in select id from public.associate_life_exclusions where associate_id = person loop
          perform public.life_exclusion_delete(old.id);
        end loop;
        for x in select value from jsonb_array_elements(r->'exclusions') loop
          perform public.life_exclusion_save(person, null, (x->>'started_on')::date, (x->>'ended_on')::date, x->>'reason', x->>'note');
        end loop;
      end if;

      if r ? 'events' then
        for old in select id from public.associate_life_events where associate_id = person loop
          perform public.life_event_delete(old.id);
        end loop;
        for x in select value from jsonb_array_elements(r->'events') loop
          perform public.life_event_save(person, null, (x->>'date')::date, x->>'title', x->>'description');
        end loop;
      end if;

      if r ? 'stars' then
        for old in select star from public.associate_stars where associate_id = person loop
          perform public.life_star_deliver(person, old.star, null);
          perform public.life_star_set_branch(person, old.star, null);
        end loop;
        for x in select value from jsonb_array_elements(r->'stars') loop
          if public.import_text(x, 'branch') is not null then
            perform public.life_star_set_branch(person, (x->>'star')::int, (x->>'branch')::public.scout_branch);
          end if;
          if public.import_text(x, 'delivered') is not null then
            perform public.life_star_deliver(person, (x->>'star')::int, (x->>'delivered')::date);
          end if;
        end loop;
      end if;

      if r ? 'notes' then perform public.life_notes_set(person, r->>'notes'); end if;
      people := people + 1;
    exception when others then
      raise exception '%', public.err('vida_escoteira_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  return jsonb_build_object('people', people);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_people(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  a public.associates%rowtype;
  person_id uuid;
  branch public.scout_branch;
  section_id uuid;
  patrol_id uuid;
  created int := 0;
  updated int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      person_id := public.import_find_associate(p_group_id, (r->>'id')::uuid, r->>'name', public.import_date(r, 'birth'));

      if person_id is null then
        branch := (r->>'branch')::public.scout_branch;
        if branch is null then raise exception 'ramo_e_obrigatorio_para_cadastrar'; end if;
        section_id := case when public.import_text(r, 'section') is not null then public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
        patrol_id := case when section_id is not null and public.import_text(r, 'patrol') is not null then public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
        perform public.import_set_id('associates', (r->>'presetId')::uuid);
        person_id := public.associates_create(p_group_id, r->>'name', branch, section_id, patrol_id,
          public.import_date(r, 'birth'), public.import_date(r, 'promise'), public.import_date(r, 'joined'), public.import_text(r, 'notes'));
        perform public.import_set_id('associates', null);
        if public.import_text(r, 'nickname') is not null or r ? 'registration' then
          select * into a from public.associates where id = person_id;
          perform public.associates_update(person_id, a.name, a.birth_date, a.promise_date, a.joined_on, a.notes,
            coalesce((r->>'registration')::public.associate_registration, a.registration), public.import_text(r, 'nickname'));
        end if;
        if r ? 'definitiveOn' then
          update public.associates set definitive_on = case when registration = 'definitivo' then public.import_date(r, 'definitiveOn') end
          where id = person_id;
        end if;
        if public.import_date(r, 'transitionStarted') is not null and r->>'situation' is distinct from 'desligado' then
          perform public.associates_set_transition(person_id, public.import_date(r, 'transitionStarted'));
        end if;
        if r->>'situation' = 'desligado' then
          perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
        end if;
        created := created + 1;
        continue;
      end if;

      select * into a from public.associates where id = person_id;
      branch := coalesce((r->>'branch')::public.scout_branch, a.branch);
      -- Seção e patrulha: a pré-visualização sempre manda as duas chaves (null = sem); sem a chave, ficam as atuais.
      section_id := case
        when not r ? 'section' then a.section_id
        when public.import_text(r, 'section') is null then null
        else public.import_section(p_group_id, branch, public.import_text(r, 'section')) end;
      patrol_id := case
        when not r ? 'patrol' then a.patrol_id
        when public.import_text(r, 'patrol') is null or section_id is null then null
        else public.import_patrol(section_id, public.import_text(r, 'patrol')) end;
      perform public.associates_update(person_id,
        coalesce(public.import_text(r, 'name'), a.name),
        coalesce(public.import_date(r, 'birth'), a.birth_date),
        coalesce(public.import_date(r, 'promise'), a.promise_date),
        coalesce(public.import_date(r, 'joined'), a.joined_on),
        coalesce(public.import_text(r, 'notes'), a.notes),
        coalesce((r->>'registration')::public.associate_registration, a.registration),
        coalesce(public.import_text(r, 'nickname'), a.nickname),
        branch, section_id, patrol_id);
      if r ? 'definitiveOn' then
        update public.associates set definitive_on = case when registration = 'definitivo' then public.import_date(r, 'definitiveOn') end
        where id = person_id;
      end if;
      -- Com uma única movimentação (a entrada do cadastro), ela acompanha a data de entrada corrigida.
      if public.import_date(r, 'joined') is not null
        and (select count(*) from public.associate_movements where associate_id = person_id) = 1 then
        update public.associate_movements set movement_date = public.import_date(r, 'joined')
        where associate_id = person_id and kind = 'entrada' and movement_date <> public.import_date(r, 'joined');
      end if;
      if public.import_date(r, 'transitionStarted') is not null
        and public.import_date(r, 'transitionStarted') is distinct from a.transition_started_on then
        perform public.associates_set_transition(person_id, public.import_date(r, 'transitionStarted'));
      end if;
      if r->>'situation' = 'desligado' and a.active then
        perform public.associates_leave(person_id, public.import_date(r, 'left'), public.import_text(r, 'leftReason'));
      end if;
      updated := updated + 1;
    exception when others then
      raise exception '%', public.err('pessoas_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_relatives(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  youth uuid;
  rel_assoc uuid;
  rel public.relatives%rowtype;
  link public.relative_links%rowtype;
  total int;
  kinship public.relative_kinship;
  note text;
  created int := 0;
  updated int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      youth := public.import_cited_associate(p_group_id, r);
      kinship := (r->>'kinship')::public.relative_kinship;
      note := public.import_text(r, 'kinshipNote');
      rel_assoc := null;
      if r ? 'relativeAssociateId' then
        select id into rel_assoc from public.associates where id = (r->>'relativeAssociateId')::uuid and group_id = p_group_id;
        if rel_assoc is null then raise exception 'associado_do_familiar_nao_encontrado'; end if;
      elsif public.import_text(r, 'relativeAssociate') is not null then
        rel_assoc := public.import_find_associate(p_group_id, null, public.import_text(r, 'relativeAssociate'), null);
        if rel_assoc is null then raise exception '%', public.err('associado_nao_encontrado', jsonb_build_array(public.import_text(r, 'relativeAssociate'))); end if;
      end if;

      rel := null;
      if r ? 'relativeId' then
        select * into rel from public.relatives where id = (r->>'relativeId')::uuid and group_id = p_group_id;
        if rel.id is null then raise exception 'familiar_nao_encontrado'; end if;
      else
        select count(*) into total from public.relatives
        where group_id = p_group_id and public.import_name_key(name) = public.import_name_key(r->>'relative');
        if total > 1 then raise exception '%', public.err('ha_familiares_no_app', jsonb_build_array(total, r->>'relative')); end if;
        select * into rel from public.relatives
        where group_id = p_group_id and public.import_name_key(name) = public.import_name_key(r->>'relative');
        if rel.id is null and rel_assoc is not null then
          select * into rel from public.relatives where group_id = p_group_id and associate_id = rel_assoc order by created_at limit 1;
        end if;
      end if;

      if rel.id is null then
        rel.id := public.relatives_create(youth, r->>'relative', kinship, note, coalesce((r->>'legal')::boolean, false),
          coalesce((r->>'financial')::boolean, false), rel_assoc);
        if public.import_text(r, 'notes') is not null then
          perform public.relatives_rename(rel.id, r->>'relative', rel_assoc, public.import_text(r, 'notes'));
        end if;
        created := created + 1;
        continue;
      end if;

      select * into link from public.relative_links where associate_id = youth and relative_id = rel.id;
      if link.id is null then
        perform public.relatives_link(youth, rel.id, kinship, note, coalesce((r->>'legal')::boolean, false), coalesce((r->>'financial')::boolean, false));
        created := created + 1;
      else
        perform public.relatives_update_link(link.id, kinship,
          coalesce(note, case when kinship = link.kinship then link.kinship_note end),
          coalesce((r->>'legal')::boolean, link.legal), coalesce((r->>'financial')::boolean, link.financial));
        updated := updated + 1;
      end if;
      if (rel_assoc is not null and rel_assoc is distinct from rel.associate_id)
        or (public.import_text(r, 'notes') is not null and public.import_text(r, 'notes') is distinct from rel.notes) then
        perform public.relatives_rename(rel.id, rel.name, coalesce(rel_assoc, rel.associate_id), coalesce(public.import_text(r, 'notes'), rel.notes));
      end if;
    exception when others then
      raise exception '%', public.err('responsaveis_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  return jsonb_build_object('created', created, 'updated', updated);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_sections(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  branch public.scout_branch;
  section_id uuid;
  patrol_id uuid;
  current_active boolean;
  current_name text;
  changed int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      branch := (r->>'branch')::public.scout_branch;
      section_id := public.import_section(p_group_id, branch, public.import_text(r, 'section'));
      if public.import_text(r, 'patrol') is not null then
        patrol_id := public.import_patrol(section_id, public.import_text(r, 'patrol'));
        if r ? 'active' then
          select active, name into current_active, current_name from public.patrols where id = patrol_id;
          if current_active is distinct from (r->>'active')::boolean then
            perform public.update_patrol(patrol_id, current_name, (r->>'active')::boolean);
          end if;
        end if;
      elsif r ? 'active' then
        select active, name into current_active, current_name from public.sections where id = section_id;
        if current_active is distinct from (r->>'active')::boolean then
          perform public.update_section(section_id, current_name, (r->>'active')::boolean);
        end if;
      end if;
      changed := changed + 1;
    exception when others then
      raise exception '%', public.err('secoes_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  return jsonb_build_object('rows', changed);
end;
$$;

CREATE OR REPLACE FUNCTION public.life_associate_for_edit(p_associate_id uuid) RETURNS public.associates
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'associados:editar-vida-escoteira') then
    raise exception 'associado_nao_encontrado_ou_sem_permissao';
  end if;
  return a;
end;
$$;

CREATE OR REPLACE FUNCTION public.my_group_ids(p_check text) RETURNS uuid[]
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
    when 'finance_people' then public.can_read_finance(m.group_id) or public.has_permission(m.group_id, 'mensalidades:ver')
      or public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'reconcile' then public.has_permission(m.group_id, 'extrato:conciliar')
    when 'read_receipts' then public.has_permission(m.group_id, 'recibos:ver')
    when 'read_fees' then public.has_permission(m.group_id, 'mensalidades:ver')
    when 'read_debtors' then public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'publish_finance' then public.has_permission(m.group_id, 'site:publicar-contas')
    when 'member' then true
  end;
$$;

CREATE OR REPLACE FUNCTION public.associate_provisional_due_on(p_associate_id uuid) RETURNS date
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  -- Prazo do registro provisório: "Validade do registro" (gravada na entrada com a nota "provisório", editável no
  -- Controle de dados); sem ela, a última entrada + 30 dias; sem entrada, a criação + 30. Só a data, para quem vê a pessoa.
  select coalesce(
    (select max(s.valid_until) from public.control_statuses s join public.control_items i on i.id = s.item_id
      where s.associate_id = p_associate_id and i.active and i.value_kind = 'data'
        and lower(trim(i.name)) = 'validade do registro'),
    (select max(m.movement_date) from public.associate_movements m
      where m.associate_id = p_associate_id and m.kind = 'entrada') + 30,
    (select (a.created_at at time zone 'America/Sao_Paulo')::date + 30 from public.associates a where a.id = p_associate_id))
  where exists (select 1 from public.associate_rows r where r.id = p_associate_id);
$$;

CREATE OR REPLACE FUNCTION public.registration_renewal_review(p_id uuid, p_decision text, p_validity date, p_year integer, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare review public.registration_renewal_reviews;
declare snapshot jsonb;
declare snapshot_item_id uuid;
begin
  select * into review from public.registration_renewal_reviews where id = p_id for update;
  if not found or not public.has_permission(review.group_id, 'associados:revisar-cadastro') then
    raise exception 'renovacao_nao_encontrada_ou_sem_permissao';
  end if;
  if review.decision is not null then raise exception 'esta_renovacao_ja_foi_revisada'; end if;
  if p_decision is null or p_decision not in ('accept', 'correct', 'undo') then raise exception 'escolha_a_decisao'; end if;

  perform 1 from public.control_statuses
  where associate_id = review.associate_id and item_id in (review.validity_item_id, review.year_item_id)
  order by item_id for update;
  if p_decision = 'undo' then
    if public.control_status_snapshot(review.associate_id, review.validity_item_id) is distinct from review.next_validity
      or public.control_status_snapshot(review.associate_id, review.year_item_id) is distinct from review.next_year then
      raise exception 'a_ficha_mudou_depois_da_renovacao_confira_os_valores_atuais';
    end if;
    if nullif(trim(p_reason), '') is null then raise exception 'informe_o_motivo_para_desfazer'; end if;
    for snapshot_item_id, snapshot in
      select review.validity_item_id, review.previous_validity
      union all
      select review.year_item_id, review.previous_year
    loop
      if snapshot is null then
        delete from public.control_statuses where associate_id = review.associate_id and item_id = snapshot_item_id;
      else
        update public.control_statuses set status = (snapshot->>'status')::public.control_status,
          status_date = (snapshot->>'status_date')::date, valid_until = (snapshot->>'valid_until')::date,
          value_year = (snapshot->>'value_year')::integer, note = snapshot->>'note', updated_at = now(), updated_by = auth.uid()
        where associate_id = review.associate_id and item_id = snapshot_item_id;
      end if;
    end loop;
  elsif p_decision = 'correct' then
    if p_validity is null or p_year is null or p_year not between 1900 and 2100 then
      raise exception 'informe_a_validade_e_o_ano_base';
    end if;
    perform public.control_status_set(review.associate_id, review.validity_item_id, 'ok', current_date, p_validity, null, null);
    perform public.control_status_set(review.associate_id, review.year_item_id, 'ok', current_date, null, null, p_year);
  end if;

  update public.registration_renewal_reviews set decision = p_decision, reviewed_at = now(), reviewed_by = auth.uid()
  where id = review.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (review.group_id, auth.uid(), 'associate.registration_reviewed', 'associate', review.associate_id::text,
    jsonb_build_object('entry_id', review.entry_id, 'review_id', review.id, 'decision', p_decision, 'reason', p_reason,
      'validity', public.control_status_snapshot(review.associate_id, review.validity_item_id),
      'base_year', public.control_status_snapshot(review.associate_id, review.year_item_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.relatives_check_associate(p_associate_id uuid) RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.has_permission(a.group_id, 'associados:editar-cadastro') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.branch = 'adulto' then raise exception 'so_jovens_tem_familiares'; end if;
  return a.group_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.relatives_rename(p_relative_id uuid, p_name text, p_relative_associate_id uuid, p_notes text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.relatives%rowtype; clean_name text;
begin
  select * into r from public.relatives where id = p_relative_id for update;
  if r.id is null or not public.has_permission(r.group_id, 'associados:editar-cadastro') then raise exception 'familiar_nao_encontrado_ou_sem_permissao'; end if;
  clean_name := public.relatives_check_details(r.group_id, p_name, p_relative_associate_id, p_notes);
  if exists (select 1 from public.relative_links where relative_id = r.id and associate_id = p_relative_associate_id) then
    raise exception 'o_jovem_nao_pode_ser_familiar_de_si_mesmo';
  end if;
  update public.relatives set name = clean_name, associate_id = p_relative_associate_id, notes = nullif(trim(p_notes), ''), updated_at = now()
  where id = r.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (r.group_id, auth.uid(), 'relative.updated', 'relative', r.id::text,
    jsonb_build_object('before', jsonb_build_object('name', r.name, 'associate_id', r.associate_id, 'notes', r.notes),
      'after', jsonb_build_object('name', clean_name, 'associate_id', p_relative_associate_id, 'notes', nullif(trim(p_notes), ''))));
end;
$$;

CREATE OR REPLACE FUNCTION public.relatives_set_financial(p_link_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  l public.relative_links;
  previous uuid;
  before_state jsonb;
begin
  select * into l from public.relative_links where id = p_link_id for update;
  if l.id is null or not public.has_permission(l.group_id, 'associados:editar-cadastro') then raise exception 'vinculo_nao_encontrado_ou_sem_permissao'; end if;
  if l.financial and not exists (
    select 1 from public.associates where id = l.associate_id and branch = 'pioneiro'
  ) then return; end if;
  select id into previous from public.relative_links where associate_id = l.associate_id and financial;
  before_state := public.relative_link_snapshot(l.id);
  update public.relative_links set financial = not l.financial where id = l.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (l.group_id, auth.uid(), 'relative.link_updated', 'associate', l.associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.relative_link_snapshot(l.id),
      'previous_financial', case when previous is null then null
        else (select r.name from public.relative_links x join public.relatives r on r.id = x.relative_id where x.id = previous) end));
end;
$$;

CREATE OR REPLACE FUNCTION public.relatives_unlink(p_link_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare l public.relative_links%rowtype; before_state jsonb; removed boolean := false;
begin
  select * into l from public.relative_links where id = p_link_id for update;
  if l.id is null or not public.has_permission(l.group_id, 'associados:editar-cadastro') then raise exception 'vinculo_nao_encontrado_ou_sem_permissao'; end if;
  before_state := public.relative_link_snapshot(l.id);
  delete from public.relative_links where id = l.id;
  if not exists (select 1 from public.relative_links where relative_id = l.relative_id)
     and not exists (select 1 from public.control_statuses s
                     left join public.control_item_audiences a on a.item_id = s.item_id and a.audience = 'responsavel'
                     where s.relative_id = l.relative_id and (s.note is not null or a.initial_status is distinct from s.status)) then
    delete from public.relatives where id = l.relative_id;
    removed := true;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (l.group_id, auth.uid(), 'relative.unlinked', 'associate', l.associate_id::text, before_state || jsonb_build_object('relative_deleted', removed));
end;
$$;

CREATE OR REPLACE FUNCTION public.relatives_update_link(p_link_id uuid, p_kinship public.relative_kinship, p_kinship_note text, p_legal boolean, p_financial boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare l public.relative_links%rowtype; clean_note text; before_state jsonb;
begin
  select * into l from public.relative_links where id = p_link_id for update;
  if l.id is null or not public.has_permission(l.group_id, 'associados:editar-cadastro') then raise exception 'vinculo_nao_encontrado_ou_sem_permissao'; end if;
  clean_note := public.relatives_check_kinship(p_kinship, p_kinship_note);
  before_state := public.relative_link_snapshot(l.id);
  update public.relative_links set kinship = p_kinship, kinship_note = clean_note, legal = coalesce(p_legal, false), financial = coalesce(p_financial, false)
  where id = l.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (l.group_id, auth.uid(), 'relative.link_updated', 'associate', l.associate_id::text,
    jsonb_build_object('before', before_state, 'after', public.relative_link_snapshot(l.id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.section_delete(p_section_id uuid, p_target_id uuid DEFAULT NULL::uuid, p_functions text DEFAULT 'ambas'::text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  origin public.sections%rowtype;
  target public.sections%rowtype;
  links jsonb;
  has_links boolean;
  discarded bigint := 0;
  origin_area uuid;
  target_area uuid;
  patrol_map jsonb := '{}'::jsonb;
  assoc_patrols jsonb;
  p record;
  same_name uuid;
  dropped_functions jsonb := '[]'::jsonb;
begin
  if p_functions not in ('ambas', 'anterior') then raise exception 'escolha_o_que_fazer_com_as_funcoes_repetidas'; end if;
  select * into origin from public.sections where id = p_section_id;
  if origin.id is null or not public.has_permission(origin.group_id, 'associados:configurar') then
    raise exception 'secao_nao_encontrada_ou_sem_permissao';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('section_delete:' || origin.group_id::text, 0));

  links := public.section_link_counts(origin.id);
  select exists (select 1 from jsonb_each_text(links) where value::bigint > 0) into has_links;

  if p_target_id is not null then
    select * into target from public.sections where id = p_target_id;
    if target.id is null or target.group_id <> origin.group_id then raise exception 'secao_de_destino_nao_encontrada'; end if;
    if target.id = origin.id then raise exception 'escolha_outra_secao_como_destino'; end if;
    if target.branch <> origin.branch then raise exception '%', public.err('o_destino_precisa_ser_do_mesmo_ramo', jsonb_build_array(origin.branch)); end if;
    if not target.active then raise exception 'a_secao_de_destino_esta_inativa_reative_a_antes'; end if;
  elsif has_links then
    raise exception '%', public.err('a_secao_tem_vinculos_escolha_a_secao_que_vai_recebe_los', jsonb_build_array(origin.name));
  end if;

  if target.id is not null then
    -- Associados e equipes: a chave (patrol_id, section_id) obriga a soltar a equipe, mover e religar.
    select coalesce(jsonb_object_agg(id, patrol_id), '{}'::jsonb) into assoc_patrols
    from public.associates where section_id = origin.id and patrol_id is not null;
    update public.associates set patrol_id = null where section_id = origin.id and patrol_id is not null;
    update public.associates set section_id = target.id, updated_at = now() where section_id = origin.id;
    for p in select id, name from public.patrols where section_id = origin.id loop
      select id into same_name from public.patrols where section_id = target.id and lower(name) = lower(p.name);
      if same_name is null then
        update public.patrols set section_id = target.id where id = p.id;
        patrol_map := patrol_map || jsonb_build_object(p.id::text, p.id);
      else
        update public.associate_moves set to_patrol_id = same_name where to_patrol_id = p.id;
        patrol_map := patrol_map || jsonb_build_object(p.id::text, same_name);
      end if;
    end loop;
    update public.associates a set patrol_id = (patrol_map ->> (assoc_patrols ->> a.id::text))::uuid
    where assoc_patrols ? a.id::text;
    delete from public.patrols where section_id = origin.id;

    if p_functions = 'anterior' then
      select coalesce(jsonb_agg(to_jsonb(f) - 'group_id'), '[]'::jsonb) into dropped_functions
      from public.associate_functions f where f.id in (select public.section_function_conflicts(origin.id, target.id));
      delete from public.associate_functions where id in (select (x ->> 'id')::uuid from jsonb_array_elements(dropped_functions) x);
    end if;
    update public.associate_functions set section_id = target.id where section_id = origin.id;
    update public.associate_moves set from_section_id = target.id where from_section_id = origin.id;
    update public.associate_moves set to_section_id = target.id where to_section_id = origin.id;

    -- Frequência: marca repetida no mesmo sábado, fica a do destino.
    delete from public.attendance_youth_marks o where o.section_id = origin.id
      and exists (select 1 from public.attendance_youth_marks t
                  where t.section_id = target.id and t.associate_id = o.associate_id and t.day = o.day);
    update public.attendance_youth_marks set section_id = target.id where section_id = origin.id;
    delete from public.attendance_section_off o where o.section_id = origin.id
      and exists (select 1 from public.attendance_section_off t where t.section_id = target.id and t.day = o.day);
    update public.attendance_section_off set section_id = target.id where section_id = origin.id;

    -- Ações: vínculos repetidos ficam um só; marcas em conflito, fica a do destino.
    delete from public.task_sections o where o.section_id = origin.id
      and exists (select 1 from public.task_sections t where t.section_id = target.id and t.task_id = o.task_id);
    update public.task_sections set section_id = target.id where section_id = origin.id;
    delete from public.task_event_sections o where o.section_id = origin.id
      and exists (select 1 from public.task_event_sections t where t.section_id = target.id and t.event_id = o.event_id);
    update public.task_event_sections set section_id = target.id where section_id = origin.id;
    discarded := public.section_check_conflicts(origin.id, target.id);
    delete from public.task_checks o where o.section_id = origin.id and exists (
      select 1 from public.task_checks t
      where t.section_id = target.id and t.task_id = o.task_id and t.period is not distinct from o.period
        and t.stage_id is not distinct from o.stage_id and t.associate_id is not distinct from o.associate_id);
    update public.task_checks set section_id = target.id where section_id = origin.id;
    update public.task_plan_months set service_section_id = target.id where service_section_id = origin.id;
    update public.task_space_bookings set section_id = target.id where section_id = origin.id;

    select id into origin_area from public.task_areas where section_id = origin.id;
    select id into target_area from public.task_areas where section_id = target.id;
    if origin_area is not null and target_area is not null then
      delete from public.task_responsibles o where o.area_id = origin_area
        and exists (select 1 from public.task_responsibles t where t.area_id = target_area and t.task_id = o.task_id);
      update public.task_responsibles set area_id = target_area where area_id = origin_area;
      delete from public.task_area_members o where o.area_id = origin_area
        and exists (select 1 from public.task_area_members t where t.area_id = target_area and t.associate_id = o.associate_id);
      update public.task_area_members set area_id = target_area where area_id = origin_area;
      delete from public.task_areas where id = origin_area;
    elsif origin_area is not null then
      update public.task_areas set section_id = target.id where id = origin_area;
    end if;
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (origin.group_id, auth.uid(), 'section.deleted', 'section', origin.id::text,
    jsonb_build_object('before', public.section_snapshot(origin.id), 'target_id', target.id, 'target', target.name,
      'links', links, 'discarded_checks', discarded, 'functions', p_functions, 'dropped_functions', dropped_functions));
  delete from public.sections where id = origin.id;
  return links || jsonb_build_object('discarded_checks', discarded, 'dropped_functions', jsonb_array_length(dropped_functions));
end;
$$;

CREATE OR REPLACE FUNCTION public.section_delete_preview(p_group_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_permission(p_group_id, 'associados:configurar') then raise exception 'sem_permissao_para_gerir_secoes'; end if;
  return jsonb_build_object(
    'links', coalesce((select jsonb_object_agg(s.id, public.section_link_counts(s.id))
                       from public.sections s where s.group_id = p_group_id), '{}'::jsonb),
    'conflicts', coalesce((select jsonb_object_agg(o.id::text || ':' || t.id::text, public.section_check_conflicts(o.id, t.id))
                           from public.sections o join public.sections t
                             on t.group_id = o.group_id and t.branch = o.branch and t.id <> o.id
                           where o.group_id = p_group_id), '{}'::jsonb),
    -- "origem:destino" → nomes de quem ficaria com duas funções na seção de destino
    'function_conflicts', coalesce((
      select jsonb_object_agg(pair, names) from (
        select o.id::text || ':' || t.id::text as pair,
          (select jsonb_agg(distinct a.name order by a.name) from public.section_function_conflicts(o.id, t.id) c(id)
             join public.associate_functions f on f.id = c.id join public.associates a on a.id = f.associate_id) as names
        from public.sections o join public.sections t
          on t.group_id = o.group_id and t.branch = o.branch and t.id <> o.id
        where o.group_id = p_group_id) pairs
      where names is not null), '{}'::jsonb));
end;
$$;

CREATE OR REPLACE FUNCTION public.update_patrol(p_patrol_id uuid, p_name text, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare patrol_group uuid; patrol_section uuid; before_state jsonb; clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select group_id, section_id into patrol_group, patrol_section from public.patrols where id = p_patrol_id;
  if patrol_group is null or not public.has_permission(patrol_group, 'associados:configurar') then raise exception 'patrulha_nao_encontrada_ou_sem_permissao'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'informe_um_nome_de_patrulha_com_2_a_60_caracteres'; end if;
  if exists (select 1 from public.patrols where section_id = patrol_section and lower(name) = lower(clean_name) and id <> p_patrol_id) then
    raise exception '%', public.err('ja_existe_a_patrulha_nesta_secao', jsonb_build_array(clean_name));
  end if;
  before_state := public.patrol_snapshot(p_patrol_id);
  update public.patrols set name = clean_name, active = coalesce(p_active, active), updated_at = now() where id = p_patrol_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (patrol_group, auth.uid(), 'patrol.updated', 'patrol', p_patrol_id::text,
    jsonb_build_object('before', before_state, 'after', public.patrol_snapshot(p_patrol_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.update_section(p_section_id uuid, p_name text, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare section_group uuid; before_state jsonb; clean_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  select group_id into section_group from public.sections where id = p_section_id;
  if section_group is null or not public.has_permission(section_group, 'associados:configurar') then raise exception 'secao_nao_encontrada_ou_sem_permissao'; end if;
  if char_length(clean_name) not between 2 and 60 then raise exception 'informe_um_nome_de_secao_com_2_a_60_caracteres'; end if;
  if exists (select 1 from public.sections where group_id = section_group and lower(name) = lower(clean_name) and id <> p_section_id) then
    raise exception '%', public.err('ja_existe_a_secao', jsonb_build_array(clean_name));
  end if;
  before_state := public.section_snapshot(p_section_id);
  update public.sections set name = clean_name, active = coalesce(p_active, active), updated_at = now() where id = p_section_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (section_group, auth.uid(), 'section.updated', 'section', p_section_id::text,
    jsonb_build_object('before', before_state, 'after', public.section_snapshot(p_section_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_youth_set(p_group_id uuid, p_cells jsonb, p_mark text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare changed integer := 0;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  if p_mark is not null and p_mark not in ('ok', 'f', 'fj', 'averiguar', 'na') then raise exception 'marca_de_frequencia_invalida'; end if;
  if jsonb_typeof(p_cells) <> 'array' or jsonb_array_length(p_cells) = 0 or jsonb_array_length(p_cells) > 5000 then
    raise exception 'celulas_de_frequencia_invalidas';
  end if;
  if exists (select 1 from (select distinct x.associate_id, x.section_id, x.day from jsonb_to_recordset(p_cells) as x(associate_id uuid, section_id uuid, day date)) c
      where c.associate_id is null or c.section_id is null or c.day is null or extract(isodow from c.day) <> 6
        or not exists (select 1 from public.associates a where a.id = c.associate_id and a.group_id = p_group_id
                       and a.deletion_due_on is null)
        or not exists (select 1 from public.sections s where s.id = c.section_id and s.group_id = p_group_id)) then
    raise exception 'celulas_de_frequencia_invalidas';
  end if;

  if p_mark is null then
    delete from public.attendance_youth_marks m using (select distinct x.associate_id, x.section_id, x.day from jsonb_to_recordset(p_cells) as x(associate_id uuid, section_id uuid, day date)) c
      where m.associate_id = c.associate_id and m.section_id = c.section_id and m.day = c.day;
    get diagnostics changed = row_count;
  else
    insert into public.attendance_youth_marks (group_id, associate_id, section_id, day, mark, updated_by)
      select p_group_id, c.associate_id, c.section_id, c.day, p_mark, auth.uid() from (select distinct x.associate_id, x.section_id, x.day from jsonb_to_recordset(p_cells) as x(associate_id uuid, section_id uuid, day date)) c
    on conflict (associate_id, section_id, day) do update
      set mark = excluded.mark, updated_by = excluded.updated_by, updated_at = now()
      where public.attendance_youth_marks.mark is distinct from excluded.mark;
    get diagnostics changed = row_count;
  end if;

  if changed > 0 then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.youth_set', 'attendance', p_group_id::text, jsonb_build_object(
      'mark', p_mark, 'count', changed,
      'days', (select jsonb_agg(distinct c.day order by c.day) from (select distinct x.associate_id, x.section_id, x.day from jsonb_to_recordset(p_cells) as x(associate_id uuid, section_id uuid, day date)) c),
      'sections', (select jsonb_agg(distinct s.name) from (select distinct x.associate_id, x.section_id, x.day from jsonb_to_recordset(p_cells) as x(associate_id uuid, section_id uuid, day date)) c join public.sections s on s.id = c.section_id),
      'names', (select jsonb_agg(distinct a.name) from (select distinct x.associate_id, x.section_id, x.day from jsonb_to_recordset(p_cells) as x(associate_id uuid, section_id uuid, day date)) c join public.associates a on a.id = c.associate_id)));
  end if;
  return changed;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_section_off_set(p_section_id uuid, p_day date, p_off boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s public.sections%rowtype; changed integer;
begin
  select * into s from public.sections where id = p_section_id;
  if s.id is null or not public.has_permission(s.group_id, 'frequencia:lancar') then raise exception 'secao_nao_encontrada_ou_sem_permissao'; end if;
  if p_day is null or extract(isodow from p_day) <> 6 then raise exception 'frequencia_so_aos_sabados'; end if;
  if p_off then
    insert into public.attendance_section_off (group_id, section_id, day, created_by)
      values (s.group_id, s.id, p_day, auth.uid()) on conflict do nothing;
  else
    delete from public.attendance_section_off where section_id = s.id and day = p_day;
  end if;
  get diagnostics changed = row_count;
  if changed > 0 then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (s.group_id, auth.uid(), case when p_off then 'attendance.day_off' else 'attendance.day_on' end,
      'section', s.id::text, jsonb_build_object('name', s.name, 'day', p_day));
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_adult_set(p_group_id uuid, p_cells jsonb, p_mark text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare changed integer := 0;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  if p_mark is not null and p_mark not in ('sim', 'nao', 'na') then raise exception 'marca_de_frequencia_invalida'; end if;
  if jsonb_typeof(p_cells) <> 'array' or jsonb_array_length(p_cells) = 0 or jsonb_array_length(p_cells) > 5000 then
    raise exception 'celulas_de_frequencia_invalidas';
  end if;
  if exists (select 1 from (select distinct x.session_id, x.associate_id from jsonb_to_recordset(p_cells) as x(session_id uuid, associate_id uuid)) c
      where not exists (select 1 from public.attendance_sessions s where s.id = c.session_id and s.group_id = p_group_id)
        or not exists (select 1 from public.associates a where a.id = c.associate_id and a.group_id = p_group_id
                       and a.deletion_due_on is null)) then
    raise exception 'celulas_de_frequencia_invalidas';
  end if;

  if p_mark is null then
    delete from public.attendance_adult_marks m using (select distinct x.session_id, x.associate_id from jsonb_to_recordset(p_cells) as x(session_id uuid, associate_id uuid)) c
      where m.session_id = c.session_id and m.associate_id = c.associate_id;
    get diagnostics changed = row_count;
  else
    insert into public.attendance_adult_marks (group_id, session_id, associate_id, mark, updated_by)
      select p_group_id, c.session_id, c.associate_id, p_mark, auth.uid() from (select distinct x.session_id, x.associate_id from jsonb_to_recordset(p_cells) as x(session_id uuid, associate_id uuid)) c
    on conflict (session_id, associate_id) do update
      set mark = excluded.mark, updated_by = excluded.updated_by, updated_at = now()
      where public.attendance_adult_marks.mark is distinct from excluded.mark;
    get diagnostics changed = row_count;
  end if;

  if changed > 0 then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.adult_set', 'attendance', p_group_id::text, jsonb_build_object(
      'mark', p_mark, 'count', changed,
      'sessions', (select jsonb_agg(distinct jsonb_build_object('day', s.day, 'label', s.label))
                   from (select distinct x.session_id, x.associate_id from jsonb_to_recordset(p_cells) as x(session_id uuid, associate_id uuid)) c join public.attendance_sessions s on s.id = c.session_id),
      'names', (select jsonb_agg(distinct a.name) from (select distinct x.session_id, x.associate_id from jsonb_to_recordset(p_cells) as x(session_id uuid, associate_id uuid)) c join public.associates a on a.id = c.associate_id)));
  end if;
  return changed;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_session_save(p_group_id uuid, p_id uuid, p_day date, p_label text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- rótulo sempre em maiúsculas ("CDE", "REUNIÃO DE CHEFIA"): tela, importação e PDF iguais
declare s public.attendance_sessions%rowtype; clean_label text := nullif(upper(trim(coalesce(p_label, ''))), ''); new_id uuid;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  if p_day is null then raise exception 'informe_a_data'; end if;
  if char_length(clean_label) > 40 then raise exception 'rotulo_do_lancamento_longo'; end if;
  if p_id is null then
    insert into public.attendance_sessions (group_id, day, label, position, created_by)
    values (p_group_id, p_day, clean_label,
      coalesce((select max(position) + 1 from public.attendance_sessions where group_id = p_group_id and day = p_day), 0),
      auth.uid())
    returning id into new_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.session_created', 'attendance_session', new_id::text,
      jsonb_build_object('day', p_day, 'label', clean_label));
    return new_id;
  end if;
  select * into s from public.attendance_sessions where id = p_id and group_id = p_group_id for update;
  if s.id is null then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  if s.day is not distinct from p_day and s.label is not distinct from clean_label then return s.id; end if;
  update public.attendance_sessions set day = p_day, label = clean_label,
    position = case when s.day = p_day then s.position else
      coalesce((select max(position) + 1 from public.attendance_sessions where group_id = p_group_id and day = p_day), 0) end
  where id = s.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.session_updated', 'attendance_session', s.id::text,
    jsonb_build_object('before', jsonb_build_object('day', s.day, 'label', s.label),
                       'after', jsonb_build_object('day', p_day, 'label', clean_label)));
  return s.id;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_session_save(p_group_id uuid, p_id uuid, p_day date, p_label text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- rótulo sempre em maiúsculas ("CDE", "REUNIÃO DE CHEFIA"): tela, importação e PDF iguais
declare s public.attendance_sessions%rowtype; clean_label text := nullif(upper(trim(coalesce(p_label, ''))), ''); new_id uuid;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  if char_length(clean_label) > 40 then raise exception 'rotulo_do_lancamento_longo'; end if;
  if p_id is null then
    if p_day is null then raise exception 'informe_a_data'; end if;
    insert into public.attendance_sessions (group_id, day, label, position, created_by)
    values (p_group_id, p_day, clean_label,
      coalesce((select max(position) + 1 from public.attendance_sessions where group_id = p_group_id and day = p_day), 0),
      auth.uid())
    returning id into new_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.session_created', 'attendance_session', new_id::text,
      jsonb_build_object('day', p_day, 'label', clean_label));
    return new_id;
  end if;
  select * into s from public.attendance_sessions where id = p_id and group_id = p_group_id for update;
  if s.id is null then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  p_day := coalesce(p_day, s.day);
  if s.event_id is not null and s.day is distinct from p_day then
    raise exception 'altere_a_data_no_evento';
  end if;
  if s.day is not distinct from p_day and s.label is not distinct from clean_label then return s.id; end if;
  update public.attendance_sessions set day = p_day, label = clean_label
  where id = s.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.session_updated', 'attendance_session', s.id::text,
    jsonb_build_object('before', jsonb_build_object('day', s.day, 'label', s.label),
                       'after', jsonb_build_object('day', p_day, 'label', clean_label)));
  return s.id;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_session_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s public.attendance_sessions%rowtype; marks integer;
begin
  select * into s from public.attendance_sessions where id = p_id;
  if s.id is null or not public.has_permission(s.group_id, 'frequencia:lancar') then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  select count(*) into marks from public.attendance_adult_marks where session_id = s.id;
  delete from public.attendance_sessions where id = s.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (s.group_id, auth.uid(), 'attendance.session_deleted', 'attendance_session', s.id::text,
    jsonb_build_object('before', jsonb_build_object('day', s.day, 'label', s.label), 'marks', marks));
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_session_move(p_group_id uuid, p_id uuid, p_target uuid, p_place text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s public.attendance_sessions%rowtype; t public.attendance_sessions%rowtype; ids uuid[]; at integer; next_pos integer;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  select * into s from public.attendance_sessions where id = p_id and group_id = p_group_id for update;
  select * into t from public.attendance_sessions where id = p_target and group_id = p_group_id;
  if s.id is null or t.id is null then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  if s.day <> t.day or s.id = t.id or p_place not in ('before', 'after') then
    raise exception 'ordem_de_lancamentos_invalida';
  end if;
  -- o dia sem o lançamento movido, na ordem atual; depois ele entra antes ou depois do alvo
  select array_agg(id order by position, created_at, id) into ids
    from public.attendance_sessions where group_id = p_group_id and day = s.day and id <> s.id;
  at := array_position(ids, t.id) + case when p_place = 'after' then 1 else 0 end;
  ids := ids[1:at - 1] || s.id || ids[at:];
  update public.attendance_sessions x set position = o.n - 1
    from unnest(ids) with ordinality as o(id, n)
    where x.id = o.id and x.position is distinct from o.n - 1;
  next_pos := array_position(ids, s.id) - 1;
  if next_pos = s.position then return; end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.session_moved', 'attendance_session', s.id::text,
    jsonb_build_object('day', s.day, 'before', jsonb_build_object('position', s.position + 1),
                       'after', jsonb_build_object('position', next_pos + 1)));
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_review_set(p_group_id uuid, p_youth jsonb, p_adult jsonb, p_status text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare youth integer := 0; adult integer := 0;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  if p_status not in ('para_revisar', 'revisado') then raise exception 'situacao_de_revisao_invalida'; end if;
  update public.attendance_youth_marks m set review_status = p_status
    from jsonb_array_elements(coalesce(p_youth, '[]'::jsonb)) c
    where m.group_id = p_group_id and m.associate_id = (c ->> 'associate_id')::uuid
      and m.section_id = (c ->> 'section_id')::uuid and m.day = (c ->> 'day')::date and m.review_status <> p_status;
  get diagnostics youth = row_count;
  update public.attendance_adult_marks m set review_status = p_status
    from jsonb_array_elements(coalesce(p_adult, '[]'::jsonb)) c
    where m.group_id = p_group_id and m.session_id = (c ->> 'session_id')::uuid
      and m.associate_id = (c ->> 'associate_id')::uuid and m.review_status <> p_status;
  get diagnostics adult = row_count;
  if youth + adult > 0 then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), case when p_status = 'revisado' then 'attendance.reviewed' else 'attendance.flagged' end,
      'attendance', p_group_id::text, jsonb_build_object('youth', youth, 'adult', adult));
  end if;
  return youth + adult;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_adult_areas(p_group_id uuid) RETURNS TABLE(area_id uuid, name text, short text, "position" integer, color text, associate_id uuid, members_from text, section_id uuid, member_position integer, member_order uuid[])
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  -- Áreas de seção e com membros automáticos vêm numa linha sem pessoa, com a ordem escolhida no Ações: a grade usa as
  -- funções do ano (não só as de hoje). As de lista própria, uma linha por pessoa com a posição dela.
  select a.id, a.name, a.short, a.position, a.color, m.associate_id, null::text, null::uuid, m.position, null::uuid[]
  from public.task_areas a
  join public.task_area_members m on m.area_id = a.id
  where public.has_permission(p_group_id, 'frequencia:ver') and a.group_id = p_group_id and a.section_id is null and a.members_from is null
  union all
  select a.id, a.name, a.short, a.position, a.color, null::uuid, a.members_from, a.section_id, null::integer, a.member_order
  from public.task_areas a
  where public.has_permission(p_group_id, 'frequencia:ver') and a.group_id = p_group_id
    and (a.members_from is not null or a.section_id is not null)
  order by 4, 2;
$$;

CREATE OR REPLACE FUNCTION public.import_attendance_youth(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb; v_section uuid; v_day date; v_person uuid; v_mark text;
  cells jsonb := '{}'::jsonb; chunk jsonb; marks int := 0; off int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_section := public.import_task_section(p_group_id, r);
      if v_section is null then raise exception 'informe_a_secao'; end if;
      v_day := (r->>'date')::date;
      if v_day is null or extract(isodow from v_day) <> 6 then raise exception 'frequencia_so_aos_sabados'; end if;
      v_mark := r->>'mark';
      if v_mark = 'sem_atividade' then
        perform public.attendance_section_off_set(v_section, v_day, true);
        off := off + 1;
      else
        if v_mark not in ('ok', 'f', 'fj', 'averiguar', 'na') then raise exception 'marca_de_frequencia_invalida'; end if;
        v_person := public.import_cited_associate(p_group_id, r);
        cells := jsonb_set(cells, array[v_mark], coalesce(cells->v_mark, '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('associate_id', v_person, 'section_id', v_section, 'day', v_day)));
      end if;
    exception when others then
      raise exception '%', public.err('frequencia_jovens_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  for v_mark in select jsonb_object_keys(cells) loop
    for chunk in
      select jsonb_agg(value) from (select value, (ordinality - 1) / 5000 as part
        from jsonb_array_elements(cells->v_mark) with ordinality) x group by part
    loop
      marks := marks + public.attendance_youth_set(p_group_id, chunk, v_mark);
    end loop;
  end loop;
  return jsonb_build_object('marcas', marks, 'sabados_sem_atividade', off);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_movements(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  m jsonb;
  person uuid;
  step int;
  before_state jsonb;
  people int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      person := public.import_cited_associate(p_group_id, r);
      select coalesce(jsonb_agg(jsonb_build_object('date', movement_date, 'kind', kind, 'reason', reason)
        order by movement_date, created_at), '[]') into before_state
      from public.associate_movements where associate_id = person;
      delete from public.associate_movements where associate_id = person;
      step := 0;
      for m in select value from jsonb_array_elements(r->'movements') loop
        -- created_at crescente: no mesmo dia, a ordem do arquivo decide a última
        insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by, created_at)
        values (p_group_id, person, (m->>'date')::date, (m->>'kind')::public.associate_movement_kind,
          nullif(btrim(coalesce(m->>'reason', '')), ''), auth.uid(), now() + make_interval(secs => step / 1000000.0));
        step := step + 1;
      end loop;
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'associate.movements_imported', 'associate', person::text,
        jsonb_build_object('before', before_state, 'after', r->'movements'));
      people := people + 1;
    exception when others then
      raise exception '%', public.err('movimentacoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('pessoas', people);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_attendance_config(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  done int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_para_importar_no_associados'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      if r ? 'starts' then
        perform public.attendance_period_set(p_group_id, (r->>'year')::int, public.import_date(r, 'starts'), public.import_date(r, 'ends'));
      end if;
      if r ? 'highlight' then perform public.attendance_settings_set(p_group_id, (r->>'highlight')::int); end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('frequencia_config_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('anos', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_attendance_adult(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb; v_session uuid; v_day date; v_label text; v_person uuid; v_mark text;
  cells jsonb := '{}'::jsonb; notes jsonb := '[]'::jsonb; chunk jsonb; marks int := 0; created int := 0;
begin
  if not public.can_import_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_day := (r->>'date')::date;
      if v_day is null then raise exception 'informe_a_data'; end if;
      v_label := nullif(trim(coalesce(r->>'label', '')), '');
      select s.id into v_session from public.attendance_sessions s
        where s.group_id = p_group_id and s.day = v_day
          and lower(coalesce(s.label, '')) = lower(coalesce(v_label, ''))
        order by s.position limit 1;
      if v_session is null then
        v_session := public.attendance_session_save(p_group_id, null, v_day, v_label);
        created := created + 1;
      end if;
      v_mark := nullif(r->>'mark', '');
      if v_mark is not null then
        if v_mark not in ('sim', 'nao', 'na') then raise exception 'marca_de_frequencia_invalida'; end if;
        v_person := public.import_cited_associate(p_group_id, r);
        cells := jsonb_set(cells, array[v_mark], coalesce(cells->v_mark, '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('session_id', v_session, 'associate_id', v_person)));
        -- observação vazia não muda a que está no app
        if nullif(trim(r->>'note'), '') is not null then
          if char_length(trim(r->>'note')) > 500 then raise exception 'observacao_de_frequencia_longa'; end if;
          notes := notes || jsonb_build_array(jsonb_build_object('session_id', v_session, 'associate_id', v_person, 'note', trim(r->>'note')));
        end if;
      end if;
    exception when others then
      raise exception '%', public.err('frequencia_adultos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  for v_mark in select jsonb_object_keys(cells) loop
    for chunk in
      select jsonb_agg(value) from (select value, (ordinality - 1) / 5000 as part
        from jsonb_array_elements(cells->v_mark) with ordinality) x group by part
    loop
      marks := marks + public.attendance_adult_set(p_group_id, chunk, v_mark);
    end loop;
  end loop;
  update public.attendance_adult_marks m set note = n.note, updated_by = auth.uid(), updated_at = now()
  from jsonb_to_recordset(notes) as n(session_id uuid, associate_id uuid, note text)
  where m.group_id = p_group_id and m.session_id = n.session_id and m.associate_id = n.associate_id
    and m.note is distinct from n.note;
  return jsonb_build_object('lancamentos', created, 'marcas', marks);
end;
$$;

CREATE OR REPLACE FUNCTION public.control_item_delete(p_item_id uuid) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare item public.control_items%rowtype; removed int := 0;
begin
  select * into item from public.control_items where id = p_item_id for update;
  if item.id is null or not public.has_permission(item.group_id, 'controle:configurar') then
    raise exception 'item_nao_encontrado_ou_sem_permissao';
  end if;
  select count(*) into removed from public.control_statuses where item_id = item.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (item.group_id, auth.uid(), 'control_item.deleted', 'control_item', item.id::text,
    public.control_item_snapshot(item.id) || jsonb_build_object('statuses_removed', removed));
  delete from public.control_items where id = item.id;
  perform public.control_items_renumber(item.group_id, item.directorate);
  return removed;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_period_set(p_group_id uuid, p_year integer, p_starts_on date, p_ends_on date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old public.attendance_periods%rowtype;
begin
  if not public.has_permission(p_group_id, 'frequencia:configurar') then raise exception 'sem_permissao_frequencia'; end if;
  if (p_starts_on is null) <> (p_ends_on is null)
     or (p_starts_on is not null and (p_starts_on > p_ends_on
       or extract(year from p_starts_on) <> p_year or extract(year from p_ends_on) <> p_year)) then
    raise exception 'periodo_de_frequencia_invalido';
  end if;
  select * into old from public.attendance_periods where group_id = p_group_id and year = p_year for update;
  if p_starts_on is null then
    if old.group_id is null then return; end if;
    delete from public.attendance_periods where group_id = p_group_id and year = p_year;
  else
    if old.starts_on = p_starts_on and old.ends_on = p_ends_on then return; end if;
    insert into public.attendance_periods (group_id, year, starts_on, ends_on, updated_by)
    values (p_group_id, p_year, p_starts_on, p_ends_on, auth.uid())
    on conflict (group_id, year) do update
      set starts_on = excluded.starts_on, ends_on = excluded.ends_on, updated_by = excluded.updated_by, updated_at = now();
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.period_set', 'group', p_group_id::text, jsonb_build_object(
    'year', p_year,
    'before', case when old.group_id is null then null else jsonb_build_object('starts_on', old.starts_on, 'ends_on', old.ends_on) end,
    'after', case when p_starts_on is null then null else jsonb_build_object('starts_on', p_starts_on, 'ends_on', p_ends_on) end));
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_settings_set(p_group_id uuid, p_adult_highlight_pct integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old integer;
begin
  if not public.has_permission(p_group_id, 'frequencia:configurar') then raise exception 'sem_permissao_frequencia'; end if;
  if p_adult_highlight_pct is not null and (p_adult_highlight_pct < 1 or p_adult_highlight_pct > 100) then
    raise exception 'percentual_de_frequencia_invalido';
  end if;
  select adult_highlight_pct into old from public.attendance_settings where group_id = p_group_id for update;
  if old is not distinct from p_adult_highlight_pct then return; end if;
  insert into public.attendance_settings (group_id, adult_highlight_pct, updated_by)
  values (p_group_id, p_adult_highlight_pct, auth.uid())
  on conflict (group_id) do update
    set adult_highlight_pct = excluded.adult_highlight_pct, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.settings_set', 'group', p_group_id::text,
    jsonb_build_object('before', jsonb_build_object('adult_highlight_pct', old),
                       'after', jsonb_build_object('adult_highlight_pct', p_adult_highlight_pct)));
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_absence_ack(p_group_id uuid, p_associate_id uuid, p_through_day date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old date;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  if p_through_day is null or not exists (
    select 1 from public.associates a where a.id = p_associate_id and a.group_id = p_group_id and a.deletion_due_on is null
  ) then
    raise exception 'associado_nao_encontrado_2';
  end if;
  select through_day into old from public.attendance_absence_acks where associate_id = p_associate_id for update;
  if old is not null and old >= p_through_day then return; end if;
  insert into public.attendance_absence_acks (group_id, associate_id, through_day, created_by)
  values (p_group_id, p_associate_id, p_through_day, auth.uid())
  on conflict (associate_id) do update
    set through_day = excluded.through_day, created_by = excluded.created_by, created_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.absence_ack', 'associate', p_associate_id::text,
    jsonb_build_object('through_day', p_through_day, 'before', old));
end;
$$;

CREATE OR REPLACE FUNCTION public.training_adult_for_edit(p_associate_id uuid) RETURNS public.associates
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.has_permission(a.group_id, 'formacao:editar') then raise exception 'sem_permissao_formacao'; end if;
  if a.branch <> 'adulto' or a.deletion_due_on is not null then raise exception 'formacao_so_de_adultos'; end if;
  return a;
end;
$$;

CREATE OR REPLACE FUNCTION public.training_course_price_set(p_event_id uuid, p_price_cents integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; before integer;
begin
  e := public.training_course_event(p_event_id);
  if e.id is null or not public.has_permission(e.group_id, 'formacao:editar') then raise exception 'sem_permissao_formacao'; end if;
  if p_price_cents < 0 or p_price_cents > 100000000 then raise exception 'curso_de_formacao_invalido'; end if;
  select price_cents into before from public.training_courses where event_id = e.id for update;
  if before is not distinct from p_price_cents then return; end if;
  insert into public.training_courses(event_id, group_id, price_cents, updated_by)
  values (e.id, e.group_id, p_price_cents, auth.uid())
  on conflict (event_id) do update
    set price_cents = excluded.price_cents, updated_by = excluded.updated_by, updated_at = now();
  perform public.training_audit(e.group_id, 'training.price_set', 'task_event', e.id, jsonb_build_object(
    'name', e.title,
    'before', jsonb_build_object('price_cents', before), 'after', jsonb_build_object('price_cents', p_price_cents)));
end;
$$;

CREATE OR REPLACE FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; old public.training_participations%rowtype; why text := nullif(trim(coalesce(p_reason, '')), '');
begin
  e := public.training_course_event(p_event_id);
  if e.id is null or not public.has_permission(e.group_id, 'formacao:editar') then raise exception 'sem_permissao_formacao'; end if;
  if p_status is null or p_status <> all (array['previsto', 'inscrito', 'realizado', 'nao_realizado']) then
    raise exception 'situacao_de_curso_invalida';
  end if;
  if p_status <> 'nao_realizado' then why := null;
  elsif why is null or char_length(why) > 300 then raise exception 'informe_por_que_nao_realizou';
  end if;
  select * into old from public.training_participations where event_id = e.id and associate_id = p_associate_id for update;
  if old.event_id is null and not exists (
    select 1 from public.task_people p join public.tasks t on t.id = p.task_id
    join public.associates a on a.id = p.associate_id and a.deletion_due_on is null
    where t.event_id = e.id and t.kind = 'evento' and p.associate_id = p_associate_id
  ) and not exists (
    select 1 from public.training_need_events x join public.associates a on a.id = x.associate_id and a.deletion_due_on is null
    where x.event_id = e.id and x.associate_id = p_associate_id
  ) then
    raise exception 'pessoa_fora_do_curso';
  end if;
  if coalesce(old.status, 'previsto') = p_status and old.reason is not distinct from why and coalesce(old.funded, false) = coalesce(p_funded, false) then
    return;
  end if;
  insert into public.training_participations(event_id, associate_id, group_id, status, reason, funded, updated_by)
  values (e.id, p_associate_id, e.group_id, p_status, why, coalesce(p_funded, false), auth.uid())
  on conflict (event_id, associate_id) do update
    set status = excluded.status, reason = excluded.reason, funded = excluded.funded, updated_by = excluded.updated_by, updated_at = now();
  perform public.training_audit(e.group_id, 'training.participation_set', 'associate', p_associate_id, jsonb_build_object(
    'course', e.title,
    'before', jsonb_build_object('training_status', coalesce(old.status, 'previsto'), 'reason', old.reason, 'funded', coalesce(old.funded, false)),
    'after', jsonb_build_object('training_status', p_status, 'reason', why, 'funded', coalesce(p_funded, false))));
end;
$$;

CREATE OR REPLACE FUNCTION public.training_year(p_group_id uuid, p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when public.has_permission(p_group_id, 'formacao:ver') then public.training_courses_of(p_group_id, p_year) else '[]'::jsonb end;
$$;

CREATE OR REPLACE FUNCTION public.training_board(p_group_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when public.can_read_tasks(p_group_id) or public.has_permission(p_group_id, 'formacao:ver') then jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''),
        'lines', coalesce((select jsonb_agg(jsonb_build_object('line', l.line, 'branch', l.branch, 'completed', l.completed, 'course', l.course) order by l.position)
          from public.training_lines l where l.associate_id = a.id), '[]'::jsonb),
        'needs', (select jsonb_agg(jsonb_build_object('id', n.id, 'line', n.line, 'branch', n.branch, 'level', n.level, 'title', n.title,
            'done', n.done, 'done_on', n.done_on, 'month', n.month,
            'events', coalesce((select jsonb_agg(jsonb_build_object('id', x.event_id, 'reviewed', x.reviewed) order by x.position)
              from public.training_need_events x where x.need_id = n.id), '[]'::jsonb)) order by n.position)
          from public.training_needs n where n.associate_id = a.id)) order by a.name)
      from public.associates a where a.group_id = p_group_id and a.active and a.deletion_due_on is null
        and exists (select 1 from public.training_needs n where n.associate_id = a.id)), '[]'::jsonb),
    'courses', coalesce((select jsonb_agg((c - 'price_cents') || jsonb_build_object('people',
        coalesce((select jsonb_agg(p - 'funded' - 'reason') from jsonb_array_elements(c->'people') p), '[]'::jsonb)))
      from jsonb_array_elements(public.training_courses_of(p_group_id, null)) c), '[]'::jsonb)
  ) end;
$$;

CREATE OR REPLACE FUNCTION public.associates_publication_counts(p_group_id uuid) RETURNS TABLE(youth integer, adults integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select (count(*) filter (where a.branch <> 'adulto'))::int, (count(*) filter (where a.branch = 'adulto'))::int
  from public.associates a
  where a.group_id = p_group_id and a.active and a.deletion_due_on is null
    and public.has_permission(p_group_id, 'site:publicar-contagem');
$$;

CREATE OR REPLACE FUNCTION public.associates_publication_set(p_group_id uuid, p_enabled boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old boolean;
begin
  if not public.has_permission(p_group_id, 'site:publicar-contagem') then
    raise exception 'so_o_administrador_do_associados_publica_a_contagem';
  end if;
  select associates_count into old from public.site_publication where group_id = p_group_id for update;
  if coalesce(old, false) = coalesce(p_enabled, false) then return; end if;
  insert into public.site_publication(group_id, associates_count) values (p_group_id, p_enabled)
  on conflict (group_id) do update set associates_count = excluded.associates_count, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associates_publication.set', 'group', p_group_id::text,
    jsonb_build_object('before', jsonb_build_object('associates_count', coalesce(old, false)),
                       'after', jsonb_build_object('associates_count', p_enabled)));
end;
$$;

create or replace function public.attendance_session_events(p_group_id uuid, p_year integer)
returns table(id uuid, title text, day date, session_id uuid)
language sql stable security definer set search_path to ''
as $$
  select e.id, e.title, case when not ('data' = any(e.pending_fields)) then e.starts_on end, s.id
  from public.task_events e
  join public.task_plans p on p.id = e.plan_id
  left join public.attendance_sessions s on s.event_id = e.id
  where public.has_permission(p_group_id, 'frequencia:lancar') and e.group_id = p_group_id
    and (p.year = p_year or extract(year from e.starts_on) = p_year)
  order by e.starts_on, e.title, e.id;
$$;

create or replace function public.attendance_session_link(p_group_id uuid, p_event_id uuid, p_session_id uuid)
returns uuid
language plpgsql security definer set search_path to ''
as $$
declare
  event public.task_events%rowtype;
  session public.attendance_sessions%rowtype;
  linked_id uuid;
  event_day date;
  plan_year integer;
  event_label text;
begin
  if not public.has_permission(p_group_id, 'frequencia:lancar') then raise exception 'sem_permissao_frequencia'; end if;
  select * into event from public.task_events where id = p_event_id and group_id = p_group_id for update;
  if not found then raise exception 'evento_de_frequencia_nao_encontrado'; end if;
  select id into linked_id from public.attendance_sessions where event_id = event.id;
  if linked_id is not null then
    if p_session_id is null or p_session_id = linked_id then return linked_id; end if;
    raise exception 'evento_ja_vinculado_a_frequencia';
  end if;

  event_day := case when not ('data' = any(event.pending_fields)) then event.starts_on end;
  select year into plan_year from public.task_plans where id = event.plan_id;
  event_label := left(upper(coalesce(event.short, event.title)), 40);
  if p_session_id is null then
    insert into public.attendance_sessions (group_id, day, label, event_id, event_year, position, created_by)
    values (p_group_id, event_day, event_label, event.id, plan_year,
      coalesce((select max(position) + 1 from public.attendance_sessions
        where group_id = p_group_id and day = event_day), 0), auth.uid())
    returning id into linked_id;
  else
    select * into session from public.attendance_sessions
    where id = p_session_id and group_id = p_group_id for update;
    if not found then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
    if session.event_id is not null then raise exception 'evento_ja_vinculado_a_frequencia'; end if;
    update public.attendance_sessions set event_id = event.id, event_year = plan_year,
      day = event_day, label = coalesce(session.label, event_label)
    where id = session.id returning id into linked_id;
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.session_linked', 'attendance_session', linked_id::text,
    jsonb_build_object('event_id', event.id, 'day', event_day));
  return linked_id;
end;
$$;

create or replace function public.attendance_forecast_data(p_group_id uuid, p_year integer) returns jsonb
language sql stable security definer set search_path to ''
as $$
  with enabled as (select public.is_group_member(p_group_id) as ok),
  sessions as (
    select s.id, s.day, s.label, s.position, s.date_revision, s.event_id, null::date as provisional_day
    from public.attendance_sessions s, enabled
    where enabled.ok and s.group_id = p_group_id and extract(year from s.day) = p_year
    union all
    select s.id, s.day, s.label, s.position, s.date_revision, s.event_id, p.provisional_day
    from public.attendance_provisional_sessions(p_group_id, p_year) p
    join public.attendance_sessions s on s.id = p.id
  ), adults as (
    select a.id, a.name, a.nickname, a.active, a.branch, a.section_id, a.joined_on, a.transition_started_on,
      case when a.active then null else (select max(m.movement_date) from public.associate_movements m
        where m.associate_id = a.id and m.kind = 'saida') end as left_on, '[]'::jsonb as moves, '[]'::jsonb as movements
    from public.associates a
    cross join enabled
    where enabled.ok and a.group_id = p_group_id and a.branch = 'adulto' and a.deletion_due_on is null
  )
  select jsonb_build_object(
    'sessions', coalesce((select jsonb_agg(s order by s.day, s.position, s.id) from sessions s), '[]'),
    'people', coalesce((select jsonb_agg(a) from adults a), '[]'),
    'responses', coalesce((select jsonb_agg(f) from public.attendance_adult_forecasts f
      join sessions s on s.id = f.session_id join adults a on a.id = f.associate_id), '[]'),
    'functions', coalesce((select jsonb_agg(jsonb_build_object(
      'associate_id', f.associate_id, 'kind', f.kind, 'section_id', f.section_id,
      'started_on', f.started_on, 'ended_on', f.ended_on))
      from public.associate_functions f join adults a on a.id = f.associate_id), '[]'),
    'sections', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'branch', s.branch, 'active', s.active))
      from public.sections s, enabled where enabled.ok and s.group_id = p_group_id), '[]'),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('area_id', a.id, 'name', a.name, 'short', a.short,
      'position', a.position, 'color', a.color, 'associate_id', m.associate_id, 'members_from', a.members_from,
      'section_id', a.section_id, 'member_position', m.position,
      'member_order', case when m.associate_id is null then to_jsonb(a.member_order) end))
      from public.task_areas a left join public.task_area_members m
        on m.area_id = a.id and a.members_from is null and a.section_id is null, enabled
      where enabled.ok and a.group_id = p_group_id and (a.members_from is not null or a.section_id is not null
        or m.associate_id in (select id from adults))), '[]')
  );
$$;

create or replace function public.adjustable_permissions() returns text[]
language sql immutable set search_path to ''
as $$
  select array[
    'financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos',
    'financeiro:editar-em-lote', 'financeiro:configurar', 'extrato:conciliar', 'recibos:ver', 'recibos:emitir', 'recibos:configurar',
    'mensalidades:ver', 'mensalidades:editar', 'mensalidades:configurar', 'dividas:ver', 'dividas:ver-nomes', 'dividas:editar',
    'site:publicar-contas',
    'associados:ver-lista', 'associados:ver-fichas', 'associados:ver-minha-secao', 'associados:editar-cadastro', 'associados:movimentar',
    'associados:inscrever', 'associados:revisar-cadastro', 'associados:editar-vida-escoteira', 'associados:excluir', 'associados:configurar',
    'controle:ver', 'controle:editar', 'controle:configurar', 'frequencia:ver', 'frequencia:lancar', 'frequencia:configurar',
    'formacao:ver', 'formacao:editar', 'site:publicar-contagem', 'presenca:responder-por-outros',
    'acoes:ver', 'acoes:marcar-minhas', 'acoes:marcar-todas', 'acoes:criar', 'acoes:editar-acoes', 'acoes:editar-eventos',
    'acoes:revisar-acoes', 'acoes:planejar', 'acoes:configurar',
    'espacos:reservar-para-todos', 'espacos:confirmar-reservas', 'espacos:configurar',
    'usuarios:gerenciar', 'dados:exportar', 'dados:importar'
  ];
$$;

REVOKE ALL ON FUNCTION public.associates_writes_for_review(p_group_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_import_associates(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_import_associates(p_group_id uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.associates_publication_counts(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_publication_counts(p_group_id uuid) TO authenticated;

CREATE OR REPLACE VIEW public.associate_rows WITH (security_barrier='true') AS
 SELECT a.id, a.group_id, a.name, a.branch, a.active, a.section_id, s.name AS section, a.patrol_id, p.name AS patrol,
    a.created_at, a.updated_at
   FROM public.associates a
     LEFT JOIN public.sections s ON s.id = a.section_id
     LEFT JOIN public.patrols p ON p.id = a.patrol_id
  WHERE a.deletion_due_on IS NULL
    AND (a.group_id = ANY ((SELECT public.my_group_ids('list_associates'::text))::uuid[])
      OR (a.branch = 'adulto'::public.scout_branch AND a.group_id = ANY ((SELECT public.my_group_ids('read_training'::text))::uuid[]))
      OR a.id = ANY ((SELECT public.my_section_associate_ids())::uuid[]));
CREATE OR REPLACE VIEW public.associate_function_rows WITH (security_invoker='true') AS
 SELECT f.id,
    f.group_id,
    f.associate_id,
    a.name AS associate_name,
    f.kind,
    f.title,
    f.started_on,
    f.ended_on,
    ((f.ended_on IS NULL) OR (f.ended_on > CURRENT_DATE)) AS active,
    f.created_at,
    f.section_id,
    s.name AS section,
    f.elected
   FROM ((public.associate_functions f
     JOIN public.associate_rows a ON ((a.id = f.associate_id)))
     LEFT JOIN public.sections s ON ((s.id = f.section_id)));
CREATE OR REPLACE VIEW public.associate_profile_rows WITH (security_barrier='true') AS
 SELECT r.id, r.group_id, r.name, r.branch, r.active, r.section_id, r.section, r.patrol_id, r.patrol, r.created_at, r.updated_at,
    CASE WHEN r.full_ THEN r.birth_date END AS birth_date,
    CASE WHEN r.full_ THEN r.promise_date END AS promise_date,
    CASE WHEN r.dates_ THEN r.joined_on END AS joined_on,
    CASE WHEN r.full_ THEN r.notes END AS notes,
    CASE WHEN r.dates_ AND NOT r.active THEN ( SELECT max(m.movement_date) FROM public.associate_movements m
      WHERE m.associate_id = r.id AND m.kind = 'saida'::public.associate_movement_kind) END AS left_on,
    CASE WHEN r.full_ THEN r.review_status END AS review_status,
    CASE WHEN r.dates_ THEN r.transition_started_on END AS transition_started_on,
    r.registration, r.nickname
   FROM ( SELECT a.*, s.name AS section, p.name AS patrol,
            a.group_id = ANY ((SELECT public.my_group_ids('read_associates'::text))::uuid[])
              OR a.id = ANY ((SELECT public.my_section_associate_ids())::uuid[]) AS full_,
            a.group_id = ANY ((SELECT public.my_group_ids('read_people_dates'::text))::uuid[])
              OR a.id = ANY ((SELECT public.my_section_associate_ids())::uuid[]) AS dates_
           FROM public.associates a
             LEFT JOIN public.sections s ON s.id = a.section_id
             LEFT JOIN public.patrols p ON p.id = a.patrol_id
          WHERE a.deletion_due_on IS NULL
    AND (a.group_id = ANY ((SELECT public.my_group_ids('list_associates'::text))::uuid[])
      OR (a.branch = 'adulto'::public.scout_branch AND a.group_id = ANY ((SELECT public.my_group_ids('read_training'::text))::uuid[]))
      OR a.id = ANY ((SELECT public.my_section_associate_ids())::uuid[]))) r;

drop policy if exists "members read associate functions" on public.associate_functions;
CREATE POLICY "members read associate functions" ON public.associate_functions FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_functions'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read associate movements" on public.associate_movements;
CREATE POLICY "members read associate movements" ON public.associate_movements FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_people_dates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read associate moves" on public.associate_moves;
CREATE POLICY "members read associate moves" ON public.associate_moves FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_people_dates'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read control item audiences" on public.control_item_audiences;
CREATE POLICY "members read control item audiences" ON public.control_item_audiences FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_controls'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read control items" on public.control_items;
CREATE POLICY "members read control items" ON public.control_items FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_controls'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read control statuses" on public.control_statuses;
CREATE POLICY "members read control statuses" ON public.control_statuses FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_controls'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read relative links" on public.relative_links;
CREATE POLICY "members read relative links" ON public.relative_links FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_relatives'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read relatives" on public.relatives;
CREATE POLICY "members read relatives" ON public.relatives FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_relatives'::text) AS my_group_ids)::uuid[])));
drop policy if exists "associates readers read youth attendance" on public.attendance_youth_marks;
CREATE POLICY "associates readers read youth attendance" ON public.attendance_youth_marks FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_attendance'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read section off days" on public.attendance_section_off;
CREATE POLICY "associates readers read section off days" ON public.attendance_section_off FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_attendance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "associates readers read attendance sessions" on public.attendance_sessions;
CREATE POLICY "associates readers read attendance sessions" ON public.attendance_sessions FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_attendance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "associates readers read adult attendance" on public.attendance_adult_marks;
CREATE POLICY "associates readers read adult attendance" ON public.attendance_adult_marks FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_attendance'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read attendance periods" on public.attendance_periods;
CREATE POLICY "associates readers read attendance periods" ON public.attendance_periods FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_attendance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "associates readers read attendance settings" on public.attendance_settings;
CREATE POLICY "associates readers read attendance settings" ON public.attendance_settings FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_attendance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "associates readers read absence acks" on public.attendance_absence_acks;
CREATE POLICY "associates readers read absence acks" ON public.attendance_absence_acks FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_attendance'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read training profiles" on public.training_profiles;
CREATE POLICY "associates readers read training profiles" ON public.training_profiles FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_training'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read training lines" on public.training_lines;
CREATE POLICY "associates readers read training lines" ON public.training_lines FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_training'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read training needs" on public.training_needs;
CREATE POLICY "associates readers read training needs" ON public.training_needs FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_training'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read training participations" on public.training_participations;
CREATE POLICY "associates readers read training participations" ON public.training_participations FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_training'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read training need events" on public.training_need_events;
CREATE POLICY "associates readers read training need events" ON public.training_need_events FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_training'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
drop policy if exists "associates readers read training courses" on public.training_courses;
CREATE POLICY "associates readers read training courses" ON public.training_courses FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_training'::text) AS my_group_ids)::uuid[])));

drop function if exists public.can_manage_associates(uuid);
drop function if exists public.can_write_associates(uuid);

commit;
