---
name: Grupo Escoteiro Albert Schweitzer — site institucional
description: Site público do GEAS (escoteirosalbert.com.br), Astro 7 + Tailwind CSS v4, cores do manual de identidade visual.
colors:
  primary: "hsl(252, 57%, 55%)"
  secondary: "hsl(152, 86%, 23%)"
  link: "hsl(15, 85%, 57%)"
  purple-miv: "hsl(252, 58%, 64%)"
  green-miv: "hsl(150, 73%, 50%)"
  orange-miv: "hsl(15, 85%, 57%)"
  orange-accessible: "hsl(15, 87%, 35%)"
  yellow-miv: "hsl(36, 85%, 55%)"
  yellow-accessible: "hsl(36, 92%, 24%)"
  yellow-hover-bg: "hsl(39, 100%, 93%)"
  yellow-hover-border: "hsl(36, 85%, 65%)"
  focus-ring: "hsl(36, 85%, 45%)"
  orange-tint: "hsl(21, 100%, 94%)"
  purple-tint: "hsl(250, 67%, 86%)"
  purple-deep: "hsl(252, 58%, 35%)"
  page-white: "hsl(39, 80%, 99%)"
  offwhite: "hsl(39, 100%, 96%)"
  text-default: "hsl(240, 3%, 17%)"
  text-page: "hsl(240, 2%, 25%)"
  muted: "hsl(252, 3%, 31%)"
  gray-default: "hsl(248, 4%, 40%)"
  border-soft: "hsl(29, 41%, 90%)"
  border-neutral: "hsl(270, 3%, 46%)"
  black: "hsl(240, 6%, 5%)"
  logo-gray: "#63626B"
typography:
  display:
    fontFamily: "Agency, Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Agency, Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
  title:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
  body:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  label:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    letterSpacing: "0.025em"
  caption:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  md: "0.375rem"
  lg: "0.5rem"
  xl: "0.75rem"
  2xl: "1rem"
  full: "9999px"
spacing:
  gutter-mobile: "1rem"
  gutter-desktop: "1.5rem"
  section-sm: "3rem"
  section-md: "4rem"
  section-lg: "5rem"
  container: "80rem"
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
  button-tertiary:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.full}"
  button-small:
    rounded: "{rounded.full}"
    padding: "0.25rem 0.75rem"
  feature-icon:
    backgroundColor: "{colors.primary}"
    textColor: "#fff"
    rounded: "{rounded.full}"
    size: "2.5rem"
  social-link:
    textColor: "{colors.muted}"
    rounded: "{rounded.md}"
    padding: "0.625rem"
  social-link-hover:
    backgroundColor: "{colors.purple-tint}"
    textColor: "{colors.purple-deep}"
  testimonial-card:
    backgroundColor: "rgb(255 255 255 / 0.6)"
    rounded: "{rounded.md}"
    padding: "0.75rem"
  cta-panel:
    backgroundColor: "white"
    rounded: "{rounded.md}"
    padding: "1.5rem"
  hero-panel:
    backgroundColor: "rgb(255 255 255 / 0.6)"
    rounded: "{rounded.2xl}"
    padding: "3.5rem"
---

# Design System: Grupo Escoteiro Albert Schweitzer — site institucional

Stack: Astro 7 + Tailwind CSS v4 (configuração CSS-first via `@theme` em `src/assets/styles/global.css`). Os valores do frontmatter acima são normativos e vêm do código; o texto abaixo explica onde e por que usá-los.

## Overview

**Creative North Star: "O Manual na Rua"**

<!-- Nome escolhido nesta documentação, sem consulta ao grupo; troque à vontade. Descreve o que o código já faz: as quatro cores do manual de identidade visual do GEAS levadas para um site claro e acolhedor. -->

O site é claro, quente e otimista: fundo branco levemente amarelado (`page-white`), neutros cinza-quentes e as quatro cores do manual (roxo, verde, laranja, amarelo) usadas como formas e destaques, nunca como fundo de texto longo. O roxo é a voz principal (botão primário, ícones), o verde acessível assina as taglines e o hover do botão primário, o laranja marca links e menus, o amarelo cuida de seleção, hover dos botões secundários e foco.

A densidade é de site institucional: seções largas (até 80rem) com respiro vertical generoso, títulos grandes na fonte Agency e texto corrido em Poppins. Profundidade vem de painéis translúcidos com desfoque leve sobre formas geométricas da marca (círculo, triângulo, quadrado) e de sombras suaves; o resto é plano.

