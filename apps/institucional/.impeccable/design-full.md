---
name: Grupo Escoteiro Albert Schweitzer — site institucional
description: Site público do GEAS (escoteirosalbert.com.br), Astro 7 + Tailwind CSS v4, nas cores e formas do manual de identidade visual.
colors:
  primary: "hsl(252, 57%, 55%)"
  purple-miv: "hsl(252, 58%, 64%)"
  secondary: "hsl(152, 86%, 23%)"
  green-miv: "hsl(150, 73%, 50%)"
  orange-miv: "hsl(15, 85%, 57%)"
  orange-accessible: "hsl(15, 87%, 35%)"
  yellow-miv: "hsl(36, 85%, 55%)"
  yellow-accessible: "hsl(36, 92%, 24%)"
  yellow-hover-bg: "hsl(39, 100%, 93%)"
  yellow-hover-border: "hsl(36, 85%, 65%)"
  focus-ring: "hsl(36, 85%, 45%)"
  page-white: "hsl(39, 80%, 99%)"
  offwhite: "hsl(39, 100%, 96%)"
  sand: "hsl(29, 41%, 90%)"
  line: "hsl(10, 16%, 78%)"
  line-strong: "hsl(343, 8%, 65%)"
  border-neutral: "hsl(270, 3%, 46%)"
  text-heading: "hsl(240, 3%, 17%)"
  text-page: "hsl(240, 2%, 25%)"
  muted: "hsl(252, 3%, 31%)"
  link: "hsl(15, 87%, 35%)"
typography:
  display:
    fontFamily: "Agency, Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.75rem"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Agency, Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
  lede:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
  figure:
    fontFamily: "Agency, Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    fontFeature: "tnum"
rounded:
  md: "0.375rem"
  xl: "0.75rem"
  2xl: "1rem"
  full: "9999px"
spacing:
  gutter-mobile: "1rem"
  gutter-desktop: "1.5rem"
  section-mobile: "3.5rem"
  section-desktop: "5rem"
  container: "80rem"
  measure: "62ch"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#fff"
    rounded: "{rounded.full}"
    padding: "0.875rem 2rem"
    typography: "{typography.body}"
  button-primary-hover:
    backgroundColor: "{colors.secondary}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.text-page}"
    rounded: "{rounded.full}"
    padding: "0.875rem 2rem"
  button-secondary-hover:
    backgroundColor: "{colors.yellow-hover-bg}"
  button-small:
    rounded: "{rounded.full}"
    padding: "0.25rem 0.75rem"
    typography: "{typography.label}"
  pill-shortcut:
    backgroundColor: "transparent"
    textColor: "{colors.text-page}"
    rounded: "{rounded.full}"
    padding: "0 1rem"
    height: "2.5rem"
    typography: "{typography.label}"
  pill-shortcut-hover:
    backgroundColor: "{colors.yellow-hover-bg}"
  invite-box:
    backgroundColor: "{colors.offwhite}"
    rounded: "{rounded.2xl}"
    padding: "1.5rem 1.75rem"
    width: "56rem"
  list-row:
    backgroundColor: "transparent"
    textColor: "{colors.text-heading}"
    padding: "1rem 0"
  photo:
    backgroundColor: "{colors.sand}"
    rounded: "{rounded.xl}"
---

# Design System: Grupo Escoteiro Albert Schweitzer — site institucional

Stack: Astro 7 + Tailwind CSS v4 (configuração CSS-first via `@theme` em `src/assets/styles/global.css`). Os valores do frontmatter acima são normativos e vêm do código; o texto abaixo explica onde e por que usá-los. Somente tema claro (`ui.theme: 'light:only'` em `src/config.yaml`).

## Overview

**Creative North Star: "O Manual na Rua"**

O manual de identidade visual do grupo levado a sério e levado para a rua: as quatro cores e as formas secundárias do MIV (quadrado, triângulo retângulo e quarto de círculo, sempre em células quadradas) dão o ritmo de todas as páginas, mas a serviço da vida real do grupo, que é o sábado na sede, a família chegando, o voluntário que quer ajudar. O tom é alegre e direto: componentes arredondados, cores da marca em formas que voltam em toda página, texto simples e amigável.

A estrutura é leve. Nada de cards como esqueleto de página nem painéis translúcidos: as seções são faixas largas (até 80rem) separadas por fios finos ou por uma faixa de fundo bege, com título em Agency à esquerda. Listas são linhas com fio em cima, não caixas. A cor de marca aparece como forma (peças do mosaico, traços sobre números, barras), quase nunca como texto; o roxo acessível é a voz das ações e dos links.

