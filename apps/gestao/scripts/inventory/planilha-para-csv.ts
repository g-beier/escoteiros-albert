// Converte a planilha de inventário do grupo ("Doc 31 – Inventário", uma aba por área) nos CSVs do contrato de
// importação (apps/gestao/docs/importacao.md), prontos para a tela /importar:
//   inventario-divisoes.csv — a árvore de divisões, na ordem da planilha (também as vazias)
//   inventario-lotes.csv    — um lote por linha, com as contagens de 2024–2026 e a ordem do material na divisão
//   inventario-pecas.csv    — as barracas da aba BARRACAS (B1…), com etiqueta GEAS-001-0001…
// A árvore vem da formatação da coluna A: negrito com fundo cinza e sem contagem = divisão da aba; negrito sem fundo
// e sem contagem = subdivisão da divisão aberta; negrito com contagem logo depois de um desses = o móvel/recipiente,
// primeiro material da divisão; negrito com contagem no meio da lista = abre a divisão (pela cor) e é o primeiro
// material dela. A ordem das linhas é a ordem dos materiais na divisão. Em Camisetas e Moletons o tamanho vira a
// variação do lote ("Camisetas pretas" com um lote por tamanho).
// Regras em apps/gestao/docs/inventario/modelo.md ("Carga inicial"). Os CSV são dados do grupo: não versione.
// É uma referência de conversão; outras planilhas podem ser convertidas à mão ou com IA seguindo o contrato.
// No fim, os arquivos passam pela mesma leitura e pré-visualização da tela /importar (inventário vazio): erro
// lá = erro aqui (saída 1), antes de alguém tentar enviar.
//
// Uso: npm run inventory:csv --workspace=@geas/gestao -- <planilha.xlsx> <pasta de saída>
import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";
import { CONDITION_CHOICES } from "@/lib/import/contract";
import { planBatch } from "@/lib/import/plan";
import { readImportFile, writeImportCsv } from "@/lib/import/read";
import { EMPTY_STATE } from "@/lib/import/state";

