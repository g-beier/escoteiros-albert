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

<!-- impeccable:design-map -->
Name: Grupo Escoteiro Albert Schweitzer — site institucional
Colors: primary: primary hsl(252, 57%, 55%); secondary: secondary hsl(152, 86%, 23%); tertiary: link hsl(15, 85%, 57%); neutral: page-white hsl(39, 80%, 99%); primary: purple-miv hsl(252, 58%, 64%) (+11 more in the sidecar)
Fonts: Agency (display, headline); Poppins (title, body, label, caption)
Spacing: gutter-mobile 1rem, gutter-desktop 1.5rem, section-sm 3rem, section-md 4rem, section-lg 5rem, container 80rem
Radius: md 0.375rem, lg 0.5rem, xl 0.75rem, 2xl 1rem, full 9999px
North Star: "O Manual na Rua"
Rules:
- The MIV-ou-Acessível Rule. Texto usa o ponto `ACESSÍVEL` da escala (purple-400, green-700, orange-600, yellow-700) ou mais escuro; o ponto `MIV` fica para formas, fundos e destaques sem texto corrido por cima (exceção existente: os selos do Hero, texto curto em negrito c...
- The Quatro Cores Rule. Cor de marca só vem das cinco escalas de `global.css`; nada de paleta padrão do Tailwind para identidade (as exceções existentes, `neutral-900` no hover do botão terciário e `[#fff]` em painéis, são branco/neutro puro).
- The Agency-é-Voz-de-Destaque Rule. Agency aparece em títulos (H1–H3, títulos de `prose`, títulos de coluna do footer), números de destaque (`Stats` em `primary`, totais do `RealizedReport` com `tabular-nums`) e nos selos do Hero; parágrafos, botões, menus e taglines...
- (+1 more)
Elevation:
- Header rolado: 0 0.375rem 1.5rem 0 rgb(140 152 164 / 13%)
- Painel de Features2: 0 4px 30px rgba(0,0,0,0.1)
- Cartão: shadow-md
- Destaque: shadow-xl
- Dropdown: drop-shadow-xl
Don't:
- Don't pôr texto corrido sobre os tons `MIV` nem usar tons `MIV` como cor de texto longo (os selos do Hero são a única exceção).
- Don't usar cores fora das cinco escalas de `global.css` para elementos de marca.
- Don't usar Agency em parágrafos, botões, menus ou taglines.
- Don't aplicar `backdrop-blur` sobre fundo liso, sem nada atrás.
- Don't criar botões quadrados ou com cantos fora da pílula.
Map: src/assets/styles/global.css
Map: src/config.yaml
Map: src/components/CustomStyles.astro
Map: src/components/ui/WidgetWrapper.astro
Map: src/components/ui/Button.astro
Full: .impeccable/design-full.md (read a section when you need its detail)