As fotos entram encaixadas na malha de peças do MIV (`FotoMosaico`). Onde a foto ainda não existe, a malha se completa sozinha com peças em tom suave, e o espaço continua bonito para o visitante. O único movimento do site é o assentar das peças no hero da home.

**Key Characteristics:**
- Peças do MIV sempre em células quadradas, nunca esticadas (`MosaicPiece`, SVG 100 × 100).
- Agency só em títulos e números de destaque; Poppins em todo o resto.
- Títulos alinhados à esquerda, sem rótulo acima (sem eyebrow).
- Listas com fio, pílulas para ação, uma única caixa de convite no fim das páginas.
- Números sempre tabulares.
- Fundo branco quente, neutros cinza-quentes, bege (`sand`) para trilhos, fundos de foto e espaços vazios.

## Colors

Paleta quente do manual, escalonada de 50 a 950 em HSL; o HSL de `global.css` é a fonte de verdade (copiado por `packages/ui/theme.css` no app Gestão). Cada escala tem um ponto `MIV` (cor de identidade, sem garantia de contraste) e um ponto `ACESSÍVEL` (contraste suficiente contra branco, para texto).

| Escala | MIV | ACESSÍVEL | Papel |
|---|---|---|---|
| `purple` | 300 | 400 | Ações, links, ícones |
| `green` | 400 | 700 | Receitas, idades dos ramos, hover do botão primário |
| `orange` | 400 | 600 | Despesas, valores negativos |
| `yellow` | 400 | 700 | Seleção, hover de botões e pílulas, foco |
| `gray` | — | — | Neutros quentes no claro, frios no escuro |

### Primary
- **Roxo Acessível** (`primary`, purple-400): botão primário, links de ação ("Ver todas", "Outra dúvida?"), ícones de lista e dos convites, chevrons, links no texto dos posts.
- **Roxo MIV** (`purple-miv`, purple-300): peças do mosaico, barra de rolagem, anel de foco das áreas roláveis.

### Secondary
- **Verde Mata** (`secondary`, green-700): hover do botão primário; idades dos ramos e textos curtos que pedem verde.
- **Verde MIV** (`green-miv`, green-400): peças do mosaico; traço e barras de receitas na Transparência.

### Tertiary
- **Laranja MIV** (`orange-miv`, orange-400): peças do mosaico; traço e barras de despesas na Transparência.
- **Laranja Acessível** (`orange-accessible`, orange-600): valores negativos (sempre com o sinal "−"), resultado negativo; hover dos links do menu e do rodapé (`text-link`).
- **Amarelo MIV** (`yellow-miv`, yellow-400): peças do mosaico; seleção de texto (`yellow/30`).
- **Amarelo de Hover** (`yellow-hover-bg` yellow-50, `yellow-hover-border` yellow-300): fundo e borda de botões secundários e pílulas no hover.
- **Anel de Foco** (`focus-ring`, yellow-500): foco dos botões, com afastamento branco.

### Neutral
- **Branco Quente** (`page-white`): fundo da página.
- **Offwhite** (`offwhite`, gray-50): faixas de seção (`bg-gray-50/50`), caixa de convite, cabeçalho de tabela.
- **Areia** (`sand`, gray-100): fundo de foto e de miniatura sem imagem, trilho de barras e da barra de rolagem, fios internos de tabela.
- **Fio** (`line`, gray-200) e **Fio Forte** (`line-strong`, gray-300): divisões de lista e bordas de caixa; o forte separa blocos grandes (anos do blog, equipes).
- **Contorno** (`border-neutral`, gray-400): borda dos botões secundários.
- **Título** (`text-heading`, gray-800), **Texto** (`text-page`, gray-700), **Apoio** (`muted`, gray-600): hierarquia de texto.

### Named Rules
**The MIV-ou-Acessível Rule.** Texto colorido usa o ponto `ACESSÍVEL` da escala ou mais escuro; o ponto `MIV` fica para formas, traços, barras e fundos sem texto por cima.

**The Quatro Cores Rule.** Cor de marca só vem das escalas de `global.css`; nada de paleta padrão do Tailwind, hex solto ou preto puro em sombra (use `color-mix` com um cinza da escala).

**The Verde-Entra Laranja-Sai Rule.** Em dinheiro, receita é verde e despesa é laranja; negativo é laranja acessível com o sinal "−", para a cor nunca ser a única pista. O Gestão segue a mesma regra (`income`/`expense` em `packages/ui/src/theme.css`).