**Key Characteristics:**
- Escala própria de cinco cores (`gray`, `green`, `orange`, `purple`, `yellow`, 50–950), copiada do manual, com pontos `MIV` (cor de identidade) e `ACESSÍVEL` (contraste garantido contra branco).
- Títulos em Agency (fonte própria, `/fonts/agency.woff`), resto em Poppins (Google Fonts).
- Botões em pílula (`rounded-full`), foco com anel amarelo.
- Formas geométricas da marca como decoração de fundo no Hero.
- Somente tema claro (`ui.theme: 'light:only'` em `src/config.yaml`).

## Colors

Paleta quente do manual de identidade visual, escalonada de 50 (mais claro) a 950 (mais escuro) em HSL; o HSL de `global.css` é a fonte de verdade (o mesmo `--color-*` é copiado por `packages/ui/theme.css` no app Gestão).

### Escalas cromáticas

| Token | Matiz | MIV | ACESSÍVEL | Uso |
|---|---|---|---|---|
| `gray` | 39 → 240 (quente no claro, frio no escuro) | — (`DEFAULT` = 500) | — | Neutros: fundo, texto, bordas |
| `green` | hsl(150, …) | 400 | 700 | Suporte; taglines e hover do primário |
| `orange` | hsl(15, …) | 400 | 600 | Links, hover de menu, formas |
| `purple` | hsl(252, …) | 300 | 400 | Cor primária |
| `yellow` | hsl(36, …) | 400 | 700 | Seleção, hover e foco |

- `/* MIV */` — valor de identidade visual máxima (sem garantia de contraste); o token sem número (`--color-green`, `--color-orange`, `--color-purple`, `--color-yellow`) aponta para ele.
- `/* ACESSÍVEL */` — nível com contraste suficiente contra fundo branco, para texto.

### Primary
- **Roxo Acessível** (`primary` = purple-400): botão primário, ícones de Features, borda dos marcadores da Timeline, links em posts (`prose-a:text-primary`), hover do botão `link`.
- **Roxo MIV** (`purple-miv` = purple-300): quadrado decorativo do Hero e início do `text-gradient`.

### Secondary
- **Verde Mata Acessível** (`secondary` = green-700): taglines acima dos títulos e fundo do botão primário no hover.
- **Verde MIV** (`green-miv` = green-400): triângulo decorativo do Hero, moldura girada atrás da imagem do Hero.

### Tertiary
- **Laranja MIV** (`link` / `orange-miv` = orange-400): utilitário `text-link` (hover dos itens do menu), círculo do Hero, meio do `text-gradient`.
- **Laranja Claro** (`orange-tint` = orange-50): fundo do item de dropdown no hover (desktop), avisos e linhas de despesa no `RealizedReport`.
- **Amarelo MIV** (`yellow-miv` = yellow-400): seleção de texto (`yellow/30`), círculo do Hero, fim do `text-gradient`.
- **Amarelo de Hover** (`yellow-hover-bg` = yellow-50, `yellow-hover-border` = yellow-300): fundo e borda do botão secundário no hover.
- **Anel de Foco** (`focus-ring` = yellow-500): `focus:ring-2` dos botões, com `ring-offset-2` branco.

### Neutral
- **Branco Quente** (`page-white`, `--color-white`): fundo de página (`bg-page`).
- **Offwhite** (`offwhite` = gray-50): `--color-offwhite`; borda inferior do header.
- **Texto Default** (`text-default` = gray-800): títulos e texto padrão dos widgets.
- **Texto de Página** (`text-page` = gray-700): texto corrido, texto dos botões.
- **Muted** (`muted` = gray-600): subtítulos, legendas, botão terciário.
- **Cinza Default** (`gray-default` = gray-500); **Cinza do Logo** (`logo-gray`, `#63626B`, valor literal no SVG do logo, próximo de gray-500).
- **Bordas**: `border-soft` (gray-100, borda superior do footer) e `border-neutral` (gray-400, contorno do botão secundário).
- **Preto** (`black` = gray-950).

### Uso de cor por elemento

| Elemento | Cor |
|---|---|
| Fundo de página | `white` (quente) |
| Texto corrido | `gray-700` (`text-page`) |
| Texto default/títulos | `gray-800` (`text-default`) |
| Taglines | `secondary` (green-700) |
| Links de navegação hover | `orange-400` (`text-link`) |
| Ícones primários | `primary` (purple-400) |
| Texto desativado/subtítulos | `muted` (gray-600) |
| Seleção de texto | `yellow/30` |
| SocialLink hover | `purple-100` bg / `purple-600` texto |
| Dropdown hover | `orange-50` bg |

