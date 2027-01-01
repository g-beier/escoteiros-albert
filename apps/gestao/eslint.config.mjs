import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Camada de dados (docs/consolidacao-gestao.md, seção 4): só lib/server/** fala com o banco e o storage. Fora dela,
// nada do driver Postgres, do SDK do Azure nem do adaptador lib/server/pg; telas e actions usam lib/server/<módulo>.
// E links só pelo Link de @geas/ui, que não faz prefetch (next/link faz uma requisição por link visível).
const dataLayer = (severity) => [
  severity,
  {
    paths: [
      { name: "postgres", message: "Postgres só em lib/server/pg: use as funções de lib/server/<módulo>." },
      { name: "next/link", message: 'Use `import { Link } from "@geas/ui/components/link"` (sem prefetch).' },
    ],
    patterns: [
      { group: ["@azure/*"], message: "Azure só em lib/server: use as funções de lib/server/<módulo>." },
      {
        group: ["@/lib/server/pg/*"],
        message: "Adaptador do banco: use as funções de lib/server/<módulo> com member.db.",
      },
    ],
  },
];

// Cores só pelos papéis do tema (packages/ui/src/theme.css, Manual de Identidade Visual): nada de hex solto, paleta do
// Tailwind ou var(--cor-da-marca) nas classes. Formas e realces usam bg-brand-*; texto usa foreground/primary/status.
const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const TAILWIND_COLOR = `/\\b(?:text|bg|border|fill|stroke|ring|outline|decoration|from|via|to|shadow)-(?:${PALETTE})-\\d{2,3}\\b/`;
const BRAND_VAR = "/\\[var\\(--(?:purple|green|orange|yellow|gray|ink|paper|surface|line)\\b/";
const HEX = "/#[0-9a-fA-F]{3,8}\\b/";
const colorMessage = "Use os tokens do tema (text-foreground, bg-primary, bg-brand-*…), não cores soltas.";
const colorRules = [
  "error",
  ...[TAILWIND_COLOR, BRAND_VAR].flatMap((pattern) => [
    { selector: `Literal[value=${pattern}]`, message: colorMessage },
    { selector: `TemplateElement[value.raw=${pattern}]`, message: colorMessage },
  ]),
  { selector: `JSXAttribute[name.name=/^(className|style)$/] Literal[value=${HEX}]`, message: colorMessage },
  {
    selector: `JSXAttribute[name.name=/^(className|style)$/] TemplateElement[value.raw=${HEX}]`,
    message: colorMessage,
  },
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ["**/*.{ts,tsx,mts}"], rules: { "no-restricted-imports": dataLayer("error") } },
  { files: ["lib/server/**", "e2e/**", "scripts/**"], rules: { "no-restricted-imports": "off" } },
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    ignores: ["components/**/reports/**"],
    rules: { "no-restricted-syntax": colorRules },
  },
  {
    // "hoje" dos testes: o CI roda em UTC, já amanhã entre 21h e 0h de Brasília. E o Calendário rola sozinho ao abrir:
    // clicar antes disso acerta outro sábado
    files: ["e2e/**/*.ts"],
    ignores: ["e2e/support/dates.ts", "e2e/support/calendar.ts", "e2e/perf/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "Use today()/currentYear() de e2e/support/dates (dia em São Paulo) ou current_date no psql().",
        },
        ...["> Literal[value=", "> TemplateLiteral > TemplateElement[value.raw="].map((argument) => ({
          selector: `CallExpression[callee.property.name='goto'] ${argument}/^.acoes.calendario/]`,
          message: "Use openCalendar() de e2e/support/calendar: espera a rolagem inicial antes de clicar.",
        })),
      ],
    },
  },
  globalIgnores([
    ".next/**",
    ".deploy/**",
    "pdf-worker/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "lib/server/pg/schema.ts",
  ]),
]);