## Typography

**Display Font:** Agency (`--font-heading`), fonte própria em `/fonts/agency.woff` (`font-display: swap`).
**Body Font:** Poppins (`--font-sans`), Google Fonts.

**Character:** Agency, condensada e firme, tem ar de placa e de distintivo; Poppins, geométrica e redonda, deixa o texto amigável.

**Site × Gestão:** as letras são diferentes de propósito. O site é leitura e convite, com Agency de placa e Poppins no texto; o Gestão é trabalho com tabelas, com Outfit em tudo. O que liga os dois é o logo, a escala de cores e as peças do MIV. Não misture as famílias: Outfit não entra no site, nem Agency ou Poppins no Gestão.

### Hierarchy
- **Display** (Agency 700, 2.25rem → 3rem → 3.75rem em `sm`/`md`, line-height 0.95, tracking -0.025em): H1 das páginas (`PageHead`, lista do blog). O hero da home vai a 4.5rem; o título do post para em 3rem.
- **Headline** (Agency 700, 1.875rem → 2.25rem em `md`, line-height 1): H2 de seção (`SectionHead`), anos do blog, nomes de equipe (só 1.875rem, por caberem numa coluna estreita).
- **Título de caixa** (Agency 700, 1.5rem): título da caixa de convite.
- **Title** (Poppins 600, 1.125rem): itens de lista, perguntas do acordeão, nomes de documento.
- **Lede** (Poppins 400, 1.125rem → 1.25rem, `muted`, line-height 1.625): texto de abertura sob o H1.
- **Body** (Poppins 400, 1rem, `text-page`, line-height 1.625, até 62ch): texto corrido. Posts usam `prose-lg` com títulos em Agency.
- **Label** (Poppins 500, 0.875rem): pílulas, botões pequenos, metadados.
- **Figure** (Agency 700, 1.875rem, tabular): totais em dinheiro, CNPJ em Poppins 600 1.5rem tabular.

### Named Rules
**The Agency-é-Voz-de-Destaque Rule.** Agency aparece em títulos e números de destaque; parágrafos, botões, menus, pílulas e legendas são Poppins.

**The Sem-Rótulo Rule.** Nenhum rótulo, tagline ou "eyebrow" acima de um título. O título fala sozinho; contexto vai no texto de abertura abaixo dele.

**The Algarismo-Alinhado Rule.** Todo número que se compara com outro (tabelas, totais, datas em lista, contagens) usa algarismos tabulares; toda `table` já tem `tabular-nums` na base.

## Layout

- **Container:** `max-w-7xl` (80rem), `mx-auto`, `px-4 sm:px-6`.
- **Ritmo de seção:** `py-14 md:py-20` (3.5rem / 5rem), `scroll-mt-[72px]` para o header fixo. Seções vizinhas se separam por um fio (`border-t border-gray-200`) ou por uma faixa (`border-y border-gray-200 bg-gray-50/50`), nunca por cards.
- **Abertura de página** (`PageHead`): H1 e texto de abertura à esquerda (até 42rem), ações ou atalhos embaixo; ao lado, a partir de `lg`, uma coluna opcional (`lg:grid-cols-[1fr_1.05fr]`): foto em mosaico ou, na Transparência, os dados do grupo.
- **Seção de duas colunas:** título fixo à esquerda ao rolar (`lg:sticky lg:top-28`), conteúdo à direita. Proporção padrão `lg:grid-cols-[1fr_1.8fr]` (perguntas, atas e documentos); colunas estreitas fixas onde o rótulo é curto (anos do blog `9rem`, equipes `16rem`).
- **Foto e texto alternados:** `FotoMosaico` à esquerda ou à direita, alternando a cada bloco (ramos, formas de atuar).
- **Medida de leitura:** 62ch no texto corrido; posts em coluna de 44rem.
- **Grade de pessoas:** 2 → 3 → 4 colunas (`sm`, `xl`), fotos quadradas.
- **Tabelas largas:** rolam só na horizontal, com a primeira coluna (e o total) fixa; a altura acompanha as linhas.
- **Responsividade:** breakpoints do Tailwind (sm 640, md 768, lg 1024, xl 1280). Mobile-first; botões ficam em largura total no celular e em linha a partir de `sm`.

### Named Rules
**The Faixa-ou-Fio Rule.** Uma seção começa com um fio ou dentro de uma faixa bege. Se precisou de caixa com sombra para separar, a estrutura está errada.

