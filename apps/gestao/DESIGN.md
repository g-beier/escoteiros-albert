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

<!-- impeccable:design-map -->
Name: Gestão — Grupo Escoteiro Albert Schweitzer
Colors: primary: action-violet #654bce; secondary: manual-violet-soft #efebff; neutral: ink #2a2a2d; status: success #086d3e; primary: manual-violet #836ed8; secondary: manual-green #22dd80 (+22 more in the sidecar)
Fonts: Outfit (display, headline, title, body, control, label, module-mark)
Spacing: cell-x 12px, cell-y 6px, card-header-x 16px, card-header-y 10px, card-body 12px, page 16px, page-gap 20px
Radius: sm 6px, md 8px, lg 10px, xl 14px, 2xl 18px, pill 9999px
North Star: "Livro de registros do grupo"
Rules:
- The Verde-Entra Laranja-Sai Rule. A mesma do site: receita verde (`income`), despesa e negativo em laranja (`expense`); vermelho só para atraso, erro e exclusão.
- The Brand-as-Shape Rule. As cores MIV (verde, laranja, amarelo e o roxo 300) são formas e realces, nunca texto.
- The One Palette Rule. Financeiro, Inventário e Associados usam exatamente as mesmas cores.
- The Site Mirror Rule. A escala da camada 1 é cópia da escala do site institucional.
- The Tabular Ledger Rule. Todo valor, data e quantidade usa `num` (algarismos tabulares) e fica alinhado à direita quando é coluna de valor.
- The Outfit Rule. Outfit é a fonte oficial e o app a serve sozinho: um woff2 variável (peso 100–900, subconjunto latino) em `assets/fonts/outfit/`, carregado pelo Next.js em [RootHtml](components/shell/root-layout.tsx), que expõe `--font-outfit` para o `--geas-font`.
- The Ruled Page Rule. Superfícies não levam sombra.
Elevation:
- Flutuante: shadow-md
- Menu da marca: 0 10px 28px rgb(42 42 45 / 0.14)
Don't:
- Don't usar verde, laranja, amarelo ou o roxo 300 do manual como cor de texto.
- Don't escrever hex cru, classes da paleta do Tailwind ou `[var(--brand)]` em `app/` e `components/`.
- Don't dar cor própria a um módulo nem criar tema escuro.
- Don't pôr sombra em cartões em repouso.
- Don't repetir nas telas as classes que o `Table` já carrega (`bg-muted`, `h-8 px-3`, rótulo em caixa alta).
- Don't escrever `<h1>` à mão nem um link "Voltar" separado.
Do:
- Do montar telas com [PageHeader, PageBody e SectionCard](../../packages/ui/src/shell.tsx) e os componentes compartilhados Table, Badge e Button e com os papéis de cor (`primary`, `muted`, `success`…).
- (+4 more)
Map: app/
Map: components/
Map: lib/theme-contrast.test.ts
Map: assets/fonts/outfit/
Map: components/shell/root-layout.tsx
Full: .impeccable/design-full.md (read a section when you need its detail)
