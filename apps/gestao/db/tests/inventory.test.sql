-- pgTAP: Inventário (db/init/schema.sql). Papéis por app, divisões em árvore, famílias, materiais,
-- lotes, peças com etiqueta, revisão (044), registro rápido (045), escrita só pelas funções e isolamento entre grupos.
-- Rode com `npm run test:db`.
begin;
select plan(149);
\ir _fixture.psql

-- Chefe = Colaborador (…f0a4) e gestor = Editor (…f0a5) do grupo A: no Financeiro são só consulta.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0a4', 'rls.chefe.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a5', 'rls.gestor.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role) values
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'viewer'),
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'viewer');

-- Papéis -------------------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select ok(public.has_permission(:'gid_a', 'inventario:configurar'), 'administrador do Inventário também é editor');
select lives_ok(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a4', 'inventory', 'contributor')$$, :'gid_a'), 'admin define colaborador');
select lives_ok(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a5', 'inventory', 'editor')$$, :'gid_a'), 'admin define editor');
select is((select inventory_role::text from public.memberships where user_id = '00000000-0000-0000-0000-00000000f0a4'), 'contributor', 'papel do chefe gravado');
select is((select finance_role::text from public.memberships where user_id = '00000000-0000-0000-0000-00000000f0a5'), 'viewer', 'papel no Financeiro não muda');

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select ok(not public.has_permission(:'gid_a', 'inventario:movimentar'), 'tesouraria com consulta no Inventário não edita');
select throws_like(format($$select public.inventory_save_location(%L, null, null, 'Tesouraria', null)$$, :'gid_a'), 'sem_permissao_para_alterar_divisoes', 'tesouraria não cria divisão');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a4', 'inventory', 'editor')$$, :'gid_a'), 'apenas_o_administrador_do_modulo_pode_alterar_papeis_nele', 'tesouraria não altera papéis');

select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select ok(public.has_permission(:'gid_a', 'inventario:configurar'), 'gestor gerencia o Inventário');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a4', 'inventory', 'editor')$$, :'gid_a'), 'apenas_o_administrador_do_modulo_pode_alterar_papeis_nele', 'gestor não altera papéis');

-- Divisões (gestor) ---------------------------------------------------------------------------
select public.inventory_save_location(:'gid_a', null, null, 'Cozinha', null) as coz \gset
select public.inventory_save_location(:'gid_a', null, :'coz', 'Estante', null) as est \gset
select public.inventory_save_location(:'gid_a', null, :'est', 'Nível 2', null) as niv \gset
select public.inventory_save_location(:'gid_a', null, null, 'Vazia', null) as vazia \gset
select is((select path from public.inventory_location_paths where id = :'niv'), 'Cozinha › Estante › Nível 2', 'caminho da divisão em árvore');
select is((select depth from public.inventory_location_paths where id = :'niv'), 2, 'profundidade da divisão');
select throws_like(format($$select public.inventory_save_location(%L, null, %L, 'estante', null)$$, :'gid_a', :'coz'), '{"key": "ja_existe_a_divisao_neste_nivel"%', 'nome repetido no mesmo nível');
select lives_ok(format($$select public.inventory_save_location(%L, null, null, 'Estante', null)$$, :'gid_a'), 'mesmo nome em outro nível');
select throws_like(format($$select public.inventory_save_location(%L, %L, %L, 'Cozinha', null)$$, :'gid_a', :'coz', :'niv'), 'uma_divisao_nao_pode_ficar_dentro_dela_mesma', 'ciclo barrado');
select throws_like(format($$select public.inventory_save_location(%L, %L, %L, 'Cozinha', null)$$, :'gid_a', :'coz', :'coz'), 'uma_divisao_nao_pode_ficar_dentro_dela_mesma', 'divisão não é pai de si mesma');
select lives_ok(format($$select public.inventory_save_location(%L, %L, null, 'Vazia', null, false)$$, :'gid_a', :'vazia'), 'inativa divisão vazia');

-- Ordem escolhida (034): divisão nova entra no fim; o gestor sobe/desce entre as irmãs.
select is((select string_agg(name, ',' order by sort_key) from public.inventory_location_paths where group_id = :'gid_a' and depth = 0), 'Cozinha,Vazia,Estante', 'raízes na ordem de criação, não alfabética');
select lives_ok(format($$select public.inventory_place_location((select id from public.inventory_locations where group_id = %L and parent_id is null and name = 'Estante'), %L, 'before')$$, :'gid_a', :'vazia'), 'gestor arrasta a divisão para antes de outra');
select is((select string_agg(name, ',' order by sort_key) from public.inventory_location_paths where group_id = :'gid_a' and depth = 0), 'Cozinha,Estante,Vazia', 'nova ordem das raízes');
select throws_like(format($$select public.inventory_place_location(%L, %L, 'inside')$$, :'coz', :'niv'), 'uma_divisao_nao_pode_ficar_dentro_dela_mesma', 'arrastar não cria ciclo');
select throws_like(format($$select public.inventory_place_location(%L, %L, 'inside')$$, :'est', :'vazia'), 'reative_a_divisao_de_destino_antes_de_por_outra_dentro_dela', 'não entra em divisão inativa');
select throws_like(format($$select public.inventory_place_location((select id from public.inventory_locations where group_id = %L and parent_id is null and name = 'Estante'), %L, 'inside')$$, :'gid_a', :'coz'), '{"key": "ja_existe_a_divisao_neste_nivel"%', 'arrastar não repete nome no nível');
select public.inventory_save_location(:'gid_a', null, null, 'Despensa', null) as desp \gset
select lives_ok(format($$select public.inventory_save_location(%L, %L, %L, 'Despensa', null)$$, :'gid_a', :'desp', :'coz'), 'muda de superior');
select is((select string_agg(name, ',' order by sort_key) from public.inventory_location_paths where parent_id = :'coz'), 'Estante,Despensa', 'ao mudar de superior, entra no fim');
select public.inventory_place_location(:'desp', :'est', 'before');
select is((select string_agg(name, ',' order by sort_key) from public.inventory_location_paths where parent_id = :'coz'), 'Despensa,Estante', 'solta antes da irmã');
select public.inventory_place_location(:'desp', :'est', 'inside');
select is((select parent_id from public.inventory_locations where id = :'desp'), :'est'::uuid, 'solta dentro de outra divisão');
select public.inventory_place_location(:'desp', :'est', 'after');
select is((select string_agg(name, ',' order by sort_key) from public.inventory_location_paths where parent_id = :'coz'), 'Estante,Despensa', 'solta depois, de volta ao nível de cima');

-- Famílias (gestor) ---------------------------------------------------------------------------
select public.inventory_save_family(:'gid_a', null, 'Barracas', '001') as fam \gset
select public.inventory_save_family(:'gid_a', null, 'Sem código', null) as fam_sem \gset
select throws_like(format($$select public.inventory_save_family(%L, null, 'Lonas', '01')$$, :'gid_a'), 'o_codigo_da_familia_tem_3_digitos_ex_001', 'código com 3 dígitos');
select throws_like(format($$select public.inventory_save_family(%L, null, 'Lonas', '001')$$, :'gid_a'), '{"key": "o_codigo_ja_e_de_outra_familia", "args": ["001"]}', 'código único no grupo');
select throws_like(format($$select public.inventory_save_family(%L, null, 'barracas', null)$$, :'gid_a'), '{"key": "ja_existe_a_familia"%', 'nome de família único');

-- Chefe: não mexe em divisões nem famílias ------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select ok(public.has_permission(:'gid_a', 'inventario:editar-materiais') and not public.has_permission(:'gid_a', 'inventario:configurar'), 'chefe edita, mas não gerencia');
select throws_like(format($$select public.inventory_save_location(%L, null, null, 'Do chefe', null)$$, :'gid_a'), 'sem_permissao_para_alterar_divisoes', 'chefe não cria divisão');
select throws_like(format($$select public.inventory_place_location(%L, %L, 'after')$$, :'coz', :'vazia'), 'divisao_nao_encontrada_ou_sem_permissao', 'chefe não reordena divisões');
select throws_like(format($$select public.inventory_save_family(%L, null, 'Do chefe', null)$$, :'gid_a'), 'sem_permissao_para_alterar_familias', 'chefe não cria família');

-- Materiais (chefe) ---------------------------------------------------------------------------
select throws_like(format($$select public.inventory_save_material(%L, null, null, 'Gás', 'unit', true, null, null)$$, :'gid_a'), 'consumivel_e_controlado_por_quantidade', 'consumível só por lote');
select public.inventory_save_material(:'gid_a', null, null, 'Caneca', 'lot', false, 10, null) as can \gset
select public.inventory_save_material(:'gid_a', null, :'fam', 'Barraca iglu', 'unit', false, null, null) as bar \gset
select public.inventory_save_material(:'gid_a', null, :'fam_sem', 'Lampião', 'unit', false, null, null) as lamp \gset
select throws_like(format($$select public.inventory_save_material(%L, null, null, 'caneca', 'lot', false, null, null)$$, :'gid_a'), '{"key": "ja_existe_o_material"%', 'nome de material único');
select is((select review_status::text from public.inventory_movements where material_id = :'can' and kind = 'edicao'), 'para_revisar', 'cadastro do chefe nasce para revisar');

-- Lote: entrada, transferência, condição, ajuste, baixa ----------------------------------------
select public.inventory_add_lot(:'can', :'coz', 12, 'bom', 500, null, null, null, null, null, null) as lot \gset
select throws_like(format($$select public.inventory_add_lot(%L, %L, 1, null, null, null, null, null, null, null, null)$$, :'bar', :'coz'), 'este_material_e_controlado_por_peca_cadastre_as_pecas', 'peça não recebe lote');
select throws_like(format($$select public.inventory_add_lot(%L, %L, 0, null, null, null, null, null, null, null, null)$$, :'can', :'coz'), 'a_quantidade_deve_ser_positiva', 'lote com quantidade positiva');
select throws_like(format($$select public.inventory_add_lot(%L, %L, 1, null, null, null, null, null, null, null, null)$$, :'can', :'vazia'), 'escolha_uma_divisao_ativa', 'divisão inativa não recebe material');
select is((select origin::text from public.inventory_lots where id = :'lot'), 'nao_informada', 'origem padrão: não informada');

select public.inventory_transfer_lot(:'lot', :'est', 4, 'metade') as lot2 \gset
select is((select quantity from public.inventory_lots where id = :'lot'), 8, 'transferência parcial tira do lote de origem');
select is((select quantity || '@' || (location_id = :'est') from public.inventory_lots where id = :'lot2'), '4@true', 'transferência parcial cria lote no destino');
select is((select unit_value_cents from public.inventory_lots where id = :'lot2'), 500::bigint, 'lote novo herda o valor');
select is(public.inventory_transfer_lot(:'lot2', :'niv', null, null), :'lot2'::uuid, 'transferência total move o próprio lote');
select ok((select location_id = :'niv' from public.inventory_lots where id = :'lot2'), 'lote inteiro na nova divisão');
select throws_like(format($$select public.inventory_transfer_lot(%L, %L, null, null)$$, :'lot2', :'niv'), 'o_lote_ja_esta_nesta_divisao', 'transferência para a mesma divisão');
select throws_like(format($$select public.inventory_transfer_lot(%L, %L, 99, null)$$, :'lot2', :'coz'), '{"key": "quantidade_invalida_o_lote_tem"%', 'transferência maior que o lote');

select public.inventory_set_lot_condition(:'lot2', 'ruim', 1, null) as lot3 \gset
select is((select quantity from public.inventory_lots where id = :'lot2'), 3, 'condição parcial tira do lote');
select is((select quantity || ' ' || condition from public.inventory_lots where id = :'lot3'), '1 ruim', 'condição parcial cria lote com a nova condição');
select throws_like(format($$select public.inventory_set_lot_condition(%L, 'ruim', null, null)$$, :'lot3'), 'o_lote_ja_esta_nesta_condicao', 'condição igual recusada');

select throws_like(format($$select public.inventory_adjust_lot(%L, 9, null)$$, :'lot'), 'explique_o_ajuste_na_observacao', 'ajuste exige observação');
select throws_like(format($$select public.inventory_adjust_lot(%L, 8, 'igual')$$, :'lot'), 'a_quantidade_nao_mudou', 'ajuste sem mudança recusado');
select lives_ok(format($$select public.inventory_adjust_lot(%L, 9, 'contagem')$$, :'lot'), 'ajuste com observação');
select is((select details from public.inventory_movements where lot_id = :'lot' and kind = 'ajuste'), '{"to": 9, "from": 8}'::jsonb, 'ajuste guarda de/para');

select throws_like(format($$select public.inventory_write_off_lot(%L, 1, null, null)$$, :'lot'), 'escolha_o_motivo_da_baixa', 'baixa exige motivo');
select throws_like(format($$select public.inventory_write_off_lot(%L, 10, 'perda', null)$$, :'lot'), '{"key": "quantidade_invalida_o_lote_tem"%', 'baixa maior que o lote');
select lives_ok(format($$select public.inventory_write_off_lot(%L, 2, 'perda', 'sumiram')$$, :'lot'), 'baixa parcial');
select lives_ok(format($$select public.inventory_write_off_lot(%L, null, 'descarte', null)$$, :'lot3'), 'baixa total');
select is((select quantity from public.inventory_lots where id = :'lot') + (select quantity from public.inventory_lots where id = :'lot3'), 7, 'baixas descontadas do estoque');
select is((select write_off_reason::text from public.inventory_movements where lot_id = :'lot3' and kind = 'baixa'), 'descarte', 'motivo da baixa no movimento');

select throws_like(format($$select public.inventory_save_material(%L, %L, null, 'Caneca', 'unit', false, 10, null)$$, :'gid_a', :'can'), 'nao_e_possivel_trocar_o_controle_peca_quantidade_de_um', 'controle não muda com estoque');

-- Peças com etiqueta ---------------------------------------------------------------------------
select throws_like(format($$select public.inventory_add_unit(%L, %L, 'GEAS-1-1', null, null, null, null, null, null, null, null, null)$$, :'bar', :'est'), 'a_etiqueta_segue_o_formato_geas_000_0000', 'formato da etiqueta');
select throws_like(format($$select public.inventory_add_unit(%L, %L, 'GEAS-002-0001', null, null, null, null, null, null, null, null, null)$$, :'bar', :'est'), '{"key": "a_etiqueta_deve_comecar_com_geas_codigo_da_familia"%', 'etiqueta com o código da família');
select throws_like(format($$select public.inventory_add_unit(%L, %L, 'GEAS-001-0001', null, null, null, null, null, null, null, null, null)$$, :'lamp', :'est'), 'defina_a_familia_do_material_com_codigo_antes_de_etiquetar', 'etiqueta exige família com código');
select throws_like(format($$select public.inventory_add_unit(%L, %L, null, null, null, null, null, null, null, null, null, null)$$, :'can', :'est'), 'este_material_e_controlado_por_quantidade_cadastre_um_lote', 'lote não recebe peça');
select public.inventory_add_unit(:'bar', :'est', 'geas-001-0001', 'B1', 'verde', 'bom', 15000, null, 'compra', null, null, null) as u1 \gset
select is((select tag from public.inventory_units where id = :'u1'), 'GEAS-001-0001', 'etiqueta normalizada em maiúsculas');
select throws_like(format($$select public.inventory_add_unit(%L, %L, 'GEAS-001-0001', null, null, null, null, null, null, null, null, null)$$, :'bar', :'est'), '{"key": "a_etiqueta_ja_esta_em_uso", "args": ["GEAS-001-0001"]}', 'etiqueta única');
select public.inventory_add_unit(:'bar', :'est', null, 'B2', null, 'regular', 9000, null, null, null, null, null) as u2 \gset
select is((select tag from public.inventory_units where id = :'u2'), null, 'etiqueta opcional');
select lives_ok(format($$select public.inventory_add_unit(%L, %L, null, null, null, null, null, null, null, null, null, null)$$, :'lamp', :'est'), 'peça sem etiqueta em família sem código');
select is(public.inventory_next_tag(:'fam'), 'GEAS-001-0002', 'próxima etiqueta livre da família');
select is(public.inventory_next_tag(:'fam_sem'), null, 'família sem código não sugere etiqueta');
select lives_ok(format($$select public.inventory_update_unit(%L, 'GEAS-001-0007', 'B2', null, 9000, null, null, null, null, null)$$, :'u2'), 'etiqueta a peça depois');
select is(public.inventory_next_tag(:'fam'), 'GEAS-001-0008', 'sugestão segue a maior etiqueta');

select lives_ok(format($$select public.inventory_set_unit_condition(%L, 'regular', 'esteio torto')$$, :'u1'), 'condição da peça');
select lives_ok(format($$select public.inventory_transfer_unit(%L, %L, null)$$, :'u1', :'coz'), 'transfere peça');
select lives_ok(format($$select public.inventory_write_off_unit(%L, 'extravio', null)$$, :'u2'), 'baixa da peça');
select throws_like(format($$select public.inventory_transfer_unit(%L, %L, null)$$, :'u2', :'coz'), 'esta_peca_ja_foi_baixada', 'peça baixada não se move');

-- Estoque por material ------------------------------------------------------------------------
select is((select quantity from public.inventory_material_rows where id = :'can'), 10, 'quantidade do material = soma dos lotes');
select is((select estimated_value_cents from public.inventory_material_rows where id = :'can'), 5000::bigint, 'valor estimado = quantidade × valor do lote');
select is((select below_minimum from public.inventory_material_rows where id = :'can'), false, 'no mínimo não alerta');
select lives_ok(format($$select public.inventory_save_material(%L, %L, null, 'Caneca', 'lot', false, 11, null)$$, :'gid_a', :'can'), 'sobe o estoque mínimo');
select is((select below_minimum from public.inventory_material_rows where id = :'can'), true, 'abaixo do mínimo alerta');
select is((select quantity || '/' || estimated_value_cents from public.inventory_material_rows where id = :'bar'), '1/15000', 'peça baixada não conta');

-- Revisão: chefe para revisar, gestor e admin já revisados ---------------------------------------
select is((select count(*)::int from public.inventory_movements where created_by = '00000000-0000-0000-0000-00000000f0a4' and review_status <> 'para_revisar'), 0, 'todos os movimentos do chefe para revisar');

select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select public.inventory_add_lot(:'can', :'coz', 3, null, null, '2027-05-31', null, 'doacao', null, null, null) as lot_g \gset
select is((select review_status::text || (reviewed_by = created_by) from public.inventory_movements where lot_id = :'lot_g'), 'revisadotrue', 'movimento do gestor nasce revisado');
select throws_like(format($$select public.inventory_save_family(%L, %L, 'Barracas', '002')$$, :'gid_a', :'fam'), 'ha_pecas_etiquetadas_com_o_codigo_atual_desta_familia', 'código da família preso às etiquetas');
select throws_like(format($$select public.inventory_save_location(%L, %L, null, 'Cozinha', null, false)$$, :'gid_a', :'coz'), 'esvazie_a_divisao_materiais_e_subdivisoes_ativas_antes_de', 'divisão com estoque não inativa');
select is((select next_expiry from public.inventory_material_rows where id = :'can'), '2027-05-31'::date, 'próxima validade do material');

-- Estoque por divisão (033): lotes com saldo e peças não baixadas ------------------------------------
select is((select quantity || '/' || value_cents from public.inventory_stock_by_location where material_id = :'bar' and location_id = :'coz'), '1/15000', 'peça transferida conta na divisão; baixada não');
select is((select sum(quantity)::int from public.inventory_stock_by_location where material_id = :'can'), (select quantity from public.inventory_material_rows where id = :'can'), 'soma por divisão = total do material (lote zerado fora)');

-- Estado e valor unitário por divisão (042): pior condição, quantidade por condição e faixa do unitário.
select public.inventory_add_lot(:'can', :'coz', 2, 'ruim', 800, null, null, null, null, null, 'Categoria: Primeiros Socorros') as lot_ruim \gset
select is((select worst_condition::text from public.inventory_stock_by_location where material_id = :'can' and location_id = :'coz'), 'ruim', 'estado da divisão = pior condição');
select is((select conditions from public.inventory_stock_by_location where material_id = :'can' and location_id = :'coz'), '{"bom": 7, "ruim": 2}'::jsonb, 'quantidade por condição (lote sem condição fora)');
select is((select min_unit_cents || '-' || max_unit_cents from public.inventory_stock_by_location where material_id = :'can' and location_id = :'coz'), '500-800', 'faixa do valor unitário (lote sem valor fora)');
select is((select worst_condition::text || ' ' || conditions::text from public.inventory_stock_by_location where material_id = :'bar' and location_id = :'coz'), 'regular {"regular": 1}', 'peça conta pela sua condição');
select is((select count(*)::int from public.inventory_stock_by_location where material_id = :'bar' and location_id = :'est'), 0, 'peça baixada não entra no estado');

-- Busca ampliada (043): nome, família, observação do lote e etiqueta da peça, sem acento e em minúsculas.
select is(public.inventory_search_normalize('Cerimônia AÇÃO'), 'cerimonia acao', 'normaliza acento e caixa');
select ok((select search_text like '%categoria: primeiros socorros%' from public.inventory_material_rows where id = :'can'), 'busca acha a observação do lote com saldo');
select ok((select search_text like '%geas-001-0001%' and search_text like '%barracas%' from public.inventory_material_rows where id = :'bar'), 'busca acha etiqueta e família da peça');
select ok((select search_text not like '%b2%' from public.inventory_material_rows where id = :'bar'), 'peça baixada fora da busca');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_add_lot(:'can', :'coz', 1, null, null, null, null, null, null, null, null) as lot_adm \gset
select is((select review_status::text from public.inventory_movements where lot_id = :'lot_adm'), 'revisado', 'movimento do admin nasce revisado');

-- Registro rápido (045): fica para revisar mesmo do admin/gestor; o setting não vaza para o que vem depois.
select lives_ok(format($$select public.inventory_quick('adjust_lot', jsonb_build_object('lot_id', %L, 'quantity', 2, 'notes', 'contado no celular'))$$, :'lot_adm'), 'admin ajusta pelo registro rápido');
select is((select review_status::text || '/' || channel || '/' || (reviewed_by is null) from public.inventory_movements where lot_id = :'lot_adm' and kind = 'ajuste'), 'para_revisar/rapido/true', 'registro rápido do admin fica para revisar');
select public.inventory_transfer_lot(:'lot_adm', :'est', 1, null) as lot_adm_t \gset
select is((select review_status::text || '/' || channel from public.inventory_movements where lot_id = :'lot_adm_t' and kind = 'transferencia'), 'revisado/web', 'depois do rápido, a tela normal volta a nascer revisada');
select throws_like($$select public.inventory_quick('apagar_tudo', '{}'::jsonb)$$, '{"key": "acao_de_registro_rapido_desconhecida"%', 'ação rápida desconhecida');
select public.inventory_quick('new_material', jsonb_build_object('group_id', :'gid_a', 'name', 'Lanterna rápida', 'tracking', 'lot', 'location_id', :'coz', 'quantity', 4, 'condition', 'bom'))->>'id' as quick_mat \gset
select is((select string_agg(kind::text || ':' || review_status::text || ':' || channel, ',' order by id) from public.inventory_movements where material_id = :'quick_mat'), 'edicao:para_revisar:rapido,entrada:para_revisar:rapido', 'cadastro rápido: material e primeira entrada para revisar');

-- Revisão pelo gestor (044) ------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_like(format($$select public.inventory_review_movements(%L, array[1::bigint], null)$$, :'gid_a'), 'apenas_o_gestor_do_inventario_revisa_movimentos', 'chefe não revisa');
select lives_ok(format($$select public.inventory_quick('adjust_lot', jsonb_build_object('lot_id', %L, 'quantity', 3, 'notes', 'chefe no celular'))$$, :'lot_adm'), 'chefe usa o registro rápido');
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select throws_like(format($$select public.inventory_review_movements(%L, array[1::bigint], null)$$, :'gid_b'), 'apenas_o_gestor_do_inventario_revisa_movimentos', 'gestor não revisa outro grupo');
select is(public.inventory_review_movements(:'gid_a',
  array(select id from public.inventory_movements where group_id = :'gid_a' and review_status = 'para_revisar') || 999999999::bigint, ' conferido com o chefe '),
  (select count(*)::int from public.inventory_movements where group_id = :'gid_a' and review_status = 'para_revisar' and created_by is not null) +
  (select count(*)::int from public.inventory_movements where group_id = :'gid_a' and review_status = 'para_revisar' and created_by is null),
  'gestor revisa os do chefe e os rápidos (id inexistente ignorado)');
select is((select count(*)::int from public.inventory_movements where group_id = :'gid_a' and review_status = 'para_revisar'), 0, 'nada mais para revisar');
select count(*)::int as reviewed_n from public.inventory_movements where group_id = :'gid_a' and review_notes = 'conferido com o chefe' and reviewed_by = '00000000-0000-0000-0000-00000000f0a5' \gset
select is(public.inventory_review_movements(:'gid_a', array(select id from public.inventory_movements where group_id = :'gid_a'), null), 0, 'já revisados não contam de novo');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is((select count(*)::int from public.audit_events where group_id = :'gid_a' and action = 'inventory.reviewed'), :reviewed_n, 'nota, revisor e um evento de auditoria por movimento');

-- Sem escrita direta (só as funções) ------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_ok(format($$insert into public.inventory_locations(group_id, name) values (%L, 'Direta')$$, :'gid_a'), '42501', null, 'sem INSERT direto em divisões');
select throws_ok(format($$insert into public.inventory_families(group_id, name) values (%L, 'Direta')$$, :'gid_a'), '42501', null, 'sem INSERT direto em famílias');
select throws_ok(format($$insert into public.inventory_materials(group_id, name, tracking) values (%L, 'Direto', 'lot')$$, :'gid_a'), '42501', null, 'sem INSERT direto em materiais');
select throws_ok(format($$insert into public.inventory_lots(group_id, material_id, location_id, quantity) values (%L, %L, %L, 1)$$, :'gid_a', :'can', :'coz'), '42501', null, 'sem INSERT direto em lotes');
select throws_ok(format($$insert into public.inventory_units(group_id, material_id, location_id) values (%L, %L, %L)$$, :'gid_a', :'bar', :'coz'), '42501', null, 'sem INSERT direto em peças');
select throws_ok(format($$insert into public.inventory_movements(group_id, kind, material_id, review_status) values (%L, 'ajuste', %L, 'revisado')$$, :'gid_a', :'can'), '42501', null, 'sem INSERT direto em movimentos');
select is(tests.affected(format($$update public.inventory_lots set quantity = 999 where group_id = %L$$, :'gid_a')), 0, 'sem UPDATE direto em lotes');
select is(tests.affected(format($$update public.inventory_movements set review_status = 'revisado' where group_id = %L$$, :'gid_a')), 0, 'chefe não se autorrevisa');
select is(tests.affected(format($$delete from public.inventory_movements where group_id = %L$$, :'gid_a')), 0, 'sem DELETE direto em movimentos');

-- Contagens anuais (035): gestor registra/corrige; chefe não; sem escrita direta -------------------
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select public.inventory_record_count(:'can', :'coz', 2025, 7, null) as cnt \gset
select lives_ok(format($$select public.inventory_record_count(%L, %L, 2025, 9, 'recontado')$$, :'can', :'coz'), 'corrige a contagem do ano');
select is((select quantity || '/' || count(*) over () from public.inventory_counts where group_id = :'gid_a'), '9/1', 'uma contagem por ano, material e divisão');
select throws_like(format($$select public.inventory_record_count(%L, %L, 1990, 1, null)$$, :'can', :'coz'), 'ano_invalido', 'ano fora do intervalo');
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_like(format($$select public.inventory_record_count(%L, %L, 2025, 1, null)$$, :'can', :'coz'), 'material_nao_encontrado_ou_sem_permissao', 'chefe não registra contagem');
select throws_ok(format($$insert into public.inventory_counts(group_id, year, material_id, location_id, quantity) values (%L, 2024, %L, %L, 1)$$, :'gid_a', :'can', :'coz'), '42501', null, 'sem INSERT direto em contagens');

-- Consulta lê, mas não altera -------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.inventory_materials where group_id = :'gid_a'), 4, 'consulta lê os materiais (com o do registro rápido)');
select throws_like(format($$select public.inventory_add_lot(%L, %L, 1, null, null, null, null, null, null, null, null)$$, :'can', :'coz'), 'material_nao_encontrado_ou_sem_permissao', 'consulta não dá entrada');

