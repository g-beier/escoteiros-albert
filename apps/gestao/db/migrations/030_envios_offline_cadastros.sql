-- 030 — Fila sem sinal também para o material novo e o associado novo (registro rápido).
--
-- As telas do registro rápido (/rapido, lançamento, material novo, associado novo) ficam guardadas no aparelho e abrem
-- sem sinal; o que se registra nelas vai para a fila e é enviado quando a conexão volta. Os cadastros entram na mesma
-- proteção contra envio repetido da 029: a mesma chave do aparelho devolve o que já foi criado.

alter table public.client_submissions drop constraint client_submissions_kind_check;
alter table public.client_submissions
  add constraint client_submissions_kind_check check (kind in ('lancamento', 'retirada', 'material', 'associado'));

/** Quem pode registrar o tipo de envio no grupo (o mesmo papel da tela de origem). */
create function public.client_submission_allowed(p_group_id uuid, p_kind text) returns boolean
  language sql stable security definer set search_path to '' as $$
  select case p_kind
    when 'lancamento' then public.can_write_finance(p_group_id)
    when 'retirada' then public.can_edit_inventory(p_group_id)
    when 'material' then public.can_edit_inventory(p_group_id)
    when 'associado' then public.can_write_associates(p_group_id)
    else false end;
$$;
revoke all on function public.client_submission_allowed(uuid, text) from public;

create or replace function public.client_submission_result(p_group_id uuid, p_client_key uuid, p_kind text) returns text
  language sql stable security definer set search_path to '' as $$
  select s.result_id from public.client_submissions s
  where s.group_id = p_group_id and s.client_key = p_client_key and s.kind = p_kind
    and public.client_submission_allowed(p_group_id, p_kind);
$$;

create or replace function public.client_submission_record(p_group_id uuid, p_client_key uuid, p_kind text, p_result_id text)
  returns void
  language plpgsql security definer set search_path to '' as $$
begin
  if not public.client_submission_allowed(p_group_id, p_kind) then
    raise exception 'Sem permissão para registrar.' using errcode = '42501';
  end if;
  insert into public.client_submissions (group_id, client_key, kind, result_id)
  values (p_group_id, p_client_key, p_kind, p_result_id)
  on conflict (group_id, client_key) do nothing;
end;
$$;
