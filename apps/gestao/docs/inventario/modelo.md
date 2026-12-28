# Modelo e vocabulário do Inventário

Decisões sobre o funcionamento do Inventário, tomadas antes da implementação. Termos usados na interface, no código e na documentação; quando um termo aparecer em outro lugar com outro sentido, corrija lá. Nomes de tabela marcados com *(proposto)* ainda não existem.

O regulamento patrimonial do grupo está para ser aprovado em assembleia. Até lá, regras que dependem dele (prazos, quem pode dar baixa, valores mínimos para registro) não ficam fixas no banco; depois da aprovação, conferir este documento contra o regulamento.

## Termos

| Termo | O que é | No banco |
|---|---|---|
| **Material** | Tipo de coisa que o grupo tem: "Barraca iglu 4 pessoas", "Caneca de alumínio", "Botijão de gás P13". É o que aparece no cadastro e nas listas. Controlado por **peça** (com etiqueta) ou por **quantidade**, nunca os dois. | `inventory_items` (a reformular) |
| **Peça** | Unidade individual de um material controlado por peça (barraca, fogareiro, lampião), com etiqueta, divisão, condição e histórico próprios. | `inventory_units` *(proposto)* |
| **Lote** | Quantidade de um material sem etiqueta (pratos, canecas, estacas, remédios) numa divisão, com condição, valor estimado e validade próprios. O mesmo material pode ter vários lotes, na mesma divisão ou em outras: "3 fogareiros bons a R$ 80" e "1 com a caixa quebrada a R$ 40" são dois lotes. Um lote é o material numa divisão com a mesma **condição**, **validade** e **variação** (texto opcional, ex.: "modelo antigo" para o distintivo de Promessa antigo ao lado do novo): uma entrada, transferência ou mudança de condição igual a um lote que já existe **soma nele** (valor unitário pela média ponderada; origem, fornecedor, NF e data da entrada ficam no movimento). | `inventory_lots` (`variant`; 046) |
| **Consumível** | Material que acaba com o uso (gás, fita, pilhas, primeiros socorros). Sempre por lote, com **estoque mínimo**; sai por **consumo**. | marcação no material |
| **Validade** | Data de vencimento do lote, quando houver (remédios, repelente, protetor solar, gás). O app avisa dos lotes vencidos e perto de vencer. | `inventory_stock.expires_on` *(proposto)* |
| **Família** | Agrupamento de materiais com o mesmo código de etiqueta (3 dígitos): todas as barracas = `001`, independentemente do modelo. | *(proposto)* |
| **Etiqueta** | Código da peça no formato `GEAS-000-0000`: código da **família** e contagem dentro da família (4 dígitos). Opcional por enquanto: as etiquetas físicas ainda não existem, e o número é preenchido quando a etiqueta for colocada na peça (o app pode sugerir o próximo livre da família). Única no grupo, nunca reaproveitada; não muda quando a peça troca de divisão. | `inventory_units.tag` *(proposto)* |
| **Divisão** | Onde o material fica guardado na sede, em árvore e com quantos níveis forem precisos: Diretoria › Estante, Diretoria › Armário de ferro, Cozinha › Estante de canecas › 2º nível, Tropa Escoteira › Patrulha Lobo, Distintivos e certificados. A ordem das divisões (e das subdivisões dentro de cada uma) é escolhida pelo gestor, não alfabética; as raízes são os locais macro, as abas da lista de materiais. É o "onde está", não o "de quem é": legalmente, tudo é do grupo, e as patrulhas também são lugar, não dono. Praticamente tudo fica na sede. | `inventory_locations` (`parent_id`, `position`) |
| **Ordem na divisão** | Dentro de cada divisão, os materiais seguem a ordem escolhida por quem configura (proximidade no lugar onde ficam guardados ou lógica dos itens), arrastando na tela Ordenar (link na lista de Materiais). Vale por divisão (o mesmo material pode ter posições diferentes em cada uma); material sem posição vai para o fim, por nome. É a ordem padrão da lista e do PDF de conferência. | `inventory_material_positions`, `inventory_order_materials` (017) |
| **Folha de conferência** | PDF para imprimir (botão Imprimir em Materiais): por divisão, os materiais na ordem escolhida com quantidade, estado, validade e etiquetas das peças, e colunas em branco (Contado, Observação) para a contagem à mão; cada local macro em página nova, ou só a divisão escolhida. | `/inventario/relatorios/conferencia` |
| **Condição** | Estado da peça ou do lote: novo, bom, regular, ruim, em manutenção, inservível ("ruim" é usado pelo grupo e falta no tipo atual). Num lote, todas as unidades têm a mesma condição: "2 ruins, 1 razoável, 1 ok" são três lotes. Também é conferida na conferência anual. | `inventory_condition` (acrescentar `ruim`) |
| **Entrada** | Chegada do material ao grupo. Obrigatórios: data, origem (compra, doação, fabricação própria, não informada) e valor estimado. Opcionais: observação, fornecedor e nota fiscal. | colunas da peça / movimento *(proposto)* |
| **Valor estimado** | Quanto vale cada unidade da peça ou do lote para o patrimônio; lotes do mesmo material podem ter valores diferentes. Diferente do **preço de venda** dos produtos da Lojinha. | *(proposto)* |
| **Baixa** | Saída definitiva do patrimônio, com motivo: perda, extravio, descarte, doação, consumo ou **venda** (só pelo Financeiro, abaixo). Sem anexos (no máximo poucos, se o regulamento exigir). | movimento do tipo baixa *(proposto)* |
| **Movimento** | Registro de toda mudança: entrada, troca de divisão, mudança de condição, ajuste de quantidade, baixa, venda e entrega da Lojinha. É o histórico e a base da revisão. | `inventory_movements` (a ampliar) |
| **Revisão** | Dois status: **Para revisar** e **Revisado**. Todo movimento de quem não revisa, e todo movimento do **registro rápido** (mesmo de quem revisa), vale na hora e fica **para revisar**; os de quem revisa, nas telas normais, já nascem revisados. Quem tem a permissão revisa, inclusive os próprios registros rápidos (Movimentações › Para revisar, em lote, com nota opcional; ou no histórico do material). Há três respostas: **aceitar**, **corrigir** (grava a diferença entre o registrado e o certo, sobre o que o lote tem hoje) e **recusar** (o estoque ou o cadastro volta ao que era). Corrigir e recusar pedem também `movimentar`, exigem o motivo, gravam outro movimento e deixam o original revisado como **Corrigida** ou **Recusada**. Vendas da Lojinha só mudam pelo lançamento no Financeiro. | `inventory_movements.review_status`, `review_notes`; `inventory_review_movements`, `inventory_correct_movement`, `inventory_undo_review` |
| **Registro rápido** | Parte do registro rápido comum aos módulos (`/rapido`, telas de celular) para registrar na hora, com poucos campos: retirar/consumir, entrada, mudar condição, transferir, ajustar contagem e cadastrar material novo (com a primeira entrada; valor e origem o gestor completa). Feitas rapidamente e sujeitas a erro: tudo fica para revisar. | `inventory_movements.channel = 'rapido'`; `inventory_quick` (045) |
| **Contagem anual** | Quantidade contada de um material numa divisão num ano (uma por ano). A planilha trouxe 2024 a 2026; a conferência registra as próximas. A lista de materiais mostra a do ano anterior. Só o gestor registra. | `inventory_counts` |
| **Conferência** | Processo anual (no mínimo), aberto pelo diretor no começo do ano ("Conferência 2027"): os chefes, com as seções, conferem as divisões e lançam as **divergências** de quantidade e de condição; as divergências viram ajustes. | `inventory_audits` *(proposto)* |
| **Lote à venda (Lojinha)** | O que fica à venda é o **lote**, com **preço de venda** próprio (ex.: anéis de lenço de couro e de metal como lotes/variações do mesmo material; os lenços da prateleira da Lojinha à venda e os em uso na patrulha não). Faz parte da chave do lote: lote à venda só soma com lote à venda do mesmo preço, e transferência ou troca de condição levam a marca junto. Quem define preços põe à venda no menu do lote (o lote inteiro ou só parte, que vira um lote separado), ao adicionar o lote, ou em lote na lista de Materiais (todos os lotes da linha, preço mantido). A lista mostra uma sacola nas linhas com lote à venda e tem o filtro "Só à venda". | `inventory_lots.for_sale`, `sale_price_cents`; `inventory_set_lot_sale` (021) |
| **Venda (Lojinha)** | Lançada no Financeiro numa rubrica de receita marcada **venda de itens** (vale para as filhas): o rateio lista os **itens vendidos** (lote à venda, quantidade, preço sugerido pelo lote), cuja soma é o valor do rateio. Salvar dá **baixa** com motivo venda no próprio lote ( canal `financeiro`; fica para revisar para quem não revisa movimentações); editar ou excluir o lançamento devolve a diferença ao mesmo lote (movimento de entrada "devolução de venda"). Rubrica em lote, agrupar e desagrupar não mexem em rateios com itens. Venda **a pagar depois** vira dívida do associado em Devedores e também baixa na hora (`details.debt_id`); excluir a dívida devolve. Compra de reposição: ainda não gera entrada (lançar a entrada no Inventário). | `entry_sale_items.lot_id`, `entry_sale_draws`, `sync_entry_sales` (019, 021) |
| **Entrega (Lojinha)** | Saída sem venda, como o lenço da Acolhida do jovem novo. Registrada no Inventário; o associado que recebeu é opcional. | *(proposto)* |
| **Distintivos e certificados** | Divisão própria com distintivos, insígnias, cordões e certificados, agrupados por família (promessa, especialidades, progressão…). Nunca são vendidos: saem sempre por **entrega**, como o lenço da Acolhida. | *(proposto)* |