// npm roda o script dentro de apps/gestao; caminhos relativos valem a partir de onde o comando foi digitado.
const base = process.env.INIT_CWD ?? process.cwd();
const [xlsxArg, outArg] = process.argv.slice(2);
if (!xlsxArg || !outArg) {
  console.error("Uso: npm run inventory:csv --workspace=@geas/gestao -- <planilha.xlsx> <pasta de saída>");
  process.exit(1);
}
const xlsx = path.resolve(base, xlsxArg);
const outDir = path.resolve(base, outArg);
if (!fs.existsSync(xlsx)) fail(`Planilha não encontrada: ${xlsx}`);
if (outDir.startsWith(path.resolve(import.meta.dirname, "../../..") + path.sep)) {
  console.warn(`Atenção: ${outDir} fica dentro do repositório. Os CSV são dados do grupo: não faça commit deles.`);
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Divisão de cada área, na ordem da tela; cada uma aceita mais de um nome de aba (o primeiro que existir). */
const SHEETS: [string[], string][] = [
  [["DIRETORIA"], "Diretoria"],
  [["ALCATEIA", "ALCATEIA TESTE"], "Alcateia"],
  [["TROPA ESCOTEIRA"], "Tropa Escoteira"],
  [["TROPA SÊNIOR"], "Tropa Sênior"],
  [["CLÃ PIONEIRO"], "Clã Pioneiro"],
  [["DISTINTIVOS E CERTIFICADOS"], "Distintivos e certificados"],
  [["ALMOXARIFADO"], "Almoxarifado"],
  [["COZINHA E DESPENSA"], "Cozinha e despensa"],
];
const UNITS_SHEET = "BARRACAS";
const UNITS_DIVISION = "Almoxarifado › Barracas (a conferir)";
const YEARS = [2024, 2025, 2026] as const;
const LOJINHA = new Set(["Lenços", "Camisetas", "Moletons"]);
/** Subdivisões em que o tamanho no fim do nome vira a variação do lote. */
const SIZED = new Set(["Camisetas", "Moletons"]);
const SIZE = /^(.+?)\s+(XXGX|XXG|GG|G|M|PP|P|\d{1,2})(\s*\(mostruário\))?$/i;
const SUBDIVISION: Record<string, string> = {
  // subtítulos que viram mais de um nível
  "Estante de canecas (ver qual nível)": "Estante de canecas",
  "Estante de canecas 2º nível": "Estante de canecas › 2º nível",
  "Estante de canecas 3º nível": "Estante de canecas › 3º nível",
  "Estante de canecas nível superior": "Estante de canecas › Nível superior",
};
// Condição (valor do contrato); "" = não se aplica (consumível aberto etc.), "?" = estado sem regra.
type Condition = "" | "?" | "novo" | "bom" | "regular" | "ruim" | "manutencao" | "inservivel";
const RULES: [RegExp, Condition][] = [
  [/^(não se aplica|0|aberta?s?|abertos?|pela metade|sacola cheia|médio)$/i, ""],
  [/(reforma|jovens vão costurar)/i, "manutencao"],
  [/(caixa quebrada|um pouco quebrad|remendad)/i, "regular"],
  [/(quebrad|estragad|inservível)/i, "inservivel"],
  [/\bru(im|ins)\b/i, "ruim"],
  [/^(nov[oa]s?|sem uso|fechad[oa]s?)\b/i, "novo"],
  [/^(bo[mn]s?|boas?|ok|completo|seminov\w*|ensacadas e lavadas|funciona)\b/i, "bom"],
  [
    /(usad|feio|desgast|regular|razoável|modelo antigo|antig|velh|sem bainha|descosturad|tampa solta|suj|só com|sem pegadores|s\/ panela|rasgad|precári|piscando|não fecha|mofo|curta|costuras|furos|a trocar|enferrujad)/i,
    "regular",
  ],
];
const SIMPLE = /^(nov[oa]s?|bo[mn]s?|boas?|usad[oa]s?|regular|ruim|ruins|não se aplica|0|completo)$/i;

const text = (cell: ExcelJS.Cell | undefined) => {
  let v: unknown = cell?.value;
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { richText?: { text: string }[]; result?: unknown; text?: unknown };
    v = o.richText ? o.richText.map((t) => t.text).join("") : (o.result ?? o.text ?? "");
  }
  return String(v).replace(/\s+/g, " ").trim();
};
const headerText = (cell: ExcelJS.Cell) =>
  text(cell)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
const num = (s: string): number | "" => (s === "" || isNaN(Number(s)) ? "" : Number(s));
const condition = (estado: string): Condition => {
  if (!estado || /^validade/i.test(estado)) return "";
  for (const [re, c] of RULES) if (re.test(estado)) return c;
  return "?";
};
const conditionLabel = (c: Condition) =>
  c === "" || c === "?" ? "" : CONDITION_CHOICES.find((x) => x.value === c)!.label;
/** "validade: 31.8.27" → "31/08/2027" (formato do contrato). */
function validity(estado: string) {
  const m = estado.match(/validade:?\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})/i);
  if (!m) return "";
  return `${m[1]!.padStart(2, "0")}/${m[2]!.padStart(2, "0")}/${m[3]!.length === 2 ? `20${m[3]}` : m[3]}`;
}
// "2 ruins / 1 razoável/ 1 ok", "265 novos e 12 usados" → partes com quantidade própria
function splitParts(s: string) {
  const parts = [...s.matchAll(/(\d+)\s+([a-zà-ú]+)/gi)].map((m) => ({ q: Number(m[1]), estado: m[2]! }));
  return parts.length >= 2 ? parts : null;
}
/** "Camisetas pretas XXG" → material "Camisetas pretas", variação "XXG"; singular vira plural para juntar. */
function sized(item: string) {
  const m = item.match(SIZE);
  if (!m) return null;
  const material = m[1]!
    .replace(/^Camiseta (cinza|preta|branca)\b/i, (_, cor: string) => `Camisetas ${cor}s`)
    .replace(/^Camiseta\b/i, "Camisetas");
  return { material, variant: `${m[2]!.toUpperCase()}${m[3] ? " (mostruário)" : ""}` };
}

