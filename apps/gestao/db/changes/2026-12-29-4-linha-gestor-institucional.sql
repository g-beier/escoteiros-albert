-- Plano de formação: linha Gestor Institucional (GI), com CNGI-1 e CNGI-2, igual à Gestor de Programa (sem ECF).
-- O app anterior continua funcionando; só não conhece a linha nova. Não a registre em ninguém antes do deploy.
begin;

alter table public.training_lines drop constraint if exists training_lines_line;
alter table public.training_lines add constraint training_lines_line
  CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text, 'institucional'::text])));
alter table public.training_lines drop constraint if exists training_lines_levels;
alter table public.training_lines add constraint training_lines_levels
  CHECK (((completed >= 0) AND (course >= 0) AND (GREATEST(completed, course) <= CASE WHEN (line = ANY (ARRAY['programa'::text, 'institucional'::text])) THEN 2 ELSE 3 END) AND ((course = 0) OR (course > completed))));
alter table public.training_needs drop constraint if exists training_needs_what;
alter table public.training_needs add constraint training_needs_what
  CHECK ((((title IS NOT NULL) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL)) OR ((title IS NULL) AND (level IS NOT NULL) AND (((line IS NULL) AND (branch IS NULL) AND (level = 1)) OR ((line IS NOT NULL) AND ((level > 1) OR (line = ANY (ARRAY['formador'::text, 'programa'::text, 'institucional'::text]))))))));
alter table public.training_needs drop constraint if exists training_needs_line;
alter table public.training_needs add constraint training_needs_line
  CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text, 'institucional'::text])));
alter table public.training_needs drop constraint if exists training_needs_level;
alter table public.training_needs add constraint training_needs_level
  CHECK (((level >= 1) AND (level <= CASE WHEN (line = ANY (ARRAY['programa'::text, 'institucional'::text])) THEN 2 ELSE 3 END)));

commit;
