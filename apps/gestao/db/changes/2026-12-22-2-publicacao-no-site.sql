-- API pública do site (/publico/*): contas até o mês publicado e contagem de associados, só somas, pelo papel `anon`.
-- Nasce tudo desligado: cada Administrador publica em Configurações › Site.
begin;

CREATE TABLE IF NOT EXISTS public.site_publication (
    group_id uuid NOT NULL,
    finance_until date,
    associates_count boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT site_publication_pkey PRIMARY KEY (group_id),
    CONSTRAINT site_publication_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE,
    CONSTRAINT site_publication_month_end CHECK (extract(day from finance_until + 1) = 1)
);
ALTER TABLE public.site_publication ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "module readers read site publication" ON public.site_publication;
CREATE POLICY "module readers read site publication" ON public.site_publication FOR SELECT TO authenticated
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[]))
    OR (group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));
REVOKE ALL ON TABLE public.site_publication FROM authenticated;
GRANT SELECT ON TABLE public.site_publication TO authenticated;

-- Último mês das contas no site (nulo = nada publicado).
CREATE OR REPLACE FUNCTION public.finance_publication_set(p_group_id uuid, p_until date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old date;
begin
  if not public.can_admin_finance(p_group_id) then raise exception 'so_o_administrador_do_financeiro_publica_as_contas'; end if;
  -- só mês encerrado: o mês corrente ainda recebe lançamentos
  if p_until is not null and (extract(day from p_until + 1) <> 1
      or p_until >= date_trunc('month', now() at time zone 'America/Sao_Paulo')::date) then
    raise exception 'publique_ate_um_mes_encerrado';
  end if;
  select finance_until into old from public.site_publication where group_id = p_group_id for update;
  if old is not distinct from p_until then return; end if;
  insert into public.site_publication(group_id, finance_until) values (p_group_id, p_until)
  on conflict (group_id) do update set finance_until = excluded.finance_until, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'finance_publication.set', 'group', p_group_id::text,
    jsonb_build_object('before', jsonb_build_object('finance_until', old),
                       'after', jsonb_build_object('finance_until', p_until)));
end;
$$;
REVOKE ALL ON FUNCTION public.finance_publication_set(p_group_id uuid, p_until date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.finance_publication_set(p_group_id uuid, p_until date) TO authenticated;

-- Contagem de associados no site, ligada ou desligada.
CREATE OR REPLACE FUNCTION public.associates_publication_set(p_group_id uuid, p_enabled boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old boolean;
begin
  if not coalesce(public.associates_role_of(p_group_id) >= 'admin', false) then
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
REVOKE ALL ON FUNCTION public.associates_publication_set(p_group_id uuid, p_enabled boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.associates_publication_set(p_group_id uuid, p_enabled boolean) TO authenticated;

-- Leitura pública (API /publico/* do Gestão): as duas únicas funções do papel `anon`. Só somas, só o que foi publicado.
CREATE OR REPLACE FUNCTION public.public_finance(p_group_name text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with site as (
    select p.group_id, p.finance_until
    from public.site_publication p join public.groups g on g.id = p.group_id
    where g.name = p_group_name and p.finance_until is not null
    order by g.created_at limit 1
  ), sums as (
    select extract(year from e.entry_date)::int as year, s.category_id,
      extract(month from e.entry_date)::int as month, sum(s.amount_cents)::bigint as amount_cents
    from site
    join public.ledger_entries e on e.group_id = site.group_id and e.entry_date <= site.finance_until
    join public.entry_splits s on s.entry_id = e.id
    group by 1, 2, 3
  )
  select jsonb_build_object(
    'until', site.finance_until,
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'active', c.active,
      'code', c.code, 'kind', c.kind, 'parent_id', c.parent_id)) from public.categories c where c.group_id = site.group_id), '[]'),
    'sums', coalesce((select jsonb_agg(to_jsonb(sums)) from sums), '[]'))
  from site;
$$;
REVOKE ALL ON FUNCTION public.public_finance(p_group_name text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_finance(p_group_name text) TO anon;

CREATE OR REPLACE FUNCTION public.public_associates(p_group_name text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with site as (
    select p.group_id
    from public.site_publication p join public.groups g on g.id = p.group_id
    where g.name = p_group_name and p.associates_count
    order by g.created_at limit 1
  )
  select jsonb_build_object(
    'youth', count(a.id) filter (where a.branch <> 'adulto'),
    'adults', count(a.id) filter (where a.branch = 'adulto'))
  from site left join public.associates a on a.group_id = site.group_id and a.active and a.deletion_due_on is null
  group by site.group_id;
$$;
REVOKE ALL ON FUNCTION public.public_associates(p_group_name text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_associates(p_group_name text) TO anon;

GRANT USAGE ON SCHEMA public TO anon;

-- `anon` só alcança as duas funções acima: estas ainda herdavam o EXECUTE de PUBLIC.
REVOKE ALL ON FUNCTION public.is_group_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.control_item_create(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, public.control_value_kind, boolean, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.control_item_create(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, public.control_value_kind, boolean, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.control_item_update(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, boolean, public.control_value_kind, boolean, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.control_item_update(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, boolean, public.control_value_kind, boolean, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.audit_module(p_action text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select case
    when p_action like 'inventory.%' then 'inventario'
    when p_action like 'task%' then 'acoes'
    when split_part(p_action, '.', 1) in ('ledger_entry', 'account', 'category', 'debt', 'debt_account', 'fee', 'payment_method',
      'reconciliation', 'statement', 'statement_line', 'import_profile', 'donation_signature', 'donation_receipt', 'registration',
      'finance_publication') then 'financeiro'
    when split_part(p_action, '.', 1) in ('associate', 'associates', 'relative', 'control_status', 'control_item', 'control_items', 'section',
      'patrol', 'attendance', 'enrollment', 'associates_publication') then 'associados'
    else 'geral'
  end;
$$;

-- o papel de login do app passa a poder trocar para `anon` (bancos novos: scripts/db.mjs)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'geas_app') then grant anon to geas_app; end if;
end $$;

commit;
