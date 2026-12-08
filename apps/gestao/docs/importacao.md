# Importação por CSV: contrato

Formato dos arquivos que povoam o Gestão (Associados e Inventário) pela tela **Importar** (`/importar`). Este documento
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

Ordem em que o app grava (um arquivo pode citar pessoas de outro do mesmo envio): `secoes` → `itens-controle` →
`pessoas` → `funcoes` → `responsaveis` → `controle` → `vida-escoteira` → `inventario-lotes` → `inventario-pecas`.
Tudo numa transação só: um erro inesperado no banco desfaz o envio inteiro.

Na mesma tela dá para baixar o **modelo vazio** de cada arquivo e os **dados atuais** no mesmo formato (com a coluna
`id`): servem de exemplo e permitem exportar, corrigir numa planilha e reimportar.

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
  se só existir uma pessoa com ele. Nome comparado sem acento, maiúsculas nem espaços repetidos: "José  da Silva" =
  "jose da silva". Se houver duas pessoas com o mesmo nome, informe o nascimento.
- **Nomes de seção, patrulha, divisão e família** que não existem são criados; a pré-visualização mostra cada um como
  "nova seção…" para pegar erros de digitação antes de gravar.
- **Dados pessoais:** só nomes, datas e vínculos. Nada de CPF, RG, endereço, telefone, e-mail ou saúde (ficam no Paxtu).
- Guarde as fontes e os CSVs do grupo em `import/input/` e `import/output/`, que estão no `.gitignore`.

## Gerar CSVs de uma pasta local

Coloque em `import/input/` os arquivos exportados com estes nomes:

| Módulo | Arquivos na pasta |
|---|---|
| Associados | `Doc 10.xlsx`, `Doc 13.xlsx`, `Doc 14.xlsx`, `Doc 22.xlsx` |
| Vida Escoteira | `Linha do Tempo.xlsx` (aba Resgates) |
| Inventário | `Doc 31.xlsx` |
| Financeiro | `Movimentacao Financeira.csv` (exportação da aba Movimentação Financeira) |
| Ações | `Doc 04 - CADASTRO 2027.csv` (aba CADASTRO do Doc 04 – Programa de Grupo, baixada como CSV) |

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

