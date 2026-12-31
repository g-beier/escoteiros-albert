import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Cores do app (packages/ui/src/theme.css) contra o site (apps/institucional), que segue o Manual de Identidade
// Visual: a escala da marca tem de ser a mesma, e os papéis usados em texto, bordas e foco têm de passar contraste.

const root = join(__dirname, "../../..");
const theme = readFileSync(join(root, "packages/ui/src/theme.css"), "utf8");
const site = readFileSync(join(root, "apps/institucional/src/assets/styles/global.css"), "utf8");

/** Declarações `--nome: valor;` do primeiro bloco `:root { … }` do tema. */
function rootVars(css: string) {
  const block = css.slice(css.indexOf(":root {"), css.indexOf("\n}\n", css.indexOf(":root {")));
  const vars = new Map<string, string>();
  for (const [, name, value] of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars.set(name, value.trim());
  return vars;
}

type Rgb = [number, number, number];

function hslToRgb(h: number, s: number, l: number): Rgb {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function resolver(vars: Map<string, string>) {
  const resolve = (value: string): Rgb => {
    value = value.trim();
    const ref = value.match(/^var\(--([\w-]+)\)$/);
    if (ref) {
      const next = vars.get(ref[1]);
      if (!next) throw new Error(`--${ref[1]} não definido`);
      return resolve(next);
    }
    const hex = value.match(/^#([0-9a-f]{6})$/i);
    if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as Rgb;
    const hsl = value.match(/^hsl\(([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\)$/);
    if (hsl) return hslToRgb(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]));
    const mix = value.match(/^color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*(.+)\)$/);
    if (mix) {
      const a = resolve(mix[1]);
      const b = resolve(mix[3]);
      const p = Number(mix[2]) / 100;
      return a.map((c, i) => c * p + b[i] * (1 - p)) as Rgb;
    }
    throw new Error(`valor não suportado no teste: ${value}`);
  };
  return resolve;
}

function luminance([r, g, b]: Rgb) {
  const f = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a: Rgb, b: Rgb) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

const vars = rootVars(theme);
const color = resolver(vars);
const role = (name: string) => color(`var(--${name})`);

describe("escala da marca igual à do site", () => {
  const scale = [...site.matchAll(/--color-((?:gray|green|orange|purple|yellow)-\d+|white):\s*([^;]+);/g)];

  it("o site tem a escala completa", () => {
    expect(scale.length).toBe(56);
  });

  it.each(scale.map(([, name, value]) => [name, value.trim()]))("--%s", (name, value) => {
    expect(vars.get(name)).toBe(value);
  });
});

describe("contraste dos papéis", () => {
  const text: [string, string][] = [
    ["foreground", "background"],
    ["foreground", "card"],
    ["foreground", "muted"],
    ["muted-foreground", "background"],
    ["muted-foreground", "card"],
    ["muted-foreground", "muted"],
    ["primary-foreground", "primary"],
    ["primary", "background"],
    ["primary", "card"],
    ["secondary-foreground", "secondary"],
    ["accent-foreground", "accent"],
    ["popover-foreground", "popover"],
    ["destructive", "card"],
    ["primary-foreground", "primary-hover"],
    ["income", "card"],
    ["income", "income-soft"],
    ["expense", "card"],
    ["expense", "expense-soft"],
  ];
  it.each(text)("texto %s sobre %s ≥ 4,5:1", (fg, bg) => {
    expect(contrast(role(fg), role(bg))).toBeGreaterThanOrEqual(4.5);
  });

  const ui: [string, string][] = [
    ["ring", "background"],
    ["ring", "card"],
    ["input", "card"],
  ];
  it.each(ui)("contorno %s sobre %s ≥ 3:1", (fg, bg) => {
    expect(contrast(role(fg), role(bg))).toBeGreaterThanOrEqual(3);
  });
});