## Papéis

Cada pessoa tem a própria lista de permissões (`docs/permissoes.md`), independentes umas das outras:

| Permissão | Pode |
|---|---|
| `inventario:ver` | Ver materiais, lotes, peças e movimentações. As outras dependem dela. |
| `inventario:movimentar` | Entradas, retiradas, transferências, condição, baixas e correções de contagem. |
| `inventario:editar-materiais` | Cadastrar e mudar materiais, família e consumível; converter em peças. |
| `inventario:revisar-movimentacoes` | Revisar o que os outros e o registro rápido gravaram. Com `movimentar`, corrige e recusa. |
| `inventario:configurar` | Divisões, famílias, ordem dos materiais e das variações, junção de cadastros. |
| `lojinha:definir-precos` | Pôr lotes à venda na Lojinha, com o preço. |

Movimentos de quem revisa já nascem revisados nas telas normais; no registro rápido, ficam para revisar.

A tesouraria lança as vendas da Lojinha no Financeiro sem precisar de permissão no Inventário (o banco dá a baixa pelo lançamento; quem revisa movimentações confere).

## Fora do escopo por enquanto

- **Empréstimo e devolução**: próximo passo (ver BACKLOG), com o modelo a decidir. A retirada definitiva (consumo, perda, descarte) já existe como baixa, também no registro rápido. Material que sai para atividade do calendário não conta como empréstimo e não é registrado.
- **Reservas**: as seções não disputam material.
- **QR code** nas etiquetas: possível depois; o formato da etiqueta já comporta.
- **Anexos e fotos** de avaria.

