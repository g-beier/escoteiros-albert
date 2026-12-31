---
name: Gestão — Grupo Escoteiro Albert Schweitzer
description: Aplicação interna da diretoria e dos chefes; Financeiro, Inventário e Associados com uma só identidade.
colors:
  action-violet: "#654bce"
  manual-violet: "#836ed8"
  manual-violet-soft: "#efebff"
  manual-green: "#22dd80"
  manual-green-soft: "#e0ffef"
  manual-orange: "#ef6334"
  manual-orange-soft: "#ffebe0"
  manual-yellow: "#eea02b"
  manual-yellow-soft: "#fff3db"
  ink: "#2a2a2d"
  ledger-gray: "#4e4d51"
  manual-gray: "#63626a"
  paper: "#ffffff"
  band: "#f7f7f8"
  hover-tint: "#f3f2f3"
  secondary-tint: "#f1f1f2"
  rule-line: "#e6e6e7"
  field-stroke: "#949196"
  success: "#086d3e"
  success-soft: "#e0ffef"
  destructive: "#9d2f2f"
  destructive-soft: "#f6e1df"
  warning: "#764805"
  warning-soft: "#fff3db"
  info: "#1f4a7a"
  info-soft: "#e1ebf7"
  caution: "#725d0d"
  caution-soft: "#f5eed1"
typography:
  display:
    fontFamily: "Outfit, Avenir Next, Avenir, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "Outfit, Avenir Next, Avenir, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 750
    lineHeight: 1.25
  title:
    fontFamily: "Outfit, Avenir Next, Avenir, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "Outfit, Avenir Next, Avenir, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  control:
    fontFamily: "Outfit, Avenir Next, Avenir, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.625
  label:
    fontFamily: "Outfit, Avenir Next, Avenir, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    letterSpacing: "0.025em"
  module-mark:
    fontFamily: "Outfit, Avenir Next, Avenir, Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 800
    letterSpacing: "0.16em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "18px"
  pill: "9999px"
spacing:
  cell-x: "12px"
  cell-y: "6px"
  card-header-x: "16px"
  card-header-y: "10px"
  card-body: "12px"
  page: "16px"
  page-gap: "20px"
components:
  button-primary:
    backgroundColor: "{colors.action-violet}"
    textColor: "{colors.paper}"
    typography: "{typography.control}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "28px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "28px"
  button-outline-hover:
    backgroundColor: "{colors.band}"
  button-destructive:
    backgroundColor: "{colors.destructive-soft}"
    textColor: "{colors.destructive}"
    rounded: "{rounded.pill}"
    height: "28px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
    height: "28px"
  badge-status:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "20px"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.xl}"
  table-header:
    backgroundColor: "{colors.band}"
    textColor: "{colors.ledger-gray}"
    typography: "{typography.label}"
    height: "32px"
    padding: "0 12px"
  table-cell:
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "6px 12px"
---

# Design System: Gestão — Grupo Escoteiro Albert Schweitzer

## Overview

**Creative North Star: "Livro de registros do grupo"**

O Gestão é o arquivo oficial do grupo: onde ficam o caixa, o cadastro de associados e o inventário, e de onde saem os documentos que a diretoria imprime. O visual precisa transmitir confiança de registro. O fundo é branco, as linhas são cinza-claras e neutras, os números ficam alinhados em colunas tabulares e as tabelas são sóbrias e iguais em todos os módulos. Um lançamento do Financeiro, um material do Inventário e um jovem do Associados ocupam a mesma página do mesmo livro.

A marca entra como as cores do Manual de Identidade Visual, na mesma escala do site `escoteirosalbert.com.br`. O roxo é a voz das ações. Verde, laranja e amarelo aparecem só como formas e realces: as peças do login, dos estados vazios e das telas de status, as faixas das diretorias, o fundo das pílulas e as barras de receita e despesa. Nunca aparecem como texto. Não há tema escuro nem cor diferente por módulo.

