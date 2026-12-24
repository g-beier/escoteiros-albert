import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConfirmHost } from "@geas/ui/components/confirm-dialog";
import { Toaster } from "@geas/ui/components/sonner";
import { SubmitShortcut } from "@geas/ui/components/submit-shortcut";
import { DEMO_GROUPS, WITHOUT_VISUAL, withoutExample } from "./components";
import { PaletteLab } from "./palette-lab";
import "./showcase.css";
import { Block, Part } from "./layout";
import { BrandScales, Shape, StatusAndRoles, Typography } from "./tokens";

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\W+/g, "-");

const TOKENS = [
  { title: "Marca", body: <BrandScales /> },
  { title: "Papéis e status", body: <StatusAndRoles /> },
  { title: "Texto", body: <Typography /> },
  { title: "Formas", body: <Shape /> },
  { title: "Pessoas e eventos", body: <PaletteLab /> },
];

const NAV = [
  { heading: "Tokens", items: TOKENS.map((t) => t.title) },
  { heading: "Componentes", items: [...DEMO_GROUPS.map((g) => g.title), "Cobertura"] },
];

function Showcase() {
  const missing = withoutExample();
  return (
    <div className="mx-auto grid max-w-[90rem] grid-cols-[minmax(0,1fr)] gap-x-10 px-4 pb-20 sm:px-6 lg:grid-cols-[11rem_minmax(0,1fr)]">
      <nav
        aria-label="Seções"
        className="top-0 self-start py-6 max-lg:hidden lg:sticky lg:max-h-dvh lg:overflow-y-auto"
      >
        {NAV.map(({ heading, items }) => (
          <div key={heading} className="mb-5">
            <p className="m-0 mb-1 px-2 text-xs font-semibold text-foreground">{heading}</p>
            <ul className="m-0 list-none p-0">
              {items.map((title) => (
                <li key={title}>
                  <a
                    href={`#${slug(title)}`}
                    className="block rounded-md px-2 py-1 text-xs text-muted-foreground no-underline hover:bg-muted hover:text-foreground"
                  >
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <main id="conteudo" className="min-w-0 pt-6">
        <h1 className="m-0 text-3xl font-bold tracking-tight">@geas/ui</h1>
        <p className="m-0 mt-2 max-w-prose text-sm text-muted-foreground">
          Tokens e componentes dos apps internos, como saem do pacote. Os tokens são lidos de theme.css e da paleta em
          lib/fill-colors.ts: mudou lá, muda aqui. Nomes e valores dos exemplos são fictícios.
        </p>
        {TOKENS.map(({ title, body }) => (
          <Part key={title} id={slug(title)} title={title}>
            {body}
          </Part>
        ))}
        {DEMO_GROUPS.map(({ title, demos }) => (
          <Part key={title} id={slug(title)} title={title}>
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-2">
              {demos.map((demo) => (
                <Block key={demo.title} title={demo.title} of={demo.of} wide={demo.wide}>
                  <demo.Example />
                </Block>
              ))}
            </div>
          </Part>
        ))}
        <Part id="cobertura" title="Cobertura">
          <p className="m-0 text-sm" data-testid="missing">
            {missing.length === 0
              ? "Todo componente do pacote tem exemplo nesta página."
              : `Sem exemplo nesta página: ${missing.join(", ")}.`}
          </p>
          <ul className="m-0 mt-3 grid gap-1 p-0 text-sm text-muted-foreground">
            {Object.entries(WITHOUT_VISUAL).map(([name, why]) => (
              <li key={name} className="list-none">
                <code className="text-foreground">{name}</code>: {why}
              </li>
            ))}
          </ul>
        </Part>
      </main>
      <Toaster />
      <ConfirmHost />
      <SubmitShortcut />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Showcase />
  </StrictMode>,
);