## Elevation & Depth

O site é plano. Profundidade vem de tom (faixa bege sob a seção, caixa offwhite) e de fios; sombra só onde algo flutua de verdade sobre o conteúdo.

### Shadow Vocabulary
- **Header rolado** (`box-shadow: 0 0.375rem 1.5rem 0 rgb(140 152 164 / 13%)`): com `bg-white/90 backdrop-blur-md`, só quando a página rolou e há conteúdo atrás.
- **Coluna fixa de tabela** (`box-shadow: 6px 0 8px -6px color-mix(in oklab, gray-900 18%, transparent)`): aparece na coluna Total quando a grade rolou para o lado.
- **Aviso de cookies e dropdown do menu**: as únicas camadas flutuantes.

### Named Rules
**The Plano-por-Padrão Rule.** Nenhuma superfície em repouso tem sombra. Sombra marca algo que flutua ou que rolou por baixo.

## Shapes

- **Peças do MIV** (`src/components/ui/MosaicPiece.astro`): quadrado, triângulo retângulo (canto do ângulo reto: `tl`, `tr`, `br`, `bl`) e quarto de círculo (canto do centro), numa célula 100 × 100; `over` sobrepõe uma segunda peça de outra cor. Sempre em células quadradas de uma malha (6 × 5 no `FotoMosaico`, 4 × 3 na miniatura do blog, 3 × 3 na foto ausente de voluntário).
- **Peça de ícone** (`IconePeca`): ícone Tabler sobre uma peça a 35% de opacidade, 2.75rem. Marca os itens de listas de conteúdo.
- **Pílula** (`rounded-full`): botões, atalhos, tags, selos curtos ("Próxima").
- **Cantos médios** (`rounded-xl`, 0.75rem): fotos, miniaturas, vídeo, tabela.
- **Cantos amplos** (`rounded-2xl`, 1rem): caixa de convite.
- **Traço de destaque**: fio de 2px acima de um número (`border-t-2`) na cor que o número representa; fio de 2px escuro acima da data de uma assembleia.

### Named Rules
**The Célula-Quadrada Rule.** Peça do MIV nunca é esticada nem deformada: se o espaço não é quadrado, divida em células quadradas e distribua as peças nelas, deixando células vazias.

## Components

### Buttons
`src/components/ui/Button.astro` (ou as classes `.btn` direto num `<a>`): `<button>` quando há `type`, senão link; ícone Tabler opcional à esquerda (20px).
- **Shape:** pílula, Poppins 500, `leading-snug`, transição de 200ms.
- **Primary:** fundo e borda `primary`, texto branco, Poppins 600; hover troca para `secondary` (verde).
- **Secondary** *(padrão)*: transparente, borda `border-neutral`, texto `text-page`; hover fundo `yellow-hover-bg` e borda `yellow-hover-border`.
- **Tamanhos:** `medium` 0.875rem × 2rem, texto 1rem; `small` 0.25rem × 0.75rem, texto 0.875rem.
- **Foco:** anel de 2px `focus-ring`, afastado 2px do branco.
- **Agrupamento:** no máximo um primário por grupo, primeiro na ordem; texto do botão nunca quebra linha (`whitespace-nowrap`).

### Link de ação
Texto `primary` Poppins 500, ícone de 16–20px (seta, download, WhatsApp), sublinhado só no hover com afastamento de 4px, área mínima de 44px de altura. Usado para "Ver todas", "Outra dúvida? Chame no WhatsApp", "Copiar", "Consultar na Receita Federal".

### Atalhos (`src/components/pagina/Atalhos.astro`)
Pílulas de âncora para seções da página: altura 2.5rem, borda `line-strong`, texto `text-page` 0.875rem 500, detalhe opcional em `muted` ("6,5 a 10 anos"); hover em amarelo. Ficam na abertura da página ou logo acima do bloco que indexam.

### Caixa de convite (`src/components/common/CaixaConvite.astro`)
A única caixa de conteúdo do site: fecha as páginas com o próximo passo. Largura máxima 56rem, `rounded-2xl`, borda `line`, fundo offwhite, `px-5 py-6 sm:px-7`; ícone `primary` de 24px à esquerda, título em Agency 1.5rem, texto até 65ch, botões embaixo. Variantes prontas: `ConviteSabado`, `ConviteVoluntario`; a Transparência usa a caixa direto.

