-- O Preliminar não se divide por linha/ramo: a necessidade e a ação de concluí-lo ficam sem linha e sem ramo.
begin;

alter table public.training_needs drop constraint if exists training_needs_what;
alter table public.training_actions drop constraint if exists training_actions_target;

-- Quem tinha o Preliminar em mais de uma linha fica com um só: o que ainda está em aberto, senão o primeiro.
delete from public.training_needs n using (
  select id, row_number() over (partition by associate_id order by done, position) as n
  from public.training_needs where level = 1 and (line is null or line in ('escotista', 'dirigente'))
) r where r.id = n.id and r.n > 1;
update public.training_needs set line = null, branch = null where level = 1 and line in ('escotista', 'dirigente');
update public.training_actions set line = null, branch = null where level = 1 and line in ('escotista', 'dirigente');
update public.training_courses set line = null, branch = null where category = 'preliminar' and line is not null;

alter table public.training_needs add CONSTRAINT training_needs_what CHECK ((((title IS NOT NULL) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL)) OR ((title IS NULL) AND (level IS NOT NULL) AND (((line IS NULL) AND (branch IS NULL) AND (level = 1)) OR ((line IS NOT NULL) AND ((level > 1) OR (line = ANY (ARRAY['formador'::text, 'programa'::text]))))))));
alter table public.training_actions add CONSTRAINT training_actions_target CHECK ((((kind = 'concluir'::text) AND (level IS NOT NULL) AND (((line IS NULL) AND (branch IS NULL) AND (level = 1)) OR ((line IS NOT NULL) AND ((level > 1) OR (line = ANY (ARRAY['formador'::text, 'programa'::text])))))) OR ((kind <> 'concluir'::text) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL))));

commit;
