-- pgTAP: importação por CSV (schema inicial; contrato em docs/importacao.md). Rode com `npm run test:db`.
begin;
select plan(66);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Imp') as tropa \gset

-- secoes.csv + pessoas.csv num envio só ------------------------------------------------------
select public.import_batch(:'gid_a', $$[
  {"kind":"secoes","rows":[
    {"line":2,"branch":"lobinho","section":"Alcateia Imp"},
    {"line":3,"branch":"escoteiro","section":"tropa  imp","patrol":"Patrulha Lobo"}
  ]},
  {"kind":"pessoas","rows":[
    {"line":2,"name":"Ana  Importada","birth":"2015-05-14","branch":"lobinho","section":"Alcateia Imp","patrol":null,"registration":"definitivo","nickname":"Aninha","joined":"2022-03-10","promise":"2022-06-18"},
    {"line":3,"name":"Bruno Importado","branch":"escoteiro","section":"TROPA IMP","patrol":"patrulha lobo"},
    {"line":4,"name":"Daniel Importado","birth":"2011-01-30","branch":"escoteiro","section":"Tropa Imp","joined":"2021-03-03","situation":"desligado","left":"2025-12-20","leftReason":"Mudou de cidade"}
  ]}
]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'pessoas', '{"created":3,"updated":0}'::jsonb, 'três pessoas criadas');
select is((select count(*)::int from public.sections where group_id = :'gid_a' and name in ('Alcateia Imp', 'Tropa Imp')), 2, 'seção nova criada; a existente achada sem acento nem maiúsculas');
select is((select count(*)::int from public.patrols where section_id = :'tropa'), 1, 'patrulha criada uma vez');
select is((select name || '|' || nickname || '|' || registration || '|' || birth_date || '|' || promise_date from public.associates where name = 'Ana Importada'),
  'Ana Importada|Aninha|definitivo|2015-05-14|2022-06-18', 'dados da pessoa');
select is((select movement_date::text from public.associate_movements m join public.associates a on a.id = m.associate_id where a.name = 'Ana Importada'), '2022-03-10', 'entrada com a data do arquivo');
select is((select s.name || '/' || p.name from public.associates a join public.sections s on s.id = a.section_id join public.patrols p on p.id = a.patrol_id where a.name = 'Bruno Importado'),
  'Tropa Imp/Patrulha Lobo', 'seção e patrulha pelo nome');
select is((select active from public.associates where name = 'Daniel Importado'), false, 'importado desligado');
select is((select string_agg(movement_date::text || ' ' || kind, ', ' order by movement_date) from public.associate_movements m join public.associates a on a.id = m.associate_id where a.name = 'Daniel Importado'),
  '2021-03-03 entrada, 2025-12-20 saida', 'entrada e saída com as datas do arquivo');
select ok((select count(*) from public.control_statuses c join public.associates a on a.id = c.associate_id where a.name = 'Ana Importada') > 0, 'situações iniciais do controle');
select is((select review_status from public.associates where name = 'Ana Importada'), 'revisado', 'importado pelo editor não fica para revisar');
reset role;
select is((select details->'pessoas' from public.audit_events where action = 'import.batch' and group_id = :'gid_a'), '{"created":3,"updated":0}'::jsonb, 'envio auditado com as contagens');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset

-- Reimportar: acha pela chave e atualiza só o que veio -----------------------------------------
select id as ana from public.associates where name = 'Ana Importada' \gset
select public.import_batch(:'gid_a', $$[{"kind":"pessoas","rows":[
  {"line":2,"name":"ANA IMPORTADA","birth":"2015-05-14","branch":"escoteiro","section":"Tropa Imp","patrol":null,"joined":"2022-02-01"},
  {"line":3,"name":"Bruno Importado","birth":"2012-09-02","patrol":null,"section":"Tropa Imp"}
]}]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'pessoas', '{"created":0,"updated":2}'::jsonb, 'duas atualizadas, nenhuma duplicada');
select is((select name || '|' || branch || '|' || nickname || '|' || promise_date from public.associates where id = :'ana'),
  'ANA IMPORTADA|escoteiro|Aninha|2022-06-18', 'atualiza o que veio, mantém o resto');