### Linha de lista
Listas são `ul` com cada linha `border-t border-gray-200` e a lista fechada por `border-b`: título Poppins 600, apoio `muted` 0.875rem, ação ou metadado à direita (`PDF, 776 kB` + ícone). Usada em documentos, itens com ícone (`Itens`), contato, perguntas. Linhas inteiras clicáveis mudam o título para `primary` no hover.

### Acordeão de perguntas (`src/components/home/Perguntas.astro`)
`details` nativo; pergunta Poppins 600 1.125rem com "+" `primary` que gira 45° ao abrir; título e link de WhatsApp fixos à esquerda.

### Foto em mosaico (`src/components/home/FotoMosaico.astro`)
Foto `rounded-xl` encaixada numa malha 6 × 5 de peças do MIV, num canto (`esquerda-baixo` ou `cima-direita`). Sem foto, uma trama de peças a 35% de opacidade ocupa o lugar; a descrição da foto desejada aparece só em `astro dev`.

### Miniatura de post (`src/components/blog/PostThumb.astro`)
4:3, `rounded-xl`; sem imagem, 6 peças numa malha 4 × 3, arranjo escolhido pelo slug.

### Pessoa (`src/components/adultos/Equipe.astro`)
Foto quadrada `rounded-xl`, nome Poppins 600, função `muted` 0.875rem. Sem foto: 4 peças do MIV em cores cheias numa malha 3 × 3 sobre areia, arranjo escolhido pelo id.

### Números de destaque
Rótulo `muted` 0.875rem em cima, valor em Agency 1.875rem tabular, traço de 2px acima na cor do que o número representa (verde receita, laranja despesa, cinza escuro resultado). Resultado leva sinal e palavra ("+R$ 61.365,00 sobrou").

### Barra de proporção
Trilho areia de 0.5rem, `rounded-full`, preenchimento na cor MIV do lado (verde receitas, laranja despesas); nome à esquerda, valor e % tabulares à direita.

### Tabela de dados (`src/utils/realizado-html.ts`)
Texto 0.875rem tabular; cabeçalho offwhite em 0.75rem 600 `muted`; fios internos areia; primeira coluna e Total fixos ao rolar para o lado, com sombra só depois de rolar e esmaecido à direita quando há colunas escondidas; grupos abrem com chevron `primary`; barra de rolagem `scroll-geas` (fina, roxo MIV sobre areia). Valores sem "R$" (a unidade vai na legenda), vazio como "–" em `line`.

### Navigation
- **Header:** sticky; transparente no topo, branco translúcido com desfoque e sombra suave depois de rolar. Itens Poppins 500, hover `text-link`.
- **Dropdown:** abre em hover e foco; único painel flutuante do menu.
- **Mobile:** menu em painel fixo; hambúrguer anima para X.
- **Footer:** fio superior, colunas de links.

### Ícones
Tabler Icons via `astro-icon` (`tabler:nome`), traço padrão. Em listas de conteúdo, sempre sobre uma peça do MIV (`IconePeca`); em ações, soltos na cor do texto da ação.

## Do's and Don'ts

### Do:
- **Do** montar a página com `PageHead`, `SectionHead`, `Perguntas`, `CaixaConvite` e `Atalhos` antes de escrever marcação nova.
- **Do** separar seções com fio ou faixa bege (`py-14 md:py-20`, container `max-w-7xl px-4 sm:px-6`).
- **Do** usar as peças do MIV em células quadradas para preencher foto ausente, miniatura sem imagem ou pessoa sem foto.
- **Do** dar a cada número comparável algarismos tabulares e, quando o sinal importa, "+" e "−".
- **Do** fechar páginas de conteúdo com uma caixa de convite e um único botão primário.
- **Do** usar os pontos `ACESSÍVEL` (ou mais escuros) para qualquer texto colorido.

### Don't:
- **Don't** pôr rótulo, tagline ou eyebrow acima de um título.
- **Don't** usar cards (caixa com borda ou sombra) como estrutura de página, nem caixa dentro de caixa.
- **Don't** esticar uma peça do MIV num espaço que não é quadrado.
- **Don't** usar Agency em parágrafos, botões, menus ou pílulas.
- **Don't** aplicar `backdrop-blur` sobre fundo liso, sem nada atrás.
- **Don't** criar botões quadrados ou deixar o texto de um botão quebrar linha.
- **Don't** usar cores fora das escalas de `global.css` para elementos de marca.
- **Don't** pôr rolagem vertical dentro de tabelas: a altura acompanha o conteúdo.
