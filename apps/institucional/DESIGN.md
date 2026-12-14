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
  link: "hsl(15, 85%, 57%)"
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

<!-- impeccable:design-map -->
Name: Grupo Escoteiro Albert Schweitzer — site institucional
Colors: primary: primary hsl(252, 57%, 55%); secondary: secondary hsl(152, 86%, 23%); tertiary: orange-miv hsl(15, 85%, 57%), yellow-miv hsl(36, 85%, 55%); neutral: page-white hsl(39, 80%, 99%), sand hsl(29, 41%, 90%), text-heading hsl(240, 3%, 17%) (+14 more in the sidecar)
Fonts: Agency (display, headline, figure); Poppins (title, lede, body, label)
Spacing: gutter-mobile 1rem, gutter-desktop 1.5rem, section-mobile 3.5rem, section-desktop 5rem, container 80rem, measure 62ch
Radius: md 0.375rem, xl 0.75rem, 2xl 1rem, full 9999px
North Star: "O Manual na Rua"
Rules:
- The Célula-Quadrada Rule. Peça do MIV nunca é esticada nem deformada: se o espaço não é quadrado, divida em células quadradas e distribua as peças nelas, deixando células vazias.
- The Sem-Rótulo Rule. Nenhum rótulo, tagline ou "eyebrow" acima de um título.
- The MIV-ou-Acessível Rule. Texto colorido usa o ponto ACESSÍVEL da escala ou mais escuro; o ponto MIV fica para formas, traços, barras e fundos sem texto por cima.
- The Faixa-ou-Fio Rule. Uma seção começa com um fio ou dentro de uma faixa bege; nunca cards como estrutura.
- The Verde-Entra Laranja-Sai Rule. Receita verde, despesa laranja, negativo em laranja acessível com "−".
- The Algarismo-Alinhado Rule. Todo número comparável usa algarismos tabulares.
- (+3 more)
Elevation:
- Plano por padrão; sombra só no que flutua ou rolou por baixo
- Header rolado: 0 0.375rem 1.5rem 0 rgb(140 152 164 / 13%)
- Coluna fixa de tabela rolada: 6px 0 8px -6px gray-900 a 18%
Components: Button (primary/secondary/small), Link de ação, Atalhos, CaixaConvite, Linha de lista, Perguntas, FotoMosaico, PostThumb, Pessoa, Números de destaque, Barra de proporção, Tabela de dados
Don't:
- Don't pôr rótulo, tagline ou eyebrow acima de um título.
- Don't usar cards como estrutura de página, nem caixa dentro de caixa.
- Don't esticar uma peça do MIV num espaço que não é quadrado.
- Don't usar Agency em parágrafos, botões, menus ou pílulas.
- Don't deixar o texto de um botão quebrar linha.
- Don't pôr rolagem vertical dentro de tabelas.
Map: src/assets/styles/global.css
Map: src/components/ui/MosaicPiece.astro
Map: src/components/ui/Button.astro
Map: src/components/pagina/PageHead.astro
Map: src/components/home/SectionHead.astro
Map: src/components/common/CaixaConvite.astro
Map: src/components/pagina/Atalhos.astro
Map: src/components/home/FotoMosaico.astro
Full: .impeccable/design-full.md (read a section when you need its detail)
