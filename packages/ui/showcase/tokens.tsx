import theme from "../src/theme.css?raw";

// Tokens lidos do próprio theme.css (bloco `:root`, camadas 1 a 3): a página nunca fica para trás do tema.

type Token = { name: string; value: string };
const root = theme.slice(theme.indexOf(":root {"), theme.indexOf("\n}\n", theme.indexOf(":root {")));
const read = (css: string): Token[] =>
  [...css.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map(([, name = "", value = ""]) => ({ name, value }));
const [brandCss = "", afterBrand = ""] = root.split("Camada 2");
const [statusCss = "", rolesCss = ""] = afterBrand.split("Camada 3");

const SCALE = /^(gray|purple|green|orange|yellow)-(\d+)$/;
const SCALE_LABELS: Record<string, string> = {
  purple: "Roxo",
  green: "Verde",
  orange: "Laranja",
  yellow: "Amarelo",
  gray: "Cinza",
};
/** Tom do manual (MIV) e tom que passa contraste para texto, como no comentário do tema. */
const MANUAL: Record<string, string> = { gray: "500", green: "400", orange: "400", purple: "300", yellow: "400" };
const ACCESSIBLE: Record<string, string> = { green: "700", orange: "600", purple: "400", yellow: "700" };

export function BrandScales() {
  const tones = read(brandCss).flatMap((token) => {
    const match = token.name.match(SCALE);
    return match ? [{ ...token, hue: match[1]!, step: match[2]! }] : [];
  });
  return (
    <div className="grid gap-4">
      {Object.entries(SCALE_LABELS).map(([hue, label]) => (
        <div key={hue}>
          <p className="m-0 mb-1 text-sm font-medium">{label}</p>
          <ol className="m-0 grid list-none grid-cols-6 gap-y-2 p-0 sm:grid-cols-11">
            {tones
              .filter((tone) => tone.hue === hue)
              .map((tone) => (
                <li key={tone.name} title={`--${tone.name}: ${tone.value}`}>
                  <span
                    className="block h-12 border-y border-foreground/10"
                    style={{ background: `var(--${tone.name})` }}
                  />
                  <span className="mt-1 block num text-xs">{tone.step}</span>
                  <span className="block text-[11px] leading-tight text-muted-foreground">
                    {MANUAL[hue] === tone.step ? "manual" : ACCESSIBLE[hue] === tone.step ? "texto" : ""}
                  </span>
                </li>
              ))}
          </ol>
        </div>
      ))}
      <p className="m-0 max-w-prose text-sm text-muted-foreground">
        “Manual” é a cor do Manual de Identidade Visual; “texto” é o tom que passa contraste sobre branco. Telas usam os
        papéis abaixo, nunca estes nomes.
      </p>
    </div>
  );
}

function Swatches({ tokens }: { tokens: Token[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-x-4 gap-y-2 p-0">
      {tokens.map(({ name, value }) => (
        <li key={name} className="flex min-w-0 items-center gap-2" title={value}>
          <span
            className="size-9 shrink-0 rounded-md border border-foreground/15"
            style={{ background: `var(--${name})` }}
          />
          <span className="min-w-0">
            <span className="block truncate text-xs font-medium">{name}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const isColor = ({ name }: Token) => !/^(radius|shadow|topbar-h)$/.test(name);

export function StatusAndRoles() {
  return (
    <div className="grid gap-6">
      <div>
        <h3 className="m-0 mb-2 text-sm font-semibold">Papéis: o que as telas usam</h3>
        <Swatches tokens={read(rolesCss).filter(isColor)} />
      </div>
      <div>
        <h3 className="m-0 mb-2 text-sm font-semibold">Status: funcional, fora da marca</h3>
        <Swatches tokens={read(statusCss).filter(isColor)} />
      </div>
    </div>
  );
}

const TEXT = [
  { name: "text-3xl", className: "text-3xl font-bold" },
  { name: "text-xl", className: "text-xl font-semibold" },
  { name: "text-lg", className: "text-lg font-semibold" },
  { name: "text-base", className: "text-base" },
  { name: "text-sm", className: "text-sm" },
  { name: "text-xs", className: "text-xs" },
  { name: "text-[11px]", className: "text-[11px]" },
];

export function Typography() {
  return (
    <div className="grid gap-3">
      {TEXT.map(({ name, className }) => (
        <div key={name} className="grid items-baseline gap-x-4 sm:grid-cols-[7rem_minmax(0,1fr)]">
          <code className="text-xs text-muted-foreground">{name}</code>
          <span className={className}>Acampamento de grupo, 12 e 13 de março</span>
        </div>
      ))}
      <div className="grid items-baseline gap-x-4 sm:grid-cols-[7rem_minmax(0,1fr)]">
        <code className="text-xs text-muted-foreground">num</code>
        <span className="grid w-fit num text-sm">
          <span>R$ 1.111,11</span>
          <span>R$ 8.888,88</span>
        </span>
      </div>
    </div>
  );
}

const RADII = [
  ["rounded-sm", "rounded-sm"],
  ["rounded-md", "rounded-md"],
  ["rounded-lg", "rounded-lg"],
  ["rounded-xl", "rounded-xl"],
  ["rounded-2xl", "rounded-2xl"],
] as const;

export function Shape() {
  return (
    <div className="flex flex-wrap items-end gap-4">
      {RADII.map(([name, className]) => (
        <div key={name}>
          <span className={`block size-16 border border-input bg-muted ${className}`} />
          <code className="mt-1 block text-[11px] text-muted-foreground">{name}</code>
        </div>
      ))}
      <div>
        <span className="block h-16 w-40 surface" />
        <code className="mt-1 block text-[11px] text-muted-foreground">surface</code>
      </div>
      <div>
        <span className="flex h-16 gap-1">
          <span className="w-9 rounded-md bg-brand-purple" />
          <span className="w-9 rounded-md bg-brand-green" />
          <span className="w-9 rounded-md bg-brand-orange" />
          <span className="w-9 rounded-md bg-brand-yellow" />
        </span>
        <code className="mt-1 block text-[11px] text-muted-foreground">bg-brand-*</code>
      </div>
    </div>
  );
}
