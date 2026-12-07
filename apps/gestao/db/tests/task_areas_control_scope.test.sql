begin;
select plan(17);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Dirigente e escotista', 'adulto', null, null, null, null, null, null) as linked \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a1', :'linked');
select id as da from public.task_areas where group_id = :'gid_a' and short = 'DA' \gset
select id as df from public.task_areas where group_id = :'gid_a' and short = 'DF' \gset
select id as board from public.task_areas where group_id = :'gid_a' and short = 'Diretoria' \gset
select id as leaders from public.task_areas where group_id = :'gid_a' and short = 'chefias' \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa do teste') as section_id \gset
select id as section_area from public.task_areas where group_id = :'gid_a' and section_id = :'section_id' \gset

select is(public.tasks_my_areas(:'gid_a'), '{}'::uuid[], 'sem função ou vínculo explícito não ganha áreas');
select public.associates_add_function(:'linked', 'escotista', 'Assistente', current_date, :'section_id') as scout_function \gset
select ok(:'leaders'::uuid = any(public.tasks_my_areas(:'gid_a')), 'escotista entra na Chefia');
select ok(:'section_area'::uuid = any(public.tasks_my_areas(:'gid_a')), 'escotista entra na área da seção');
select ok(not (:'board'::uuid = any(public.tasks_my_areas(:'gid_a'))), 'escotista sem função de dirigente não entra na Diretoria');
select public.associates_add_function(:'linked', 'dirigente', 'Diretor administrativo', current_date);
select ok(:'board'::uuid = any(public.tasks_my_areas(:'gid_a')), 'dirigente entra na Diretoria geral');
select is(public.associates_my_control_directorates(:'gid_a'), '{}'::public.directorate[], 'áreas gerais não presumem diretoria específica');

select public.task_area_save(:'gid_a', :'da', 'Diretoria Administrativa', 'DA', 'azul', array[:'linked']::uuid[]);
select is(public.associates_my_control_directorates(:'gid_a'), array['administrativa']::public.directorate[], 'DA limita a personalização à Administrativa');
select public.task_area_save(:'gid_a', :'df', 'Diretoria Financeira', 'DF', 'azul', array[:'linked']::uuid[]);
select ok(public.associates_my_control_directorates(:'gid_a') @> array['administrativa', 'financeira']::public.directorate[],
  'combina vínculos com diretorias específicas');

select public.task_area_save_with_control(:'gid_a', :'da', 'Secretaria', 'SEC', 'azul',
  array[:'linked']::uuid[], array['comunicacao']::public.directorate[]);
select is(public.associates_my_control_directorates(:'gid_a'),
  array['financeira', 'comunicacao']::public.directorate[], 'diretoria configurada independe do nome e da sigla');

select public.task_area_save_with_control(:'gid_a', :'df', 'Diretoria Financeira', 'DF', 'azul',
  array[:'linked']::uuid[], '{}'::public.directorate[]);
select is(public.associates_my_control_directorates(:'gid_a'),
  array['comunicacao']::public.directorate[], 'desmarcar todas remove a área do filtro');
select public.task_area_save_with_control(:'gid_a', :'da', 'Secretaria', 'SEC', 'azul',
  array[:'linked']::uuid[], array['administrativa', 'comunicacao']::public.directorate[]);
select ok(public.associates_my_control_directorates(:'gid_a') @> array['administrativa', 'comunicacao']::public.directorate[],
  'uma área pode apontar a mais de uma diretoria');

select is(public.tasks_my_home_alert_modules(:'gid_a'), array['associados', 'financeiro'],
  'avisos gerais vêm das áreas com módulos configurados');
select public.task_area_save_home_settings(:'gid_a', null, 'Diretoria de Patrimônio', 'DP', 'azul',
  array[:'linked']::uuid[], '{}'::public.directorate[], array['inventario']) as dp \gset
select ok('inventario' = any(public.tasks_my_home_alert_modules(:'gid_a')), 'DP inclui avisos de Inventário');
select public.task_area_save_home_settings(:'gid_a', :'dp', 'Diretoria de Patrimônio', 'DP', 'azul',
  array[:'linked']::uuid[], '{}'::public.directorate[], '{}'::text[]);
select ok(not ('inventario' = any(public.tasks_my_home_alert_modules(:'gid_a'))), 'remover módulo cancela os avisos da área');
select throws_like(format($$select public.task_area_save_home_settings(%L, %L, 'DP', 'DP', 'azul',
  null, null, array['inexistente'])$$, :'gid_a', :'dp'), 'Escolha um tipo de aviso válido%', 'valida os módulos dos avisos');

select is((select home_alert_modules from public.task_areas where group_id = :'gid_a' and short = 'DME'),
  array['educativos'], 'DME recebe estrelas e transições');
select ok(not ('educativos' = any(public.tasks_my_home_alert_modules(:'gid_a'))),
  'ser escotista e dirigente não inclui automaticamente os avisos da DME');

select * from finish();
rollback;