select is((select movement_date::text from public.associate_movements where associate_id = :'ana'), '2022-02-01', 'entrada única acompanha a data corrigida');
select is((select birth_date::text || '|' || coalesce(patrol_id::text, '-') from public.associates where name = 'Bruno Importado'), '2012-09-02|-', 'nascimento preenchido pela primeira vez; patrulha removida');
select is((select count(*)::int from public.associates where group_id = :'gid_a' and public.import_name_key(name) = 'ana importada'), 1, 'sem duplicata');

-- Identificação ---------------------------------------------------------------------------------
select public.associates_create(:'gid_a', 'Homônimo', 'adulto', null, null, null, null, null, null) as h1 \gset
select public.associates_create(:'gid_a', 'Homonimo', 'adulto', null, null, null, null, null, null) as h2 \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"pessoas","rows":[{"line":7,"name":"homônimo","notes":"x"}]}]')$$, :'gid_a'),
  '{"key": "pessoas_csv_linha"%ha_pessoas_informe_o_nascimento_ou_o_id%', 'homônimos sem nascimento: ambíguo, com arquivo e linha');
select lives_ok(format($$select public.import_batch(%L, '[{"kind":"pessoas","rows":[{"line":2,"id":"%s","name":"Homônimo","notes":"pelo id"}]}]')$$, :'gid_a', :'h1'), 'pelo id resolve');
select is((select notes from public.associates where id = :'h1'), 'pelo id', 'atualizou a certa');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"pessoas","rows":[{"line":2,"id":"%s","name":"X Y"}]}]')$$, :'gid_b', :'h1'),
  'sem_permissao_para_importar_no_associados', 'id de outro grupo recusado');

-- Tudo ou nada ----------------------------------------------------------------------------------
select throws_like(format($$select public.import_batch(%L, '[{"kind":"secoes","rows":[{"line":2,"branch":"senior","section":"Tropa Sênior Imp"}]},{"kind":"pessoas","rows":[{"line":9,"name":"Futuro","branch":"senior","birth":"2090-01-01"}]}]')$$, :'gid_a'),
  '{"key": "pessoas_csv_linha", "args": [9, "a_data_de_nascimento_nao_pode_ser_futura"]}', 'erro numa linha desfaz o envio');
select is((select count(*)::int from public.sections where name = 'Tropa Sênior Imp'), 0, 'seção do envio desfeito não ficou');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"desconhecido","rows":[{"line":2}]}]')$$, :'gid_a'), '{"key": "a_importacao_de_csv_nao_esta_disponivel"%', 'tipo ainda não disponível');

-- funcoes.csv -------------------------------------------------------------------------------------
select public.import_batch(:'gid_a', $$[
  {"kind":"pessoas","rows":[{"line":2,"name":"Chefe Importada","birth":"1985-11-21","branch":"adulto"}]},
  {"kind":"funcoes","rows":[
    {"line":2,"person":"Chefe Importada","personBirth":"1985-11-21","kind":"escotista","title":"Assistente","section":"tropa imp","started":"2019-03-01"},
    {"line":3,"person":"Chefe Importada","personBirth":"1985-11-21","kind":"dirigente","title":"Diretora","started":"2020-01-01","ended":"2024-12-31","elected":true}
  ]}
]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'funcoes', '{"created":2,"updated":0}'::jsonb, 'duas funções criadas para a pessoa nova do mesmo envio');
select id as chefe from public.associates where name = 'Chefe Importada' \gset
select is((select s.name || '|' || f.title || '|' || f.started_on from public.associate_functions f join public.sections s on s.id = f.section_id where f.associate_id = :'chefe' and f.kind = 'escotista'),
  'Tropa Imp|Assistente|2019-03-01', 'escotista com a seção pelo nome');
select is((select ended_on::text || '|' || elected from public.associate_functions where associate_id = :'chefe' and kind = 'dirigente'), '2024-12-31|true', 'dirigente encerrada e eleita');
select id as funcao from public.associate_functions where associate_id = :'chefe' and kind = 'escotista' \gset
select lives_ok(format($$select public.import_batch(%L, '[{"kind":"funcoes","rows":[{"line":2,"personId":"%s","kind":"escotista","functionId":"%s","title":"Chefe de seção"}]}]')$$, :'gid_a', :'chefe', :'funcao'), 'atualiza pela chave');
select is((select title || '|' || started_on from public.associate_functions where id = :'funcao'), 'Chefe de seção|2019-03-01', 'muda o cargo e mantém o início');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"funcoes","rows":[{"line":4,"person":"Ana Importada","kind":"dirigente"}]}]')$$, :'gid_a'),
  '{"key": "funcoes_csv_linha"%so_adultos_tem_funcao%', 'jovem não recebe função');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"funcoes","rows":[{"line":5,"personId":"%s","kind":"escotista","section":"Inexistente"}]}]')$$, :'gid_a', :'chefe'),
  '{"key": "funcoes_csv_linha", "args": [5, "{\\"key\\": \\"secao_nao_cadastrada\\", \\"args\\": [\\"Inexistente\\"]}"]}', 'seção desconhecida');