### Named Rules
**The MIV-ou-Acessível Rule.** Texto usa o ponto `ACESSÍVEL` da escala (purple-400, green-700, orange-600, yellow-700) ou mais escuro; o ponto `MIV` fica para formas, fundos e destaques sem texto corrido por cima (exceção existente: os selos do Hero, texto curto em negrito com borda preta).

**The Quatro Cores Rule.** Cor de marca só vem das cinco escalas de `global.css`; nada de paleta padrão do Tailwind para identidade (as exceções existentes, `neutral-900` no hover do botão terciário e `[#fff]` em painéis, são branco/neutro puro).

## Typography

**Display Font:** Agency (`--font-heading`: `'Agency', var(--font-sans)`), fonte própria carregada por `@font-face` em `src/components/CustomStyles.astro` (`/fonts/agency.woff`, `font-display: swap`).
**Body Font:** Poppins (`--font-sans`: `'Poppins', ui-sans-serif, system-ui, sans-serif, …emoji`), Google Fonts, pesos 100–900 com itálicos.

**Character:** Agency dá aos títulos um ar técnico e condensado, de placa e distintivo; Poppins, geométrica e redonda, mantém o texto amigável e legível.

### Hierarchy
- **Display** (Agency 700, 2.25rem → 3.75rem → 4.5rem em `sm`/`md`, line-height 0.95, tracking -0.025em): H1 do Hero da home (`Hero3`). `HeroText` usa 3rem → 3.75rem; títulos de post e loja 2.25rem → 3rem.
- **Headline** (Agency 700, 1.875rem → 2.25rem em `md`): H2 de seção via `Headline`.
- **Title / Subtítulo** (Poppins 400, 1.25rem, `text-muted`, `text-balance`): abaixo do H2; no Hero 1.125rem → 1.25rem com `leading-relaxed`.
- **Body** (Poppins 400, 1rem, `text-page`): texto corrido; posts usam `@tailwindcss/typography` (`prose`, `lg:prose-xl`) com títulos em Agency.
- **Label / Tagline** (Poppins 700, 1rem, tracking 0.025em, MAIÚSCULAS, `secondary`): acima do H2 e do H1 do Hero.
- **Title de cartão** (Agency 600–700, 1.25rem → 1.5rem): H3 de voluntários, posts em grade e `Steps2`.
- **Número de destaque** (Agency 700, 2.6rem → 3rem → 3.75rem, `primary`): `Stats`.
- **Caption** (Poppins, 0.75rem, `text-muted`): ex.: cargo e texto em depoimentos.
- **Menu** (Poppins 500, 1.25rem no mobile, 0.9375rem no desktop, tracking 0.01rem).

### Named Rules
**The Agency-é-Voz-de-Destaque Rule.** Agency aparece em títulos (H1–H3, títulos de `prose`, títulos de coluna do footer), números de destaque (`Stats` em `primary`, totais do `RealizedReport` com `tabular-nums`) e nos selos do Hero; parágrafos, botões, menus e taglines são Poppins.

## Layout

### Container padrão

```
max-w-7xl  mx-auto  px-4 sm:px-6 md:px-6
```

Seções usam `WidgetWrapper` (`src/components/ui/WidgetWrapper.astro`):
- Padding vertical: `py-12 md:py-16 lg:py-20` (3rem / 4rem / 5rem)
- Scroll offset: `scroll-mt-[72px]` (compensa header fixo)
- Fundo decorativo em camada `absolute inset-0 -z-1` (slot `bg` ou `Background`), com suporte a `isDark`
- `containerClass` estreita a largura quando preciso (ex.: depoimentos em `max-w-6xl`)

### Hero

- `Hero3` (home): sobe sob o header no desktop (`md:-mt-19` + espaçador `md:pt-19`), painel central translúcido, texto e imagem lado a lado a partir de `lg` (`basis-1/2`, `gap-12`).
- `HeroText` (páginas internas): só texto.
- Ações em coluna no mobile, em linha a partir de `sm`, botões com largura total no mobile.

### Grid de itens

**`ItemGrid`** — ícone inline à esquerda do texto:
- 2 col: `sm:grid-cols-2`
- 3 col: `sm:grid-cols-2 lg:grid-cols-3`
- 4 col: `sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4`

**`ItemGrid2`** — ícone acima, layout empilhado (mesmos breakpoints).

### Responsividade

Breakpoints padrão do Tailwind (sm 640px, md 768px, lg 1024px). Mobile-first; grids colapsam para 1 coluna no mobile; o menu vira painel fixo abaixo de `lg`.

## Elevation & Depth