Os componentes são firmes e amigáveis. A densidade é de escritório (botões de 28px, controles de 13px, corpo de 15px), com cantos arredondados e botões em pílula que tiram a frieza de planilha. No toque, tudo cresce: botões de 36 a 40px, e campos de 44px com texto de 16px nas telas de registro rápido.

**Key Characteristics:**
- Fundo branco e linhas neutras; a cor fica nas ações e nos status.
- Tabelas com a mesma estrutura em todos os módulos: faixa de cabeçalho clara, rótulos em caixa alta e números tabulares.
- Roxo acessível nas ações e roxo do manual no foco.
- Plano em repouso: a profundidade vem de bordas de 1px, e a sombra só aparece no que flutua.
- Formas arredondadas: pílulas nos controles e cartões com 14px de raio.

## Colors

A paleta é o Manual de Identidade Visual sobre papel branco, com uma camada funcional de status para o que o manual não cobre.

### Primary
- **Violeta de Ação** (action-violet): botões primários, links, item ativo e a "voz" de toda ação. É o roxo 400 da escala do site, o tom "acessível" que passa contraste como texto sobre o branco.
- **Violeta do Manual** (manual-violet): o roxo oficial do manual (roxo 300). É o anel de foco (4:1 sobre o branco), as formas da marca e a primeira cor dos gráficos.

### Secondary
- **Verde, Laranja e Amarelo do Manual** (manual-green, manual-orange, manual-yellow): só formas e realces, como as peças do login, dos estados vazios e das telas de status, as faixas das diretorias na matriz de controle e as séries de gráfico. Nenhum deles passa 3:1 como texto sobre o branco.
- **Tons suaves do manual** (manual-*-soft): fundo de faixas, pílulas e destaques (`bg-brand-*-soft`).

### Neutral
- **Tinta** (ink): todo texto principal (cinza 800).
- **Cinza do Livro** (ledger-gray): texto secundário, rótulos de cabeçalho de tabela e descrições (`muted-foreground`).
- **Cinza do Manual** (manual-gray): o cinza oficial. Dele derivam as linhas e as faixas, sempre misturado com branco para ficar neutro.
- **Faixa** (band): cabeçalho de tabela e hover de botões de contorno (`muted`, 5% do cinza do manual).
- **Linha de Pauta** (rule-line): bordas de cartão e divisórias entre linhas (16% do cinza do manual).
- **Contorno de Campo** (field-stroke): borda de inputs, no limite de 3:1.

### Status
- **Sucesso** (success / success-soft): pago, ativo, OK.
- **Destrutivo** (destructive / destructive-soft): atraso, exclusão, erro. Nunca despesa.
- **Dinheiro** (income / expense, com `-soft` e `-fill`): receita verde, despesa laranja.
- **Aviso** (warning / warning-soft), **Informação** (info / info-soft) e **Pendente** (caution / caution-soft): situações de controle, convites e avisos.
- Há também um âmbar de "atenção" (`attention-*`, em OKLCH no `theme.css`) para campo alterado, item novo e mensalidade em atenção.

### Named Rules
**The Verde-Entra Laranja-Sai Rule.** A mesma do site: receita é verde (`income`), despesa é laranja (`expense`), e negativo é laranja com o sinal, para a cor nunca ser a única pista. Barras e amostras usam `*-fill` (cores do manual). Saldo positivo fica neutro. Em componentes do Financeiro, `amountTone`.

**The Brand-as-Shape Rule.** As cores MIV (verde, laranja, amarelo e o roxo 300) são formas e realces, nunca texto. Para texto use os papéis (`primary`, `success`, `destructive`, `warning`…). O ESLint recusa hex cru e classes da paleta do Tailwind em `app/` e `components/`.

**The One Palette Rule.** Financeiro, Inventário e Associados usam exatamente as mesmas cores. Só o nome no cabeçalho identifica o módulo, nunca o tom.