-- responsaveis.csv --------------------------------------------------------------------------------
select public.import_batch(:'gid_a', $$[{"kind":"responsaveis","rows":[
  {"line":2,"person":"Bruno Importado","relative":"Marta Importada","kinship":"mae","legal":true},
  {"line":3,"person":"Ana Importada","personBirth":"2015-05-14","relative":"marta  importada","kinship":"mae","financial":true},
  {"line":4,"person":"Ana Importada","personBirth":"2015-05-14","relative":"Chefe Importada","kinship":"outro","kinshipNote":"tia","relativeAssociate":"Chefe Importada","notes":"Busca às vezes"}
]}]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'responsaveis', '{"created":3,"updated":0}'::jsonb, 'três vínculos');
select is((select count(*)::int from public.relatives where group_id = :'gid_a' and public.import_name_key(name) = 'marta importada'), 1, 'mesmo nome = mesmo responsável, compartilhado');
select is((select count(*)::int from public.relative_links l join public.relatives r on r.id = l.relative_id where r.name = 'Marta Importada'), 2, 'ligado aos dois jovens');
select is((select r.associate_id::text || '|' || r.notes || '|' || l.kinship_note from public.relatives r join public.relative_links l on l.relative_id = r.id where r.name = 'Chefe Importada'),
  :'chefe' || '|Busca às vezes|tia', 'responsável que é associado, com observação');
select public.import_batch(:'gid_a', $$[{"kind":"responsaveis","rows":[
  {"line":2,"person":"Bruno Importado","relative":"Marta Importada","kinship":"mae","financial":true}
]}]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'responsaveis', '{"created":0,"updated":1}'::jsonb, 'reimportar atualiza o vínculo');
select is((select legal::text || '|' || financial from public.relative_links l join public.relatives r on r.id = l.relative_id
  join public.associates a on a.id = l.associate_id where r.name = 'Marta Importada' and a.name = 'Bruno Importado'), 'true|true', 'vazio mantém legal; financeiro muda');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"responsaveis","rows":[{"line":6,"personId":"%s","relative":"Alguém","kinship":"mae"}]}]')$$, :'gid_a', :'chefe'),
  '{"key": "responsaveis_csv_linha", "args": [6, "so_jovens_tem_familiares"]}', 'adulto não tem responsável');

-- itens-controle.csv + controle.csv ----------------------------------------------------------------
select public.import_batch(:'gid_a', $$[
  {"kind":"itens-controle","rows":[
    {"line":2,"name":"Imp Ficha","kind":"documento","directorate":"metodos_educativos","validityMonths":12,"audiences":[{"audience":"jovem","initial_status":"pendente"},{"audience":"responsavel","initial_status":null}]},
    {"line":3,"name":"Imp Ano","kind":"etapa","directorate":"administrativa","valueKind":"ano","audiences":[{"audience":"jovem","initial_status":null}]}
  ]},
  {"kind":"controle","rows":[
    {"line":2,"audience":"jovem","person":"Bruno Importado","cells":[{"item":"imp ficha","status":"ok","statusDate":"2026-03-10","note":"conferida"},{"item":"Imp Ano","year":2026}]},
    {"line":3,"audience":"responsavel","relative":"Marta Importada","youth":"Ana Importada","youthBirth":"2015-05-14","cells":[{"item":"Imp Ficha","status":"a_verificar"}]}
  ]}
]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'itens-controle', '{"created":2,"updated":0}'::jsonb, 'itens criados');
select is((:'result'::jsonb)->'controle', '{"cells":3,"updated":2}'::jsonb, 'três células de duas linhas');
select id as bruno from public.associates where name = 'Bruno Importado' \gset
select is((select s.status || '|' || s.status_date || '|' || s.valid_until || '|' || s.note from public.control_statuses s join public.control_items i on i.id = s.item_id
  where s.associate_id = :'bruno' and i.name = 'Imp Ficha'), 'ok|2026-03-10|2027-03-10|conferida', 'situação com data, validade calculada e observação');