/** Colunas da aba: a linha dos anos (2024…) e, nela ou acima, estado, valor unitário, categoria e observações. */
function sheetColumns(ws: ExcelJS.Worksheet, sheet: string) {
  for (let row = 1; row <= 3; row++) {
    const years: Record<number, number> = {};
    ws.getRow(row).eachCell((c, col) => {
      const t = headerText(c);
      if (/^20\d\d$/.test(t) && !years[Number(t)]) years[Number(t)] = col;
    });
    if (!YEARS.every((y) => years[y])) continue;
    const find = (re: RegExp) => {
      for (let r = 1; r <= row; r++)
        for (let col = 1; col <= ws.columnCount; col++) if (re.test(headerText(ws.getRow(r).getCell(col)))) return col;
      return undefined;
    };
    const cols = {
      years: YEARS.map((y) => years[y]!),
      estado: find(/^ESTADO$/),
      valor: find(/^VALOR UNIT/),
      cat: find(/^CATEGORIA$/),
      obs: find(/^OBSERVA/),
    };
    if (!cols.estado || !cols.valor) break;
    return { dataRow: row + 1, ...cols, estado: cols.estado, valor: cols.valor };
  }
  fail(`Aba ${sheet}: as linhas 1 a 3 devem ter ${YEARS.join(", ")}, ESTADO e VALOR UNIT.`);
}

/** Fundo colorido (cinza) na coluna A = divisão da aba; sem fundo, branco ou cor de tema = subdivisão. */
const shaded = (cell: ExcelJS.Cell) => {
  const fill = cell.fill as ExcelJS.FillPattern | undefined;
  const argb = fill?.type === "pattern" ? fill.fgColor?.argb : undefined;
  return !!argb && argb.toUpperCase() !== "FFFFFFFF";
};

type Lot = {
  divisao: string;
  familia: string;
  tipo: "" | "lojinha" | "entrega" | "consumivel";
  material: string;
  variacao: string;
  quantidade: number | "";
  q2024: number | "";
  q2025: number | "";
  q2026: number | "";
  condicao: Condition;
  validade: string;
  valor_unitario: number | "";
  categoria: string;
  observacao: string;
  estado_original: string;
  ordem: number;
};

