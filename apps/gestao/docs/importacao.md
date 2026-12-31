# Importação por CSV: contrato

Formato dos arquivos que povoam o Gestão (Associados, Inventário, Financeiro e Ações) pela tela **Importar**
(`/importar`). Este documento
é a especificação para quem converte as planilhas do grupo, à mão ou com IA: cole-o no pedido junto com a planilha.

As tabelas de colunas abaixo são geradas de `lib/import/contract.ts` (`npm run import:doc --workspace=@geas/gestao`);
não as edite à mão.

## Como funciona

1. Gere um ou mais arquivos desta lista. Nenhum é obrigatório; mande só o que tiver.
2. Em **Importar**, envie os arquivos juntos (o tipo vem do nome do arquivo, ou do cabeçalho se o nome for outro).
3. Confira a pré-visualização: cada linha aparece como nova, atualiza (com o que muda), igual, aviso ou erro, e as
   seções, patrulhas, divisões e famílias que serão criadas. Use **Corrigir** junto à linha para ajustar nomes e
   parentesco no lote. **Aplicar à prévia** recalcula o resultado. Se mudar um nome, confira as linhas dos outros
   arquivos que citam essa pessoa.
   Para lançamentos, use **Mapear rubricas do CSV** para selecionar uma rubrica ativa do sistema. A escolha vale para
   todos os rateios do envio com a mesma rubrica de origem e determina se o valor é receita ou despesa.
4. Importe. Linhas com erro ficam de fora e continuam listadas: corrija o CSV e envie de novo. Reenviar o mesmo arquivo
   não duplica nada (tudo aparece como "igual").

Ordem em que o app grava (um arquivo pode citar o que outro do mesmo envio cria: pessoas, seções, rubricas, contas,
dívidas, eventos, ações, áreas): `secoes` → `itens-controle` → `pessoas` → `funcoes` → `responsaveis` → `controle` →
`vida-escoteira` → `inventario-familias` → `inventario-divisoes` → `inventario-lotes` → `inventario-pecas` → `rubricas`
→ `contas` → `formas-pagamento` → `mensalidades-config` → `mensalidades-associados` → `mensalidades` → `dividas` →
`lancamentos` → `lojinha-vendas` → `acoes-plano` → `acoes-orgaos` → `acoes-areas` → `acoes-espacos` → `indicadores` →
`plano-de-grupo` → `plano-metas` → `plano-resultados` → `acoes-eventos` → `acoes` →
`acoes-acompanhamento` → `acoes-reservas` → `frequencia-previsao` → `formacao` → `formacao-necessidades` →
`formacao-cursos`. Tudo numa transação só: um erro inesperado no banco
desfaz o envio inteiro.

Na mesma tela dá para baixar o **modelo vazio** de cada arquivo e os **dados atuais** no mesmo formato (com a coluna
`id`): servem de exemplo e permitem exportar, corrigir numa planilha e reimportar.

### Exportar tudo (cópia dos dados)

**Exportar tudo (ZIP)** baixa um ZIP com os arquivos de todos os módulos que a pessoa lê. Enviado em **Importar** (o
ZIP inteiro, sem descompactar), recria os dados num banco novo com os mesmos ids, e no mesmo banco mostra tudo
"igual". Cada arquivo só grava com o papel que ele pede (Editor de Associados/Inventário/Ações, Administrador do
Financeiro).

- Ficam de fora: usuários e acessos (cadastre de novo em Usuários), histórico de alterações, situação "para revisar"
  (tudo entra revisado), extrato OFX e conciliação, recibos e anexos,
  preferências de cada usuário, histórico de movimentações do inventário e os apelidos escolhidos na conversão do Doc 04.
  A lista completa, tabela por tabela, está em `lib/import/coverage.ts`.
- O inventário continua substituindo tudo (só sem movimentações feitas no app nem itens vendidos ligados aos lotes).
- Além das permissões do módulo, a formação pede ver (baixar) e editar (importar) o plano de formação; a previsão de
  presença, responder por outros (importar); os itens vendidos, ver o inventário.
- Os itens vendidos (`lojinha-vendas.csv`) entram sem dar baixa: o saldo exportado já está sem eles.
- Vão também: entradas e saídas de cada pessoa com as datas (`movimentacoes.csv`, a frequência usa), o período das
  atividades e o destaque dos adultos (`frequencia-config.csv`), o registro na UEB (`mensalidades-config.csv`), a
  origem dos períodos da vida escoteira e o controle completo: quem já saiu, data e validade de cada situação
  (`ok em 01/02/2026 até 01/02/2027`) e `vazio` onde a pessoa não tinha situação (sem ele, o cadastro criaria a
  inicial do item).
- Conferência: `npm run export:check --workspace=@geas/gestao` exporta o banco local, importa num banco vazio
  (`geas_export_check`, apagado no fim) e compara tabela por tabela; mostra só nomes de tabela, colunas e contagens.
- Conta, forma de pagamento ou rubrica inativa entra ativa e é desativada no fim do envio, para os lançamentos
  antigos do mesmo envio poderem usá-la.

## Regras para todos os arquivos

- **Codificação e separador:** UTF-8 (com ou sem BOM) ou Windows-1252; separador `;` (preferido) ou `,`. Campos com
  separador, aspas ou quebra de linha entre aspas duplas (`"Silva; Souza"`), aspas internas dobradas (`""`).
- **Cabeçalho** na primeira linha, com os nomes das colunas das tabelas abaixo (ou um dos nomes alternativos). Acentos,
  maiúsculas e espaços repetidos não importam; a ordem das colunas é livre. Coluna que não está no contrato gera um
  aviso e é ignorada.
- **Uma informação por célula.** Nada de totais, subtítulos, linhas em branco no meio, células mescladas ou cores com
  significado: o que a cor diz na planilha vira valor numa coluna.
- **Tipos:**
  - data: `dd/mm/aaaa` (aceita `aaaa-mm-dd`; ano com 2 dígitos vale 2000–2069 ou 1970–1999);
  - mês: `mm/aaaa` (só nas colunas de início e fim da vida escoteira);
  - sim/não: `sim` ou `não` (aceita `s`, `n`, `x` = sim);
  - valor: `1.234,56` (com ou sem `R$`);
  - listas: um dos valores indicados (sem diferenciar acento nem maiúsculas).
- **Célula vazia não muda nada** no que já está no app. Ao criar, vazia vale o padrão indicado. Para apagar um valor,
  use a tela normal do app.
- **Pessoas são identificadas** pelo `id` (quando vier da exportação); senão pelo nome + nascimento; senão pelo nome,
  se só existir uma pessoa com ele. Nome comparado sem acento, maiúsculas nem espaços repetidos: "José da Silva" =
  "jose da silva". Se houver duas pessoas com o mesmo nome, informe o nascimento.
- **Nomes de seção, patrulha, divisão e família** que não existem são criados; a pré-visualização mostra cada um como
  "nova seção…" para pegar erros de digitação antes de gravar.
- **Dados pessoais:** só nomes, datas e vínculos. Nada de CPF, RG, endereço, telefone, e-mail ou saúde (ficam no Paxtu).
- Guarde as fontes e os CSVs do grupo em `import/input/` e `import/output/`, que estão no `.gitignore`.

## Gerar CSVs de uma pasta local

Coloque em `import/input/` os arquivos exportados com estes nomes:

| Módulo         | Arquivos na pasta                                                                           |
| -------------- | ------------------------------------------------------------------------------------------- |
| Associados     | `Doc 10.xlsx`, `Doc 13.xlsx`, `Doc 14.xlsx`, `Doc 22.xlsx`                                  |
| Vida Escoteira | `Linha do Tempo.xlsx` (aba Resgates)                                                        |
| Inventário     | `Doc 31.xlsx`                                                                               |
| Financeiro     | `Movimentacao Financeira.csv` (exportação da aba Movimentação Financeira)                   |
| Ações          | `Doc 04 - CADASTRO 2027.csv` (aba CADASTRO do Doc 04 – Programa de Grupo, baixada como CSV) |

Execute na raiz do repositório. O caminho de entrada é opcional e pode apontar para uma subpasta de `import/input/`.

```sh
npm run import:csv
```

O comando converte os módulos presentes. Para Associados, inclua os quatro documentos no mesmo lote.
Os resultados ficam em `import/output/`, numa pasta por módulo. Rodar novamente atualiza esses CSVs.
Revise a saída dos conversores antes de enviar os CSVs pela tela **Importar**.

Os CSVs de Ações ficam em `import/output/actions/`. Os responsáveis seguem como o texto da planilha e são lidos em
partes ("Presidente, DRI e chefias de seção – Alcateia" = Presidente, DRI, Alcateia; "Giba e Gustav" = Giba, Gustav).
Nomes iguais aos de uma área ou de um adulto entram direto; na prévia de **Importar**, a lista "Responsáveis da
planilha" mostra os outros nomes com a sugestão (nome parecido, ou "área nova" para uma sigla) ou "sem vínculo". Escolha
áreas, pessoas, "Seção de serviço", "A definir" ou "Criar área" (a área nasce ao importar, com a sigla como nome; os
membros ficam para Ações › Configurações › Áreas). A escolha vale para todas as linhas com o mesmo nome e fica guardada
no grupo, então a próxima importação já vem vinculada. O Código da planilha é a chave:
reimportar atualiza a mesma ação ou evento, mesmo com o nome mudado. Sem plano do ano, a importação cria o plano em rascunho
(acompanhamento desde novembro do ano anterior); depois confira a seção de serviço de cada mês em Ações › Configurações
› Plano do ano.

O CSV de Vida Escoteira fica em `import/output/life/`. As cores dos ramos formam os períodos. Uma data de passagem no
primeiro mês define o início exato do novo período. Quando os ramos são consecutivos, o anterior conta até a véspera
da passagem. Uma data no último mês do ramo antigo vira um evento de passagem e o mês permanece no ramo anterior
quando o novo ramo começa no mês seguinte. Se vem uma lacuna, o período termina na véspera da data. Atividades sem nome
ficam de fora. Textos de resgate e faixas cinzas de honoríficos
viram anotações. As contagens de estrelas da planilha ficam de fora.

Revise a prévia com os associados cadastrados antes de importar. O CSV identifica a pessoa pelo nome, e cada tipo de
histórico presente substitui os registros daquele tipo para a mesma pessoa.

Os scripts locais estão em `import/script/`. A partir de `apps/gestao`, a prévia com o banco local pode ser executada com
`TSX_TSCONFIG_PATH=tsconfig.json node --import tsx ../../import/script/importar.mts preview associates life inventory finance actions`.
O relatório da prévia fica em `import/log/` (para Ações, com os responsáveis e o vínculo de cada texto). Os vínculos
escolhidos fora da tela vão em `import/input/acoes-responsaveis.json`: `{"<nome em minúsculas sem acento>": {"refs":
["r:<área>", "a:<adulto>", "s:servico", "n:<sigla da área nova>"], "pending": false}}`.

## De onde vem cada arquivo

| Planilha                                                        | Arquivos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Doc 10 – Lista simples de efetivo                               | `pessoas.csv` (nome, ramo, seção, registro definitivo/provisório), `funcoes.csv` (escotistas por seção, diretoria com eleitos em negrito, honoríficos, comissão fiscal), `responsaveis.csv` (familiares de cada jovem: `*` = não é responsável legal; "Ver X" = o mesmo familiar já listado no irmão X, repetir a linha com o jovem atual)                                                                                                                                                                                                                                                                                                                                                                               |
| Doc 13 – Controle de idade                                      | `pessoas.csv` (nascimento)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Doc 14a – Datas de promessa                                     | `pessoas.csv` (promessa)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Doc 22 – Controle de fluxo de dados pessoais                    | `controle.csv` (uma coluna por item; `NÃO`, `OK`, `DESAT.`, `ANTIGA`, `VER`, `TEM?`, `CONV.`, `XXX` são aceitos como estão; célula cinza = deixar vazia), `itens-controle.csv` só se houver coluna que não existe no app                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Linha do tempo (Vida Escoteira)                                 | `vida-escoteira.csv`, gerado a partir da aba Resgates pelas regras acima                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Financeiro GEAS (aba Movimentação Financeira, baixada como CSV) | `lancamentos.csv`: `npm run finance:csv --workspace=@geas/gestao -- <planilha.csv> <pasta>` converte (conta pela forma de pagamento: PIX/boleto/depósito/cartão → Mercado Pago, "PIX - Cora" → Cora, dinheiro → Caixa, vazia → A definir); caixinhas e transferências entre contas próprias ficam de fora (não são lançamento). Uma linha vira um lançamento; agrupe no Detalhamento o que for um pagamento só                                                                                                                                                                                                                                                                                                           |
| Doc 04 – Programa de Grupo (aba CADASTRO, baixada como CSV)     | `acoes-eventos.csv` + `acoes.csv`: `npm run tasks:csv --workspace=@geas/gestao -- <CADASTRO.csv> <pasta> [--ano 2027]` converte. Datas com Âmbito → evento (Grupo → GEAS, CML e entorno → Comunidade e entorno; fim lido da DATA) e, com meses de preparação, a ação do evento desde o 1º mês; Datas sem Âmbito (apoio de seção) → ação do mês ligada ao evento; Ações por mês → ação do mês (um mês) ou contínua (vários); Contínuas → contínua; Sem data fixa → por etapas (linhas do mesmo Código com Etapa, ou meses com intervalo) ou uma vez até o último mês; Por seção = Sim → todas as seções; título acima de 160 letras vai inteiro para a observação; Cor, Valor inicial e Responsável nominal ficam de fora |
| Doc 31 – Inventário                                             | `inventario-lotes.csv` (uma linha por material × divisão × condição; aba = divisão, subtítulo = subdivisão `Aba › Subtítulo`; colunas de quantidade por ano = `contagem AAAA`; estado em texto livre = `condição` + `observação`; validade escrita no estado vai para `validade`; "a adquirir" não entra), `inventario-pecas.csv` (aba BARRACAS: uma linha por barraca etiquetada). O script `apps/gestao/scripts/inventory/planilha-para-csv.ts` já faz essa conversão e confere o resultado com a mesma pré-visualização da tela (`npm run inventory:csv --workspace=@geas/gestao -- <planilha.xlsx> <pasta>`)                                                                                                         |