| Planilha | Arquivos |
|---|---|
| Doc 10 – Lista simples de efetivo | `pessoas.csv` (nome, ramo, seção, registro definitivo/provisório), `funcoes.csv` (escotistas por seção, diretoria com eleitos em negrito, honoríficos, comissão fiscal), `responsaveis.csv` (familiares de cada jovem: `*` = não é responsável legal; "Ver X" = o mesmo familiar já listado no irmão X, repetir a linha com o jovem atual) |
| Doc 13 – Controle de idade | `pessoas.csv` (nascimento) |
| Doc 14a – Datas de promessa | `pessoas.csv` (promessa) |
| Doc 22 – Controle de fluxo de dados pessoais | `controle.csv` (uma coluna por item; `NÃO`, `OK`, `DESAT.`, `ANTIGA`, `VER`, `TEM?`, `CONV.`, `XXX` são aceitos como estão; célula cinza = deixar vazia), `itens-controle.csv` só se houver coluna que não existe no app |
| Linha do tempo (Vida Escoteira) | `vida-escoteira.csv`, gerado a partir da aba Resgates pelas regras acima |
| Financeiro GEAS (aba Movimentação Financeira, baixada como CSV) | `lancamentos.csv`: `npm run finance:csv --workspace=@geas/gestao -- <planilha.csv> <pasta>` converte (conta pela forma de pagamento: PIX/boleto/depósito/cartão → Mercado Pago, "PIX - Cora" → Cora, dinheiro → Caixa, vazia → A definir); caixinhas e transferências entre contas próprias ficam de fora (não são lançamento). Uma linha vira um lançamento; agrupe no Detalhamento o que for um pagamento só |
| Doc 04 – Programa de Grupo (aba CADASTRO, baixada como CSV) | `acoes-eventos.csv` + `acoes.csv`: `npm run tasks:csv --workspace=@geas/gestao -- <CADASTRO.csv> <pasta> [--ano 2027]` converte. Datas com Âmbito → evento (Grupo → GEAS, CML e entorno → Comunidade e entorno; fim lido da DATA) e, com meses de preparação, a ação do evento desde o 1º mês; Datas sem Âmbito (apoio de seção) → ação do mês ligada ao evento; Ações por mês → ação do mês (um mês) ou contínua (vários); Contínuas → contínua; Sem data fixa → por etapas (linhas do mesmo Código com Etapa, ou meses com intervalo) ou uma vez até o último mês; Por seção = Sim → todas as seções; título acima de 160 letras vai inteiro para a observação; Cor, Valor inicial e Responsável nominal ficam de fora |
| Doc 31 – Inventário | `inventario-lotes.csv` (uma linha por material × divisão × condição; aba = divisão, subtítulo = subdivisão `Aba › Subtítulo`; colunas de quantidade por ano = `contagem AAAA`; estado em texto livre = `condição` + `observação`; validade escrita no estado vai para `validade`; "a adquirir" não entra), `inventario-pecas.csv` (aba BARRACAS: uma linha por barraca etiquetada). O script `apps/gestao/scripts/inventory/planilha-para-csv.ts` já faz essa conversão e confere o resultado com a mesma pré-visualização da tela (`npm run inventory:csv --workspace=@geas/gestao -- <planilha.xlsx> <pasta>`) |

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
| `jovem` |  | `não`, `sim`, `ok`, `pendente`, `desatualizado`, `a verificar`, `convidado`, `não (resposta)`, `n/a` | Se vale para jovens: `não`, `sim` (sem valor inicial) ou a situação gravada ao cadastrar (ex.: `pendente`). Na criação, vazio = não. | pendente |
| `adulto` |  | `não`, `sim`, `ok`, `pendente`, `desatualizado`, `a verificar`, `convidado`, `não (resposta)`, `n/a` | Idem, para adultos. | pendente |
| `familiar` (ou `responsavel`) |  | `não`, `sim`, `ok`, `pendente`, `desatualizado`, `a verificar`, `convidado`, `não (resposta)`, `n/a` | Idem, para familiares. | não |

Exemplo:

```csv
item;diretoria;tipo;valor;validade meses;remover no desligamento;jovem;adulto;familiar
Ficha de saúde;métodos educativos;documento;situação;12;não;pendente;pendente;não
Grupo de WhatsApp;comunicação;canal;situação;;sim;não;convidado;convidado
Ano-base do registro;administrativa;etapa;ano;;não;sim;sim;não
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

Exemplo:

```csv
id;nome;apelido;nascimento;ramo;seção;patrulha;registro;entrada;promessa;situação;desligado em;motivo;observação
;Ana Souza;Aninha;14/05/2015;lobinho;Alcateia Seeonee;;definitivo;10/03/2022;18/06/2022;ativo;;;
;Bruno Lima;;02/09/2012;escoteiro;Tropa Tupã;Patrulha Lobo;provisório;05/02/2024;;ativo;;;
;Carla Dias;Carla;21/11/1985;adulto;;;definitivo;01/03/2019;12/05/2019;ativo;;;
;Daniel Rocha;;30/01/2011;escoteiro;Tropa Tupã;;definitivo;03/03/2021;15/05/2021;desligado;20/12/2025;Mudou de cidade;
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

Exemplo:

```csv
pessoa id;pessoa;nascimento;tipo;ramo;início;fim;outro grupo;motivo;data;título;descrição;estrela;entregue em
;Bruno Lima;02/09/2012;período;lobinho;02/2020;02/2023;Grupo Escoteiro Exemplo;;;;;;
;Bruno Lima;02/09/2012;período;escoteiro;03/2023;;;;;;;;
;Bruno Lima;02/09/2012;exclusão;;04/2024;08/2024;;licença;;;;;
;Bruno Lima;02/09/2012;evento;;;;;;10/11/2024;Lis de Ouro;;;
;Bruno Lima;02/09/2012;estrela;;;;;;;;;1;20/06/2021
;Bruno Lima;02/09/2012;anotação;;;;;;;;Ficha antiga cita acampamento regional em 2021.;;
```