select is((select s.status || '|' || s.value_year from public.control_statuses s join public.control_items i on i.id = s.item_id
  where s.associate_id = :'bruno' and i.name = 'Imp Ano'), 'ok|2026', 'item de ano: o ano vale ok');
select is((select s.status::text from public.control_statuses s join public.control_items i on i.id = s.item_id join public.relatives r on r.id = s.relative_id
  where r.name = 'Marta Importada' and i.name = 'Imp Ficha'), 'a_verificar', 'responsável achado entre os do jovem');
select public.import_batch(:'gid_a', $$[{"kind":"controle","rows":[{"line":2,"audience":"jovem","person":"Bruno Importado","cells":[{"item":"Imp Ficha","status":"ok"}]}]}]$$::jsonb) \gset
select is((select s.status_date || '|' || s.note from public.control_statuses s join public.control_items i on i.id = s.item_id
  where s.associate_id = :'bruno' and i.name = 'Imp Ficha'), '2026-03-10|conferida', 'célula só com a situação mantém data e observação');
select public.import_batch(:'gid_a', $$[{"kind":"itens-controle","rows":[{"line":2,"name":"Imp Ano","audiences":[{"audience":"jovem","initial_status":null},{"audience":"adulto","initial_status":"pendente"}]}]}]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'itens-controle', '{"created":0,"updated":1}'::jsonb, 'item existente atualizado pelo nome');
select is((select count(*)::int from public.control_item_audiences a join public.control_items i on i.id = a.item_id where i.name = 'Imp Ano'), 2, 'público ampliado');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"controle","rows":[{"line":4,"audience":"adulto","personId":"%s","cells":[{"item":"Imp Ficha","status":"ok"}]}]}]')$$, :'gid_a', :'chefe'),
  '{"key": "controle_csv_linha"%item_com_erro%', 'item que não se aplica ao público');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"controle","rows":[{"line":5,"audience":"responsavel","relative":"Ninguém","cells":[]}]}]')$$, :'gid_a'),
  '{"key": "controle_csv_linha", "args": [5, "{\\"key\\": \\"familiar_nao_encontrado_2\\", \\"args\\": [\\"Ninguém\\"]}"]}', 'responsável desconhecido');

-- vida-escoteira.csv --------------------------------------------------------------------------------
select public.import_batch(:'gid_a', $$[{"kind":"vida-escoteira","rows":[{"line":2,"person":"Bruno Importado",
  "periods":[{"branch":"lobinho","started_on":"2019-02-01","ended_on":"2022-03-01","place":"Grupo Exemplo"},{"branch":"escoteiro","started_on":"2022-03-01","ended_on":null,"place":null}],
  "exclusions":[{"started_on":"2023-04-01","ended_on":"2023-09-01","reason":"licenca","note":null}],
  "events":[{"date":"2024-11-10","title":"Lis de Ouro","description":null}],
  "stars":[{"star":2,"branch":"escoteiro","delivered":"2024-06-20"}],
  "notes":"Ficha antiga.\nOutra nota."}]}]$$::jsonb) as result \gset
select is((:'result'::jsonb)->'vida-escoteira', '{"people":1}'::jsonb, 'uma pessoa');
select is((select string_agg(branch || ':' || started_on || ':' || coalesce(ended_on::text, '-') || ':' || source, ' ' order by started_on) from public.associate_life_periods where associate_id = :'bruno'),
  'lobinho:2019-02-01:2022-03-01:planilha escoteiro:2022-03-01:-:planilha', 'períodos do cadastro trocados pelos da planilha');
select is((select reason || ':' || started_on from public.associate_life_exclusions where associate_id = :'bruno'), 'licenca:2023-04-01', 'exclusão');
select is((select star || ':' || branch || ':' || delivered_on from public.associate_stars where associate_id = :'bruno'), '2:escoteiro:2024-06-20', 'estrela entregue com ramo corrigido');
select is((select life_notes from public.associates where id = :'bruno'), E'Ficha antiga.\nOutra nota.', 'anotações');
select public.import_batch(:'gid_a', $$[{"kind":"vida-escoteira","rows":[{"line":2,"person":"Bruno Importado","events":[{"date":"2025-01-05","title":"Cruzeiro do Sul","description":null}]}]}]$$::jsonb) \gset
select is((select count(*)::int || ':' || (select count(*) from public.associate_life_periods where associate_id = :'bruno') from public.associate_life_events where associate_id = :'bruno'), '1:2',
  'só o tipo presente é substituído');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"vida-escoteira","rows":[{"line":7,"person":"Bruno Importado","periods":[{"branch":"lobinho","started_on":"2019-02-01"},{"branch":"senior","started_on":"2020-01-01"}]}]}]')$$, :'gid_a'),
  '{"key": "vida_escoteira_csv_linha"%o_periodo_se_sobrepoe_a_outro_a%', 'sobreposição recusada pelo banco');