-- Grupo B não vê nem altera nada de A -----------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.inventory_locations where group_id = :'gid_a') + (select count(*)::int from public.inventory_materials where group_id = :'gid_a')
  + (select count(*)::int from public.inventory_lots where group_id = :'gid_a') + (select count(*)::int from public.inventory_units where group_id = :'gid_a')
  + (select count(*)::int from public.inventory_movements where group_id = :'gid_a') + (select count(*)::int from public.inventory_families where group_id = :'gid_a'), 0, 'B não lê o inventário de A');
select is((select count(*)::int from public.inventory_material_rows where group_id = :'gid_a') + (select count(*)::int from public.inventory_location_paths where group_id = :'gid_a')
  + (select count(*)::int from public.inventory_stock_by_location where group_id = :'gid_a') + (select count(*)::int from public.inventory_counts where group_id = :'gid_a'), 0, 'B não lê as visões de A');
select throws_like(format($$select public.inventory_add_lot(%L, %L, 1, null, null, null, null, null, null, null, null)$$, :'can', :'coz'), 'material_nao_encontrado_ou_sem_permissao', 'B não dá entrada em A');
select throws_like(format($$select public.inventory_transfer_lot(%L, %L, null, null)$$, :'lot', :'coz'), 'lote_nao_encontrado_ou_sem_permissao', 'B não move lote de A');
select throws_like(format($$select public.inventory_save_location(%L, null, null, 'Invasora', null)$$, :'gid_a'), 'sem_permissao_para_alterar_divisoes', 'B não cria divisão em A');
select throws_like(format($$select public.inventory_next_tag(%L)$$, :'fam'), 'familia_nao_encontrada', 'B não consulta etiquetas de A');
-- Lotes iguais se juntam (046): mesma divisão, condição, validade e variação ---------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select public.inventory_save_material(:'gid_a', null, null, 'Distintivo de Promessa', 'lot', false, null, null) as dist \gset
select public.inventory_add_lot(:'dist', :'coz', 1, 'novo', 1000, null, null, 'compra', null, null, null) as dist_lot \gset
select is(public.inventory_add_lot(:'dist', :'coz', 3, 'novo', 2000, null, '2026-11-01', 'compra', 'Loja Escoteira', '123', 'reposição')::text, :'dist_lot', 'comprar mais do mesmo soma no lote');
select is((select quantity || '/' || unit_value_cents || '/' || coalesce(notes, '-') from public.inventory_lots where id = :'dist_lot'), '4/1750/-', 'soma a quantidade, valor pela média ponderada, lote mantém os dados');
select is((select details->>'supplier' || '/' || (details->>'merged') || '/' || (details->>'from') || '→' || (details->>'to') from public.inventory_movements where lot_id = :'dist_lot' and kind = 'entrada' order by id desc limit 1),
  'Loja Escoteira/true/1→4', 'dados da compra ficam no movimento');