## Ordem de implementação

1. **Cadastro**: material por peça ou por quantidade, consumíveis, divisões em árvore, etiquetas, dados de entrada, baixa. Papéis por app.
2. **Lojinha**: produtos e variações; venda pelo Financeiro (rubrica Lojinha) gerando a saída; entrega gratuita no Inventário.
3. **Revisão** e **registro rápido** (celular).
4. **Conferência** anual.

## Carga inicial

Fonte: planilha "Doc 31 – Inventário" (uma aba por área, quantidades de 2024, 2025 e 2026, estado em texto livre, valor unitário e observações). Na importação:

- Cada aba vira uma divisão, e a formatação da coluna A dá a árvore abaixo dela: negrito com fundo cinza e sem contagem = divisão da aba (Estante, Armário, Gaveteiro, patrulhas); negrito sem fundo e sem contagem = subdivisão da divisão aberta (Armário › Lenços, Camisetas, DME - …; Distintivos › Insígnias de interesse especial › Tribo da Terra), ou da própria aba se nenhuma estiver aberta. A linha logo abaixo de um cabeçalho é o móvel ou recipiente (Estante de ferro, Armário de ferro com portas, Caixa de primeiros socorros) e fica como primeiro material; uma linha em negrito com contagem no meio da lista abre a divisão e é o primeiro material dela (Armário › Caixa de costura, Cozinha › Mesa ao lado da pia).
- A ordem das linhas é a ordem dos materiais em cada divisão (coluna `ordem`) e a das divisões (`inventario-divisoes.csv`, também as vazias).
- Em Camisetas e Moletons o tamanho no fim do nome vira a variação do lote: "Camisetas pretas" é um material com um lote por tamanho (XXG … 8); o singular junta com o plural ("Camiseta cinza 8 (mostruário)" = Camisetas cinzas, variação "8 (mostruário)").
- A divisão da planilha é o ponto de partida: onde ela não diz a estante ou o armário, os chefes completam na primeira conferência.
- Cada linha vira um lote (linhas repetidas do mesmo material, com condição ou valor diferentes, viram lotes diferentes; linhas com contagem por condição, como "2 ruins / 1 razoável / 1 ok", são divididas). A quantidade atual é a de 2026 ou, onde 2026 não foi contado, a de 2025. As contagens de 2024 a 2026 entram como histórico das conferências.
- O estado em texto livre vira condição; o que não for condição (validade, observações) vai para o campo certo.
- Linhas com quantidade atual 0 não viram lote (a planilha guarda o histórico). As marcadas "ver onde está" são candidatas a extravio na primeira conferência.
- A coluna Categoria (só a Alcateia tem: Atividade, Compartilhado, Infraestrutura, Primeiros Socorros) não tem campo próprio no modelo: vai para a observação do lote.
- A aba BARRACAS (B1 a B11, conferidas em 10/01/2026) vira peças com etiqueta, família Barracas (`001`): B1 = `GEAS-001-0001` … B11 = `GEAS-001-0011`, com o código antigo e a descrição de cada uma, no material "Barraca etiquetada" e na divisão provisória Almoxarifado › Barracas (a conferir). Falta conciliar com as linhas de barraca das abas das seções (que continuam como lotes), para não contar a mesma barraca duas vezes.
- A aba da Alcateia (hoje ALCATEIA TESTE, com o cabeçalho na linha 1 e sem divisões) entra inteira na divisão Alcateia.
- Descartados: as linhas "a adquirir" (lista de compras, não patrimônio).
- Lenços, camisetas, moletons e distintivos entram, por enquanto, como materiais por quantidade em subdivisões (Diretoria › Armário › Lenços, Distintivos e certificados › <grupo>…), sem família.

Conversor de referência (os CSV são dados do grupo e não são versionados):

```bash
npm run inventory:csv --workspace=@geas/gestao -- <planilha.xlsx> <pasta>   # gera inventario-lotes.csv e inventario-pecas.csv
```

Os dois arquivos seguem o contrato de importação (`apps/gestao/docs/importacao.md`) e entram pela tela **Importar**
(`/importar`), em qualquer banco (local ou produção): a carga substitui o inventário inteiro, e só é aceita enquanto
nada foi registrado pelo app (movimentos no canal `importacao`).

## Em aberto

- **Regulamento patrimonial**: conferir regras quando aprovado.
