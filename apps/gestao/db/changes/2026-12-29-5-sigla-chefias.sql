-- Área "Chefias de seção": a sigla passa a "Chefias", com maiúscula como as outras, no cadastro inicial e onde ainda está
-- como veio dele. O app anterior continua funcionando.
begin;

CREATE OR REPLACE FUNCTION public.tasks_seed(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s record; pos int := 0;
begin
  insert into public.task_organizers(group_id, name, short, external, position, commemorative, courses)
  select p_group_id, o.name, o.short, o.external, o.position, o.name = 'Datas especiais', o.name = 'Cursos'
  from (values ('GEAS', 'GEAS', false, 0), ('Diretoria', 'Dir.', false, 1), ('Comunidade e entorno', 'CML', true, 2),
    ('Distrito', 'Distr.', true, 3), ('Região', 'Reg.', true, 4), ('Cursos', 'Cursos', true, 5),
    ('Nacional', 'Nac.', true, 6), ('Mundial', 'Mund.', true, 7), ('Datas especiais', 'Datas', true, 8))
    as o(name, short, external, position)
  on conflict do nothing;

  insert into public.task_areas(group_id, name, short, color, position, members_from)
  select p_group_id, a.name, a.short, a.color, a.position, a.members_from
  from (values ('Presidência', 'Presidente', 'azul', 0, null), ('Diretoria', 'Diretoria', 'azul', 1, 'dirigente'),
    ('Diretoria de Métodos Educativos', 'DME', 'azul', 2, null), ('Diretoria Administrativa', 'DA', 'azul', 3, null),
    ('Diretoria Financeira', 'DF', 'azul', 4, null), ('Diretoria de Comunicação', 'Comunicação', 'azul', 5, null),
    ('Chefias de seção', 'Chefias', 'lilas', 6, null), ('Escotistas', 'Escotistas', 'lilas', 7, 'escotista'))
    as a(name, short, color, position, members_from)
  on conflict do nothing;
  select coalesce(max(position), 0) + 1 into pos from public.task_areas where group_id = p_group_id;
  for s in select id, name from public.sections where group_id = p_group_id and active order by branch, name loop
    insert into public.task_areas(group_id, name, short, section_id, position)
    values (p_group_id, s.name, left(s.name, 16), s.id, pos)
    on conflict do nothing;
    pos := pos + 1;
  end loop;

  insert into public.task_spaces(group_id, name, needs_request, position)
  select p_group_id, e.name, e.needs_request, e.position
  from (values ('Quadra', false, 0), ('Saguão', false, 1), ('Sala dos confirmandos', true, 2), ('Pracinha', false, 3),
    ('Sala de reuniões', false, 4), ('Frente do salão', false, 5), ('Lado do sino', false, 6),
    ('Lá em cima (fundos)', false, 7), ('Salão', true, 8), ('Quadras do colégio', true, 9))
    as e(name, needs_request, position)
  on conflict do nothing;
end;
$$;

update public.task_areas a set short = 'Chefias'
where a.short = 'chefias'
  and not exists (select 1 from public.task_areas o where o.group_id = a.group_id and o.short = 'Chefias');

commit;