**The Site Mirror Rule.** A escala da camada 1 é cópia da escala do site institucional. Um teste (`lib/theme-contrast.test.ts`) confere a igualdade e o contraste de cada par de papéis. Mude o site e o app juntos.

## Typography

**Display Font:** Outfit (com Avenir Next, Avenir, Inter, ui-sans-serif e system-ui)
**Body Font:** Outfit, a mesma pilha
**Label/Mono Font:** não há mono. Números usam Outfit com `tabular-nums` (utilitário `num`).

**Character:** uma sans geométrica e amigável em uma família só. A hierarquia vem do peso (400 → 600 → 750 → 800) e da caixa alta com espaçamento nos rótulos, não da troca de fonte.

**Gestão × site:** as letras são diferentes de propósito. O Gestão é trabalho com tabelas, com Outfit em tudo; o site é leitura e convite, com Agency nos títulos e Poppins no texto. O que liga os dois é o logo, a escala de cores e as peças do manual. Não misture as famílias.

### Hierarchy
- **Display** (700, 32px, 1.25): só o título da tela de login, com espaçamento de -0.025em.
- **Headline** (750, 20px, 1.25): título da página (`PageHeader`), um por tela.
- **Title** (600, 16px): título de cartão e de seção (`SectionHeader`). Cartões de indicador usam 14px.
- **Body** (400, 15px, 1.5): células de tabela, textos e listas.
- **Control** (500, 13px): botões, campos, abas, migalhas e descrições de página. Sobe para 16px nos campos de toque (iOS).
- **Label** (600, 12px, 0.025em, caixa alta): cabeçalho de coluna de tabela.
- **Grade** (`text-2xs`, 11px): só em grades densas, selos e teclas de atalho. Texto de leitura começa em 13px.
- **Module mark** (800, 12px, 0.16em, caixa alta): nome do módulo ao lado do logo ("FINANCEIRO").

### Named Rules
**The Tabular Ledger Rule.** Todo valor, data e quantidade usa `num` (algarismos tabulares) e fica alinhado à direita quando é coluna de valor. O livro se lê pela coluna.

**The Outfit Rule.** Outfit é a fonte oficial e o app a serve sozinho: um woff2 variável (peso 100–900, subconjunto latino) em `assets/fonts/outfit/`, carregado pelo Next.js em [RootHtml](components/shell/root-layout.tsx), que expõe `--font-outfit` para o `--geas-font`. Os TTFs estáticos da mesma pasta são dos PDFs. Nunca dependa da fonte instalada na máquina de quem usa.

## Layout

- A moldura tem um cabeçalho fixo de 60px (marca, áreas do módulo, engrenagem de configurações, "Registro rápido" e conta), de fundo branco opaco. Abaixo de 1024px as áreas vão para um botão de menu; abaixo de 640px, "Registro rápido" fica só com o ícone.
- O corpo da página (`PageBody`) tem 16px de margem e 20px entre blocos. Larguras: inteira (listas), `narrow` (72rem, cadastros e perfis) e `compact` (42rem, uma coluna para as telas de celular).
- O cabeçalho da página tem sempre a mesma ordem: migalhas (exceto no Início), título com abas ao lado, ações à direita (secundárias de contorno primeiro, no máximo uma primária por último), descrição e, por fim, as linhas de filtro.
- Dentro dos cartões, o cabeçalho tem 16 × 10px, o corpo 12px e as células de tabela 12 × 6px. Formulários em grade de duas colunas usam `items-start`.
- O Início é um painel: a data como título; avisos por assunto e, abaixo, os números dos módulos (saldo grande e barras de receitas e despesas por mês) na coluna larga; calendário de quatro semanas em células quadradas (só roxo e neutro: hoje cheio, dia marcado em contorno, sábado em faixa cinza, previsão de presença no pé), prazos e aniversários na estreita; depois, pessoas a acompanhar e links úteis, encaixados para as três colunas terminarem juntas (a sobra grande leva as peças da marca). As listas mostram 5 linhas (3 no celular) e abrem o resto no lugar; as vazias viram uma linha "Sem novidades".
- A faixa da barra de rolagem fica reservada (`scrollbar-gutter: stable`). Tabelas largas usam `scroll-x-reserved`.