Docs 10, 13, 14 e 22 de uma vez: `npm run associates:csv --workspace=@geas/gestao -- <pasta com os .xlsx> <pasta de saída>`
(`apps/gestao/scripts/associates/planilhas-para-csv.ts`) gera `pessoas.csv`, `funcoes.csv`, `responsaveis.csv` e
`controle.csv` (seção = o ramo: Alcateia, Tropa Escoteira, Tropa Sênior, Clã Pioneiro, Ninhada) e confere tudo com a
mesma pré-visualização da tela. O Doc 10 não diz mãe ou pai: sem `*`, o parentesco é deduzido do primeiro nome (confira
na pré-visualização). O resumo mostra só contagens e a posição na planilha; `--detalhes` mostra os nomes.

## Arquivos

<!-- contrato:inicio -->

### `secoes.csv`: Seções e patrulhas

- **Uma linha por:** seção (patrulha vazia) ou patrulha de uma seção.
- **Identificação:** ramo + seção (+ patrulha).
- **Reimportar:** Cria o que falta; `ativa` muda a situação. Nunca apaga.
- Opcional: seções e patrulhas citadas em `pessoas.csv` e `funcoes.csv` também são criadas. Este arquivo serve para cadastrar as vazias ou desativar.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `ramo` | sim | `filhote`, `lobinho`, `escoteiro`, `sênior`, `pioneiro`, `adulto` | Ramo da seção. | escoteiro |
| `seção` (ou `secao`) | sim | texto (até 60) | Nome da seção. | Tropa Tupã |
| `patrulha` (ou `equipe`, `matilha`) |  | texto (até 60) | Nome da patrulha (vazio = a linha é da seção). | Patrulha Lobo |
| `ativa` |  | sim/não | Padrão: sim. | sim |

Exemplo:

```csv
ramo;seção;patrulha;ativa
lobinho;Alcateia Seeonee;;sim
escoteiro;Tropa Tupã;;
escoteiro;Tropa Tupã;Patrulha Lobo;
escoteiro;Tropa Tupã;Patrulha Águia;
```

### `itens-controle.csv`: Itens de controle (colunas do Doc 22)

- **Uma linha por:** item de controle.
- **Identificação:** nome do item.
- **Reimportar:** Atualiza os campos preenchidos. Itens novos vão para o fim da sua diretoria.
- Opcional: os 28 itens do Doc 22 já vêm cadastrados. Use para criar itens novos antes de importar `controle.csv` ou ajustar os existentes.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `item` (ou `nome`) | sim | texto (até 80) | Nome do item; é o nome da coluna em controle.csv. | Ficha de saúde |
| `diretoria` | ao criar | `métodos educativos`, `administrativa`, `financeira`, `comunicação` | Diretoria dona do item. | métodos educativos |
| `tipo` | ao criar | `documento`, `sistema`, `canal`, `etapa` | O que o item controla. | documento |
| `valor` |  | `situação`, `ano`, `data`, `data registrada`, `data até OK` | O que a célula mostra. Padrão: situação. | data registrada |
| `validade meses` (ou `validade`) |  | inteiro 1–120 | Depois disso, ok vira desatualizado. | 12 |
| `remover no desligamento` |  | sim/não | Abre "a remover" quando a pessoa sai. Padrão: não. | não |
| `como remover` |  | texto (até 200) | Itens removidos no desligamento: como tirar o acesso, mostrado no assistente de desligamento. | Tirar do grupo pelo celular da secretaria |
| `link para remover` |  | texto (até 500) | Link opcional ao lado de “como remover” (o grupo, o painel do sistema), começando com https://. | https://chat.whatsapp.com/… |
| `jovem` |  | `não`, `sim`, `ok`, `pendente`, `desatualizado`, `a verificar`, `convidado`, `não (resposta)`, `n/a` | Se vale para jovens: `não`, `sim` (sem valor inicial) ou a situação gravada ao cadastrar (ex.: `pendente`). Na criação, vazio = não. | pendente |
| `adulto` |  | `não`, `sim`, `ok`, `pendente`, `desatualizado`, `a verificar`, `convidado`, `não (resposta)`, `n/a` | Idem, para adultos. | pendente |
| `familiar` (ou `responsavel`) |  | `não`, `sim`, `ok`, `pendente`, `desatualizado`, `a verificar`, `convidado`, `não (resposta)`, `n/a` | Idem, para familiares. | não |
| `ordem` (ou `posicao`) |  | inteiro 1–999 | Posição do item dentro da diretoria (1 = primeiro). Vazio: item novo vai para o fim. | 1 |
| `ativo` |  | sim/não | Item desativado some da matriz. Na criação, vazio = sim. | sim |

Exemplo:

```csv
item;diretoria;tipo;valor;validade meses;remover no desligamento;como remover;link para remover;jovem;adulto;familiar;ordem;ativo
Ficha de saúde;métodos educativos;documento;situação;12;não;;;pendente;pendente;não;;sim
Grupo de WhatsApp;comunicação;canal;situação;;sim;Tirar do grupo pelo celular da secretaria;;não;convidado;convidado;;sim
Ano-base do registro;administrativa;etapa;ano;;não;;;sim;sim;não;;sim
```

### `pessoas.csv`: Pessoas (associados)

- **Uma linha por:** associado (jovem ou adulto).
- **Identificação:** `id`; senão nome + nascimento; senão o nome, se for único no grupo.
- **Reimportar:** Atualiza só as colunas preenchidas; célula vazia não apaga nada.
- Entrada e desligamento entram no histórico com a data do arquivo (não a data da importação).
- Familiares que não são associados não vão aqui: vão em `responsaveis.csv`.
- O ramo `filhote` só é aceito quando o ramo Filhote estiver ligado no app.
- Em **Seções sugeridas**, confirme ou edite o nome proposto ou escolha uma seção ativa do mesmo ramo. A escolha vale para `pessoas.csv`, `secoes.csv` e `funcoes.csv` do mesmo envio.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `id` |  | id do app | Id no app (vem da exportação). Vazio = procurar pelo nome. |  |
| `nome` (ou `pessoa`, `associado`, `nome completo`) | sim | texto (até 120) | Nome completo. | Ana Souza |
| `apelido` |  | texto (até 8) | Até 8 letras; usado nos relatórios ("Ver Ana"). | Aninha |
| `nascimento` |  | data dd/mm/aaaa | Data de nascimento. | 14/05/2015 |
| `ramo` | ao criar | `filhote`, `lobinho`, `escoteiro`, `sênior`, `pioneiro`, `adulto` | Ramo atual; adultos = adulto. | lobinho |
| `seção` (ou `secao`) |  | texto (até 60) | Seção do ramo. Se for nova, confirme o destino na revisão. Adulto: vazio. | Alcateia Seeonee |
| `patrulha` (ou `equipe`, `matilha`) |  | texto (até 60) | Patrulha da seção (criada se não existir). |  |
| `registro` |  | `provisório`, `definitivo` | Registro na UEB. Na criação, vazio = provisório. | definitivo |
| `entrada` |  | data dd/mm/aaaa | Data de entrada no grupo. | 10/03/2022 |
| `promessa` |  | data dd/mm/aaaa | Data da promessa (vazia para promessa feita em outro grupo sem data). | 18/06/2022 |
| `situação` (ou `situacao`, `status`) |  | `ativo`, `desligado` | Na criação, vazio = ativo. | ativo |
| `desligado em` (ou `desligamento`, `saida`) | se situação desligado | data dd/mm/aaaa | Data do desligamento. |  |
| `motivo` (ou `motivo do desligamento`) |  | texto (até 120) | Motivo do desligamento. |  |
| `observação` (ou `observacao`, `obs`, `notas`) |  | texto (até 500) | Observação geral. |  |
| `transição iniciada` (ou `transicao`, `inicio da transicao`, `partida programada`) |  | data dd/mm/aaaa | Início da transição para o próximo ramo (Pioneiro: partida programada). Só jovens ativos. |  |
| `definitivo em` (ou `registro definitivo em`, `data do definitivo`) |  | data dd/mm/aaaa | Dia em que o registro provisório passou a definitivo: as mensalidades contam a partir desse mês. Vazio = desde a entrada. Só com registro definitivo. |  |

Exemplo:

```csv
id;nome;apelido;nascimento;ramo;seção;patrulha;registro;entrada;promessa;situação;desligado em;motivo;observação;transição iniciada;definitivo em
;Ana Souza;Aninha;14/05/2015;lobinho;Alcateia Seeonee;;definitivo;10/03/2022;18/06/2022;ativo;;;;;
;Bruno Lima;;02/09/2012;escoteiro;Tropa Tupã;Patrulha Lobo;provisório;05/02/2024;;ativo;;;;;
;Carla Dias;Carla;21/11/1985;adulto;;;definitivo;01/03/2019;12/05/2019;ativo;;;;;
;Daniel Rocha;;30/01/2011;escoteiro;Tropa Tupã;;definitivo;03/03/2021;15/05/2021;desligado;20/12/2025;Mudou de cidade;;;
```

### `movimentacoes.csv`: Associados: entradas e saídas do grupo

- **Uma linha por:** entrada ou saída de uma pessoa.
- **Identificação:** pessoa.
- **Reimportar:** Para cada pessoa do arquivo, as linhas dela substituem todas as entradas e saídas do app; a situação (ativo ou desligado) segue a última.
- Use para levar o histórico completo (quem saiu e voltou). `pessoas.csv` continua criando a entrada (e a saída) de quem não vier aqui.
- A primeira linha de cada pessoa é uma entrada; depois, entrada e saída se alternam. A frequência usa essas datas para saber quem estava no grupo.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `data` | sim | data dd/mm/aaaa | Data da entrada ou da saída. | 05/03/2022 |
| `tipo` | sim | `entrada`, `saída` | entrada ou saída. | entrada |
| `motivo` |  | texto (até 120) | Motivo (da saída, em geral). |  |

Exemplo:

```csv
pessoa id;pessoa;nascimento;data;tipo;motivo
;Bruno Lima;02/09/2012;05/03/2022;entrada;
;Bruno Lima;02/09/2012;20/12/2025;saída;Mudou de cidade
;Bruno Lima;02/09/2012;07/02/2026;entrada;Voltou
```

### `funcoes.csv`: Funções dos adultos

- **Uma linha por:** função de um adulto (quem tem duas funções tem duas linhas).
- **Identificação:** pessoa + tipo + seção + início (sem início: a função com o mesmo fim, ou a vigente).
- **Reimportar:** Atualiza cargo, fim e eleito da mesma função; cria as que não existem. Nunca apaga.
- Só adultos (ramo adulto) têm função.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `tipo` (ou `funcao`) | sim | `escotista`, `diretor`, `honorífico`, `colaborador`, `contribuinte`, `comissão fiscal` | Tipo da função. | escotista |
| `cargo` |  | texto (até 80) | Ex.: chefe de seção, assistente, diretor-presidente. | Chefe de seção |
| `seção` (ou `secao`) | se escotista | texto (até 60) | Seção do escotista (obrigatória para escotista; vazia nos outros tipos). | Alcateia Seeonee |
| `início` (ou `inicio`) |  | data dd/mm/aaaa | Início da função. | 01/03/2019 |
| `fim` |  | data dd/mm/aaaa | Fim (vazio = vigente). |  |
| `eleito` |  | sim/não | Só dirigente: membro eleito da diretoria. | não |

Exemplo:

```csv
pessoa id;pessoa;nascimento;tipo;cargo;seção;início;fim;eleito
;Carla Dias;21/11/1985;escotista;Chefe de seção;Alcateia Seeonee;01/03/2019;;
;Carla Dias;21/11/1985;dirigente;Diretora de métodos educativos;;01/01/2025;;sim
```

### `responsaveis.csv`: Familiares dos jovens

