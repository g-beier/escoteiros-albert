-- Anexos: tipo (campo do portal do contador), rateio opcional e limite de 3 MB; agrupar e desagrupar levam os anexos.
-- Vem depois de 2026-12-29-1. O app anterior continua funcionando (os anexos estão desligados em produção). Se houver
-- arquivo registrado com mais de 3 MB, para sem mudar nada.
begin;

alter table public.entry_attachments add column if not exists split_id uuid;
alter table public.entry_attachments add column if not exists kind text;
update public.entry_attachments a set kind = case when e.total_cents < 0 then 'pagamentos' else 'demais' end
from public.ledger_entries e where e.id = a.entry_id and a.kind is null;
alter table public.entry_attachments alter column kind set not null;
alter table public.entry_attachments drop constraint if exists entry_attachments_kind_check;
alter table public.entry_attachments add constraint entry_attachments_kind_check
  check (kind = any (array['salarios'::text, 'pagamentos'::text, 'demais'::text]));
alter table public.entry_attachments drop constraint if exists entry_attachments_size_bytes_check;
alter table public.entry_attachments add constraint entry_attachments_size_bytes_check
  check (size_bytes >= 1 and size_bytes <= 3145728);
-- Rateio retirado: o anexo sobe para o lançamento, nunca some.
alter table public.entry_attachments drop constraint if exists entry_attachments_split_id_fkey;
alter table public.entry_attachments add constraint entry_attachments_split_id_fkey
  foreign key (split_id) references public.entry_splits(id) on delete set null;
create index if not exists entry_attachments_split_idx on public.entry_attachments using btree (split_id) where split_id is not null;

drop function if exists public.add_entry_attachment(uuid, text, text, text, bigint);
CREATE OR REPLACE FUNCTION public.add_entry_attachment(p_entry_id uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes bigint, p_kind text DEFAULT NULL::text, p_split_id uuid DEFAULT NULL::uuid) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  entry_group uuid;
  path_parts record;
  object_type text := lower(btrim(coalesce(p_content_type, '')));
  object_size bigint := coalesce(p_size_bytes, 0);
  clean_name text := btrim(coalesce(p_file_name, ''));
  entry_total bigint;
  new_kind text;
  new_id uuid;