Sistema híbrido: superfícies planas por padrão, com painéis translúcidos (`bg-white/60`–`/90` + `backdrop-blur`) sobre as formas de fundo e sombras suaves em cartões, imagens e no header rolado.

### Shadow Vocabulary
- **Header rolado** (`box-shadow: 0 0.375rem 1.5rem 0 rgb(140 152 164 / 13%)`): `#header.scroll`, junto com `bg-white/90 backdrop-blur-md`.
- **Painel de Features2** (`box-shadow: 0 4px 30px rgba(0,0,0,0.1)`, com `ring` `orange-200/20`).
- **Cartão** (`shadow-md`, `shadow-lg` no hover): depoimentos; `shadow-lg` em imagens de blog, loja e carrossel.
- **Destaque** (`shadow-xl` com cor `orange-800/10`): `CallToAction`; `shadow-2xl` no banner de anúncio e no aviso de cookies.
- **Dropdown** (`drop-shadow-xl`): submenu do header.

### Named Rules
**The Vidro-sobre-Forma Rule.** Translucidez com desfoque só onde há algo atrás (formas do Hero, header rolado, dropdown, cookies); sobre fundo liso, use branco sólido.

## Shapes

- **Pílula** (`rounded-full`, 9999px): todos os botões, ícones de Features, avatares.
- **Cantos suaves** (`rounded-md`, 0.375rem): depoimentos, `CallToAction`, dropdown, `SocialLink`, painel de Features2.
- **Cantos médios** (`rounded-xl`, 0.75rem): imagens de blog/loja, carrossel, `ItemList`, imagem do Hero.
- **Cantos amplos** (`rounded-2xl`, 1rem): painel do Hero, banner de anúncio, aviso de cookies.
- **Formas da marca** (`src/components/ui/shapes/{Circle,Triangle,Square}.astro`): círculo laranja e amarelo, triângulo verde girado 45°, quadrado roxo girado -12°, absolutos atrás do Hero (só a partir de `lg`).
- **Moldura deslocada**: no Hero, um bloco verde girado -3° atrás da imagem e um contorno preto de 2px deslocado 0.5rem.
- **Blobs SVG orgânicos**: formas irregulares em laranja e verde como fundo decorativo (ex.: seção Contato), `absolute`, `z-index: -10`, `h-1/4`.

## Components

### Buttons
Componente `src/components/ui/Button.astro`; renderiza `<button>` quando `type` é `button | submit | reset`, senão `<a>` (com `rel="noopener noreferrer"` se houver `target`). Ícone opcional Tabler à esquerda (20px).

- **Shape:** pílula (9999px), `font-medium`, `leading-snug`, `transition duration-200 ease-in`.
- **Primary:** fundo e borda `primary`, texto branco, `font-semibold`; hover troca fundo e borda para `secondary`.
- **Secondary** *(default)*: transparente, borda `gray-400`, texto `text-page`; hover fundo `yellow-50` e borda `yellow-300`.
- **Tertiary:** texto `muted`, sem borda nem sombra; hover `neutral-900`.
- **Link:** texto simples, `hover:text-primary`.
- **Tamanhos:** `small` = `px-3 py-1 text-sm`; `medium` *(default)* = `px-8 py-3.5 text-base`. O botão do header usa `px-5.5 py-2.5 text-sm font-semibold`.
- **Foco:** `ring-2 ring-yellow-500 ring-offset-2 ring-offset-white`, sem outline.

### Cards / Containers
- **Depoimento** (`Testimonials2`): `rounded-md`, `bg-[#fff]/60`, `p-3`, `shadow-md`, contorno `outline-1 outline-gray-500/20`; hover `scale-105`, fundo branco e `shadow-lg`; rodapé com avatar redondo e divisória `border-gray-200/50`. Correm em dois carrosséis (`animate-scroll-left/right`) que pausam no hover.
- **CallToAction**: `rounded-md`, branco, `p-6`, centralizado em `max-w-3xl`, `shadow-xl` laranja suave e `ring` `orange-300/10`.
- **Painel do Hero**: `rounded-2xl`, borda `gray-200`, `bg-white/60 backdrop-blur-md`, `p-6 sm:p-10 md:p-14`.
- **ItemList**: lista com `divide-y divide-gray-200`, `rounded-xl`, borda `gray-200`, fundo branco, `shadow-sm`.
- **Aviso** (`RealizedReport`): `rounded-lg`, borda `orange-200`, fundo `orange-50`, `px-4 py-3`.