- **Uma linha por:** vínculo entre um jovem e um familiar (irmãos repetem o familiar).
- **Identificação:** jovem + nome do familiar. O mesmo nome de familiar no grupo é a mesma pessoa (irmãos compartilham).
- **Reimportar:** Atualiza parentesco, legal e financeiro; cria vínculos novos. Nunca desvincula.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `jovem id` (ou `jovem_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `jovem` (ou `nome do jovem`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Bruno Lima |
| `nascimento do jovem` |  | data dd/mm/aaaa | Desempata nomes iguais. | 02/09/2012 |
| `familiar` (ou `responsavel`, `nome do responsavel`) | sim | texto (até 120) | Nome completo do familiar. | Marta Lima |
| `parentesco` | sim | `mãe`, `pai`, `outro` | mãe, pai ou outro. | mãe |
| `descrição do parentesco` (ou `descricao`, `qual parentesco`) | se parentesco outro | texto (até 40) | Ex.: avó, tia, irmã. |  |
| `legal` (ou `responsavel legal`) |  | sim/não | Responsável legal. Na criação, vazio = não. | sim |
| `financeiro` (ou `responsavel financeiro`) |  | sim/não | Responsável financeiro: um só por jovem (as mensalidades agrupam os irmãos por ele). `sim` aqui tira a marca do anterior; o primeiro familiar do jovem já entra como financeiro. | sim |
| `associado` (ou `e associado`) |  | texto (até 120) | Se o familiar também é associado (adulto), o nome dele em pessoas.csv. |  |
| `observação` (ou `observacao`, `obs`) |  | texto (até 200) | Observação sobre o familiar. |  |

Exemplo:

```csv
jovem id;jovem;nascimento do jovem;familiar;parentesco;descrição do parentesco;legal;financeiro;associado;observação
;Bruno Lima;02/09/2012;Marta Lima;mãe;;sim;sim;;
;Bruno Lima;02/09/2012;Paulo Lima;pai;;sim;não;;
;Ana Souza;14/05/2015;Carla Dias;outro;tia;não;não;Carla Dias;
```

### `controle.csv`: Controle de dados (Doc 22)

- **Uma linha por:** pessoa (jovem ou adulto) ou familiar.
- **Identificação:** pessoa (ou familiar + jovem) × item.
- **Reimportar:** Grava cada célula preenchida; célula vazia não muda.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `público` (ou `publico`, `tipo`) | sim | `jovem`, `adulto`, `familiar` | jovem, adulto ou familiar. | jovem |
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `jovem` | se familiar | texto (até 120) | Em linha de familiar, informe um jovem vinculado a ele. |  |
| `nascimento do jovem` |  | data dd/mm/aaaa | Desempata jovens com o mesmo nome. |  |
| `<nome do item>` |  |  | Uma coluna por item de controle, com o nome do item (Configurações › Itens, ou itens-controle.csv do mesmo envio); coluna que não é item barra o envio. Use “não” como resposta negativa; “pendente” significa que ainda não foi resolvido. Ano: informe o ano (`2026`, vale OK) ou situação e ano. Data de validade: informe a validade (`31/03/2027`, vale OK). Data registrada: informe a data; a validade é calculada conforme o item. Data até OK: informe a data de início; use `OK` ao concluir. Texto depois de ` - ` vira observação. Vazia: não muda. | ok - conferido no Paxtu |

Exemplo:

```csv
público;pessoa id;pessoa;nascimento;jovem;nascimento do jovem;Ficha de saúde;Dados individuais no Paxtu;Ano-base do registro
jovem;;Bruno Lima;02/09/2012;;;ok;ok - conferido em março;2026
familiar;;Marta Lima;;Bruno Lima;02/09/2012;;pendente;
adulto;;Carla Dias;21/11/1985;;;desatualizado;ok;2025
```

### `vida-escoteira.csv`: Vida escoteira (linha do tempo)

- **Uma linha por:** fato da vida escoteira de uma pessoa: período, exclusão, evento, estrela ou anotação.
- **Identificação:** pessoa + tipo.
- **Reimportar:** Para cada pessoa, os fatos dos tipos presentes no arquivo substituem os do app (ex.: linhas de período de Ana trocam todos os períodos de Ana; os eventos dela ficam).
- Períodos não se sobrepõem; na passagem, um termina no mês anterior ao início do outro.
- A contagem começa na promessa (pessoas.csv) e as estrelas são calculadas; a linha `estrela` só registra entrega ou correção de ramo.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `tipo` | sim | `período`, `exclusão`, `evento`, `estrela`, `anotação` | período, exclusão, evento, estrela ou anotação. | período |
| `ramo` | se período | `filhote`, `lobinho`, `escoteiro`, `sênior`, `pioneiro`, `adulto` | Período: ramo (adulto = escotista, diretor ou membro da comissão fiscal). Estrela: correção do ramo da estrela. | lobinho |
| `início` (ou `inicio`) | se período, exclusão | mês mm/aaaa ou data | Mês (mm/aaaa = dia 1º) ou data. | 03/2022 |
| `fim` | se exclusão | mês mm/aaaa ou data | Último mês (mm/aaaa, inclusive) ou último dia. Período vazio = vigente. | 12/2025 |
| `outro grupo` (ou `grupo`) |  | texto (até 80) | Período em outro grupo: o nome dele. |  |
| `motivo` | se exclusão | `frequência`, `licença`, `suspensão`, `outro` | Exclusão: frequência, licença (acima de 60 dias), suspensão ou outro. |  |
| `data` | se evento | data dd/mm/aaaa | Evento: data. |  |
| `título` (ou `titulo`) | se evento | texto (até 80) | Evento: título (ex.: Cruzeiro do Sul). |  |
| `descrição` (ou `descricao`, `texto`) | se anotação; exclusão com motivo outro | texto (até 1000) | Evento: detalhe. Exclusão: observação. Anotação: o texto (várias linhas de anotação se juntam). |  |
| `estrela` | se estrela | inteiro 1–99 | Número da estrela de atividade. |  |
| `entregue em` |  | data dd/mm/aaaa | Estrela: data da entrega do certificado. |  |
| `origem` |  | `planilha`, `cadastro`, `automático`, `manual` | Período: de onde veio (planilha, cadastro, automático = segue o cadastro, manual). Padrão: planilha. |  |

Exemplo:

```csv
pessoa id;pessoa;nascimento;tipo;ramo;início;fim;outro grupo;motivo;data;título;descrição;estrela;entregue em;origem
;Bruno Lima;02/09/2012;período;lobinho;02/2020;02/2023;Grupo Escoteiro Exemplo;;;;;;;
;Bruno Lima;02/09/2012;período;escoteiro;03/2023;;;;;;;;;
;Bruno Lima;02/09/2012;exclusão;;04/2024;08/2024;;licença;;;;;;
;Bruno Lima;02/09/2012;evento;;;;;;10/11/2024;Lis de Ouro;;;;
;Bruno Lima;02/09/2012;estrela;;;;;;;;;1;20/06/2021;
;Bruno Lima;02/09/2012;anotação;;;;;;;;Ficha antiga cita acampamento regional em 2021.;;;
```

### `frequencia-jovens.csv`: Frequência dos jovens

- **Uma linha por:** marca de um jovem num sábado, ou sábado sem atividade de uma seção (sem pessoa).
- **Identificação:** pessoa + seção + sábado; sem pessoa: seção + sábado.
- **Reimportar:** Grava a marca de cada linha (troca a do app); nunca apaga. Linha sem pessoa com marca `sem atividade` marca o sábado da seção.
- Só sábados. A seção é a do jovem naquele dia; o app mostra o histórico da seção anterior depois da passagem.
- Sábado sem atividade vale para a seção inteira; as marcas daquele dia ficam guardadas, mas não aparecem.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | se marca diferente de sem atividade | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `seção` (ou `secao`) | sim | texto (até 60) | Seção em que o jovem estava naquele sábado (quem está em transição pode ter marca nas duas). | Alcateia Seeonee |
| `sábado` (ou `sabado`, `data`) | sim | data dd/mm/aaaa | Data do sábado de atividade. | 07/03/2026 |
| `marca` | sim | `OK`, `F`, `FJ`, `?`, `-`, `sem atividade` | OK (presente), F (falta), FJ (falta justificada), ? (averiguar), - (não estava: não conta falta) ou sem atividade (linha sem pessoa). | OK |

Exemplo:

```csv
pessoa id;pessoa;nascimento;seção;sábado;marca
;Ana Souza;14/05/2017;Alcateia Seeonee;07/03/2026;OK
;Ana Souza;14/05/2017;Alcateia Seeonee;14/03/2026;FJ
;;;Alcateia Seeonee;18/07/2026;sem atividade
```

### `frequencia-adultos.csv`: Frequência dos adultos

- **Uma linha por:** marca de um adulto num lançamento (data + rótulo), ou só o lançamento (sem pessoa).
- **Identificação:** data + lançamento + pessoa.
- **Reimportar:** Cria os lançamentos que faltam (mesma data e rótulo = o mesmo) e grava a marca de cada linha; nunca apaga.
- Linha sem pessoa só cria o lançamento (útil para a agenda do ano).

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `data` | sim | data dd/mm/aaaa | Data do lançamento (reunião, CDE, atividade…). Evento de vários dias: o primeiro. | 05/01/2026 |
| `lançamento` (ou `lancamento`, `rótulo`, `rotulo`, `evento`) |  | texto (até 40) | Rótulo do lançamento (vazio = atividade do sábado). Na mesma data, rótulos diferentes são lançamentos diferentes. | Reunião diretoria |
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | se com marca | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `marca` | se com pessoa | `SIM`, `NÃO`, `-` | SIM (presente, inclusive em curso ou função em outro nível), NÃO (ausente) ou - (não se esperava). Vazio = a confirmar. | SIM |
| `observação` (ou `observacao`, `obs`) |  | texto (até 500) | Observação da marca, ex.: envolvido fora da sede. Só com marca na mesma linha; vazio não muda. | Em atividade fora da sede |

Exemplo:

```csv
data;lançamento;pessoa id;pessoa;nascimento;marca;observação
05/01/2026;Reunião diretoria;;Carla Dias;21/11/1985;SIM;
05/01/2026;Reunião diretoria;;Bruno Lima;;-;Em atividade fora da sede
17/01/2026;Acamp. adultos;;;;;
```

### `frequencia-config.csv`: Frequência: período do ano e destaque dos adultos

- **Uma linha por:** ano.
- **Identificação:** ano.
- **Reimportar:** Grava o período de cada ano e o destaque do grupo; célula vazia não muda, nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `ano` | sim | inteiro 2000–2100 | Ano. | 2026 |
| `primeiro sábado` (ou `inicio`, `início`) |  | data dd/mm/aaaa | Primeiro dia das atividades dos jovens no ano (a grade mostra os sábados do primeiro ao último). Vem com o último sábado. | 07/02/2026 |
| `último sábado` (ou `ultimo sabado`, `fim`) |  | data dd/mm/aaaa | Último dia das atividades dos jovens no ano. | 12/12/2026 |
| `destaque adultos` (ou `destaque adultos %`, `destaque`) |  | inteiro 1–100 | Percentual de presença dos adultos abaixo do qual a grade destaca em vermelho (vale para o grupo; a primeira linha preenchida vale). | 75 |

Exemplo:

```csv
ano;primeiro sábado;último sábado;destaque adultos
2026;07/02/2026;12/12/2026;75
2027;06/02/2027;11/12/2027;
```

### `inventario-familias.csv`: Inventário: famílias de materiais

- **Uma linha por:** família.
- **Identificação:** nome da família.
- **Reimportar:** Substitui junto com inventario-lotes.csv, que precisa vir no mesmo envio.
- Opcional: famílias citadas em inventario-lotes.csv e inventario-pecas.csv também são criadas. Este arquivo traz as famílias sem material e as desativadas.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `código` (ou `codigo`, `família código`, `codigo da familia`) |  | texto (até 3) | Código de 3 dígitos (usado na etiqueta GEAS-<código>-0000). | 001 |
| `família` (ou `familia`, `nome`) | sim | texto (até 80) | Nome da família. | Barracas |
| `ativa` |  | sim/não | Padrão: sim. | sim |

Exemplo:

```csv
código;família;ativa
001;Barracas;sim
002;Cozinha;sim
```

### `inventario-divisoes.csv`: Inventário: divisões

- **Uma linha por:** divisão (com o caminho inteiro).
- **Identificação:** caminho da divisão.
- **Reimportar:** Substitui junto com inventario-lotes.csv, que precisa vir no mesmo envio.
- A ordem das linhas é a ordem das divisões na tela (entre irmãs). Divisões citadas só em inventario-lotes.csv e inventario-pecas.csv também são criadas, depois destas.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `divisão` (ou `divisao`, `local`) | sim | texto (até 400) | Caminho da divisão, do mais geral ao mais específico, separado por ` › ` ou ` > `. | Almoxarifado › Estante 1 |
| `descrição` (ou `descricao`) |  | texto (até 500) | Descrição da divisão. |  |
| `ativa` |  | sim/não | Padrão: sim. | sim |
| `cor` |  | texto (até 20) | Cor do título na folha de conferência: amarelo, verde, grena, vermelho, azul, lilas, areia, laranja ou cinza. Vazio = a da divisão de cima. | azul |

Exemplo:

```csv
divisão;descrição;ativa;cor
Almoxarifado;;sim;azul
Almoxarifado › Estante 1;Perto da porta;sim;
Almoxarifado › Barracas;;sim;verde
```

### `inventario-lotes.csv`: Inventário: materiais por quantidade (lotes)

- **Uma linha por:** lote: um material numa divisão, numa condição (e validade e variação).
- **Identificação:** material + divisão + condição + validade + variação (linhas iguais somam).
- **Reimportar:** Substitui o inventário inteiro (divisões, famílias, materiais, lotes, peças, contagens), enquanto nada tiver sido registrado pelo app.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `divisão` (ou `divisao`, `local`) | se se quantidade, contagem ou ordem | texto (até 400) | Caminho da divisão, do mais geral ao mais específico, separado por ` › ` ou ` > ` (criada se não existir). Vazia com quantidade 0: só o cadastro do material. | Almoxarifado › Estante 1 |
| `família código` (ou `codigo da familia`) |  | texto (3) | Código de 3 dígitos da família. | 002 |
| `família` (ou `familia`) |  | texto (até 80) | Nome da família (criada se não existir). | Cozinha |
| `material` (ou `item`, `nome`) | sim | texto (até 120) | Nome do material; o mesmo nome em várias linhas é o mesmo material. | Panela 10 L |
| `descrição do material` |  | texto (até 500) | Descrição do material (a primeira preenchida vale). |  |
| `consumível` (ou `consumivel`) |  | sim/não | Consumível (some com o uso). Padrão: não. | não |
| `mínimo` (ou `minimo`, `estoque minimo`) |  | inteiro 0–100000 | Estoque mínimo do material. |  |
| `quantidade` (ou `qtd`) |  | inteiro 0–1000000 | Quantidade atual. Vazia = a contagem mais recente. Zero = só registra as contagens. | 4 |
| `condição` (ou `condicao`, `estado`) |  | `novo`, `bom`, `regular`, `ruim`, `em manutenção`, `inservível` | Vazia = não se aplica (consumível aberto etc.). | bom |
| `validade` |  | data dd/mm/aaaa | Validade do lote. |  |
| `valor unitário` (ou `valor unit`, `valor`) |  | valor 1.234,56 | Valor de uma unidade. | 89,90 |
| `variação` (ou `variacao`) |  | texto (até 80) | Diferencia lotes do mesmo material (ex.: modelo antigo, tamanho P). |  |
| `observação` (ou `observacao`, `obs`) |  | texto (até 500) | Observação do lote. |  |
| `à venda` (ou `a venda`, `lojinha`) |  | sim/não | Lote à venda na Lojinha. Padrão: não. |  |
| `preço de venda` (ou `preco de venda`, `preco lojinha`) |  | valor 1.234,56 | Preço de venda de uma unidade (obrigatório à venda). |  |
| `aquisição` (ou `aquisicao`, `data de aquisicao`) |  | data dd/mm/aaaa | Data de aquisição. |  |
| `origem` (ou `origem do material`) |  | `compra`, `doação`, `fabricação`, `não informada` | compra, doação, fabricação ou não informada (padrão). |  |
| `fornecedor` |  | texto (até 120) | Fornecedor ou doador. |  |
| `nota fiscal` (ou `nf`, `nota`) |  | texto (até 60) | Número da nota fiscal ou recibo. |  |
| `ordem` (ou `posicao`) |  | inteiro 1–1000 | Posição do material na lista da divisão (1 = primeiro); a mesma em todas as linhas do material na divisão. Vazio = sem posição (depois dos ordenados, por nome). |  |
| `material ativo` (ou `ativo`) |  | sim/não | Material desativado não aparece para novos registros. Padrão: sim. |  |
| `contagem AAAA` |  |  | Uma coluna por ano de conferência (ex.: `contagem 2025`, `contagem 2026`): a quantidade contada naquele ano, no histórico do material e da divisão. | 4 |

Exemplo:

```csv
divisão;família código;família;material;descrição do material;consumível;mínimo;quantidade;condição;validade;valor unitário;variação;observação;contagem 2025;contagem 2026;à venda;preço de venda;aquisição;origem;fornecedor;nota fiscal;ordem;material ativo
Cozinha e despensa › Armário 1;002;Cozinha;Panela 10 L;;não;;3;bom;;89,90;;;4;3;;;;;;;;
Cozinha e despensa › Armário 1;002;Cozinha;Panela 10 L;;não;;1;ruim;;89,90;;Alça solta;1;1;;;;;;;;
Alcateia;005;Primeiros socorros;Soro fisiológico 250 mL;;sim;4;;;31/08/2027;6,50;;;10;6;;;;;;;;
```

### `inventario-pecas.csv`: Inventário: peças etiquetadas

- **Uma linha por:** peça com etiqueta (ex.: barraca B1).
- **Identificação:** etiqueta (ou código antigo).
- **Reimportar:** Substitui junto com inventario-lotes.csv, que precisa vir no mesmo envio.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `etiqueta` |  | texto (até 20) | `GEAS-<família>-<número>` (ex.: GEAS-001-0001). Vazia = sem etiqueta ainda. | GEAS-001-0001 |
| `código antigo` (ou `codigo`) |  | texto (até 30) | Código usado antes (ex.: B1). | B1 |
| `material` (ou `item`, `nome`) | sim | texto (até 120) | Material da peça (não pode ser também material de lotes). | Barraca iglu 4 pessoas |
| `família código` (ou `codigo da familia`) |  | texto (3) | Código de 3 dígitos da família. | 001 |
| `família` (ou `familia`) |  | texto (até 80) | Nome da família. | Barracas |
| `divisão` (ou `divisao`, `local`) | sim | texto (até 400) | Caminho da divisão. | Almoxarifado › Barracas |
| `condição` (ou `condicao`, `estado`) |  | `novo`, `bom`, `regular`, `ruim`, `em manutenção`, `inservível` | Condição da peça. | bom |
| `descrição` (ou `descricao`) |  | texto (até 500) | O que identifica a peça. | Azul, sobreteto remendado |
| `valor` (ou `valor unitario`) |  | valor 1.234,56 | Valor da peça. | 450,00 |
| `observação` (ou `observacao`, `obs`) |  | texto (até 500) | Observação. |  |
| `aquisição` (ou `aquisicao`, `data de aquisicao`) |  | data dd/mm/aaaa | Data de aquisição. |  |
| `origem` (ou `origem do material`) |  | `compra`, `doação`, `fabricação`, `não informada` | compra, doação, fabricação ou não informada (padrão). |  |
| `fornecedor` |  | texto (até 120) | Fornecedor ou doador. |  |
| `nota fiscal` (ou `nf`, `nota`) |  | texto (até 60) | Número da nota fiscal ou recibo. |  |
| `ordem` (ou `posicao`) |  | inteiro 1–1000 | Posição do material na lista da divisão (1 = primeiro); a mesma em todas as linhas do material na divisão. Vazio = sem posição (depois dos ordenados, por nome). |  |
| `material ativo` (ou `ativo`) |  | sim/não | Material desativado não aparece para novos registros. Padrão: sim. |  |

Exemplo:

```csv
etiqueta;código antigo;material;família código;família;divisão;condição;descrição;valor;observação;aquisição;origem;fornecedor;nota fiscal;ordem;material ativo
GEAS-001-0001;B1;Barraca iglu 4 pessoas;001;Barracas;Almoxarifado › Barracas;bom;Azul, sobreteto remendado;450,00;Conferida em 10/01/2026;;;;;;
```

### `rubricas.csv`: Financeiro: rubricas (plano de contas)

- **Uma linha por:** rubrica.
- **Identificação:** código (`1.1`); as raízes 1 Receitas e 2 Despesas já existem.
- **Reimportar:** Atualiza as rubricas com o mesmo código e cria as que faltam (a rubrica pai pelo código); nunca apaga.
- A simples transferência (`1.0`, `2.0`) já existe e não é criada por aqui: a linha dela só muda nome, conta contábil e ativa.
- Uma rubrica nova pode ser usada em lancamentos.csv e dividas.csv do mesmo envio.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `código` (ou `codigo`, `cod`) | sim | texto (até 20) | Código da rubrica (`1.1`, `2.3.1`). A rubrica pai é o código sem o último número; a posição entre as irmãs vem do último número. | 1.1 |
| `rubrica` (ou `nome`) | ao criar | texto (até 100) | Nome da rubrica. | Mensalidades |
| `conta contábil` (ou `conta contabil`, `codigo contabil`) |  | texto (até 20) | Código no plano de contas da contabilidade (`0.0.0.0.0000`). |  |
| `venda de itens` (ou `lojinha`, `vende itens`) |  | sim/não | Só receitas: os rateios trazem itens vendidos do inventário. Na criação, vazio = não. | não |
| `doação` (ou `doacao`) |  | sim/não | Só receitas: pede recibo de doação. Na criação, vazio = não. | não |
| `ativa` |  | sim/não | Na criação, vazio = sim. | sim |

Exemplo:

```csv
código;rubrica;conta contábil;venda de itens;doação;ativa
1.1;Mensalidades;;não;não;sim
1.7;Lojinha;;sim;não;sim
2.6.2;Alimentação de acampamento;;não;não;sim
```

### `contas.csv`: Financeiro: contas

- **Uma linha por:** conta (banco, carteira digital ou caixa).
- **Identificação:** nome da conta.
- **Reimportar:** Atualiza as colunas preenchidas; cria as contas que faltam; nunca apaga.
- Contas citadas em lancamentos.csv também são criadas (do tipo corrente).

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `conta` (ou `nome`) | sim | texto (até 60) | Nome da conta. | Mercado Pago |
| `tipo` |  | `corrente`, `poupança`, `caixa`, `outro` | Na criação, vazio = corrente. | corrente |
| `banco` |  | texto (até 60) | Banco. |  |
| `agência` (ou `agencia`) |  | texto (até 20) | Agência. |  |
| `número` (ou `numero`, `conta numero`) |  | texto (até 30) | Número da conta. |  |
| `saldo inicial` |  | valor 1.234,56 (negativo com -) | Saldo na data do saldo inicial. | 0,00 |
| `data do saldo` (ou `data do saldo inicial`) |  | data dd/mm/aaaa | Data do saldo inicial. |  |
| `conta contábil` (ou `conta contabil`) |  | texto (até 20) | Código no plano de contas da contabilidade. |  |
| `ativa` |  | sim/não | Na criação, vazio = sim. | sim |

Exemplo:

```csv
conta;tipo;banco;agência;número;saldo inicial;data do saldo;conta contábil;ativa
Mercado Pago;corrente;Mercado Pago;;;0,00;;;sim
Caixa;caixa;;;;150,00;01/01/2026;;sim
```

### `formas-pagamento.csv`: Financeiro: formas de pagamento

- **Uma linha por:** forma de pagamento.
- **Identificação:** nome da forma.
- **Reimportar:** Atualiza as colunas preenchidas; cria as formas que faltam; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `forma` (ou `forma de pagamento`, `nome`) | sim | texto (até 60) | Nome da forma de pagamento. | PIX |
| `conta padrão` (ou `conta padrao`, `conta`) |  | texto (até 60) | Conta sugerida para os lançamentos desta forma (contas.csv ou já cadastrada). | Mercado Pago |
| `ativa` |  | sim/não | Na criação, vazio = sim. | sim |

Exemplo:

```csv
forma;conta padrão;ativa
PIX;Mercado Pago;sim
Dinheiro;Caixa;sim
```

### `mensalidades-config.csv`: Financeiro: mensalidades, valores do ano

- **Uma linha por:** ano.
- **Identificação:** ano.
- **Reimportar:** Atualiza o ano (valores e descontos) e o vencimento do grupo; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `ano` | sim | inteiro 2000–2100 | Ano. | 2026 |
| `valor mensal` (ou `mensalidade`, `valor`) | ao criar | valor 1.234,56 | Mensalidade do ano. | 50,00 |
| `desconto anual` (ou `desconto anual %`) |  | percentual 0–100 (12,5) | Desconto (%) para quem paga o ano de uma vez. Padrão: 0. | 10 |
| `prazo do anual` (ou `prazo anual`) |  | data dd/mm/aaaa | Até quando vale o desconto anual. | 31/03/2026 |
| `desconto irmãos` (ou `desconto irmaos %`, `desconto de irmaos`) |  | percentual 0–100 (12,5) | Desconto (%) para irmãos (mesmo responsável financeiro). Padrão: 0. | 20 |
| `irmão a partir de` (ou `irmao a partir de`, `a partir do irmao`) |  | inteiro 2–10 | A partir de qual irmão vale o desconto (2 = do segundo). Padrão: 2. | 2 |
| `vencimento` |  | `dia fixo`, `dia útil`, `fim do mês` | Regra de vencimento do grupo (vale para todos os anos; a primeira linha preenchida vale). | dia fixo |
| `dia` (ou `dia do vencimento`) |  | inteiro 1–28 | Dia do vencimento (dia fixo ou dia útil). | 10 |
| `rubrica` |  | texto (até 200) | Rubrica das mensalidades (código), usada nas dívidas de mês não pago. | 1.1 |
| `registro valor` (ou `valor do registro`) |  | valor 1.234,56 | Valor do registro anual na UEB (vale para o grupo; a primeira linha preenchida vale). |  |
| `registro rubrica despesa` |  | texto (até 200) | Rubrica de despesa (código) do pagamento do registro à UEB. |  |
| `registro rubrica receita` |  | texto (até 200) | Rubrica de receita (código) do registro cobrado do associado. |  |

Exemplo:

```csv
ano;valor mensal;desconto anual;prazo do anual;desconto irmãos;irmão a partir de;vencimento;dia;rubrica;registro valor;registro rubrica despesa;registro rubrica receita
2026;50,00;10;31/03/2026;20;2;dia fixo;10;1.1;95,00;2.1;1.2
```

### `mensalidades-associados.csv`: Financeiro: mensalidades, casos de cada associado no ano

- **Uma linha por:** associado × ano com preço individual, isenção ou adulto que paga.
- **Identificação:** pessoa + ano.
- **Reimportar:** Grava o que vier preenchido; célula vazia não muda (para tirar uma isenção ou um preço, use a tela).

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `ano` | sim | inteiro 2000–2100 | Ano. | 2026 |
| `preço individual` (ou `preco individual`, `mensalidade individual`) |  | valor 1.234,56 | Mensalidade combinada para esta pessoa no ano (vence o desconto de irmãos). |  |
| `motivo do preço` (ou `motivo do preco`) | se preço individual | texto (até 120) | Por que o preço é diferente. |  |
| `isenção` (ou `isencao`, `isento`, `motivo da isencao`) |  | texto (até 120) | Motivo da isenção do ano (preenchido = isento). | Bolsa |
| `adulto paga` (ou `paga mensalidade`) |  | sim/não | Adulto que paga mensalidade no ano (adultos são isentos por padrão). |  |

Exemplo:

```csv
pessoa id;pessoa;nascimento;ano;preço individual;motivo do preço;isenção;adulto paga
;Ana Souza;14/05/2015;2026;;;Bolsa;
;Carla Dias;21/11/1985;2026;;;;sim
```

### `mensalidades.csv`: Financeiro: mensalidades, situação de cada mês

- **Uma linha por:** associado × ano × mês marcado no controle.
- **Identificação:** pessoa + ano + mês.
- **Reimportar:** Grava a situação e a observação de cada linha; nunca apaga.
- Mês com dívida sai como não pago, mesmo se já foi pago: os rateios de lancamentos.csv que pagam a dívida o deixam pago de novo.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `ano` | sim | inteiro 2000–2100 | Ano. | 2026 |
| `mês` (ou `mes`) | sim | inteiro 3–12 | Mês (3 a 12: março a dezembro). | 3 |
| `situação` (ou `situacao`, `status`) | sim | `pago`, `atenção`, `não pago`, `isento` | Não pago cria a dívida do mês (detalhada em dividas.csv); pago com pagamento vem dos rateios de lancamentos.csv. | pago |
| `observação` (ou `observacao`, `obs`) |  | texto (até 200) | Observação do mês. |  |

Exemplo:

```csv
pessoa id;pessoa;nascimento;ano;mês;situação;observação
;Ana Souza;14/05/2015;2026;3;pago;
;Ana Souza;14/05/2015;2026;4;não pago;Combinou pagar em maio
```

### `dividas.csv`: Financeiro: dívidas (Devedores) fora dos lançamentos

- **Uma linha por:** linha de dívida avulsa ou de mensalidade.
- **Identificação:** `dívida id`; sem ele, pessoa + data + rubrica + valor + descrição.
- **Reimportar:** Cria as dívidas que não existem; as que existem ficam como estão. Nunca apaga.
- As dívidas lançadas dentro de um lançamento vão em lancamentos.csv (tipo dívida).
- Os pagamentos são os rateios de lancamentos.csv com a coluna paga dívida.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `dívida id` (ou `divida_id`) |  | id do app | Id da dívida (vem da exportação; os rateios de lancamentos.csv que a pagam citam este id). |  |
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `data` | sim | data dd/mm/aaaa | Data da dívida. | 10/04/2026 |
| `rubrica` | sim | texto (até 200) | Rubrica de receita (código). | 1.1 |
| `valor` | sim | valor 1.234,56 | Valor da dívida. | 50,00 |
| `descrição` (ou `descricao`) | sim | texto (até 200) | Descrição da linha. | Camiseta |
| `mensalidade` (ou `mes da mensalidade`) |  | mês mm/aaaa ou data | Dívida de mês não pago (mm/aaaa): é a dívida criada por mensalidades.csv; aqui só ganha o id, valor e descrição. |  |
| `acordo` (ou `acordo de pagamento`) |  | texto (até 300) | Acordo de pagamento da conta do associado (o mesmo em todas as linhas dele; o último preenchido vale). |  |

Exemplo:

```csv
dívida id;pessoa id;pessoa;nascimento;data;rubrica;valor;descrição;mensalidade;acordo
;;Ana Souza;14/05/2015;10/04/2026;1.7;35,00;Camiseta;;Paga em 2 vezes
;;Ana Souza;14/05/2015;01/04/2026;1.1;50,00;Mensalidade abr./2026;04/2026;
```

### `lancamentos.csv`: Financeiro: lançamentos

- **Uma linha por:** rateio: uma rubrica de um lançamento (o lançamento de um rateio só é uma linha).
- **Identificação:** `id` do lançamento; sem ele, data + conta + histórico + valor total (lançamentos iguais no mesmo dia contam um a um).
- **Reimportar:** Cria os lançamentos que não existem; os que já existem ficam como estão. Nunca altera nem apaga.
- Transferência entre contas do próprio grupo não é lançamento: não entra aqui (na conciliação, ignore a linha do extrato como transferência).
- Os lançamentos importados entram revisados; os rateios podem ser agrupados ou desagrupados depois no Detalhamento.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `id` |  | id do app | Id do lançamento no app (vem da exportação). Com ele, a linha é do lançamento que já existe. |  |
| `lançamento` (ou `lancamento`, `grupo`) |  | texto (até 60) | Junta linhas num lançamento só (um rateio por linha): as linhas com o mesmo texto aqui são o mesmo lançamento, e data, conta, forma e histórico vêm da primeira. Vazio = a linha é um lançamento. |  |
| `data` | sim | data dd/mm/aaaa | Data do lançamento. | 10/03/2026 |
| `histórico` (ou `historico`, `nome`) |  | texto (até 200) | Nome do lançamento. Vazio = a descrição do rateio. | Mensalidade março |
| `conta` | ao criar | texto (até 60) | Nome da conta (criada se não existir). Use "A definir" quando não souber. | Mercado Pago |
| `forma de pagamento` (ou `forma pgto`, `forma`, `forma de pgto`) | ao criar | texto (até 60) | Nome da forma de pagamento (criada se não existir). | PIX |
| `documento` |  | texto (até 60) | Número da nota ou recibo deste rateio. |  |
| `pasta` (ou `documentos arquivados`, `arquivado`) |  | sim/não | Documento deste rateio arquivado na pasta. Padrão: não. | não |
| `valor` | sim | valor 1.234,56 | Valor do rateio, sem sinal: entrada ou saída pelo tipo da rubrica (receita ou despesa). | 30,00 |
| `rubrica` | sim | texto (até 200) | Código da rubrica (`1.1`, `1.1.` ou `1.1. Mensalidades`), ou o nome, se for único. | 1.1 |
| `descrição` (ou `descricao`, `descrição do rateio`) |  | texto (até 200) | Descrição do rateio. Vazio = o histórico. | Mensalidade |
| `associado` (ou `nome do associado`) |  | texto (até 120) | Associado do rateio, pelo nome. Não encontrado: o rateio fica sem associado e o nome vai para a observação do lançamento. | Ana Souza |
| `observação` (ou `observacao`, `obs`) |  | texto (até 500) | Observação do lançamento. |  |
| `associado id` (ou `associado_id`) |  | id do app | Id do associado do rateio (vem da exportação); com ele, o nome não precisa bater. |  |
| `tipo` |  | `rateio`, `dívida` | rateio (dinheiro que entrou ou saiu) ou dívida (linha a receber dentro do lançamento, fora do total; precisa de associado). Vazio = rateio. |  |
| `dívida id` (ou `divida id`) |  | id do app | Tipo dívida: id da linha de dívida (vem da exportação; os pagamentos citam este id). |  |
| `paga dívida` (ou `paga divida`) |  | id do app | Rateio que paga uma dívida: o id dela (dividas.csv, mensalidade ou linha de dívida de um lançamento anterior). |  |
| `mensalidades` (ou `meses`) |  | texto (até 200) | Meses de mensalidade que o rateio paga, separados por `;` (`03/2026; 04/2026`), do associado do rateio. |  |

Exemplo:

```csv
id;lançamento;data;histórico;conta;forma de pagamento;documento;pasta;valor;rubrica;descrição;associado;observação;associado id;tipo;dívida id;paga dívida;mensalidades
;;10/03/2026;Mensalidade março;Mercado Pago;PIX;;não;30,00;1.1;Mensalidade;Ana Souza;;;;;;
;feira-1;12/03/2026;Compras da feira;Caixa;Dinheiro;NF 123;sim;40,00;2.6.2;Legumes;;;;;;;
;feira-1;12/03/2026;Compras da feira;Caixa;Dinheiro;NF 123;sim;12,50;2.6.4;Copos;;;;;;;
```

### `lojinha-vendas.csv`: Itens vendidos da Lojinha

- **Uma linha por:** item vendido num lançamento ou numa dívida.
- **Identificação:** lançamento (ou dívida) + rateio + item.
- **Reimportar:** Só cria os itens de lançamentos e dívidas que ainda não têm nenhum; nunca muda nem apaga, e não dá baixa no estoque.
- O saldo do inventário exportado já está sem os itens vendidos: por isso a importação não dá baixa.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `lançamento id` (ou `lancamento_id`) | se venda recebida | id do app | Id do lançamento da venda (coluna id de lancamentos.csv). |  |
| `rateio` |  | inteiro 1–500 | Qual rateio do lançamento, na ordem de lancamentos.csv (1 = primeiro, sem contar as linhas de dívida). Vazio = 1. | 1 |
| `dívida id` (ou `divida_id`) | se venda a pagar | id do app | Id da dívida, na venda anotada sem lançamento. | 3f0c1a52-8f0e-4c55-9a57-6d2f1f4c0a11 |
| `material` | sim | texto (até 120) | Material do inventário, controlado por quantidade. | Camiseta do grupo |
| `divisão` (ou `divisao`, `local`) | sim | texto (até 400) | Divisão do lote vendido, com o caminho inteiro. | Sede › Lojinha |
| `variação` (ou `variacao`, `tamanho`) |  | texto (até 80) | Variação do lote (tamanho, cor). | M |
| `condição` |  | `novo`, `bom`, `regular`, `ruim`, `em manutenção`, `inservível` | Condição do lote. Vazio = qualquer uma. | novo |
| `validade` |  | data dd/mm/aaaa | Validade do lote. Vazio = qualquer uma. |  |
| `valor unitário` (ou `valor unitario`, `custo`) |  | valor 1.234,56 | Valor unitário do lote no inventário (não é o preço de venda). Vazio = qualquer um. | 35,00 |
| `quantidade` | sim | inteiro 1–100000 | Quantidade vendida. | 2 |
| `preço` (ou `preco`, `preço unitário`, `preco unitario`) | sim | valor 1.234,56 | Preço de venda de cada um. Os itens de uma rubrica somam o recebido e o a pagar nela. | 50,00 |

Exemplo:

```csv
lançamento id;rateio;dívida id;material;divisão;variação;condição;validade;valor unitário;quantidade;preço
;;3f0c1a52-8f0e-4c55-9a57-6d2f1f4c0a11;Camiseta do grupo;Sede › Lojinha;M;novo;;35,00;2;50,00
```

### `acoes-plano.csv`: Ações: Programa de Grupo do ano, seção de serviço e supersábado de cada mês

- **Uma linha por:** mês do plano (as colunas do plano vão em qualquer linha do ano).
- **Identificação:** ano + mês.
- **Reimportar:** Cria o plano do ano se faltar e grava o que vier preenchido; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `ano` | sim | inteiro 2020–2100 | Ano do plano. | 2027 |
| `título` (ou `titulo`, `plano`) |  | texto (até 120) | Título do plano. Padrão: Programa de Grupo AAAA. | Programa de Grupo 2027 |
| `início do plano` (ou `inicio do plano`, `transicao`) |  | data dd/mm/aaaa | Quando o plano começa (pode ser no ano anterior: transição). Padrão: 1º de novembro do ano anterior. | 01/11/2026 |
| `situação` (ou `situacao`) |  | `rascunho`, `aprovado`, `encerrado` | Situação do ano, a mesma do Plano de Grupo: rascunho, aprovado ou encerrado. Padrão: rascunho. Ano encerrado no app não muda pela importação. | aprovado |
| `observação do plano` (ou `observacao do plano`) |  | texto (até 2000) | Observação do plano. |  |
| `mês` (ou `mes`) |  | mês mm/aaaa ou data | Mês (mm/aaaa). Vazio = a linha só traz as colunas do plano. | 03/2027 |
| `seção de serviço` (ou `secao de servico`, `servico`) |  | texto (até 60) | Seção de serviço do mês (nome da seção). | Alcateia Seeonee |
| `supersábado` (ou `supersabado`, `super sabado`) |  | data dd/mm/aaaa | Supersábado do mês: um sábado do próprio mês, destacado no Calendário. Opcional. | 13/03/2027 |
| `observação do mês` (ou `observacao do mes`, `nota do mes`) |  | texto (até 500) | Observação do mês. |  |
| `locais dos sábados` |  | texto (até 200) | Onde é a atividade de cada sábado do mês (dia:local), separados por `;`: sede, extrassede ou adultos. Vazio = não muda; preenchido, substitui os do mês. | 06:sede; 13:extrassede |

Exemplo:

```csv
ano;título;início do plano;situação;observação do plano;mês;seção de serviço;supersábado;observação do mês;locais dos sábados
2027;Programa de Grupo 2027;01/11/2026;aprovado;;03/2027;Alcateia Seeonee;13/03/2027;;"06:sede; 13:extrassede"
2027;;;;;04/2027;Tropa Escoteira Gaivota;;Mês do aniversário;
```

### `acoes-orgaos.csv`: Ações: órgãos (linhas do Calendário)

- **Uma linha por:** órgão.
- **Identificação:** nome do órgão.
- **Reimportar:** Atualiza as colunas preenchidas e cria os que faltam (na ordem do arquivo); nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `órgão` (ou `orgao`, `nome`) | sim | texto (até 80) | Nome do órgão. | Região SC |
| `nome curto` (ou `sigla`) |  | texto (até 20) | Nome curto. | Região |
| `de fora` (ou `externo`) |  | sim/não | Órgão de fora do grupo. Na criação, vazio = não. | sim |
| `datas especiais` (ou `comemorativo`) |  | sim/não | Só datas comemorativas (nunca riscadas). Na criação, vazio = não. | não |
| `cursos` |  | sim/não | Os eventos do órgão são cursos de formação de adultos e aparecem em Associados › Formação. Na criação, vazio = não. | não |

Exemplo:

```csv
órgão;nome curto;de fora;datas especiais;cursos
Região SC;Região;sim;não;não
```

### `acoes-areas.csv`: Ações: áreas (responsáveis por ações)

- **Uma linha por:** área.
- **Identificação:** sigla; a área de uma seção casa pela seção.
- **Reimportar:** Atualiza as colunas preenchidas e cria as que faltam; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `sigla` | sim | texto (até 40) | Sigla da área. | DME |
| `área` (ou `area`, `nome`) |  | texto (até 80) | Nome da área. Na criação, vazio = a sigla. | Diretoria de Métodos Educativos |
| `cor` |  | texto (até 20) | Cor: amarelo, verde, grena, vermelho, azul, lilas, areia, laranja ou cinza (vazio = do ramo, nas áreas de seção). | azul |
| `seção` (ou `secao`) |  | texto (até 60) | Área de uma seção (criada pelo app com a seção): casa por ela. |  |
| `membros` |  | texto (até 2000) | Adultos da área, separados por `;` (apelido ou nome). Nas áreas de seção, os membros são os escotistas dela; na Diretoria e em Escotistas, quem tem função ativa de dirigente ou de escotista: nelas a coluna só dá a ordem deles. | Giba; Manu |
| `diretorias do controle` (ou `diretorias`) |  | texto (até 400) | Diretorias do Controle que a área acompanha, separadas por `;`. | métodos educativos |
| `avisos no início` (ou `avisos`) |  | texto (até 200) | Avisos que os membros veem no Início, separados por `;`: associados, financeiro, inventario, educativos. | associados |

Exemplo:

```csv
sigla;área;cor;seção;membros;diretorias do controle;avisos no início
DME;Diretoria de Métodos Educativos;azul;;"Giba; Manu";métodos educativos;associados
```

### `acoes-espacos.csv`: Ações: espaços para reservar

- **Uma linha por:** espaço.
- **Identificação:** nome do espaço.
- **Reimportar:** Atualiza e cria (na ordem do arquivo); nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `espaço` (ou `espaco`, `nome`) | sim | texto (até 80) | Nome do espaço. | Salão |
| `precisa pedido` (ou `pedido`, `precisa de pedido`) |  | sim/não | A reserva precisa ser confirmada. Na criação, vazio = não. | sim |
| `formulário do pedido` (ou `formulario do pedido`, `link do pedido`) |  | texto (até 500) | Link do formulário em que se faz o pedido, começando com https://. | https://forms.gle/… |

Exemplo:

```csv
espaço;precisa pedido;formulário do pedido
Salão;sim;https://forms.gle/exemplo
```

### `indicadores.csv`: Ações: indicadores do Plano de Grupo

- **Uma linha por:** indicador.
- **Identificação:** código.
- **Reimportar:** Atualiza as colunas preenchidas e cria os indicadores próprios (G01…) que faltam; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `código` (ou `codigo`, `indicador nº`) | sim | texto (até 10) | Três números no catálogo (069) ou G e dois números nos do grupo (G01). | G01 |
| `área` (ou `area`) |  | texto (até 40) | Valores, Programa de Jovens, Recursos Humanos, Gestão, Finanças ou Crescimento. | Valores |
| `indicador` (ou `pergunta`, `texto`) |  | texto (até 600) | O indicador, em forma de pergunta. Na criação, obrigatório. | As seções cuidam do material comum? |
| `prioridade` |  | `máxima`, `média`, `sem prioridade` | Prioridade para o grupo; vazio = não classificado. | máxima |
| `nova edição` (ou `nova edicao`, `n.e.`) |  | texto (até 10) | Número na nova edição do Façamos um Plano de Grupo. | 15 |
| `ativo` |  | sim/não | Não = aposentado: sai das escolhas e continua nos planos antigos. | sim |

Exemplo:

```csv
código;área;indicador;prioridade;nova edição;ativo
G01;Valores;As seções cuidam do material comum?;máxima;;sim
```

### `plano-de-grupo.csv`: Ações: Plano de Grupo (indicadores escolhidos e diagnóstico)

- **Uma linha por:** indicador do plano (ou só o plano, sem código).
- **Identificação:** primeiro ano + código.
- **Reimportar:** Cria o plano que falta e grava o que vier preenchido, só em rascunho; nunca tira indicador do plano.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `ano do plano` (ou `ano`, `plano`) | sim | inteiro 2000–2100 | Ano do plano. | 2027 |
| `situação do plano` (ou `situacao do plano`) |  | `rascunho`, `aprovado`, `encerrado` | Só para arquivos antigos: a situação do ano vem de acoes-plano.csv. Se as duas forem diferentes, vale a aprovada, com aviso na prévia. |  |
| `código` (ou `codigo`) |  | texto (até 10) | Código do indicador. | 059 |
| `área` (ou `area`) |  | texto (até 40) | Área do indicador quando foi escolhido. Vazio = a do cadastro. | Programa de Jovens |
| `indicador` (ou `pergunta`, `texto`) |  | texto (até 600) | Texto do indicador quando foi escolhido. Vazio = o do cadastro. | As atividades se desenvolvem sob rigorosas condições de segurança? |
| `diagnóstico` (ou `diagnostico`, `resposta`) |  | `Sim`, `Em parte`, `Não` | Resposta do grupo ao indicador. | Em parte |
| `situação atual` (ou `situacao atual`) |  | texto (até 2000) | Por que essa resposta. | Há planos de segurança, mas nem todos registrados. |

Exemplo:

```csv
ano do plano;código;área;indicador;diagnóstico;situação atual
2027;059;;;Em parte;Há planos de segurança, mas nem todos registrados.
```

### `plano-metas.csv`: Ações: metas do Plano de Grupo

- **Uma linha por:** meta.
- **Identificação:** meta id; sem ele, ano do plano + texto da meta.
- **Reimportar:** Atualiza as metas do plano em rascunho e cria as que faltam; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `meta id` |  | id do app | Id da meta no app. Vazio em meta nova. |  |
| `ano do plano` (ou `ano`, `plano`) | sim | inteiro 2000–2100 | Ano do plano da meta. | 2027 |
| `meta` (ou `enunciado`) | sim | texto (até 1000) | A meta. Entre asteriscos, o percentual ou a quantidade e o que será medido. | Ter *100%* das atividades com *plano de segurança registrado*. |
| `indicadores` |  | texto (até 200) | Códigos dos indicadores da meta, separados por `;`. Precisam estar no plano. Na criação, obrigatório. | 059 |
| `responsável` (ou `responsavel`, `área responsável`) |  | texto (até 24) | Sigla da área responsável (acoes-areas.csv). | DME |
| `prazo` (ou `vence em`) |  | inteiro 2000–2110 | Ano em cujo fim a meta vence. Na criação, vazio = o terceiro ano do plano. | 2029 |
| `verificação` (ou `verificacao`, `forma de verificação`) |  | texto (até 1000) | Como a meta será conferida. | Conferência dos planos de segurança. |
| `continua a meta` |  | id do app | Id da mesma meta no plano anterior. |  |
| `resultado` |  | `atingida`, `não atingida` | Só a partir do ano em que a meta vence. |  |

Exemplo:

```csv
meta id;ano do plano;meta;indicadores;responsável;prazo;verificação;continua a meta;resultado
;2027;Ter *100%* das atividades com *plano de segurança registrado*.;059;DME;2029;Conferência dos planos de segurança.;;
```

### `plano-resultados.csv`: Ações: resultados registrados das metas

- **Uma linha por:** resultado de uma meta num dia.
- **Identificação:** meta id + data.
- **Reimportar:** Inclui os registros que faltam e atualiza os do mesmo dia; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `meta id` | sim | id do app | Id da meta (plano-metas.csv). |  |
| `data` | sim | data dd/mm/aaaa | Dia do registro. | 30/06/2027 |
| `resultado` | sim | texto (até 80) | Como a meta está. | 72% |
| `comentário` (ou `comentario`) |  | texto (até 1000) | Observação. | Faltam dois planos. |

Exemplo:

```csv
meta id;data;resultado;comentário
00000000-0000-4000-8000-000000000001;30/06/2027;72%;Faltam dois planos.
```

### `plano-versoes.csv`: Ações: versões guardadas do ano (base da aba Alterações)

- **Uma linha por:** versão guardada de um ano.
- **Identificação:** ano + número.
- **Reimportar:** Inclui as versões que faltam; uma versão guardada nunca muda.
- Serve para levar o histórico de um banco a outro; ninguém escreve este arquivo à mão.
- Sem este arquivo, um ano que chega aprovado ganha a versão “Plano aprovado” no fim da importação.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `ano` | sim | inteiro 2000–2100 | Ano do plano. | 2027 |
| `número` (ou `numero`) | sim | inteiro 1–9999 | Ordem da versão no ano. | 1 |
| `nome` | sim | texto (até 80) | Nome da versão. | Plano aprovado |
| `data` | sim | data dd/mm/aaaa | Dia em que foi guardada. | 10/12/2026 |
| `conteúdo` (ou `conteudo`) | sim | JSON escrito pelo app | Como o ano estava (JSON escrito pelo app: não edite). As áreas vão pela sigla. | {"scope":"ano","indicators":[],"goals":[],"tasks":[],"events":[]} |

Exemplo:

```csv
ano;número;nome;data;conteúdo
2027;1;Plano aprovado;10/12/2026;"{""scope"":""ano"",""indicators"":[],""goals"":[],""tasks"":[],""events"":[]}"
```

### `acoes-eventos.csv`: Ações: eventos do Programa de Grupo (aba Datas do Doc 04)

- **Uma linha por:** evento (do grupo ou de outro órgão).
- **Identificação:** `id` do evento; sem ele, o `código`; sem ele, ano + nome do evento + início.
- **Reimportar:** Cria os eventos que não existem e atualiza os que mudaram; nunca apaga.
- Excluir um evento é só na tela (exclui também a ação dele).

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `id` |  | id do app | Id do evento no app (vem da exportação). |  |
| `ano` (ou `plano`) | sim | inteiro 2000–2100 | Ano do Programa de Grupo (o plano precisa existir em Ações › Configurações › Plano do ano). | 2027 |
| `órgão` (ou `orgao`, `linha`) | ao criar | texto (até 60) | Linha do Calendário: GEAS, Diretoria, Distrito, Região, Cursos, Nacional… (criado se não existir, como órgão de fora). | GEAS |
| `evento` (ou `nome`, `título`, `titulo`) | sim | texto (até 120) | Nome do evento. | Acampamento Geral de Grupo |
| `nome curto` (ou `sigla`) |  | texto (até 24) | No Calendário e nos PDFs. | AGG |
| `início` (ou `inicio`, `data`) | sim | data dd/mm/aaaa | Data (ou primeiro dia). | 01/05/2027 |
| `fim` |  | data dd/mm/aaaa | Último dia, se mais de um. | 02/05/2027 |
| `horário` (ou `horario`) |  | texto (até 40) | Texto livre. |  |
| `local` |  | texto (até 120) | Onde. | Sítio |
| `tema` |  | texto (até 120) | Tema (CDE, atividade). |  |
| `seções` (ou `secoes`, `seção`, `secao`) |  | texto (até 300) | Seções envolvidas (cor no Calendário), separadas por `;`, pelo nome cadastrado. | Alcateia; Tropa Escoteira |
| `supersábado` (ou `supersabado`, `destaque`) |  | sim/não | O evento começa no supersábado do mês (o mesmo de `acoes-plano.csv`): `sim` faz da data do evento, que precisa ser um sábado, o supersábado do mês; `não` tira, se o evento já cadastrado for do supersábado. Vazio = mantém. | sim |
| `inscrições até` (ou `inscricoes ate`, `inscrição`, `inscricao`) |  | data dd/mm/aaaa | Fim das inscrições (eventos de fora). |  |
| `link` |  | texto (até 500) | Endereço da inscrição ou do evento (http…). |  |
| `observação` (ou `observacao`, `obs`) |  | texto (até 2000) | Texto livre. |  |
| `código` (ou `codigo`, `cod`) |  | texto (até 40) | Código fixo da linha na planilha de origem (coluna Código do CADASTRO do Doc 04). Reimportar acha o evento pelo código mesmo com o nome mudado. |  |
| `partes` |  | texto (até 1000) | Partes do evento (curso EAD + presencial), separadas por `;`: modalidade, início e fim (`EAD 01/03/2027-30/04/2027; Presencial 22/05/2027-23/05/2027 Sede`). O texto depois das datas é o local. Vazio = não muda. |  |
| `datas alternativas` (ou `data alternativa`) |  | texto (até 400) | Outras datas possíveis, separadas por `;` (`17/04/2027; 24/04/2027-25/04/2027`). Com elas, a data fica a definir. |  |
| `a definir` |  | texto (até 100) | Campos ainda a definir, separados por `;`: data, horário, local, tema. Vazio = não muda; `nada` limpa. |  |
| `resultado` |  | `realizado`, `cancelado` | Evento do grupo que já passou: realizado ou cancelado. |  |
| `cor` |  | `amarelo`, `verde`, `grena`, `vermelho`, `azul`, `lilas`, `areia`, `laranja` | Cor no Calendário: amarelo, verde, grena, vermelho, azul, lilas, areia ou laranja. Vazio = não muda; sem cor escolhida, vale a do responsável pela ação do evento. |  |
| `feriado` |  | sim/não | Data especial que é feriado: o sábado próximo fica em cinza no Calendário. Vazio = não muda; num evento novo das Datas especiais, vale `sim` nos feriados nacionais, do RS e de Porto Alegre. |  |
| `continua o evento` |  | id do app | Id do mesmo evento no ano anterior. |  |

Exemplo:

```csv
id;ano;órgão;evento;nome curto;início;fim;horário;local;tema;seções;supersábado;inscrições até;link;observação;código;partes;datas alternativas;a definir;resultado;cor;feriado;continua o evento
;2027;GEAS;Acampamento Geral de Grupo;AGG;01/05/2027;02/05/2027;;Sítio;;;sim;;;;;;;;;;;
;2027;Cursos;Curso Preliminar (EaD);CP EaD;25/03/2027;30/04/2027;;;;;não;08/02/2027;;;;;;;;;;
```

### `acoes.csv`: Ações: ações do Programa de Grupo

- **Uma linha por:** ação.
- **Identificação:** `id` da ação; sem ele, o `código`; sem ele, ano + tipo + o que é + evento.
- **Reimportar:** Cria as ações que não existem e atualiza as que mudaram (responsáveis e origens são substituídos pelos da linha); nunca apaga. O acompanhamento (OK/NÃO) não entra pelo CSV.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `id` |  | id do app | Id da ação no app (vem da exportação). |  |
| `ano` (ou `plano`) | sim | inteiro 2000–2100 | Ano do Programa de Grupo. | 2027 |
| `tipo` | sim | `evento`, `contínua`, `sem data fixa`, `ação do mês` | Define o bloco da página do mês e o que vale para acompanhamento e prazo. Evento = a ação do evento, mês a mês da preparação (ou das inscrições) até ele; `preparação` e `inscrição` também são lidos como evento. Ação do mês = feita dentro de um mês (`prazo` = o mês); `pontual` também é lido assim. Sem data fixa = uma vez (nos `meses` marcados, que fazem o papel do prazo), por etapas ou todo mês do ano. Contínua = todo mês do ano (os meses escolhidos), sem prazo. | evento |
| `ação` (ou `acao`, `o que`, `título`, `titulo`) | sim | texto (até 300) | O que é a ação. | Acampamento Geral de Grupo |
| `nome curto` (ou `sigla`) |  | texto (até 24) | No Calendário e nos PDFs. |  |
| `evento` | se evento | texto (até 120) | Nome (ou nome curto) do evento do mesmo ano que a ação acompanha (pode vir em acoes-eventos.csv do mesmo envio). | AGG |
| `responsáveis` (ou `responsaveis`, `responsável`, `responsavel`) | ao criar | texto (até 300) | Siglas das áreas e apelidos (ou nomes) dos adultos, separados por `;`: `Presidente; DME; Chefias`. `seção de serviço` (ou `{SERVIÇO}`) = a seção de serviço de cada mês (Plano do ano); `a definir` (ou `a confirmar`) = responsável a definir. Texto que o app não reconhece (como na planilha: `DME e chefias de seção`) aparece na prévia para vincular a áreas e pessoas; o vínculo fica guardado para as próximas importações. | Presidente; DME; Chefias |
| `acompanhamento` |  | `mensal`, `todo mês do ano`, `por etapas`, `uma vez` | Colunas da grade. Vazio = o padrão do tipo (mensal para evento; uma vez para ação do mês e sem data fixa; todo mês do ano para contínua). `mensal` só vale para evento; `por etapas` e `todo mês do ano` em sem data fixa. |  |
| `início` (ou `inicio`, `a partir de`) |  | data dd/mm/aaaa | Início do acompanhamento (mensal: uma linha por mês daqui até a data). Vazio na sem data fixa. | 01/02/2027 |
| `data` (ou `data do prazo`) |  | data dd/mm/aaaa | Prazo (veja `prazo`: na data, até ou no mês); vazio = a data do evento (ou o fim das inscrições). Vazio na sem data fixa: os `meses` fazem o papel do prazo. |  |
| `data em texto` (ou `frequência`, `frequencia`) |  | texto (até 120) | Como na planilha: `Até 10.5`, `Sempre`, `A cada ciclo de programa`. |  |
| `data como na planilha` (ou `data do evento em texto`) |  | texto (até 40) | Só na ação de um evento: texto mostrado no lugar da data do evento (`Primeira semana de janeiro`). Vazio = mantém. |  |
| `meses` | se contínua | texto (até 60) | Meses acompanhados: `3;4;5` ou `mar;abr;mai`. Contínua: os meses da obrigação. Sem data fixa feita uma vez: os meses em que deve ser feita (vazio = todos); se passar um deles sem ser feita, segue nos meses seguintes e fica atrasada depois do último. |  |
| `seções` (ou `secoes`) | se sem data fixa | texto (até 300) | Seções acompanhadas, separadas por `;`; `todas` = as seções ativas de jovens. |  |
| `origem` (ou `indicador`, `indicadores`) |  | texto (até 200) | Códigos de indicador (`069-070`) ou outros nomes, com até 40 letras (`Calendário`), separados por `;`. Nos arquivos antigos, `outros` sai e o que vem depois de `Doc01` vai para a observação. | calendário |
| `avisar` (ou `avisar dias`) |  | inteiro 0–120 | Dias antes da data para o aviso no Início. Vazio = padrão do tipo. |  |
| `observação` (ou `observacao`, `obs`) |  | texto (até 2000) | Texto livre. |  |
| `por` (ou `unidade`, `linhas`) |  | `grupo`, `seção`, `pessoa` | Linhas da grade: grupo (uma), seção (uma por seção de `seções`) ou pessoa (uma por pessoa de `pessoas`). Vazio = o padrão do tipo. |  |
| `linha do grupo` |  | sim/não | Por seção: também uma linha para o grupo/Diretoria. Padrão: não. |  |
| `etapas` (ou `semestres`) | se por etapas | texto (até 600) | Por etapas: nome e meses de cada etapa, separadas por `;`: `Escolha: jan-jul; Realização 1º sem: jan-jul; Realização 2º sem: ago-dez` (um mês só: `1º ciclo: jul`; mês do ano anterior: `nov/26`). `1;2`, `1` ou `2` = os semestres (1º jan–jul, 2º ago–dez). |  |
| `pessoas` (ou `nominal`, `inscritos`) | se por pessoa | texto (até 1000) | Pessoas acompanhadas (não precisam ser os responsáveis), por apelido ou nome, separadas por `;`. |  |
| `prazo` |  | `na data`, `até`, `no mês` | Como ler a `data`: na data, até a data, ou no mês (ação do mês: qualquer dia daquele mês). Padrão: na data. |  |
| `data do evento` |  | data dd/mm/aaaa | Início do evento, quando há mais de um evento com o mesmo nome no ano (ex.: dois Almoços). |  |
| `código` (ou `codigo`, `cod`) |  | texto (até 40) | Código fixo da linha na planilha de origem (coluna Código do CADASTRO do Doc 04). Reimportar acha a ação pelo código mesmo com o nome mudado. |  |
| `data a definir` |  | sim/não | A data da ação ainda está a definir (fica em vermelho). |  |
| `cor` |  | `amarelo`, `verde`, `grena`, `vermelho`, `azul`, `lilas`, `areia`, `laranja`, `cinza` | Ação do mês: cor no Calendário (amarelo, verde, grena, vermelho, azul, lilas, areia, laranja ou cinza). Vazio = não muda; sem cor escolhida, vale a do primeiro responsável. |  |
| `situação` (ou `situacao`) |  | `cancelada` | cancelada. Vazio = não muda. A de um evento segue o evento (acoes-eventos.csv). |  |
| `observação da situação` (ou `observacao da situacao`, `motivo`) |  | texto (até 300) | Por que foi cancelada. |  |
| `situação em` (ou `situacao em`) |  | data dd/mm/aaaa | Dia em que foi cancelada. Vazio = hoje. |  |
| `continua a ação` |  | id do app | Id da mesma ação no ano anterior. |  |

Exemplo:

```csv
id;ano;tipo;ação;nome curto;evento;responsáveis;acompanhamento;início;data;data em texto;data como na planilha;meses;seções;origem;avisar;observação;por;linha do grupo;etapas;pessoas;prazo;data do evento;código;data a definir;cor;situação;observação da situação;situação em;continua a ação
;2027;evento;Acampamento Geral de Grupo;;AGG;"Presidente; DME; Chefias";;01/02/2027;;;;;;calendário;;;;;;;;;;;;;;;
;2027;contínua;Organização digital dos comprovantes;;;DF;;;;Sempre;;"1;2;3;4;5;6;7;8;9;10;11;12";;118-120;;;;;;;;;;;;;;;
;2027;sem data fixa;Avaliação da Pastelada;;;Diretoria;;;10/05/2027;Até 10.5;;;;124;;;;;;;até;;;;;;;;
;2027;ação do mês;Revisão do plano;;;Diretoria;;;01/09/2027;;;;;;;;;;;;no mês;;;;;;;;
```

### `acoes-acompanhamento.csv`: Ações: acompanhamento (as marcas da grade de cada ação)

- **Uma linha por:** marca: ação × período (mês ou etapa) × seção ou pessoa.
- **Identificação:** ação + período + seção ou pessoa.
- **Reimportar:** Grava a marca, a data e a observação de cada linha (data futura = prevista, como na tela); nunca apaga.
- Pessoa só nas ações acompanhadas por pessoa (nominal).

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `ação id` (ou `acao id`, `acao_id`) |  | id do app | Id da ação (vem da exportação). |  |
| `ano` | se sem ação id | inteiro 2020–2100 | Ano do plano. | 2027 |
| `código` (ou `codigo`) | se sem ação id | texto (até 40) | Código da ação (acoes.csv). | A12 |
| `ação` (ou `acao`) |  | texto (até 200) | Nome da ação (só para conferir; não muda nada). | Reunião de pais |
| `mês` (ou `mes`, `periodo`) |  | mês mm/aaaa ou data | Mês da marca (mm/aaaa), nas ações mensais e contínuas. | 03/2027 |
| `etapa` |  | texto (até 60) | Etapa (nome), nas ações por etapas. |  |
| `seção` (ou `secao`) |  | texto (até 60) | Seção da linha, nas ações por seção (vazio = linha do grupo). | Alcateia Seeonee |
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | se nas ações por pessoa | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `marca` |  | `OK`, `NÃO`, `-----` | OK, NÃO ou ----- (não se aplica). Vazio = só data ou observação. | OK |
| `feita em` (ou `data`) |  | data dd/mm/aaaa | Quando foi feita (futura = prevista). | 15/03/2027 |
| `observação` (ou `observacao`, `nota`) |  | texto (até 500) | Observação da marca. |  |

Exemplo:

```csv
ação id;ano;código;ação;mês;etapa;seção;pessoa id;pessoa;nascimento;marca;feita em;observação
;2027;A12;Reunião de pais;03/2027;;Alcateia Seeonee;;;;OK;15/03/2027;
```

### `acoes-reservas.csv`: Ações: reservas de espaços

- **Uma linha por:** reserva.
- **Identificação:** espaço + data + início + fim (fora da sede, também seção e área).
- **Reimportar:** Cria as reservas que faltam e atualiza a situação e a observação; nunca apaga.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `espaço` (ou `espaco`) | sim | texto (até 80) | Espaço (acoes-espacos.csv), ou "Fora da sede". | Salão |
| `data` | sim | data dd/mm/aaaa | Dia da reserva (sempre um sábado). | 20/03/2027 |
| `início` (ou `inicio`, `das`) |  | texto (até 5) | Hora de início (hh:mm). | 14:00 |
| `fim` (ou `ate`) |  | texto (até 5) | Hora do fim (hh:mm). | 17:30 |
| `evento id` (ou `evento_id`) |  | id do app | Id do evento da reserva (vem da exportação). |  |
| `evento` |  | texto (até 200) | Nome do evento (só para conferir). |  |
| `seção` (ou `secao`) |  | texto (até 60) | Seção que usa o espaço. | Alcateia Seeonee |
| `área` (ou `area`) |  | texto (até 40) | Área que usa o espaço (sigla). |  |
| `situação` (ou `situacao`) |  | `pedido`, `confirmado` | Situação. Na criação, vazio = pedido. | confirmado |
| `observação` (ou `observacao`) |  | texto (até 500) | Observação. |  |

Exemplo:

```csv
espaço;data;início;fim;evento id;evento;seção;área;situação;observação
Salão;20/03/2027;14:00;17:30;;;Alcateia Seeonee;;confirmado;
```

### `acoes-comentarios.csv`: Ações: comentários de ações e eventos

- **Uma linha por:** comentário ou resposta.
- **Identificação:** `id` do comentário.
- **Reimportar:** Cria os comentários que faltam; um que já existe nunca muda. Não avisa ninguém.
- Texto livre: pode citar jovens. Trate o arquivo como dado pessoal.
- O autor sem associado ligado ao acesso, ou fora do cadastro, vai vazio e aparece “Sem nome”.
- O que cada pessoa já leu (sininho) não vai: é de cada usuário.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `id` | sim | id do app | Id do comentário (vem da exportação). | 0b8f2a52-6f0d-4d0e-9c55-1f1d9d1b0c11 |
| `ação id` (ou `acao_id`) | se sem evento id | id do app | Id da ação comentada (a que acompanha um evento usa o evento). | 5c2f7b8e-3c4e-4a7e-8a53-2f7d5a1e9b22 |
| `evento id` (ou `evento_id`) | se sem ação id | id do app | Id do evento comentado. |  |
| `ação ou evento` |  | texto (até 200) | Nome da ação ou do evento (só para conferir). | Reunião de pais |
| `resposta a` |  | id do app | Id do comentário respondido. Vazio = começa uma conversa. |  |
| `autor id` (ou `autor_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `autor` (ou `nome do autor`) |  | texto (até 120) | Nome do associado, como em pessoas.csv. | Bruno Lima |
| `nascimento do autor` |  | data dd/mm/aaaa | Desempata nomes iguais. | 02/09/2012 |
| `data` | sim | texto (até 19) | Dia e hora do comentário (dd/mm/aaaa hh:mm:ss), no horário de Brasília. | 15/03/2027 20:14:05 |
| `editado em` |  | texto (até 19) | Dia e hora da última mudança do texto. Vazio = nunca editado. |  |
| `apagado` |  | sim/não | sim = apagado que ficou por causa das respostas (sem texto nem autor). Padrão: não. |  |
| `texto` | se se não apagado | texto (até 4000) | O comentário. Menção = @[id do associado]. | Falta confirmar o salão. |

Exemplo:

```csv
id;ação id;evento id;ação ou evento;resposta a;autor id;autor;nascimento do autor;data;editado em;apagado;texto
0b8f2a52-6f0d-4d0e-9c55-1f1d9d1b0c11;5c2f7b8e-3c4e-4a7e-8a53-2f7d5a1e9b22;;Reunião de pais;;;Bruno Lima;;15/03/2027 20:14:05;;;Falta confirmar o salão.
```

### `frequencia-previsao.csv`: Previsão de presença dos adultos

- **Uma linha por:** resposta de um adulto num lançamento, ou só a ligação do lançamento com um evento (sem pessoa).
- **Identificação:** evento (ou data + lançamento) + pessoa.
- **Reimportar:** Cria e liga ao evento os lançamentos que faltam e grava as respostas; nunca apaga.
- A previsão nunca vira frequência: a presença de fato vai em frequencia-adultos.csv.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `data` | se sem evento | data dd/mm/aaaa | Data do lançamento, como em frequencia-adultos.csv. Vazia só com evento de data a definir. | 20/03/2027 |
| `lançamento` (ou `lancamento`, `rótulo`, `rotulo`) |  | texto (até 40) | Rótulo do lançamento (vazio = atividade do sábado). | CDE |
| `evento id` (ou `evento_id`) |  | id do app | Id do evento das Ações ligado ao lançamento (vem da exportação). |  |
| `evento` |  | texto (até 200) | Nome do evento (só para conferir). |  |
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | se com resposta | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `resposta` (ou `previsão`, `previsao`) | se com pessoa | `SIM`, `NÃO`, `-` | SIM (vem), NÃO (não vem) ou - (não se espera). | SIM |
| `observação` (ou `observacao`, `obs`) |  | texto (até 500) | Observação da resposta. Vazio não muda. | Chego às 15h |
| `rever` |  | sim/não | sim = a data mudou depois da resposta e a pessoa ainda não confirmou. | não |

Exemplo:

```csv
data;lançamento;evento id;evento;pessoa id;pessoa;nascimento;resposta;observação;rever
20/03/2027;CDE;;;;Carla Dias;21/11/1985;SIM;Chego às 15h;não
20/03/2027;CDE;;;;Bruno Lima;;NÃO;;não
```

### `formacao.csv`: Formação: APF e situação dos adultos

- **Uma linha por:** linha de formação de um adulto (ou só o APF e a observação, sem linha).
- **Identificação:** pessoa + linha + ramo.
- **Reimportar:** As linhas de formação de uma pessoa substituem as que ela tem; sem nenhuma no arquivo, ficam como estão. APF e observação vazios não mudam.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `APF id` (ou `apf_id`) |  | id do app | Id do assessor pessoal de formação no app (vem da exportação). |  |
| `APF` |  | texto (até 120) | Nome do assessor pessoal de formação, como em pessoas.csv. Basta na primeira linha da pessoa. | Bruno Lima |
| `nascimento do APF` |  | data dd/mm/aaaa | Desempata nomes iguais. |  |
| `observação` (ou `observacao`, `obs`) |  | texto (até 500) | Observação do plano da pessoa. Basta na primeira linha dela, como o APF. | Prefere cursos à distância |
| `linha` |  | `escotista`, `dirigente`, `gestor de adultos`, `gestor de programa`, `gestor institucional` | Linha de formação. | escotista |
| `ramo` | se linha escotista | `filhote`, `lobinho`, `escoteiro`, `sênior`, `pioneiro` | Ramo, só na linha de escotista. | lobinho |
| `nível concluído` (ou `nivel concluido`, `nível`, `nivel`) |  | inteiro 0–3 | Nível concluído: 0 nenhum, 1 Preliminar, 2 Intermediário, 3 Avançado. Gestor de adultos: 1 ECF, 2 CNGA-1, 3 CNGA-2. Gestor de programa e institucional: até 2. Vazio = 0. | 1 |
| `curso feito` |  | inteiro 0–3 | Curso feito acima do nível concluído, com o mesmo número. Vazio ou 0 = nenhum. | 2 |

Exemplo:

```csv
pessoa id;pessoa;nascimento;APF id;APF;nascimento do APF;observação;linha;ramo;nível concluído;curso feito
;Carla Dias;21/11/1985;;Bruno Lima;;Prefere cursos à distância;escotista;lobinho;1;2
;Carla Dias;21/11/1985;;;;;dirigente;;1;
```

### `formacao-necessidades.csv`: Formação: necessidades dos adultos

- **Uma linha por:** necessidade de formação de um adulto.
- **Identificação:** id (senão, linha + ramo + nível ou título da pessoa).
- **Reimportar:** As necessidades de uma pessoa substituem as que ela tem, na ordem do arquivo: envie todas as dela.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `necessidade id` (ou `necessidade_id`) |  | id do app | Id da necessidade (vem da exportação). |  |
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | sim | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `linha` |  | `escotista`, `dirigente`, `gestor de adultos`, `gestor de programa`, `gestor institucional` | Linha de formação. Vazia no curso Preliminar (é um só para todas) e na necessidade com título. | escotista |
| `ramo` |  | `filhote`, `lobinho`, `escoteiro`, `sênior`, `pioneiro` | Ramo, só na linha de escotista. Vazio = a definir. | lobinho |
| `nível` (ou `nivel`) | se sem título | inteiro 1–3 | Nível do curso, com os números de formacao.csv. | 2 |
| `título` (ou `titulo`) | se sem nível | texto (até 80) | Outra necessidade, em texto (ex.: primeiros socorros). Sem linha, ramo nem nível. |  |
| `mês` (ou `mes`) |  | mês mm/aaaa ou data | Mês em que se quer atender (mm/aaaa). | 05/2027 |
| `realizada` (ou `realizado`, `feita`) |  | sim/não | Já atendida. Vazio = não. | não |
| `realizada em` |  | data dd/mm/aaaa | Quando foi atendida. |  |
| `cursos id` (ou `cursos_id`) |  | texto (até 400) | Ids dos eventos (cursos) que a atendem, separados por ; em ordem de preferência. Até 10. |  |
| `cursos` |  | texto (até 2000) | Nome dos cursos (só para conferir). |  |
| `cursos id conferidos` |  | texto (até 400) | Ids dos cursos marcados "está certo assim" no aviso de inscrição, separados por ;. |  |

Exemplo:

```csv
necessidade id;pessoa id;pessoa;nascimento;linha;ramo;nível;título;mês;realizada;realizada em;cursos id;cursos;cursos id conferidos
;;Carla Dias;21/11/1985;escotista;lobinho;2;;05/2027;não;;;;
;;Carla Dias;21/11/1985;;;;Primeiros socorros;;sim;14/08/2026;;;
```

### `formacao-cursos.csv`: Formação: valor e participantes dos cursos

- **Uma linha por:** pessoa num curso, ou só o valor do curso (sem pessoa).
- **Identificação:** evento + pessoa.
- **Reimportar:** Grava o valor e a situação de cada linha; célula vazia não muda e nada é apagado.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `evento id` (ou `evento_id`, `curso id`) | sim | id do app | Id do evento das Ações (de um órgão marcado como de cursos). | 8d1f0a77-1c55-4b0e-9a3a-2f5b7c9d0e21 |
| `curso` (ou `evento`) |  | texto (até 200) | Nome do curso (só para conferir). | Curso Intermediário Lobinho |
| `valor` |  | valor 1.234,56 | Valor da inscrição. Basta na primeira linha do curso. | 180,00 |
| `pessoa id` (ou `id`, `pessoa_id`) |  | id do app | Id do associado no app (vem da exportação). Com ele, o nome não precisa bater. |  |
| `pessoa` (ou `nome`, `associado`) | se com situação | texto (até 120) | Nome do associado, como em pessoas.csv. | Ana Souza |
| `nascimento` |  | data dd/mm/aaaa | Desempata nomes iguais. | 14/05/2015 |
| `situação` (ou `situacao`) | se com pessoa | `previsto`, `inscrito`, `realizado`, `não realizado` | Situação da pessoa no curso. | inscrito |
| `motivo` | se não realizado | texto (até 300) | Por que não realizou. |  |
| `custeado` |  | sim/não | O grupo custeia a inscrição. Na criação, vazio = não. | sim |

Exemplo:

```csv
evento id;curso;valor;pessoa id;pessoa;nascimento;situação;motivo;custeado
8d1f0a77-1c55-4b0e-9a3a-2f5b7c9d0e21;Curso Intermediário Lobinho;180,00;;Carla Dias;21/11/1985;inscrito;;sim
```

Situações aceitas nas células de `controle.csv` (e como valor inicial em `itens-controle.csv`):

| Na célula | Situação |
|---|---|
| `ok` | ok |
| `pendente` | pendente |
| `desatualizado`, `desat`, `desat.`, `antiga`, `antigo` | desatualizado |
| `a verificar`, `ver`, `tem?`, `verificar` | a verificar |
| `convidado`, `conv`, `conv.` | convidado |
| `não`, `nao`, `não` | nao |
| `n/a`, `xxx`, `nao se aplica`, `na` | nao se aplica |
| `a remover` | a remover |
| `removido` | removido |

<!-- contrato:fim -->
