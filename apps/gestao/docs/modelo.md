# Modelo e vocabulário

Termos usados na interface, no código e na documentação. Quando um termo aparecer em outro lugar com outro sentido, corrija lá.

| Termo | O que é | No banco |
|---|---|---|
| **Conta** | Onde o dinheiro está: conta corrente, poupança, caixa. Cada lançamento pertence a uma conta. | `accounts` |
| **Conta contábil** | Código do plano de contas do sistema contábil de destino (`0.0.0.0.0000`). Sempre escrito por extenso: nunca chame de "conta" só. A rubrica tem uma (várias rubricas podem usar a mesma); a conta pode ter uma, usada como contrapartida. | `categories.ledger_code`, `accounts.ledger_code` (domínio `ledger_code`) |
| **Para revisar** | Lançamento feito pelo registro rápido (`/rapido`, celular): entra já e conta nos relatórios, mas fica marcado até a tesouraria conferir, completar (conta, documento, rateio) e marcar como revisado. | `ledger_entries.review_status` (`para_revisar` / `revisado`), `create_quick_ledger_entry`, `review_ledger_entries` (049) |
| **Extrato / linha do extrato** | O que veio do banco num arquivo OFX. É o "fato" do banco e não é editado. | `statement_imports`, `statement_lines` |
| **ID OFX** | O `FITID` da linha do extrato. Não é único (nem combinado com a conta), mas junta a movimentação do banco ao lançamento e aos seus rateios. | `statement_lines.external_id`; nas visões, `external_ids` |
| **Lançamento** | Movimentação registrada no app: data, **nome do lançamento** (breve, como aparece no extrato: quem pagou/recebeu, emitente; o detalhe fica na descrição de cada rateio), conta, forma de pagamento, documento e total. | `ledger_entries` (`name` = nome do lançamento) |
| **Rateio** | Parte do lançamento numa rubrica, com descrição e associado opcional. O sinal vem da rubrica. | `entry_splits` |
| **Rubrica** | Classificação gerencial do grupo, em árvore (`1.x` receita, `2.x` despesa). A árvore é rubrica pai + posição; o código é derivado e renumerado a cada gravação da árvore (os rateios apontam para a rubrica, não para o código). A tela edita como rascunho e grava tudo de uma vez (`save_category_tree`). Excluir leva os rateios para a rubrica de cima. Traduzida para a contabilidade pela conta contábil. | `categories.parent_id`, `position`, `code` |
| **Conciliação** | Vínculo entre linhas do extrato e lançamentos da mesma conta cujas somas batem (1:1, 1:N, N:1). | `reconciliation_links` |
| **Mensalidade** | Caixinha associado × mês (março a dezembro): pago ou atenção (registrados), atrasado (calculado pelo vencimento). Ligada aos rateios da rubrica de mensalidade. | `fee_records`, `fee_record_splits` |
| **Seção** | Divisão de um ramo (Alcateia, Tropa Escoteira, Clã…), cadastrada em Configurações › Associados. Adultos não têm seção (são só o ramo). O ramo da seção não muda. A divisão do associado é escolhida num único seletor em hierarquia (Ramo › Seção › Equipe): a equipe define a seção, e a seção, o ramo. | `sections`; `associates.section_id` |
| **Patrulha** | Na tela, **Equipe**: divisão opcional da seção (patrulha, matilha…). Só seções de Lobinho, Escoteiro e Sênior se dividem; o Clã Pioneiro não. O associado só entra numa equipe da sua seção. | `patrols`; `associates.patrol_id` |
| **Conta a receber (Devedores)** | Tudo o que um associado deve ao grupo, em **linhas**, cada uma numa rubrica de receita (mensalidade, lojinha, atividades…), com data, valor, descrição e origem: **Nova dívida** em Devedores (uma ou mais linhas; numa rubrica de venda, com os itens vendidos), **linha de dívida** num lançamento (o que ficou a pagar, fora do caixa: ex. itens de R$ 30, recebido R$ 10, linha de R$ 20; os itens fecham **por rubrica** — itens = rateios do caixa + linhas de dívida da mesma rubrica, sem precisar do mesmo associado), lançamento sem nada recebido (só linhas) ou **mensalidade** marcada "Não pago". O acordo de pagamento é da conta. Cada linha é paga **só por rateios ligados a ela**, que entram na rubrica dela, em quantas parcelas for (pagamento parcial livre); ao receber, a tela reparte o valor pelas linhas, da mais antiga para a mais nova, e dá para ajustar. Rateio avulso do associado não paga dívida. Quitada a linha de mensalidade, o mês fica Pago. Situação: em aberto, parcial ou quitada. A consulta vê as linhas sem o associado ("Devedor N"). | `debts` (linhas: `category_id`, `origin`, `origin_entry_id`, `fee_record_id`), `debt_accounts` (acordo), `entry_splits.debt_id` |
| **Isenção** | Associado que não paga mensalidade naquele ano (voluntário, bolsa…), com motivo. | `fee_exemptions` |
| **Vencimento** | Regra do grupo: dia N, N-ésimo dia útil ou fim do mês. | `fee_settings` |
| **Documentos** | Situação do comprovante: Pendente ou Arquivado (parâmetro de URL `pasta`, por compatibilidade). | `ledger_entries.document_filed` |
| **Comprovante (anexo)** | Cópia digital (PDF, JPG, PNG ou HEIC, até 10 MB) anexada ao lançamento. Não muda **Documentos**, que continua sendo a pasta física. | `entry_attachments`; arquivo no bucket privado `comprovantes` |

