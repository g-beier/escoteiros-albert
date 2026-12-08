-- pgTAP: exportar tudo → importar (ids preservados, transição, ordem dos itens, inventário completo). `npm run test:db`.
begin;
select plan(18);
\ir _fixture.psql

-- pessoas.csv: id do arquivo vira o id do associado; funções do mesmo envio acham por ele ------------
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.import_batch(:'gid_a', $$[
  {"kind":"pessoas","rows":[
    {"line":2,"presetId":"00000000-0000-4000-8000-00000000ab01","name":"Carla Exportada","birth":"1985-11-21","branch":"adulto"},
    {"line":3,"presetId":"00000000-0000-4000-8000-00000000ab02","name":"Bia Exportada","birth":"2012-05-01","branch":"escoteiro","transitionStarted":"2026-02-01"}
  ]},
  {"kind":"funcoes","rows":[
    {"line":2,"personId":"00000000-0000-4000-8000-00000000ab01","person":"Carla Exportada","kind":"dirigente","title":"Presidente","elected":true}
  ]}
]$$::jsonb) \gset
select is((select name from public.associates where id = '00000000-0000-4000-8000-00000000ab01'), 'Carla Exportada', 'criada com o id do arquivo');
select is((select count(*)::int from public.associate_functions where associate_id = '00000000-0000-4000-8000-00000000ab01'), 1, 'função achada pelo id preservado');
select is((select transition_started_on::text from public.associates where id = '00000000-0000-4000-8000-00000000ab02'), '2026-02-01', 'transição iniciada');
select is(current_setting('geas.import_id.associates', true), '', 'o id armado não sobra para a próxima inserção');
select public.associates_create(:'gid_a', 'Outra Pessoa', 'adulto', null, null, null, null, null, null) as outra \gset
select isnt(:'outra'::uuid, '00000000-0000-4000-8000-00000000ab01'::uuid, 'cadastro normal ganha id novo');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"pessoas","rows":[{"line":9,"presetId":"00000000-0000-4000-8000-00000000ab01","name":"Repetida Id","branch":"adulto"}]}]')$$, :'gid_a'),
  '{"key": "pessoas_csv_linha"%', 'id já usado é recusado');
select public.import_batch(:'gid_a', $$[{"kind":"pessoas","rows":[{"line":2,"id":"00000000-0000-4000-8000-00000000ab02","transitionStarted":"2026-03-01"}]}]$$::jsonb) \gset
select is((select transition_started_on::text from public.associates where id = '00000000-0000-4000-8000-00000000ab02'), '2026-03-01', 'transição corrigida na reimportação');

-- itens-controle.csv: ordem dentro da diretoria e ativo ------------------------------------------------
select public.import_batch(:'gid_a', $$[{"kind":"itens-controle","rows":[
  {"line":2,"name":"Item Último","directorate":"comunicacao","kind":"canal","audiences":[{"audience":"adulto","initial_status":null}],"position":3},
  {"line":3,"name":"Item Primeiro","directorate":"comunicacao","kind":"canal","audiences":[{"audience":"adulto","initial_status":null}],"position":1,"active":false}
]}]$$::jsonb) \gset
select is((select position from public.control_items where group_id = :'gid_a' and name = 'Item Primeiro'), 1, 'item na posição do arquivo');
select is((select position from public.control_items where group_id = :'gid_a' and name = 'Item Último'), 3, 'demais itens deslocados');
select is((select active from public.control_items where group_id = :'gid_a' and name = 'Item Primeiro'), false, 'item desativado');

-- inventário: famílias e divisões vazias, ordem, venda, aquisição, material sem saldo ----------------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.import_batch(:'gid_a', $$[
  {"kind":"inventario-familias","rows":[{"line":2,"code":"950","name":"Família Vazia","active":false}]},
  {"kind":"inventario-divisoes","rows":[
    {"line":2,"location":"Sede Exp"},{"line":3,"location":"Sede Exp › Vazia","description":"Sem nada"},{"line":4,"location":"Sede Exp › Armário"}
  ]},
  {"kind":"inventario-lotes","rows":[
    {"line":2,"location":"Sede Exp › Armário","material":"Caneca Exp","quantity":5,"forSale":true,"salePrice":1500,"acquired":"2025-01-10","origin":"doacao","supplier":"Fulano","invoice":"NF 1","position":2},
    {"line":3,"location":"Sede Exp › Armário","material":"Prato Exp","quantity":0,"position":1},
    {"line":4,"location":null,"material":"Copo Exp","quantity":0,"materialActive":false}
  ]}
]$$::jsonb) as result \gset
select is((select active::text || code from public.inventory_families where group_id = :'gid_a' and name = 'Família Vazia'), 'false950', 'família sem material');
select is((select string_agg(path, ', ' order by sort_key) from public.inventory_location_paths where group_id = :'gid_a'),
  'Sede Exp, Sede Exp › Vazia, Sede Exp › Armário', 'divisões na ordem do arquivo, também a vazia');
select is((select description from public.inventory_locations where group_id = :'gid_a' and name = 'Vazia'), 'Sem nada', 'descrição da divisão');
select is((select for_sale::text || sale_price_cents || origin || supplier || invoice || acquired_on from public.inventory_lots l
  join public.inventory_materials m on m.id = l.material_id where m.name = 'Caneca Exp'), 'true1500doacaoFulanoNF 12025-01-10', 'lote à venda, com aquisição');
select is((select string_agg(m.name, ', ' order by p.position) from public.inventory_material_positions p join public.inventory_materials m on m.id = p.material_id
  where p.group_id = :'gid_a'), 'Prato Exp, Caneca Exp', 'ordem dos materiais na divisão');
select is((select active from public.inventory_materials where group_id = :'gid_a' and name = 'Copo Exp'), false, 'material sem saldo e desativado');
select is((select count(*)::int from public.inventory_lots l join public.inventory_materials m on m.id = l.material_id where m.name in ('Prato Exp', 'Copo Exp')), 0, 'sem lote para quantidade 0');
select is(((:'result'::jsonb)->'inventario-divisoes'->>'divisions')::int, 3, 'contagem das divisões');

select * from finish();
rollback;
