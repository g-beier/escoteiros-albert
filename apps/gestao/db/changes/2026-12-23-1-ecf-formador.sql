-- Formador de adultos: o ECF (Encontro de Capacitação de Formadores) entra antes dos CNGA. Na linha formador, os níveis
-- passam a ser 1 = ECF, 2 = CNGA-1, 3 = CNGA-2; o que já estava gravado sobe um nível, uma vez só (enquanto a restrição
-- ainda é a antiga). Novo tipo de curso `ecf`.
begin;

do $$
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.training_lines'::regclass
      and conname = 'training_lines_levels' and pg_get_constraintdef(oid) like '%formador%') then
    alter table public.training_lines drop constraint training_lines_levels;
    alter table public.training_needs drop constraint training_needs_level;
    alter table public.training_actions drop constraint training_actions_level;
    update public.training_lines set completed = case when completed > 0 then completed + 1 else 0 end,
      course = case when course > 0 then course + 1 else 0 end
    where line = 'formador';
    update public.training_needs set level = level + 1 where line = 'formador';
    update public.training_actions set level = level + 1 where line = 'formador';
  end if;
end;
$$;

alter table public.training_lines drop constraint if exists training_lines_levels;
alter table public.training_lines add CONSTRAINT training_lines_levels CHECK (((completed >= 0) AND (course >= 0) AND (GREATEST(completed, course) <= CASE WHEN (line = 'programa'::text) THEN 2 ELSE 3 END) AND ((course = 0) OR (course > completed))));
alter table public.training_needs drop constraint if exists training_needs_level;
alter table public.training_needs add CONSTRAINT training_needs_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = 'programa'::text) THEN 2 ELSE 3 END)));
alter table public.training_courses drop constraint if exists training_courses_category;
alter table public.training_courses add CONSTRAINT training_courses_category CHECK ((category = ANY (ARRAY['preliminar'::text, 'intermediario'::text, 'avancado'::text, 'ecf'::text, 'cnga1'::text, 'cnga2'::text, 'cngpe1'::text, 'cngpe2'::text, 'encontro'::text, 'tecnico'::text, 'ead'::text])));
alter table public.training_actions drop constraint if exists training_actions_level;
alter table public.training_actions add CONSTRAINT training_actions_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = 'programa'::text) THEN 2 ELSE 3 END)));

commit;