async function main() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(xlsx);
  const sheetNames = wb.worksheets.map((ws) => ws.name);
  const sheets = SHEETS.map(([names, division]) => {
    const name = names.find((n) => wb.getWorksheet(n));
    return { name, names, division };
  });
  const missing = [
    ...sheets.filter((s) => !s.name).map((s) => s.names.join(" ou ")),
    ...(wb.getWorksheet(UNITS_SHEET) ? [] : [UNITS_SHEET]),
  ];
  if (missing.length) fail(`Abas não encontradas: ${missing.join(", ")}.\nAbas da planilha: ${sheetNames.join(", ")}`);
  const used = new Set([...sheets.map((s) => s.name!), UNITS_SHEET]);
  const ignored = sheetNames.filter((name) => !used.has(name));

  const lots: Lot[] = [],
    dropped: string[] = [],
    splits: string[] = [],
    empty: string[] = [];
  // Divisões na ordem em que aparecem (pai antes dos filhos), inclusive as sem material.
  const divisions = new Set<string>();
  const addDivision = (parts: string[]) => {
    const path = parts.filter(Boolean).flatMap((p) => (SUBDIVISION[p] ?? p).split(" › "));
    for (let i = 1; i <= path.length; i++) divisions.add(path.slice(0, i).join(" › "));
    return path.join(" › ");
  };
  // Ordem do material na divisão: a da primeira linha dele.
  const positions = new Map<string, Map<string, number>>();
  const positionOf = (division: string, material: string) => {
    const inDivision = positions.get(division) ?? new Map<string, number>();
    positions.set(division, inDivision);
    const key = material.toLowerCase();
    if (!inDivision.has(key)) inDivision.set(key, inDivision.size + 1);
    return inDivision.get(key)!;
  };

  for (const { name: sheet, division } of sheets) {
    const ws = wb.getWorksheet(sheet!)!;
    const col = sheetColumns(ws, sheet!);
    addDivision([division]);
    let level1 = "",
      level2 = "",
      afterHeader = false;
    for (let r = col.dataRow; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const first = row.getCell(1);
      const item = text(first);
      if (!item || /^(sub)?total/i.test(item)) continue;
      const [q24, q25, q26] = col.years.map((c) => num(text(row.getCell(c)))) as [
        number | "",
        number | "",
        number | "",
      ];
      const estado = text(row.getCell(col.estado));
      const valor = num(text(row.getCell(col.valor)));
      const blank = [q24, q25, q26].every((x) => x === "") && !estado && valor === "";
      const bold = !!first.font?.bold;
      // Cabeçalho: negrito sem nada; negrito com contagem no meio da lista também abre a divisão (e segue como item).
      if (bold && (blank || !afterHeader)) {
        if (shaded(first)) [level1, level2] = [item, ""];
        else level2 = item;
        addDivision([division, level1, level2]);
        if (blank) {
          afterHeader = true;
          continue;
        }
      }
      afterHeader = false;
      const divisao = addDivision([division, level1, level2]);
      if (blank) empty.push(`${divisao} › ${item}`);
      if (/a adquirir/i.test(estado)) {
        dropped.push(`${divisao} › ${item} (${estado})`);
        continue;
      }
      const lojinha = sheet === "DIRETORIA" && LOJINHA.has(level2);
      const size = sheet === "DIRETORIA" && SIZED.has(level2) ? sized(item) : null;
      const material = size?.material ?? item;
      const distintivo = sheet === "DISTINTIVOS E CERTIFICADOS";
      const observacao = col.obs ? text(row.getCell(col.obs)) : "";
      const validade = validity(estado);
      const quantidade = q26 !== "" ? q26 : q25 !== "" ? q25 : q24;
      const lot: Lot = {
        divisao,
        familia: "",
        tipo: lojinha ? "lojinha" : distintivo ? "entrega" : validade ? "consumivel" : "",
        material,
        variacao: size?.variant ?? "",
        quantidade,
        q2024: q24,
        q2025: q25,
        q2026: q26,
        condicao: "",
        validade,
        valor_unitario: valor,
        categoria: col.cat ? text(row.getCell(col.cat)) : "",
        observacao,
        estado_original: estado,
        ordem: positionOf(divisao, material),
      };
      // estado ou observação com contagens por condição → um lote por parte
      const parts =
        splitParts(estado) ?? (/(nov|usad|bo[mn]s?|ruim)/i.test(observacao) ? splitParts(observacao) : null);
      if (
        parts &&
        parts.every((p) => condition(p.estado) !== "?") &&
        parts.reduce((s, p) => s + p.q, 0) === quantidade
      ) {
        splits.push(`${lot.divisao} › ${item}: ${parts.map((p) => `${p.q} ${p.estado}`).join(" + ")}`);
        // As contagens anuais são do material na divisão (a importação soma as linhas): ficam só na primeira parte.
        parts.forEach((p, i) =>
          lots.push({
            ...lot,
            ...(i > 0 && { q2024: "", q2025: "", q2026: "" }),
            quantidade: p.q,
            condicao: condition(p.estado),
            observacao: [observacao, `${p.q} de ${quantidade} (${estado || observacao})`].filter(Boolean).join(" · "),
          }),
        );
        continue;
      }
      const descriptive = estado && !validade && !SIMPLE.test(estado);
      lots.push({
        ...lot,
        condicao: condition(estado),
        observacao: [descriptive ? estado : "", observacao].filter(Boolean).join(" · "),
      });
    }
  }

  // Barracas conferidas em 10/01/2026: peças com etiqueta (família Barracas = 001)
  const units: { etiqueta: string; codigo_antigo: string; descricao: string }[] = [];
  wb.getWorksheet(UNITS_SHEET)!.eachRow((row) => {
    const m = text(row.getCell(1)).match(/^B(\d+)\s*-\s*(.+)$/);
    if (!m) return;
    units.push({
      etiqueta: `GEAS-001-${m[1]!.padStart(4, "0")}`,
      codigo_antigo: `B${m[1]}`,
      descricao: m[2]!.replace(/^Barrat?a\b/i, "Barraca"),
    });
  });
  if (!lots.length) fail("Nenhum lote lido: confira as abas e a linha do cabeçalho.");
  if (units.length) addDivision([UNITS_DIVISION]);

  // Formato do contrato (docs/importacao.md). Consumível vale para o material todo; linhas com a mesma chave de lote
  // (material, divisão, condição, validade, variação) mas observação ou valor diferentes ganham uma variação, para
  // não somarem (só onde a planilha não deu variação, como o tamanho).
  const consumable = new Set(lots.filter((l) => l.tipo === "consumivel").map((l) => l.material.toLowerCase()));
  const lotNotes = (l: Lot) =>
    [l.observacao, l.categoria ? `Categoria: ${l.categoria}` : ""].filter(Boolean).join(" · ").slice(0, 500);
  const lotKey = (l: Lot) => [l.material.toLowerCase(), l.divisao, l.condicao, l.validade, l.variacao].join("|");
  const sameKey = new Map<string, Lot[]>();
  for (const l of lots) sameKey.set(lotKey(l), [...(sameKey.get(lotKey(l)) ?? []), l]);
  const variantOf = (l: Lot) => {
    if (l.variacao) return l.variacao;
    const rows = sameKey.get(lotKey(l))!;
    if (new Set(rows.map((r) => `${lotNotes(r)}|${r.valor_unitario}`)).size < 2) return "";
    const notesDiffer = new Set(rows.map(lotNotes)).size > 1;
    return (notesDiffer ? lotNotes(l) || "sem observação" : `valor ${l.valor_unitario || "não informado"}`).slice(
      0,
      80,
    );
  };
  const money = (v: number | "") => (v === "" ? "" : v.toFixed(2).replace(".", ","));

  const LOT_HEADER = [
    "divisão",
    "família código",
    "família",
    "material",
    "descrição do material",
    "consumível",
    "mínimo",
    "quantidade",
    "condição",
    "validade",
    "valor unitário",
    "variação",
    "observação",
    "contagem 2024",
    "contagem 2025",
    "contagem 2026",
    "ordem",
  ];
  const UNIT_HEADER = [
    "etiqueta",
    "código antigo",
    "material",
    "família código",
    "família",
    "divisão",
    "condição",
    "descrição",
    "valor",
    "observação",
  ];
  const files = {
    "inventario-divisoes.csv": writeImportCsv(
      ["divisão"],
      [...divisions].map((d) => [d]),
    ),
    "inventario-lotes.csv": writeImportCsv(
      LOT_HEADER,
      lots.map((l) => [
        l.divisao,
        "",
        l.familia,
        l.material,
        "",
        consumable.has(l.material.toLowerCase()) ? "sim" : "não",
        "",
        l.quantidade,
        conditionLabel(l.condicao),
        l.validade,
        money(l.valor_unitario),
        variantOf(l),
        lotNotes(l),
        l.q2024,
        l.q2025,
        l.q2026,
        l.ordem,
      ]),
    ),
    "inventario-pecas.csv": writeImportCsv(
      UNIT_HEADER,
      units.map((u) => [
        u.etiqueta,
        u.codigo_antigo,
        "Barraca etiquetada",
        "001",
        "Barracas",
        UNITS_DIVISION,
        "",
        u.descricao,
        "",
        "Conferida em 10/01/2026.",
      ]),
    ),
  };
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, csv] of Object.entries(files)) fs.writeFileSync(path.join(outDir, name), csv);

  const by = (k: "condicao" | "tipo") =>
    Object.entries(lots.reduce<Record<string, number>>((a, r) => ((a[r[k]] = (a[r[k]] ?? 0) + 1), a), {}));
  console.log(
    "divisões:",
    divisions.size,
    "| lotes:",
    lots.length,
    "| peças:",
    units.length,
    "| descartadas (a adquirir):",
    dropped.length,
  );
  console.log(
    "condição:",
    by("condicao")
      .map(([k, v]) => `${conditionLabel(k as Condition) || (k === "?" ? "?" : "(vazio)")} ${v}`)
      .join(" | "),
  );
  console.log(
    "tipo:",
    by("tipo")
      .map(([k, v]) => `${k || "(patrimônio)"} ${v}`)
      .join(" | "),
  );
  console.log(
    "quantidade 0 (só contagens):",
    lots.filter((l) => l.quantidade === 0).length,
    "| sem quantidade:",
    lots.filter((l) => l.quantidade === "").length,
  );
  if (ignored.length) console.log("abas ignoradas:", ignored.join(", "));
  // Árvore para conferir: cada divisão com o número de materiais e o primeiro deles.
  console.log("\nárvore (materiais · primeiro):");
  const parentOf = (d: string) => d.split(" › ").slice(0, -1).join(" › ");
  const tree = (parent: string): string[] =>
    [...divisions].filter((d) => parentOf(d) === parent).flatMap((d) => [d, ...tree(d)]);
  for (const d of tree("")) {
    const inDivision = positions.get(d);
    const firstMaterial = lots.find((l) => l.divisao === d && l.ordem === 1)?.material;
    const depth = d.split(" › ").length - 1;
    console.log(
      `  ${"  ".repeat(depth)}${d.split(" › ").at(-1)}${inDivision ? ` (${inDivision.size} · ${firstMaterial})` : ""}`,
    );
  }
  const sizes = new Map<string, string[]>();
  for (const l of lots.filter((x) => x.variacao))
    sizes.set(`${l.divisao} › ${l.material}`, [...(sizes.get(`${l.divisao} › ${l.material}`) ?? []), l.variacao]);
  if (sizes.size)
    console.log("\nmateriais por tamanho:\n  " + [...sizes].map(([m, v]) => `${m}: ${v.join(", ")}`).join("\n  "));
  const unmapped = [...new Set(lots.filter((l) => l.condicao === "?").map((l) => l.estado_original))];
  if (unmapped.length)
    console.log("\nsem condição mapeada (vão sem condição, estado na observação):\n  " + unmapped.join("\n  "));
  if (empty.length)
    console.log("\nlinhas sem contagem, estado nem valor (viram material sem quantidade):\n  " + empty.join("\n  "));
  if (splits.length) console.log("\ndivididos por condição:\n  " + splits.join("\n  "));
  if (dropped.length) console.log("\ndescartadas:\n  " + dropped.join("\n  "));

  // Mesma leitura e pré-visualização da tela /importar, contra um inventário vazio.
  const read = Object.entries(files).map(([name, csv]) => {
    const result = readImportFile(name, csv);
    if (!result.file) fail(`${name}: ${result.error}`);
    return result.file;
  });
  const plan = planBatch(read, EMPTY_STATE, { filhotes: false, today: new Date().toISOString().slice(0, 10) });
  const problems = [
    ...plan.errors,
    ...read.flatMap((f) => f.warnings.map((w) => `${f.name}: ${w}`)),
    ...plan.files.flatMap((f) =>
      f.rows
        .filter((r) => r.errors.length)
        .map((r) => `${f.name}, linha ${r.line} (${r.label}): ${r.errors.join("; ")}`),
    ),
  ];
  console.log(
    `\nPré-visualização (/importar): ${plan.files.map((f) => `${f.name} ${f.rows.length - f.rows.filter((r) => r.errors.length).length}/${f.rows.length} linhas ok`).join(" | ")}`,
  );
  for (const f of plan.files) for (const c of f.creations) console.log(`  ${f.name}: cria ${c}`);
  if (problems.length)
    fail(`${problems.length} problema(s) que a tela /importar recusaria:\n  ${problems.join("\n  ")}`);
  console.log(
    `\nPronto: ${outDir}/ inventario-divisoes.csv, inventario-lotes.csv e inventario-pecas.csv. Envie os três juntos em /importar.`,
  );
}

main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
