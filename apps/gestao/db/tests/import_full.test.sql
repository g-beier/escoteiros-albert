-- pgTAP: exportar tudo → importar (ids preservados, transição, ordem dos itens, inventário completo, entradas e saídas,
-- período da frequência, registro, origem dos períodos, controle completo). `npm run test:db`.
begin;
select plan(29);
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

-- movimentacoes.csv: as entradas e saídas do arquivo substituem as da pessoa; a situação segue a última -------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.import_batch(:'gid_a', $$[{"kind":"movimentacoes","rows":[
  {"line":2,"personId":"00000000-0000-4000-8000-00000000ab02","person":"Bia Exportada","movements":[
    {"date":"2022-03-05","kind":"entrada","reason":null},
    {"date":"2025-12-20","kind":"saida","reason":"Mudou de cidade"}
  ]}
]}]$$::jsonb) \gset
select is((select string_agg(movement_date || ' ' || kind || coalesce(' ' || reason, ''), ', ' order by movement_date)
  from public.associate_movements where associate_id = '00000000-0000-4000-8000-00000000ab02'),
  '2022-03-05 entrada, 2025-12-20 saida Mudou de cidade', 'entradas e saídas do arquivo, com as datas dele');
select is((select active from public.associates where id = '00000000-0000-4000-8000-00000000ab02'), false, 'saída por último: desligada');
select public.import_batch(:'gid_a', $$[{"kind":"movimentacoes","rows":[
  {"line":2,"personId":"00000000-0000-4000-8000-00000000ab02","person":"Bia Exportada","movements":[
    {"date":"2022-03-05","kind":"entrada"},{"date":"2025-12-20","kind":"saida"},{"date":"2025-12-20","kind":"entrada","reason":"Voltou"}
  ]}
]}]$$::jsonb) \gset
select is((select active from public.associates where id = '00000000-0000-4000-8000-00000000ab02'), true, 'mesmo dia: a ordem do arquivo decide a última');
select is((select count(*)::int from public.audit_events where action = 'associate.movements_imported'
  and entity_id = '00000000-0000-4000-8000-00000000ab02'), 2, 'auditado');

-- frequencia-config.csv: período do ano e destaque dos adultos --------------------------------------------------
select public.import_batch(:'gid_a', $$[{"kind":"frequencia-config","rows":[
  {"line":2,"year":2026,"starts":"2026-02-07","ends":"2026-12-12","highlight":70},
  {"line":3,"year":2027,"starts":"2027-02-06","ends":"2027-12-11"}
]}]$$::jsonb) \gset
select is((select string_agg(year || ':' || starts_on || '–' || ends_on, ', ' order by year) from public.attendance_periods where group_id = :'gid_a'),
  '2026:2026-02-07–2026-12-12, 2027:2027-02-06–2027-12-11', 'período de cada ano');
select is((select adult_highlight_pct from public.attendance_settings where group_id = :'gid_a'), 70, 'destaque dos adultos');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"frequencia-config","rows":[{"line":4,"year":2028,"starts":"2027-02-06","ends":"2028-12-11"}]}]')$$, :'gid_a'),
  '{"key": "frequencia_config_csv_linha"%', 'datas de outro ano são recusadas');

-- mensalidades-config.csv: registro anual na UEB ---------------------------------------------------------------
select id as reg_expense from public.categories where group_id = :'gid_a' and kind = 'despesa' and parent_id is not null and active limit 1 \gset
select id as reg_income from public.categories where group_id = :'gid_a' and kind = 'receita' and parent_id is not null and active limit 1 \gset
select public.import_batch(:'gid_a', format($$[{"kind":"mensalidades-config","rows":[
  {"line":2,"year":2031,"monthly":5000,"registration":{"amount":9500,"expense_id":"%s","income_id":"%s"}}
]}]$$, :'reg_expense', :'reg_income')::jsonb) \gset
select is((select amount_cents || ' ' || (expense_category_id = :'reg_expense')::text || ' ' || (income_category_id = :'reg_income')::text
  from public.registration_settings where group_id = :'gid_a'), '9500 true true', 'valor e rubricas do registro');

-- vida-escoteira.csv: o período volta com a origem; controle: vazio apaga a situação ------------------------------
select public.import_batch(:'gid_a', $$[{"kind":"vida-escoteira","rows":[
  {"line":2,"personId":"00000000-0000-4000-8000-00000000ab01","person":"Carla Exportada","periods":[
    {"branch":"adulto","started_on":"2020-01-01","ended_on":"2021-01-01","place":null,"source":"manual"},
    {"branch":"adulto","started_on":"2021-01-01","ended_on":null,"place":null}
  ]}
]}]$$::jsonb) \gset
select is((select string_agg(source, ', ' order by started_on) from public.associate_life_periods where associate_id = '00000000-0000-4000-8000-00000000ab01'),
  'manual, planilha', 'origem do arquivo; sem ela, planilha');
select public.import_batch(:'gid_a', $$[
  {"kind":"itens-controle","rows":[{"line":2,"name":"Item Inicial","directorate":"comunicacao","kind":"canal","audiences":[{"audience":"adulto","initial_status":"pendente"}]}]},
  {"kind":"pessoas","rows":[{"line":2,"presetId":"00000000-0000-4000-8000-00000000ab03","name":"Dora Exportada","branch":"adulto"}]}
]$$::jsonb) \gset
select is((select status::text from public.control_statuses s join public.control_items i on i.id = s.item_id
  where s.associate_id = '00000000-0000-4000-8000-00000000ab03' and i.name = 'Item Inicial'), 'pendente', 'cadastro cria a situação inicial');
select public.import_batch(:'gid_a', $$[{"kind":"controle","rows":[
  {"line":2,"audience":"adulto","personId":"00000000-0000-4000-8000-00000000ab03","person":"Dora Exportada","cells":[{"item":"Item Inicial","clear":true}]}
]}]$$::jsonb) \gset
select is((select count(*)::int from public.control_statuses s join public.control_items i on i.id = s.item_id
  where s.associate_id = '00000000-0000-4000-8000-00000000ab03' and i.name = 'Item Inicial'), 0, 'vazio: sem situação no item');

select * from finish();
rollback;
