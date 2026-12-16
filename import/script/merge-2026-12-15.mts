import fs from "node:fs";
import { CONTROL_STATUS_CHOICES } from "@/lib/import/contract";
import { parseControlCell } from "@/lib/import/values";
import { readCsv } from "@/lib/csv-reader";
const I = "../../import/",
  PROD = I + "input/2026-12-15/producao/",
  OUT = I + "output/final/";
const norm = (s = "") => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
type Row = Record<string, string>;
function load(p: string) {
  const t = readCsv(fs.readFileSync(p, "utf8").replace(/^﻿/, ""), { delimiter: ";", headerRow: 1 });
  return {
    header: t.header,
    rows: t.rows.map((r) => Object.fromEntries(t.header.map((h, i) => [h, r[i] ?? ""])) as Row),
  };
}
const q = (x: string) => (/[;"\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
function save(name: string, header: string[], rows: Row[]) {
  fs.writeFileSync(
    OUT + name,
    "﻿" + [header.join(";"), ...rows.map((r) => header.map((h) => q(r[h] ?? "")).join(";"))].join("\n") + "\n",
    { mode: 0o600 },
  );
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true, mode: 0o700 });
// 1. base: tudo da produção, menos o que vem das planilhas e o que está vazio
const FROM_SHEETS = new Set(["inventario-lotes.csv", "inventario-pecas.csv", "acoes-eventos.csv", "acoes.csv"]);
for (const f of fs.readdirSync(PROD)) {
  if (FROM_SHEETS.has(f)) continue;
  if (load(PROD + f).rows.length === 0) continue;
  fs.copyFileSync(PROD + f, OUT + f);
  fs.chmodSync(OUT + f, 0o600);
}
for (const [dir, f] of [
  ["inventory", "inventario-lotes.csv"],
  ["inventory", "inventario-pecas.csv"],
  ["actions", "acoes-eventos.csv"],
  ["actions", "acoes.csv"],
]) {
  fs.copyFileSync(`${I}output/${dir}/${f}`, OUT + f);
  fs.chmodSync(OUT + f, 0o600);
}
// 2. pessoas que só a planilha tem (+ funções e controle delas)
const sp = load(I + "output/associates/pessoas.csv"),
  pp = load(OUT + "pessoas.csv");
const prodNames = new Set(pp.rows.map((r) => norm(r["nome"])));
const added = sp.rows.filter((r) => !prodNames.has(norm(r["nome"])));
for (const r of added) pp.rows.push(Object.fromEntries(pp.header.map((h) => [h, r[h] ?? ""])));
save("pessoas.csv", pp.header, pp.rows);
const addedKeys = new Set(added.map((r) => norm(r["nome"])));
const sf = load(I + "output/associates/funcoes.csv"),
  pf = load(OUT + "funcoes.csv");
const newF = sf.rows.filter((r) => addedKeys.has(norm(r["pessoa"])));
for (const r of newF) pf.rows.push(Object.fromEntries(pf.header.map((h) => [h, r[h] ?? ""])));
save("funcoes.csv", pf.header, pf.rows);
// 3. controle: produção + regras combinadas
const sc = load(I + "output/associates/controle.csv"),
  pc = load(OUT + "controle.csv");
const items = new Map(load(OUT + "itens-controle.csv").rows.map((r) => [r["item"], r["tipo"] || r["valor"]]));
const kindOf = (h: string) => {
  const it = load(OUT + "itens-controle.csv").rows.find((r) => r["item"] === h);
  return it?.["valor"] || "situacao";
};
const key = (r: Row) => `${norm(r["pessoa"])}|${norm(r["jovem"])}`;
const sm = new Map(sc.rows.map((r) => [key(r), r]));
const kinds = new Map(sc.header.filter((h) => pc.header.includes(h)).map((h) => [h, kindOf(h)]));
const stat = (t: string, kind: string) => {
  if (!t) return null;
  const p = parseControlCell(t, kind, CONTROL_STATUS_CHOICES);
  return p.error ? null : p.value;
};
const changes = new Map<string, number>();
const count = (k: string) => changes.set(k, (changes.get(k) ?? 0) + 1);
for (const r of pc.rows) {
  const s = sm.get(key(r));
  if (!s) continue;
  for (const [h, kind] of kinds) {
    if (!(h in s) || !s[h]) continue;
    const a = stat(s[h], kind),
      b = stat(r[h], kind);
    if (!r[h]) {
      r[h] = s[h];
      count(`${h}: vazia na produção → planilha`);
      continue;
    }
    if (h === "Curso de brigadista" && a?.validUntil === "2029-05-09") {
      r[h] = s[h];
      count(`${h}: curso 09/05/2026 até 09/05/2029`);
      continue;
    }
    if (a && b && (a.status ?? "ok") === "ok" && b.status === "pendente" && b.statusDate === "2026-12-03") {
      r[h] = s[h];
      count(`${h}: pendente da carga → OK da planilha`);
    }
  }
}
for (const s of sc.rows.filter((r) => addedKeys.has(norm(r["pessoa"])))) {
  pc.rows.push(Object.fromEntries(pc.header.map((h) => [h, s[h] ?? ""])));
  count("linha nova (adulto só na planilha)");
}
save("controle.csv", pc.header, pc.rows);
console.log(
  "pessoas acrescentadas:",
  added.length,
  "| funções acrescentadas:",
  newF.length,
  newF.map((r) => `${r["tipo"]} ${r["seção"]}`),
);
let total = 0;
for (const [k, n] of [...changes].sort()) {
  total += n;
  console.log(`  ${n}× ${k}`);
}
console.log("  células/linhas mudadas no controle:", total);
console.log("arquivos no lote:", fs.readdirSync(OUT).length);