### Navigation
- **Header:** sticky, `z-40`, `border-b border-gray-50`; ao rolar, `bg-white/90 backdrop-blur-md` + sombra suave (Elevation).
- **Itens:** Poppins 500, `px-4 py-3`, hover `text-link` (laranja MIV).
- **Dropdown:** abre em `:hover` e `:focus-within`; no desktop `bg-white/90 backdrop-blur-md`, `rounded-md`, `drop-shadow-xl`, mínimo 200px; item com hover `bg-orange-50`.
- **Mobile:** menu expandido `position: fixed` entre `top: 70px` e `bottom: 70px`; ícone hambúrguer anima para X (`[data-aw-toggle-menu]`).
- **Footer:** `border-t border-gray-100`; grid de 12 colunas, logo em `col-span-12 lg:col-span-4`.

### Selos do Hero
Etiquetas sobre a imagem do Hero: Agency 700, borda preta de 2px, `rounded-md`; "Sempre Alerta!" em laranja MIV com texto branco, girado 3° (`px-5 py-2.5`, `shadow-lg`), e a idade do grupo em amarelo MIV com texto preto, girada -6° e flutuando (`px-3 py-1.5`, `shadow-md`).

### Headline
Bloco tagline + H2 + subtítulo, sempre centralizado, `max-w-3xl` por padrão, `mb-8 md:mb-12`. Customizável via prop `classes` (`container`, `title`, `subtitle`).

### Ícones de Features
`bg-primary`, `rounded-full`, `w-10 h-10 p-2` → `md:w-12 md:h-12 md:p-3`, ícone branco.

### Timeline
Lista vertical com ícone circular (borda 2px `primary`) e linha conectora `bg-black/10`. O último item omite a linha.

### DListItem
Simula `<dl>`: `<h6>` com ícone opcional + conteúdo indentado (`ml-8`).

### SocialLink
Ícone 20×20, `p-2.5`, `rounded-md`, hover `bg-purple-100 text-purple-600`.

### Background
Wrapper posicional `absolute inset-0`; com `isDark` adiciona `bg-dark`. Seções recebem elementos decorativos via slot `bg`.

### Ícones
Biblioteca **Tabler Icons** via `astro-icon`, referenciados como `tabler:nome-do-icone`. Espessura por classe no elemento: `.icon-light` → `stroke-width: 1.2`; `.icon-bold` → `stroke-width: 2.4`.

### Logo
Duas versões SVG inline:
- **Completa** (header/hero/footer): `h-16`, ícone + "Grupo Escoteiro / Albert Schweitzer".
- **Compacta** (footer): `h-10`, logotipo com "GRUPO ESCOTEIRO / Albert Schweitzer".

Cor do logotipo: `#63626B` (próxima de gray-500).

### Texto gradiente
`.text-gradient`: gradiente para baixo-direita de `purple` (MIV) via `orange` até `yellow`, recortado no texto (`bg-clip-text text-transparent`).

### Animações
Definidas em `@theme`, aplicadas por classe Tailwind.

| Token | Duração | Efeito |
|---|---|---|
| `animate-fade-up` | 0.6s | `opacity 0→1` + `translateY(4rem→0)` |
| `animate-scroll-left` | 75s linear ∞ | `translateX(0→-50%)` — carrossel |
| `animate-scroll-right` | 75s linear ∞ | `translateX(-50%→0)` — carrossel reverso |

Pausar: classe `animation-paused`. O carrossel pausa no hover e para com `motion-reduce:animate-none`.

### Modo escuro
Variante `dark` existe (`@custom-variant dark (&:where(.dark, .dark *))`) e o componente `ToggleTheme` está disponível, mas o site está fixo em `light:only` (`src/config.yaml`).

## Do's and Don'ts

### Do:
- **Do** usar `primary` (purple-400) para a ação principal e `secondary` (green-700) só como hover dela e nas taglines.
- **Do** usar os pontos `ACESSÍVEL` (ou mais escuros) para qualquer texto colorido.
- **Do** montar seções com `WidgetWrapper` + `Headline` (container `max-w-7xl`, `py-12 md:py-16 lg:py-20`).
- **Do** usar `Button` para toda ação, em pílula, com foco em anel amarelo (`ring-yellow-500`).
- **Do** respeitar `motion-reduce` em toda animação contínua, como fazem os carrosséis.

### Don't:
- **Don't** pôr texto corrido sobre os tons `MIV` nem usar tons `MIV` como cor de texto longo (os selos do Hero são a única exceção).
- **Don't** usar cores fora das cinco escalas de `global.css` para elementos de marca.
- **Don't** usar Agency em parágrafos, botões, menus ou taglines.
- **Don't** aplicar `backdrop-blur` sobre fundo liso, sem nada atrás.
- **Don't** criar botões quadrados ou com cantos fora da pílula.