### `inventario-lotes.csv`: Inventário: materiais por quantidade (lotes)

- **Uma linha por:** lote: um material numa divisão, numa condição (e validade e variação).
- **Identificação:** material + divisão + condição + validade + variação (linhas iguais somam).
- **Reimportar:** Substitui o inventário inteiro (divisões, famílias, materiais, lotes, peças, contagens), enquanto nada tiver sido registrado pelo app.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `divisão` (ou `divisao`, `local`) | sim | texto (até 400) | Caminho da divisão, do mais geral ao mais específico, separado por ` › ` ou ` > ` (criada se não existir). | Almoxarifado › Estante 1 |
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
| `contagem AAAA` |  |  | Uma coluna por ano de conferência (ex.: `contagem 2025`, `contagem 2026`): a quantidade contada naquele ano, no histórico do material e da divisão. | 4 |

Exemplo:

```csv
divisão;família código;família;material;descrição do material;consumível;mínimo;quantidade;condição;validade;valor unitário;variação;observação;contagem 2025;contagem 2026
Cozinha e despensa › Armário 1;002;Cozinha;Panela 10 L;;não;;3;bom;;89,90;;;4;3
Cozinha e despensa › Armário 1;002;Cozinha;Panela 10 L;;não;;1;ruim;;89,90;;Alça solta;1;1
Alcateia;005;Primeiros socorros;Soro fisiológico 250 mL;;sim;4;;;31/08/2027;6,50;;;10;6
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

Exemplo:

```csv
etiqueta;código antigo;material;família código;família;divisão;condição;descrição;valor;observação
GEAS-001-0001;B1;Barraca iglu 4 pessoas;001;Barracas;Almoxarifado › Barracas;bom;Azul, sobreteto remendado;450,00;Conferida em 10/01/2026
```

### `lancamentos.csv`: Financeiro: lançamentos (só administradores do Financeiro)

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

Exemplo:

```csv
id;lançamento;data;histórico;conta;forma de pagamento;documento;pasta;valor;rubrica;descrição;associado;observação
;;10/03/2026;Mensalidade março;Mercado Pago;PIX;;não;30,00;1.1;Mensalidade;Ana Souza;
;feira-1;12/03/2026;Compras da feira;Caixa;Dinheiro;NF 123;sim;40,00;2.6.2;Legumes;;
;feira-1;12/03/2026;Compras da feira;Caixa;Dinheiro;NF 123;sim;12,50;2.6.4;Copos;;
```

### `acoes-eventos.csv`: Ações: eventos do Programa de Grupo (aba Datas do Doc 04)

- **Uma linha por:** evento (do grupo ou de outro órgão).
- **Identificação:** `id` do evento; sem ele, o `código`; sem ele, ano + nome do evento + início.
- **Reimportar:** Cria os eventos que não existem e atualiza os que mudaram; nunca apaga.
- Apagar um evento é só na tela (apaga também a ação dele).

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `id` |  | id do app | Id do evento no app (vem da exportação). |  |
| `ano` (ou `plano`) | sim | inteiro 2000–2100 | Ano do Programa de Grupo (o plano precisa existir em Ações › Configurações › Plano do ano). | 2027 |
| `órgão` (ou `orgao`, `linha`) | ao criar | texto (até 60) | Linha da linha do tempo: GEAS, Diretoria, Distrito, Região, Cursos, Nacional… (criado se não existir, como órgão de fora). | GEAS |
| `evento` (ou `nome`, `título`, `titulo`) | sim | texto (até 120) | Nome do evento. | Acampamento Geral de Grupo |
| `nome curto` (ou `sigla`) |  | texto (até 24) | Na linha do tempo e nos PDFs. | AGG |
| `início` (ou `inicio`, `data`) | sim | data dd/mm/aaaa | Data (ou primeiro dia). | 01/05/2027 |
| `fim` |  | data dd/mm/aaaa | Último dia, se mais de um. | 02/05/2027 |
| `horário` (ou `horario`) |  | texto (até 40) | Texto livre. |  |
| `local` |  | texto (até 120) | Onde. | Sítio |
| `tema` |  | texto (até 120) | Tema (CDE, atividade). |  |
| `seções` (ou `secoes`, `seção`, `secao`) |  | texto (até 300) | Seções envolvidas (cor na linha do tempo), separadas por `;`, pelo nome cadastrado. | Alcateia; Tropa Escoteira |
| `supersábado` (ou `supersabado`, `destaque`) |  | sim/não | Destaque na linha do tempo. Padrão: não. | sim |
| `inscrições até` (ou `inscricoes ate`, `inscrição`, `inscricao`) |  | data dd/mm/aaaa | Fim das inscrições (eventos de fora). |  |
| `link` |  | texto (até 500) | Endereço da inscrição ou do evento (http…). |  |
| `presença` (ou `presenca`, `previsão de presença`) |  | sim/não | Pede previsão de presença dos adultos. Padrão: não. | sim |
| `observação` (ou `observacao`, `obs`) |  | texto (até 2000) | Texto livre. |  |
| `código` (ou `codigo`, `cod`) |  | texto (até 40) | Código fixo da linha na planilha de origem (coluna Código do CADASTRO do Doc 04). Reimportar acha o evento pelo código mesmo com o nome mudado. |  |

Exemplo:

```csv
id;ano;órgão;evento;nome curto;início;fim;horário;local;tema;seções;supersábado;inscrições até;link;presença;observação;código
;2027;GEAS;Acampamento Geral de Grupo;AGG;01/05/2027;02/05/2027;;Sítio;;;sim;;;sim;;
;2027;Cursos;Curso Preliminar (EaD);CP EaD;25/03/2027;30/04/2027;;;;;não;08/02/2027;;não;;
```

### `acoes.csv`: Ações: ações do Programa de Grupo

- **Uma linha por:** ação.
- **Identificação:** `id` da ação; sem ele, o `código`; sem ele, ano + tipo + o que é + evento.
- **Reimportar:** Cria as ações que não existem e atualiza as que mudaram (responsáveis e origens são substituídos pelos da linha); nunca apaga. O acompanhamento (OK/NÃO) não entra pelo CSV.

| Coluna | Obrigatória | Valores | O que é | Exemplo |
|---|---|---|---|---|
| `id` |  | id do app | Id da ação no app (vem da exportação). |  |
| `ano` (ou `plano`) | sim | inteiro 2000–2100 | Ano do Programa de Grupo. | 2027 |
| `tipo` | sim | `evento`, `contínua`, `sem data fixa`, `ação do mês` | Define o bloco da página do mês e o que vale para acompanhamento e prazo. Evento = a ação do evento, mês a mês da preparação (ou das inscrições) até ele; `preparação` e `inscrição` também são lidos como evento. Ação do mês = feita dentro de um mês (`prazo` = o mês); `pontual` também é lido assim. Sem data fixa = uma vez (com prazo `até`, opcional), por etapas ou todo mês do ano. Contínua = todo mês do ano (os meses escolhidos), sem prazo. | evento |
| `ação` (ou `acao`, `o que`, `título`, `titulo`) | sim | texto (até 160) | O que é a ação. | Acampamento Geral de Grupo |
| `nome curto` (ou `sigla`) |  | texto (até 24) | Na linha do tempo e nos PDFs. |  |
| `evento` | se evento | texto (até 120) | Nome (ou nome curto) do evento do mesmo ano que a ação acompanha (pode vir em acoes-eventos.csv do mesmo envio). | AGG |
| `responsáveis` (ou `responsaveis`, `responsável`, `responsavel`) | ao criar | texto (até 300) | Siglas das áreas e apelidos (ou nomes) dos adultos, separados por `;`: `Presidente; DME; chefias`. `seção de serviço` (ou `{SERVIÇO}`) = a seção de serviço de cada mês (Plano do ano); `a definir` (ou `a confirmar`) = responsável a definir. Texto que o app não reconhece (como na planilha: `DME e chefias de seção`) aparece na prévia para vincular a áreas e pessoas; o vínculo fica guardado para as próximas importações. | Presidente; DME; chefias |
| `acompanhamento` |  | `mensal`, `todo mês do ano`, `por etapas`, `uma vez` | Colunas da grade. Vazio = o padrão do tipo (mensal para evento; uma vez para ação do mês e sem data fixa; todo mês do ano para contínua). `mensal` só vale para evento; `por etapas` e `todo mês do ano` em sem data fixa. |  |
| `início` (ou `inicio`, `a partir de`) |  | data dd/mm/aaaa | Início do acompanhamento (mensal: uma linha por mês daqui até a data). | 01/02/2027 |
| `data` (ou `data do prazo`) |  | data dd/mm/aaaa | Prazo (veja `prazo`: na data, até ou no mês); vazio = a data do evento (ou o fim das inscrições). |  |
| `data em texto` (ou `frequência`, `frequencia`) |  | texto (até 120) | Como na planilha: `Até 10.5`, `Sempre`, `A cada ciclo de programa`. |  |
| `meses` | se contínua | texto (até 60) | Meses acompanhados (contínua ou sem data fixa com acompanhamento uma vez): `3;4;5` ou `mar;abr;mai`. |  |
| `seções` (ou `secoes`) | se sem data fixa | texto (até 300) | Seções acompanhadas, separadas por `;`; `todas` = as seções ativas de jovens. |  |
| `origem` (ou `indicador`, `indicadores`) |  | texto (até 200) | Códigos de indicador (`069-070`), `calendário` ou outro documento (`Doc01`), separados por `;`. | calendário |
| `avisar` (ou `avisar dias`) |  | inteiro 0–120 | Dias antes da data para o aviso no Início. Vazio = padrão do tipo. |  |
| `observação` (ou `observacao`, `obs`) |  | texto (até 2000) | Texto livre. |  |
| `por` (ou `unidade`, `linhas`) |  | `grupo`, `seção`, `pessoa` | Linhas da grade: grupo (uma), seção (uma por seção de `seções`) ou pessoa (uma por pessoa de `pessoas`). Vazio = o padrão do tipo. |  |
| `linha do grupo` |  | sim/não | Por seção: também uma linha para o grupo/Diretoria. Padrão: não. |  |
| `etapas` (ou `semestres`) | se por etapas | texto (até 600) | Por etapas: nome e meses de cada etapa, separadas por `;`: `Escolha: jan-jul; Realização 1º sem: jan-jul; Realização 2º sem: ago-dez` (um mês só: `1º ciclo: jul`; mês do ano anterior: `nov/26`). `1;2`, `1` ou `2` = os semestres (1º jan–jul, 2º ago–dez). |  |
| `pessoas` (ou `nominal`, `inscritos`) | se por pessoa | texto (até 1000) | Pessoas acompanhadas (não precisam ser os responsáveis), por apelido ou nome, separadas por `;`. |  |
| `prazo` |  | `na data`, `até`, `no mês` | Como ler a `data`: na data, até a data, ou no mês (ação do mês: qualquer dia daquele mês). Padrão: na data. |  |
| `data do evento` |  | data dd/mm/aaaa | Início do evento, quando há mais de um evento com o mesmo nome no ano (ex.: dois Almoços). |  |
| `código` (ou `codigo`, `cod`) |  | texto (até 40) | Código fixo da linha na planilha de origem (coluna Código do CADASTRO do Doc 04). Reimportar acha a ação pelo código mesmo com o nome mudado. |  |

Exemplo:

```csv
id;ano;tipo;ação;nome curto;evento;responsáveis;acompanhamento;início;data;data em texto;meses;seções;origem;avisar;observação;por;linha do grupo;etapas;pessoas;prazo;data do evento;código
;2027;evento;Acampamento Geral de Grupo;;AGG;"Presidente; DME; chefias";;01/02/2027;;;;;calendário;;;;;;;;;
;2027;contínua;Organização digital dos comprovantes;;;DF;;;;Sempre;"1;2;3;4;5;6;7;8;9;10;11;12";;118-120;;;;;;;;;
;2027;sem data fixa;Avaliação da Pastelada;;;Diretoria;;;10/05/2027;Até 10.5;;;124;;;;;;;até;;
;2027;ação do mês;Revisão do plano;;;Diretoria;;;01/09/2027;;;;;;;;;;;no mês;;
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