## Elevation & Depth

O sistema é plano em repouso. A profundidade vem de bordas de 1px na Linha de Pauta, e o fundo é o mesmo branco de cartão em toda parte. A sombra só aparece no que flutua sobre a página.

### Shadow Vocabulary
- **Flutuante** (`shadow-md` + anel `ring-1` da tinta a 10%): popovers, menus suspensos e seletores.
- **Menu da marca** (`box-shadow: 0 10px 28px rgb(42 42 45 / 0.14)`): menu de troca de módulo.

### Named Rules
**The Ruled Page Rule.** Superfícies não levam sombra. Um cartão é borda de 1px + fundo branco (utilitário `surface`), nunca borda escura e nunca `rounded-lg border bg-card` feito à mão.

## Shapes

- O raio-base é de 10px, em uma escala de 6, 8, 10, 14 e 18px. Os cartões usam 14px (`rounded-xl`, via `surface`), campos 8px, popovers e menus 10px.
- Botões, abas em pílula, pílulas de situação e chips são totalmente arredondados. Essa é a assinatura "amigável" do sistema.
- As telas de status (não encontrada, erro, sem acesso) escrevem o código (404, 500, 403) com as peças da marca em grade, peças justapostas, sem vão, e boa parte dos quadrados com um triângulo ou quarto de círculo de outra cor por cima (a sobreposição das artes do grupo), cada peça numa cor do manual sem vizinhas iguais; peças que caíram ficam no chão e o lugar delas, tracejado (`BrandMosaic`). Só aqui as formas viram figura central.
- O estado vazio da lista principal de uma tela leva as peças nos cantos (`EmptyState` com `art`); em lugar estreito, uma fileira acima do texto. Quando os filtros esconderam tudo, falta uma peça: o lugar dela fica tracejado. Cartões pequenos, diálogos e listas secundárias ficam só com o texto.
- O login tem as peças do manual empilhadas no pé da tela (`BrandFloor`): mais altas nos cantos, soltas no meio, em grade de 15 colunas (6 no celular). Elas pousam uma vez ao abrir. Nada sobre o conteúdo, sem cartão e sem ícones nas peças; o centro fica livre para entrar.
- As divisórias internas são `border-b` de 1px. Grades densas, como a matriz de controle, desenham as linhas com sombra interna para evitar chanfro nos cantos.

## Components

### Buttons
- **Shape:** pílula (9999px), 28px de altura e controle de 13px. No toque: 36px (`default`) e 40px (`lg`).
- **Primary:** Violeta de Ação com texto branco. No hover escurece para o roxo 500 (`primary-hover`).
- **Outline:** a ação secundária padrão, com fundo de cartão, Contorno de Campo e Faixa no hover.
- **Destructive:** fundo vermelho suave e texto vermelho nas ações que ainda pedem confirmação. Vermelho cheio (`destructive-solid`) só no passo que executa: o botão que confirma na janela (`confirmAction` com `destructive`) e o final de um assistente ("Desligar").
- **Focus:** anel de 2px no Violeta do Manual com afastamento de 1px. No clique, afunda 1px.

- **Pé do formulário** (`FormFooter`): à direita, Cancelar e a ação principal por último, as duas em `lg`; à esquerda, a exclusão ou a situação. Em formulário longo, preso ao pé da tela.
- **Verbos:** "Excluir" para registros, "Remover" para vínculos e acessos, "Limpar" para marcas e filtros. "Apagar" não aparece em botão.