## Abas de Lançamentos

- **Movimentações** (`/lancamentos/movimentacoes`): um lançamento por linha.
- **Detalhamento** (`/lancamentos/detalhamento`): um rateio por linha.
- **Realizado** (`/lancamentos/realizado?ano=`): rubricas × meses do ano, como a planilha do Realizado.
- `ofx=<FITID>` filtra pelo ID OFX: o lançamento, seus rateios e os demais lançamentos pagos pela mesma movimentação.
- Tesouraria e administração podem marcar lançamentos na visão Movimentações e movê-los em lote para outra conta (ex.: tirar de "A definir"); conciliados que mudam de conta perdem o vínculo, como em Trocar conta.
- `conciliado=sim` / `conciliado=nao` filtra pelo vínculo com o extrato (coluna `reconciled` das duas visões); sem o parâmetro, ou com as duas opções, mostra todos. Nas listas, o conciliado se reconhece pela coluna ID OFX preenchida (FITID das linhas vinculadas).

## Comprovantes anexados

- Arquivo no bucket privado `comprovantes` (migration 027), caminho `<group_id>/<entry_id>/<uuid>.<ext>`. As políticas de `storage.objects` leem o grupo e o lançamento do caminho: membros do grupo leem; tesouraria/administração enviam (só para um lançamento do próprio grupo) e apagam; não há sobrescrita.
- Envio em dois passos (`app/lancamentos/actions.ts`): `prepareAttachmentUpload` valida tipo/tamanho e cria uma URL de envio assinada; o navegador manda o arquivo direto ao Storage (não passa pelo servidor do app); `registerAttachment` chama `add_entry_attachment`, que confere o objeto em `storage.objects` (tipo e tamanho vêm do Storage) e audita. Se o registro falhar, o arquivo é apagado.
- Abrir/baixar: `GET /lancamentos/<id>/anexos/<anexoId>[?baixar=1]` redireciona para uma URL assinada de 60 s. Consulta pode abrir e baixar.
- Excluir: `delete_entry_attachment` remove o registro, audita e devolve o caminho; o app apaga o arquivo pela API do Storage (o banco não apaga `storage.objects`). Excluir o lançamento apaga os registros em cascata e o app apaga os arquivos em seguida.
- Nas listas de Lançamentos, um clipe ao lado de Documentos mostra quantos comprovantes o lançamento tem (uma consulta por página em `entry_attachments`, fora das visões).
- Regras compartilhadas (tipos, limite, caminho): `lib/attachments.ts`, iguais às da migration.

## Itens vendidos (Lojinha)

- Rubrica de receita marcada **venda de itens** em Configurações › Rubricas (menu ⋯; vale também para as de baixo): o rateio ganha a seção **Itens vendidos** (lote à venda do Inventário, quantidade, preço unitário sugerido pelo lote). Com itens, o valor da rubrica é a soma deles.
- O estoque acompanha o lançamento (019): salvar dá baixa no lote vendido (motivo venda), editar baixa ou devolve a diferença ao mesmo lote, excluir devolve tudo (021). `entry_sale_items` (itens por rateio, com `lot_id`) e `entry_sale_draws` (quanto saiu de cada lote).
- **Venda fiada** (022–024): venda paga em parte ou toda a pagar vira linha na conta do associado (Devedores): no lançamento, "Criar dívida com a diferença" ou "Adicionar dívida"; sem nada recebido, "Lançar dívida" grava só a linha, com os itens; o estoque baixa na hora.
- Os lotes oferecidos vêm de `finance_sale_lots` (legível por quem lê o Financeiro, mesmo sem acesso ao Inventário). Rubrica em lote, agrupar e desagrupar recusam rateios com itens; tirar a marca de uma rubrica com vendas é recusado.

## Fluxo

OFX → linhas do extrato (abertas) → conciliação (vincular a lançamentos existentes ou criar a partir da linha) → lançamento com rateios por rubrica → conta contábil → CSV para a contabilidade.

## Regras de escrita

Toda escrita passa por funções SQL `security definer` que validam o papel (`can_edit_group`) e gravam `audit_events`. Não há políticas de escrita direta em `categories`, `payment_methods`, `accounts` nem nas tabelas de extrato e conciliação. No app, a sessão e o grupo vêm de `lib/server/session.ts` (`pageSession`, `pageMember`, `memberOrError`, `financeEditorOrError`, `requireFinanceEditor`, `requireAdmin`).

## Histórico de alterações

`audit_events` só é lido diretamente por administradores. A página de detalhes do lançamento mostra a qualquer membro do grupo o histórico daquele lançamento pela função `ledger_entry_history` (`023`): criação, edições (antes → depois, inclusive rateios incluídos e removidos), documentos, comprovantes anexados ou removidos, conta, fora do extrato e vínculos de conciliação que o incluem, com data, hora e e-mail de quem fez.
