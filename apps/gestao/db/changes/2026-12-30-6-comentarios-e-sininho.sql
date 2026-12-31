-- Ações, etapa 4 do ano único (docs/acoes/plano-ano-unico.md): comentários em ações e eventos, avisos do sininho e o CSV deles.
begin;

-- Comentários das ações e dos eventos, e o sininho (docs/acoes/plano-ano-unico.md, etapa 4) ----------------------------------

-- Conversa: um comentário é de uma ação ou de um evento; a ação que acompanha um evento usa a conversa do evento.
-- `parent_id`: resposta, num nível só. `body` nulo: apagado, mantido porque alguém respondeu. Menção no texto: @[id do associado].
CREATE TABLE IF NOT EXISTS public.task_comments (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    task_id uuid REFERENCES public.tasks(id) ON DELETE CASCADE,
    event_id uuid REFERENCES public.task_events(id) ON DELETE CASCADE,
    parent_id uuid REFERENCES public.task_comments(id) ON DELETE CASCADE,
    author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    author_associate_id uuid REFERENCES public.associates(id) ON DELETE SET NULL,
    body text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    edited_at timestamp with time zone,
    CONSTRAINT task_comments_target CHECK (num_nonnulls(task_id, event_id) = 1),
    CONSTRAINT task_comments_body CHECK (char_length(body) BETWEEN 1 AND 4000)
);
CREATE INDEX IF NOT EXISTS task_comments_task_idx ON public.task_comments USING btree (task_id) WHERE task_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS task_comments_event_idx ON public.task_comments USING btree (event_id) WHERE event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS task_comments_parent_idx ON public.task_comments USING btree (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS task_comments_group_idx ON public.task_comments USING btree (group_id);
CREATE INDEX IF NOT EXISTS task_comments_author_idx ON public.task_comments USING btree (author_id);
CREATE INDEX IF NOT EXISTS task_comments_associate_idx ON public.task_comments USING btree (author_associate_id);
ALTER TABLE public.task_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tasks readers read task_comments" ON public.task_comments;
CREATE POLICY "tasks readers read task_comments" ON public.task_comments FOR SELECT
  USING (group_id = ANY ((SELECT public.my_group_ids('read_tasks'::text))::uuid[]));
REVOKE ALL ON TABLE public.task_comments FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.task_comments FROM authenticated;
GRANT SELECT ON TABLE public.task_comments TO authenticated;

-- Avisos do sininho: um por pessoa e comentário, com o motivo mais direto. Só a própria pessoa lê os seus.
CREATE TABLE IF NOT EXISTS public.task_comment_notices (
    comment_id uuid NOT NULL REFERENCES public.task_comments(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    kind text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    PRIMARY KEY (comment_id, user_id),
    CONSTRAINT task_comment_notices_kind CHECK (kind = ANY (ARRAY['mencao', 'resposta', 'minha']))
);
CREATE INDEX IF NOT EXISTS task_comment_notices_user_idx ON public.task_comment_notices USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS task_comment_notices_group_idx ON public.task_comment_notices USING btree (group_id);
ALTER TABLE public.task_comment_notices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "people read their own comment notices" ON public.task_comment_notices;
CREATE POLICY "people read their own comment notices" ON public.task_comment_notices FOR SELECT
  USING (user_id = (SELECT auth.uid()) AND group_id = ANY ((SELECT public.my_group_ids('read_tasks'::text))::uuid[]));
REVOKE ALL ON TABLE public.task_comment_notices FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.task_comment_notices FROM authenticated;
GRANT SELECT ON TABLE public.task_comment_notices TO authenticated;

-- Quem se pode mencionar: adultos ligados a um acesso que vê as Ações.
CREATE OR REPLACE FUNCTION public.task_comment_people(p_group_id uuid) RETURNS TABLE(id uuid, name text, nickname text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select a.id, a.name, a.nickname from public.tasks_adults(p_group_id) a
  where exists (select 1 from public.memberships m
    join public.membership_permissions mp on mp.group_id = m.group_id and mp.user_id = m.user_id and mp.permission = 'acoes:ver'
    where m.group_id = p_group_id and m.associate_id = a.id)
  order by a.name;
$$;
REVOKE ALL ON FUNCTION public.task_comment_people(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_comment_people(p_group_id uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.task_comment_text(p_body text) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare body text := btrim(replace(coalesce(p_body, ''), E'\r\n', E'\n'), E' \n\t');
begin
  if body = '' then raise exception 'escreva_o_comentario'; end if;
  if char_length(body) > 4000 then raise exception 'comentario_longo_demais'; end if;
  return body;
end;
$$;
REVOKE ALL ON FUNCTION public.task_comment_text(p_body text) FROM PUBLIC;

-- Avisa quem foi mencionado, quem está na mesma sequência de respostas e quem responde pela ação ("minha", como em
-- `task_rows`); nunca o autor nem quem não vê as Ações. Na edição, só menções novas.
CREATE OR REPLACE FUNCTION public.task_comment_notify(p_comment_id uuid, p_only_mentions boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.task_comments;
begin
  select * into c from public.task_comments where id = p_comment_id;
  insert into public.task_comment_notices(comment_id, user_id, group_id, kind)
  select distinct on (x.user_id) c.id, x.user_id, c.group_id, x.kind
  from (
    select m.user_id, 'mencao' as kind, 1 as rank
    from regexp_matches(c.body, '@\[([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\]', 'g') hit
    join public.memberships m on m.group_id = c.group_id and m.associate_id = hit[1]::uuid
    union all
    select o.author_id, 'resposta', 2 from public.task_comments o
    where not p_only_mentions and o.body is not null and (o.id = c.parent_id or o.parent_id = c.parent_id)
    union all
    select m.user_id, 'minha', 3
    from public.tasks t
    join public.task_responsibles r on r.task_id = t.id
    join public.memberships m on m.group_id = c.group_id and m.associate_id is not null
    where not p_only_mentions and (t.id = c.task_id or (t.event_id = c.event_id and t.kind = 'evento'))
      and (r.associate_id = m.associate_id or exists (select 1 from public.task_area_people(c.group_id) p
        where p.associate_id = m.associate_id and (p.area_id = r.area_id or (r.service and p.area_id in (
          select ar.id from public.task_plan_months pm join public.task_areas ar on ar.section_id = pm.service_section_id
          where pm.plan_id = t.plan_id)))))
  ) x
  where x.user_id is distinct from c.author_id and exists (select 1 from public.membership_permissions mp
    where mp.group_id = c.group_id and mp.user_id = x.user_id and mp.permission = 'acoes:ver')
  order by x.user_id, x.rank
  on conflict (comment_id, user_id) do nothing;
end;
$$;
REVOKE ALL ON FUNCTION public.task_comment_notify(p_comment_id uuid, p_only_mentions boolean) FROM PUBLIC;

-- Comenta quem vê as Ações, com o ano aberto. Resposta a uma resposta entra na mesma sequência.
CREATE OR REPLACE FUNCTION public.task_comment_add(p_task_id uuid, p_event_id uuid, p_parent_id uuid, p_body text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare t public.tasks; e public.task_events; root public.task_comments; grp uuid; plan uuid; saved uuid; body text;
begin
  if p_parent_id is not null then
    select r.* into root from public.task_comments c join public.task_comments r on r.id = coalesce(c.parent_id, c.id)
    where c.id = p_parent_id for update of r;
    if root.id is null then raise exception 'comentario_nao_encontrado'; end if;
    p_task_id := root.task_id; p_event_id := root.event_id;
  elsif p_task_id is not null then
    select * into t from public.tasks where id = p_task_id;
    if t.kind = 'evento' and t.event_id is not null then p_event_id := t.event_id; p_task_id := null; end if;
  end if;
  if p_event_id is not null then
    p_task_id := null;
    select * into e from public.task_events where id = p_event_id;
    grp := e.group_id; plan := e.plan_id;
  else
    select * into t from public.tasks where id = p_task_id;
    grp := t.group_id; plan := t.plan_id;
  end if;
  if grp is null or not public.can_read_tasks(grp) then raise exception 'acao_nao_encontrada'; end if;
  perform public.task_year_check(plan);
  body := public.task_comment_text(p_body);
  insert into public.task_comments(group_id, task_id, event_id, parent_id, author_id, author_associate_id, body)
  values (grp, p_task_id, p_event_id, root.id, auth.uid(), public.tasks_my_associate(grp), body) returning id into saved;
  perform public.task_comment_notify(saved);
  -- o texto não vai para o histórico: quem apaga um comentário apaga de verdade
  perform public.tasks_audit(grp, 'task_comment.created', 'task_comment', saved,
    jsonb_build_object('title', coalesce(e.title, t.title)));
  return saved;
end;
$$;
REVOKE ALL ON FUNCTION public.task_comment_add(p_task_id uuid, p_event_id uuid, p_parent_id uuid, p_body text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_comment_add(p_task_id uuid, p_event_id uuid, p_parent_id uuid, p_body text) TO authenticated;

-- O comentário, para mudar: do próprio autor (também o que veio por CSV, sem usuário) ou, com p_moderate, da coordenação.
CREATE OR REPLACE FUNCTION public.task_comment_for_edit(p_id uuid, p_moderate boolean) RETURNS public.task_comments
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.task_comments;
begin
  select * into c from public.task_comments where id = p_id for update;
  if c.id is null or c.body is null or not public.can_read_tasks(c.group_id) then raise exception 'comentario_nao_encontrado'; end if;
  if not coalesce(c.author_id = auth.uid()
      or (c.author_id is null and c.author_associate_id = public.tasks_my_associate(c.group_id)), false)
    and not (p_moderate and public.has_permission(c.group_id,
      case when c.event_id is null then 'acoes:editar-acoes' else 'acoes:editar-eventos' end)) then
    raise exception 'so_quem_escreveu_muda_o_comentario';
  end if;
  perform public.task_year_check(coalesce((select plan_id from public.task_events where id = c.event_id),
    (select plan_id from public.tasks where id = c.task_id)));
  return c;
end;
$$;
REVOKE ALL ON FUNCTION public.task_comment_for_edit(p_id uuid, p_moderate boolean) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.task_comment_edit(p_id uuid, p_body text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.task_comments; next_body text := public.task_comment_text(p_body);
begin
  c := public.task_comment_for_edit(p_id, false);
  if c.body = next_body then return; end if;
  update public.task_comments set body = next_body, edited_at = now() where id = c.id;
  perform public.task_comment_notify(c.id, true);
  perform public.tasks_audit(c.group_id, 'task_comment.updated', 'task_comment', c.id, jsonb_build_object('title',
    coalesce((select title from public.task_events where id = c.event_id), (select title from public.tasks where id = c.task_id))));
end;
$$;
REVOKE ALL ON FUNCTION public.task_comment_edit(p_id uuid, p_body text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_comment_edit(p_id uuid, p_body text) TO authenticated;

-- Com respostas, fica o lugar ("Comentário apagado"), sem texto nem autor; sem elas, a linha some, e com ela o lugar
-- já apagado que só esperava a última resposta.
CREATE OR REPLACE FUNCTION public.task_comment_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.task_comments;
begin
  -- a raiz primeiro, como em task_comment_add: responder e apagar ao mesmo tempo não se atropelam
  perform 1 from public.task_comments r where r.id = (select coalesce(parent_id, id) from public.task_comments where id = p_id) for update;
  c := public.task_comment_for_edit(p_id, true);
  if exists (select 1 from public.task_comments where parent_id = c.id) then
    update public.task_comments set body = null, author_id = null, author_associate_id = null, edited_at = null where id = c.id;
    delete from public.task_comment_notices where comment_id = c.id;
  else
    delete from public.task_comments where id = c.id;
    delete from public.task_comments r where r.id = c.parent_id and r.body is null
      and not exists (select 1 from public.task_comments o where o.parent_id = r.id);
  end if;
  perform public.tasks_audit(c.group_id, 'task_comment.deleted', 'task_comment', c.id, jsonb_build_object('title',
    coalesce((select title from public.task_events where id = c.event_id), (select title from public.tasks where id = c.task_id))));
end;
$$;
REVOKE ALL ON FUNCTION public.task_comment_delete(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_comment_delete(p_id uuid) TO authenticated;

-- Marca como lidos os meus avisos destes comentários; sem a lista, todos. Leitura não vai para o histórico.
CREATE OR REPLACE FUNCTION public.task_comment_notices_read(p_group_id uuid, p_ids uuid[] DEFAULT NULL::uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare n int;
begin
  update public.task_comment_notices set read_at = now()
  where group_id = p_group_id and user_id = auth.uid() and read_at is null and (p_ids is null or comment_id = any(p_ids));
  get diagnostics n = row_count;
  return n;
end;
$$;
REVOKE ALL ON FUNCTION public.task_comment_notices_read(p_group_id uuid, p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_comment_notices_read(p_group_id uuid, p_ids uuid[]) TO authenticated;

-- acoes-comentarios.csv: cria os que faltam, pelo id, sem avisar ninguém; um que já existe não muda.
CREATE OR REPLACE FUNCTION public.import_task_comments(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; plan uuid; root public.task_comments; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      if exists (select 1 from public.task_comments where id = (r->>'id')::uuid) then continue; end if;
      plan := null; root := null;
      if r->>'eventId' is not null then
        select plan_id into plan from public.task_events where id = (r->>'eventId')::uuid and group_id = p_group_id;
      else
        select plan_id into plan from public.tasks where id = (r->>'taskId')::uuid and group_id = p_group_id;
      end if;
      if plan is null then raise exception 'acao_nao_encontrada'; end if;
      perform public.task_year_check(plan);
      if r->>'parentId' is not null then
        select * into root from public.task_comments where id = (r->>'parentId')::uuid and group_id = p_group_id and parent_id is null
          and task_id is not distinct from (r->>'taskId')::uuid and event_id is not distinct from (r->>'eventId')::uuid;
        if root.id is null then raise exception 'comentario_nao_encontrado'; end if;
      end if;
      insert into public.task_comments(id, group_id, task_id, event_id, parent_id, author_associate_id, body, created_at, edited_at)
      values ((r->>'id')::uuid, p_group_id, (r->>'taskId')::uuid, (r->>'eventId')::uuid, root.id,
        case when r ? 'personId' or r ? 'person' then public.import_cited_associate(p_group_id, r) end,
        case when coalesce((r->>'deleted')::boolean, false) then null else public.task_comment_text(r->>'body') end,
        (r->>'createdAt')::timestamp at time zone 'America/Sao_Paulo', (r->>'editedAt')::timestamp at time zone 'America/Sao_Paulo');
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_comentarios_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('comentários', done);
end;
$$;
REVOKE ALL ON FUNCTION public.import_task_comments(p_group_id uuid, p_rows jsonb) FROM PUBLIC;

-- Quantos comentários tem cada conversa, pela ação ou pelo evento dela (a da ação que acompanha um evento é a do evento).
CREATE OR REPLACE FUNCTION public.task_comment_counts() RETURNS TABLE(target_id uuid, comments integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    ROWS 100
    SET search_path TO ''
    AS $$
  select coalesce(event_id, task_id), count(*)::int from public.task_comments
  where body is not null and group_id = any((select public.my_group_ids('read_tasks'))::uuid[])
  group by 1;
$$;
REVOKE ALL ON FUNCTION public.task_comment_counts() FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_comment_counts() TO authenticated;

CREATE OR REPLACE VIEW public.task_event_rows WITH (security_invoker='true') AS
 SELECT e.id,
    e.group_id,
    e.plan_id,
    p.year AS plan_year,
    e.organizer_id,
    o.name AS organizer_name,
    o.short AS organizer_short,
    o.external,
    o."position" AS organizer_position,
    e.title,
    e.short,
    e.starts_on,
    e.ends_on,
    e.time_text,
    e.location,
    e.theme,
    ((NOT o.external) AND (NOT o.commemorative) AND (EXISTS ( SELECT 1
           FROM public.task_plan_months pm
          WHERE ((pm.plan_id = e.plan_id) AND ((pm.super_saturday = e.starts_on) OR (EXISTS ( SELECT 1
                   FROM public.task_event_parts pt
                  WHERE ((pt.event_id = e.id) AND (pt.starts_on = pm.super_saturday))))))))) AS super_saturday,
    e.registration_until,
    e.link,
    e.notes,
    e.created_by,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_event_sections s
          WHERE (s.event_id = e.id)), '{}'::uuid[]) AS section_ids,
    e.pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS parts,
    e.review_status,
    e.outcome,
    e.color,
    e.holiday,
    p.status AS plan_status,
    COALESCE(cc.comments, 0) AS comments
   FROM (((public.task_events e
     JOIN public.task_plans p ON ((p.id = e.plan_id)))
     JOIN public.task_organizers o ON ((o.id = e.organizer_id)))
     LEFT JOIN public.task_comment_counts() cc(target_id, comments) ON ((cc.target_id = e.id)));

CREATE OR REPLACE VIEW public.task_rows WITH (security_invoker='true') AS
 SELECT t.id,
    t.group_id,
    t.plan_id,
    p.year AS plan_year,
    t.kind,
    t.cadence,
    t.title,
    t.short,
    t.event_id,
    e.title AS event_title,
    e.short AS event_short,
    e.starts_on AS event_starts_on,
    e.ends_on AS event_ends_on,
    e.registration_until AS event_registration_until,
    e.organizer_id AS event_organizer_id,
    t.starts_on,
    t.due_on,
    t.date_text,
    t.months,
    t.remind_days,
    t.notes,
    t."position",
    t.created_by,
    t.created_at,
    t.updated_at,
    COALESCE(rs.responsibles, '[]'::jsonb) AS responsibles,
    t.unit,
    t.group_line,
    t.due_kind,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on) ORDER BY s."position") AS jsonb_agg
           FROM public.task_stages s
          WHERE (s.task_id = t.id)), '[]'::jsonb) AS stages,
    COALESCE(pe.people, '[]'::jsonb) AS people,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('code', o.indicator_code, 'name', o.label, 'merged', ( SELECT array_agg(m.code ORDER BY m.code) AS array_agg
                   FROM public.group_indicators m
                  WHERE ((m.group_id = o.group_id) AND (m.merged_into = o.indicator_code)))) ORDER BY o."position") AS jsonb_agg
           FROM public.task_origins o
          WHERE (o.task_id = t.id)), '[]'::jsonb) AS origins,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_sections s
          WHERE (s.task_id = t.id)), '{}'::uuid[]) AS section_ids,
    COALESCE(( SELECT true AS bool
           FROM public.task_responsibles mr
          WHERE ((mr.task_id = t.id) AND ((mr.associate_id = me.associate_id) OR (mr.area_id = ANY (me.areas)) OR (mr.service AND (EXISTS ( SELECT 1
                   FROM (public.task_plan_months pm
                     JOIN public.task_areas ar ON ((ar.section_id = pm.service_section_id)))
                  WHERE ((pm.plan_id = t.plan_id) AND (ar.id = ANY (me.areas))))))))
         LIMIT 1), false) AS mine,
    public.inventory_search_normalize(concat_ws(' '::text, t.title, t.short, e.title, e.short, e.theme, t.notes, ( SELECT string_agg(concat_ws(' '::text, (x.value ->> 'label'::text), (x.value ->> 'name'::text)), ' '::text) AS string_agg
           FROM jsonb_array_elements(rs.responsibles) x(value)))) AS search_text,
    t.pending_fields,
    COALESCE(e.pending_fields, '{}'::text[]) AS event_pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS event_alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS event_parts,
    t.review_status,
    e.theme AS event_theme,
    t.event_date_label,
    e.color AS event_color,
    t.color,
    p.status AS plan_status,
    t.outcome,
    t.outcome_note,
    t.outcome_on,
    e.outcome AS event_outcome,
    COALESCE(cc.comments, 0) AS comments
   FROM ((((((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     LEFT JOIN public.tasks_me() me(group_id, associate_id, areas) ON ((me.group_id = t.group_id)))
     LEFT JOIN public.task_responsibles_rows() rs(task_id, responsibles) ON ((rs.task_id = t.id)))
     LEFT JOIN public.task_people_rows() pe(task_id, people) ON ((pe.task_id = t.id)))
     LEFT JOIN public.task_comment_counts() cc(target_id, comments) ON ((cc.target_id = CASE WHEN ((t.kind = 'evento'::public.task_kind) AND (t.event_id IS NOT NULL)) THEN t.event_id ELSE t.id END)));

CREATE OR REPLACE FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  f jsonb;
  kind text;
  rows jsonb;
  result jsonb := '{}'::jsonb;
  done jsonb;
begin
  if not public.has_permission(p_group_id, 'dados:importar') then raise exception 'sem_permissao_para_importar_dados'; end if;
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then raise exception 'nada_para_importar'; end if;
  -- A carga do inventário limpa uma vez por envio (import_inventory_wipe).
  perform set_config('geas.inventory_wiped', '', true);
  perform set_config('geas.import_inactive', '', true);
  -- Durante o envio, regras novas não barram dados antigos que voltam como estavam (control_status_check).
  perform set_config('geas.importing', 'on', true);
  -- Ano das Ações já encerrado não muda por arquivo; o que chega encerrado neste envio, sim (task_year_check).
  perform set_config('geas.import_closed', coalesce((select string_agg(id::text, ',') from public.task_plans
    where group_id = p_group_id and status = 'encerrado'), ''), true);
  perform set_config('geas.import_approved', '', true);
  for f in select value from jsonb_array_elements(p_files) loop
    kind := f->>'kind';
    rows := coalesce(f->'rows', '[]'::jsonb);
    if jsonb_typeof(rows) <> 'array' then raise exception '%', public.err('linhas_invalidas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) > 50000 then raise exception '%', public.err('csv_no_maximo_50_000_linhas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) = 0 then continue; end if;
    if kind in ('acoes', 'acoes-responsaveis') then rows := public.import_task_new_areas(p_group_id, rows); end if;
    if kind in ('acoes-eventos', 'acoes') then perform public.import_task_plans(p_group_id, rows); end if;
    done := case kind
      when 'secoes' then public.import_sections(p_group_id, rows)
      when 'itens-controle' then public.import_control_items(p_group_id, rows)
      when 'pessoas' then public.import_people(p_group_id, rows)
      when 'movimentacoes' then public.import_movements(p_group_id, rows)
      when 'funcoes' then public.import_functions(p_group_id, rows)
      when 'responsaveis' then public.import_relatives(p_group_id, rows)
      when 'controle' then public.import_controls(p_group_id, rows)
      when 'vida-escoteira' then public.import_life(p_group_id, rows)
      when 'frequencia-jovens' then public.import_attendance_youth(p_group_id, rows)
      when 'frequencia-adultos' then public.import_attendance_adult(p_group_id, rows)
      when 'frequencia-config' then public.import_attendance_config(p_group_id, rows)
      when 'inventario-familias' then public.import_inventory_families(p_group_id, rows)
      when 'inventario-divisoes' then public.import_inventory_divisions(p_group_id, rows)
      when 'inventario-lotes' then public.import_inventory_lots(p_group_id, rows)
      when 'inventario-pecas' then public.import_inventory_units(p_group_id, rows)
      when 'rubricas' then public.import_categories(p_group_id, rows)
      when 'contas' then public.import_accounts(p_group_id, rows)
      when 'formas-pagamento' then public.import_payment_methods(p_group_id, rows)
      when 'mensalidades-config' then public.import_fee_config(p_group_id, rows)
      when 'mensalidades-associados' then public.import_fee_people(p_group_id, rows)
      when 'mensalidades' then public.import_fee_records(p_group_id, rows)
      when 'dividas' then public.import_debts(p_group_id, rows)
      when 'lancamentos' then public.import_ledger_entries(p_group_id, rows)
      when 'lojinha-vendas' then public.import_sale_items(p_group_id, rows)
      when 'acoes-plano' then public.import_task_plan_rows(p_group_id, rows)
      when 'acoes-orgaos' then public.import_task_organizers(p_group_id, rows)
      when 'acoes-areas' then public.import_task_areas(p_group_id, rows)
      when 'acoes-espacos' then public.import_task_spaces(p_group_id, rows)
      when 'indicadores' then public.import_group_indicators(p_group_id, rows)
      when 'plano-de-grupo' then public.import_group_plans(p_group_id, rows)
      when 'plano-metas' then public.import_group_plan_goals(p_group_id, rows)
      when 'plano-resultados' then public.import_group_plan_results(p_group_id, rows)
      when 'plano-versoes' then public.import_group_plan_versions(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      when 'acoes-acompanhamento' then public.import_task_checks(p_group_id, rows)
      when 'acoes-reservas' then public.import_task_bookings(p_group_id, rows)
      when 'acoes-comentarios' then public.import_task_comments(p_group_id, rows)
      when 'frequencia-previsao' then public.import_attendance_forecast(p_group_id, rows)
      when 'formacao' then public.import_training(p_group_id, rows)
      when 'formacao-necessidades' then public.import_training_needs(p_group_id, rows)
      when 'formacao-cursos' then public.import_training_courses(p_group_id, rows)
      else null end;
    if done is null then raise exception '%', public.err('a_importacao_de_csv_nao_esta_disponivel', jsonb_build_array(kind)); end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  perform public.import_finish_inactive(p_group_id);
  perform public.import_finish_plans();
  perform set_config('geas.importing', '', true);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

commit;