### Chips / Badges
- **Style:** pílula de 20px. Nas tabelas, a "pílula de situação" tem 13px em medium.
- **State:** os tons são sempre o par suave + escuro do status (sucesso, aviso, pendente, informação, muted). O roxo cheio fica só para "selecionado".

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** branco de cartão.
- **Shadow Strategy:** nenhuma (veja Elevation & Depth).
- **Border:** 1px na Linha de Pauta.
- **Internal Padding:** cabeçalho de 16 × 10px com título de 16px, descrição de 13px e ações à direita; corpo de 12px.

### Resumo em números
Uma faixa só (`StatStrip` com `Stat`), com os indicadores separados por fios, igual em todas as abas; nunca um cartão por número.

### Inputs / Fields
- **Style:** 28px, borda no Contorno de Campo, raio de 8px, fundo de cartão e texto de 13px (16px abaixo de `md` e no toque).
- **Focus:** a borda vira o Violeta do Manual, com anel de 1px.
- **Error / Disabled:** borda destrutiva com halo de 20%; desabilitado a 50%.
- **Label:** sempre visível (`<Label htmlFor>`). O placeholder só traz um exemplo. Valores em reais sempre usam `MoneyInput` (R$ fixo e digitação de caixa registradora).

### Navigation
- Áreas do módulo como links de texto, com a atual sublinhada na base do cabeçalho. As abas internas são pílulas (`SectionTabs`) e viram um menu abaixo de `sm`.
- O nome do módulo (Module mark) é um botão que troca de módulo.

### Tables (assinatura)
O componente que mais define o "livro de registros".
- **Header:** faixa de 32px, rótulos Label (12px, semibold, caixa alta, Cinza do Livro) e sem hover.
- **Cells:** 12 × 6px, corpo de 15px, valores em `num` alinhados à direita, divisória `border-b` entre linhas e hover na Faixa a 50%.
- **Rule:** O [componente Table](../../packages/ui/src/components/table.tsx) já carrega esse visual. As telas passam só largura, alinhamento e exceções. Tabelas montadas à mão herdam o mesmo rótulo pela regra legada de `th`.
- **Exceções deliberadas:** as listas virtualizadas de lançamentos (altura fixa, mais densas), as prévias de importação (`px-2`) e a matriz de controle (grade própria com faixas das diretorias).

### Relatórios PDF
`ReportDocument`: A4 retrato, cabeçalho com o rosto do fundador e o logo WOSM entre réguas roxas, e rodapé "Documento N - Título · Atualizado em". Usa a Outfit embutida. As cores de pessoa seguem o ramo; dirigente em azul, honorífico em laranja.

## Do's and Don'ts

### Do:
- **Do** montar telas com [PageHeader, PageBody e SectionCard](../../packages/ui/src/shell.tsx) e os componentes compartilhados Table, Badge e Button e com os papéis de cor (`primary`, `muted`, `success`…).
- **Do** usar `surface` em toda superfície de cartão e `border-b` nas divisórias internas.
- **Do** alinhar valores, datas e quantidades com `num`, e os valores à direita.
- **Do** dar um rótulo visível a cada campo e alvos de 44px nas telas de celular.
- **Do** usar no máximo um botão primário por cabeçalho, depois dos botões de contorno.

### Don't:
- **Don't** usar verde, laranja, amarelo ou o roxo 300 do manual como cor de texto.
- **Don't** escrever hex cru, classes da paleta do Tailwind ou `[var(--brand)]` em `app/` e `components/`.
- **Don't** dar cor própria a um módulo nem criar tema escuro.
- **Don't** pôr sombra em cartões em repouso. Nem sombra dura deslocada, em lugar nenhum.
- **Don't** repetir nas telas as classes que o `Table` já carrega (`bg-muted`, `h-8 px-3`, rótulo em caixa alta).
- **Don't** escrever `<h1>` à mão nem um link "Voltar" separado. As migalhas do `PageHeader` cumprem esse papel.
