-- 029 — Envios do registro rápido sem sinal (fila do app instalável) sem duplicar.
--
-- Sem sinal, o celular guarda o registro (lançamento rápido, retirada de material) e o reenvia quando a conexão volta.
-- Se um envio chegou ao banco mas a resposta se perdeu no caminho, o celular reenvia: cada registro da fila leva uma
-- chave própria (uuid gerado no aparelho), e a mesma chave do mesmo grupo devolve o registro já criado em vez de criar
-- outro. Só a chave, o tipo e o id do que foi criado ficam aqui; nada do conteúdo.

create table public.client_submissions (
  group_id uuid not null references public.groups(id) on delete cascade,
  client_key uuid not null,
  kind text not null check (kind in ('lancamento', 'retirada')),
  result_id text not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (group_id, client_key)
);

alter table public.client_submissions enable row level security;
-- Sem políticas: lida e gravada só pelas funções abaixo, que conferem o papel no módulo do registro.

/** Id do registro já criado com esta chave (ou null), para quem pode registrar naquele módulo. */
create function public.client_submission_result(p_group_id uuid, p_client_key uuid, p_kind text) returns text
  language sql stable security definer set search_path to '' as $$
  select s.result_id from public.client_submissions s
  where s.group_id = p_group_id and s.client_key = p_client_key and s.kind = p_kind
    and case p_kind when 'lancamento' then public.can_write_finance(p_group_id)
                    when 'retirada' then public.can_edit_inventory(p_group_id) else false end;
$$;

/** Guarda a chave do envio já gravado. Repetida (dois envios ao mesmo tempo), fica a primeira. */
create function public.client_submission_record(p_group_id uuid, p_client_key uuid, p_kind text, p_result_id text)
  returns void
  language plpgsql security definer set search_path to '' as $$
begin
  if not (case p_kind when 'lancamento' then public.can_write_finance(p_group_id)
                      when 'retirada' then public.can_edit_inventory(p_group_id) else false end) then
    raise exception 'Sem permissão para registrar.' using errcode = '42501';
  end if;
  insert into public.client_submissions (group_id, client_key, kind, result_id)
  values (p_group_id, p_client_key, p_kind, p_result_id)
  on conflict (group_id, client_key) do nothing;
end;
$$;

revoke all on function public.client_submission_result(uuid, uuid, text) from public;
revoke all on function public.client_submission_record(uuid, uuid, text, text) from public;
grant execute on function public.client_submission_result(uuid, uuid, text) to authenticated;
grant execute on function public.client_submission_record(uuid, uuid, text, text) to authenticated;