begin
  select group_id, total_cents into entry_group, entry_total from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'financeiro:lancar') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  select * into path_parts from public.attachment_path_entry(p_storage_path);
  if path_parts.group_id is distinct from entry_group or path_parts.entry_id is distinct from p_entry_id then
    raise exception 'caminho_do_anexo_invalido';
  end if;
  if clean_name = '' then raise exception 'informe_o_nome_do_arquivo'; end if;
  clean_name := left(clean_name, 200);

  if object_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif') then
    raise exception 'tipo_de_arquivo_nao_aceito_envie_pdf_jpg_png_ou_heic';
  end if;
  if object_size < 1 or object_size > 3145728 then raise exception 'o_arquivo_deve_ter_ate_3_mb'; end if;
  -- Sem tipo informado: comprovante de pagamento nas saídas, demais documentos nas entradas.
  new_kind := coalesce(p_kind, case when entry_total < 0 then 'pagamentos' else 'demais' end);
  if new_kind not in ('salarios', 'pagamentos', 'demais') then raise exception 'tipo_de_anexo_invalido'; end if;
  if p_split_id is not null and not exists (select 1 from public.entry_splits where id = p_split_id and entry_id = p_entry_id) then
    raise exception 'o_lancamento_mudou_recarregue_a_pagina';
  end if;

  insert into public.entry_attachments(group_id, entry_id, split_id, kind, storage_path, file_name, content_type, size_bytes, uploaded_by)
  values (entry_group, p_entry_id, p_split_id, new_kind, p_storage_path, clean_name, object_type, object_size, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.attachment_added', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('attachment_id', new_id, 'file_name', clean_name, 'content_type', object_type,
      'size_bytes', object_size, 'storage_path', p_storage_path, 'kind', new_kind,
      'split', (select description from public.entry_splits where id = p_split_id)));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.update_entry_attachment(p_attachment_id uuid, p_kind text, p_split_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare attachment public.entry_attachments;
begin
  select * into attachment from public.entry_attachments where id = p_attachment_id for update;
  if attachment.id is null or not public.has_permission(attachment.group_id, 'financeiro:lancar') then raise exception 'anexo_nao_encontrado_ou_sem_permissao'; end if;
  if p_kind is null or p_kind not in ('salarios', 'pagamentos', 'demais') then raise exception 'tipo_de_anexo_invalido'; end if;
  if p_split_id is not null and not exists (select 1 from public.entry_splits where id = p_split_id and entry_id = attachment.entry_id) then
    raise exception 'o_lancamento_mudou_recarregue_a_pagina';
  end if;
  if attachment.kind = p_kind and attachment.split_id is not distinct from p_split_id then return; end if;
  update public.entry_attachments set kind = p_kind, split_id = p_split_id where id = attachment.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (attachment.group_id, auth.uid(), 'ledger_entry.attachment_updated', 'ledger_entry', attachment.entry_id::text,
    jsonb_build_object('attachment_id', attachment.id, 'file_name', attachment.file_name,
      'before', jsonb_build_object('kind', attachment.kind, 'split', (select description from public.entry_splits where id = attachment.split_id)),
      'after', jsonb_build_object('kind', p_kind, 'split', (select description from public.entry_splits where id = p_split_id))));
end;
$$;

CREATE OR REPLACE FUNCTION public.merge_ledger_entries(p_group_id uuid, p_split_ids uuid[], p_entry jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  entry_ids uuid[];
  target_id uuid;
  sources uuid[];
  before jsonb;
  source uuid;
  any_to_review boolean;
  new_date date := nullif(p_entry->>'date', '')::date;
  new_name text := trim(coalesce(p_entry->>'name', ''));
  new_account uuid := nullif(p_entry->>'account_id', '')::uuid;
  new_method uuid := nullif(p_entry->>'payment_method_id', '')::uuid;
  new_notes text := nullif(trim(coalesce(p_entry->>'notes', '')), '');
begin
  select coalesce(array_agg(distinct entry_id), '{}') into entry_ids from public.entry_splits where id = any(ids);
  perform public.bulk_lock_entries(p_group_id, entry_ids);
  if cardinality(entry_ids) < 2 then raise exception 'marque_rateios_de_pelo_menos_dois_lancamentos_para_agrupar'; end if;
  if new_date is null then raise exception 'informe_a_data_do_lancamento'; end if;
  if char_length(new_name) not between 2 and 200 then raise exception 'informe_um_historico_com_2_a_200_caracteres'; end if;
  if not exists (select 1 from public.accounts where id = new_account and group_id = p_group_id and active) then raise exception 'escolha_uma_conta_ativa'; end if;
  if not exists (select 1 from public.payment_methods where id = new_method and group_id = p_group_id and active) then raise exception 'escolha_uma_forma_de_pagamento_ativa'; end if;
  if char_length(p_entry->>'document') > 60 then raise exception 'documento_no_maximo_60_caracteres'; end if;
  if char_length(new_notes) > 2000 then raise exception 'observacoes_no_maximo_2_000_caracteres'; end if;
  if exists (select 1 from public.reconciliation_links where ledger_entry_id = any(entry_ids)) then
    raise exception 'ha_lancamento_conciliado_com_o_extrato_desfaca_a_conciliacao';
  end if;

  -- continua o registro do primeiro rateio marcado (ordem de `p_split_ids`)
  select s.entry_id into target_id from public.entry_splits s where s.id = any(ids) order by array_position(p_split_ids, s.id) limit 1;
  sources := array_remove(entry_ids, target_id);

  before := public.ledger_entry_snapshot(target_id);
  select bool_or(review_status = 'para_revisar') into any_to_review from public.ledger_entries where id = any(entry_ids);
  -- O anexo de um lançamento de um rateio só passa a ser desse rateio; o de vários vale para o lançamento agrupado.
  update public.entry_attachments a set split_id = (select s.id from public.entry_splits s where s.entry_id = a.entry_id)
  where a.entry_id = any(entry_ids) and a.split_id is null
    and (select count(*) from public.entry_splits s where s.entry_id = a.entry_id) = 1;
  update public.entry_splits set entry_id = target_id where entry_id = any(sources);
  update public.entry_attachments set entry_id = target_id where entry_id = any(sources);
  foreach source in array sources loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.merged', 'ledger_entry', source::text,
      jsonb_build_object('into', target_id, 'snapshot', public.ledger_entry_snapshot(source)));
  end loop;
  delete from public.ledger_entries where id = any(sources);
  update public.ledger_entries set
    entry_date = new_date, name = new_name, account_id = new_account, payment_method_id = new_method,
    document = nullif(trim(coalesce(p_entry->>'document', '')), ''), document_filed = coalesce((p_entry->>'filed')::boolean, false), notes = new_notes,
    total_cents = (select sum(amount_cents) from public.entry_splits where entry_id = target_id),
    review_status = case when any_to_review then 'para_revisar' else review_status end,
    updated_at = now()
  where id = target_id;
  if (select total_cents from public.ledger_entries where id = target_id) = 0 then
    raise exception 'agrupados_os_rateios_somam_zero_um_lancamento_nao_pode_ter';
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'ledger_entry.updated', 'ledger_entry', target_id::text,
    jsonb_build_object('before', before, 'after', public.ledger_entry_snapshot(target_id), 'reason', 'agrupado', 'merged', to_jsonb(sources)));
  return target_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.split_ledger_entry_splits(p_group_id uuid, p_split_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  entry_ids uuid[];
  entry public.ledger_entries;
  split record;
  keep uuid;
  new_id uuid;
  before jsonb;
  created integer := 0;
begin
  select coalesce(array_agg(distinct entry_id), '{}') into entry_ids from public.entry_splits where id = any(ids);
  perform public.bulk_lock_entries(p_group_id, entry_ids);
  if exists (select 1 from public.reconciliation_links where ledger_entry_id = any(entry_ids)) then
    raise exception 'ha_lancamento_conciliado_com_o_extrato_desfaca_a_conciliacao_2';
  end if;
  if exists (select 1 from public.entry_splits where entry_id = any(entry_ids) and debt_id is not null)
    or exists (select 1 from public.debts where origin_entry_id = any(entry_ids)) then
    raise exception 'ha_lancamento_que_paga_ou_gerou_divida_desagrupe_o_no';
  end if;

  for entry in select * from public.ledger_entries where id = any(entry_ids) order by entry_date, created_at loop
    -- Fica no original o primeiro rateio não marcado; se todos foram marcados, o primeiro marcado.
    select id into keep from public.entry_splits where entry_id = entry.id order by (id = any(ids)), created_at, id limit 1;
    if (select count(*) from public.entry_splits where entry_id = entry.id and id = any(ids) and id <> keep) = 0 then continue; end if;
    before := public.ledger_entry_snapshot(entry.id);
    for split in select * from public.entry_splits where entry_id = entry.id and id = any(ids) and id <> keep order by created_at, id loop
      insert into public.ledger_entries(group_id, entry_date, name, account_id, payment_method_id, document, document_filed, total_cents,
        created_by, notes, review_status, reviewed_by, reviewed_at)
      values (entry.group_id, entry.entry_date, entry.name, entry.account_id, entry.payment_method_id, entry.document, entry.document_filed,
        split.amount_cents, auth.uid(), entry.notes, entry.review_status, entry.reviewed_by, entry.reviewed_at)
      returning id into new_id;
      update public.entry_splits set entry_id = new_id where id = split.id;
      update public.entry_attachments set entry_id = new_id where split_id = split.id;
      created := created + 1;
    end loop;
    update public.ledger_entries set total_cents = (select sum(amount_cents) from public.entry_splits where entry_id = entry.id), updated_at = now()
    where id = entry.id;
    if (select total_cents from public.ledger_entries where id = entry.id) = 0 then
      raise exception '%', public.err('o_lancamento_ficaria_com_total_zero', jsonb_build_array(entry.name));
    end if;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.updated', 'ledger_entry', entry.id::text,
      jsonb_build_object('before', before, 'after', public.ledger_entry_snapshot(entry.id), 'reason', 'desagrupado'));
  end loop;
  if created = 0 then raise exception 'marque_rateios_de_lancamentos_com_mais_de_um_rateio_para'; end if;
  return created;
end;
$$;

revoke all on function public.add_entry_attachment(uuid, text, text, text, bigint, text, uuid) from public;
grant execute on function public.add_entry_attachment(uuid, text, text, text, bigint, text, uuid) to authenticated;
revoke all on function public.update_entry_attachment(uuid, text, uuid) from public;
grant execute on function public.update_entry_attachment(uuid, text, uuid) to authenticated;

commit;