select isnt(public.inventory_add_lot(:'dist', :'coz', 2, 'novo', null, null, null, null, null, null, null, 'modelo antigo')::text, :'dist_lot', 'variação diferente é outro lote');
select is(public.inventory_add_lot(:'dist', :'coz', 1, 'novo', null, null, null, null, null, null, null, ' modelo   antigo ')::text,
  (select id::text from public.inventory_lots where material_id = :'dist' and variant = 'modelo antigo'), 'mesma variação (normalizada) soma');
select isnt(public.inventory_add_lot(:'dist', :'coz', 1, 'regular', null, null, null, null, null, null, null)::text, :'dist_lot', 'condição diferente é outro lote');
select is(public.inventory_set_lot_condition((select id from public.inventory_lots where material_id = :'dist' and condition = 'regular'), 'novo', null, null)::text,
  :'dist_lot', 'mudar a condição para a de um lote igual soma nele');
select is((select quantity from public.inventory_lots where id = :'dist_lot'), 5, 'lote recebeu a unidade');
select public.inventory_transfer_lot(:'dist_lot', :'est', 2, null) as dist_est \gset
select isnt(:'dist_est'::text, :'dist_lot'::text, 'transferência parcial separa um lote no destino');
select is(public.inventory_transfer_lot(:'dist_lot', :'est', 3, null)::text, :'dist_est', 'transferir o resto soma no lote igual do destino');
select is((select string_agg(location_id::text || ':' || quantity, ',' order by quantity) from public.inventory_lots where material_id = :'dist' and variant is null and quantity > 0),
  :'est' || ':5', 'um lote só no destino');
select tests.logout() \gset

select tests.logout() \gset

select is((select count(*)::int from public.audit_events where group_id = :'gid_a' and action like 'inventory.%' and details ? 'movement_id'),
  (select count(*)::int from public.inventory_movements where group_id = :'gid_a'), 'cada movimento tem seu evento de auditoria');
select is((select count(*)::int from public.audit_events where group_id = :'gid_a' and action ~ '^inventory\.(location|family)_'), 14, 'divisões e famílias auditadas');

select * from finish();
rollback;