-- inventario-lotes.csv + inventario-pecas.csv (carga com substituição) -------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
\set inventory '[{"kind":"inventario-lotes","rows":[{"line":2,"location":"Cozinha › Armário 1","material":"Panela Imp","family":"Cozinha Imp","familyCode":"902","consumable":false,"quantity":3,"condition":"bom","unitValue":8990,"counts":{"2025":4,"2026":3}},{"line":3,"location":"Cozinha > armário 1","material":"panela imp","consumable":false,"quantity":1,"condition":"bom","unitValue":9990},{"line":4,"location":"Alcateia Imp","material":"Soro Imp","consumable":true,"minimum":4,"quantity":6,"expires":"2027-08-31"},{"line":5,"location":"Alcateia Imp","material":"Lanterna Imp","consumable":false,"quantity":0,"counts":{"2025":2}}]},{"kind":"inventario-pecas","rows":[{"line":2,"tag":"GEAS-901-0001","legacyCode":"B1","material":"Barraca Imp","family":"Barracas Imp","familyCode":"901","location":"Almoxarifado › Barracas","condition":"bom"}]}]'
select public.import_batch(:'gid_a', :'inventory'::jsonb) as result \gset
select is((:'result'::jsonb)->'inventario-lotes', '{"lots":3,"counts":3}'::jsonb, 'lotes (iguais somam) e contagens');
select is((:'result'::jsonb)->'inventario-pecas', '{"units":1}'::jsonb, 'peça etiquetada');
select is((select string_agg(path, ', ' order by sort_key) from public.inventory_location_paths where group_id = :'gid_a'),
  'Cozinha, Cozinha › Armário 1, Alcateia Imp, Almoxarifado, Almoxarifado › Barracas', 'divisões na ordem do arquivo, sem repetir');
select is((select quantity || '|' || unit_value_cents from public.inventory_lots l join public.inventory_materials m on m.id = l.material_id where m.name = 'Panela Imp'),
  '4|9240', 'linhas do mesmo lote somam, valor pela média ponderada');
select is((select string_agg(year || ':' || quantity, ' ' order by year) from public.inventory_counts c join public.inventory_materials m on m.id = c.material_id where m.name = 'Lanterna Imp'),
  '2025:2', 'quantidade 0 não vira lote, mas a contagem fica');
select is((select string_agg(distinct channel || ':' || review_status, ',') from public.inventory_movements where group_id = :'gid_a'), 'importacao:revisado',
  'movimentos da carga no canal importacao, revisados');
select public.import_batch(:'gid_a', :'inventory'::jsonb) \gset
select is((select count(*)::int || '|' || sum(quantity) from public.inventory_lots where group_id = :'gid_a'), '2|10', 'reimportar substitui, não duplica');
select public.inventory_save_location(:'gid_a', null, null, 'Feita no app', null) \gset
select public.inventory_save_material(:'gid_a', null, null, 'Material do app', 'lot', false, null, null) \gset
select throws_like(format('select public.import_batch(%L, %L)', :'gid_a', :'inventory'), '{"key": "o_inventario_ja_tem_registros_feitos_no_app_a_carga_por_csv"%', 'depois do uso pelo app, a carga é recusada');
select is((select count(*)::int from public.inventory_materials where group_id = :'gid_a' and name = 'Material do app'), 1, 'nada apagado');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset

-- Permissão ---------------------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"pessoas","rows":[{"line":2,"name":"Consulta Tenta","branch":"adulto"}]}]')$$, :'gid_a'),
  'sem_permissao_para_importar_no_associados', 'consulta não importa');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"secoes","rows":[{"line":2,"branch":"lobinho","section":"Intrusa"}]}]')$$, :'gid_a'),
  'sem_permissao_para_importar_no_associados', 'outro grupo não importa');
select is((select count(*)::int from public.sections where name = 'Intrusa'), 0, 'nada gravado pelo intruso');

select * from finish();
rollback;
