// Converte as planilhas de frequência do grupo nos CSVs do contrato de importação (apps/gestao/docs/importacao.md):
//   Doc 12 - Controle de frequência dos jovens  → frequencia-jovens.csv
//   Doc 45 - Controle de frequência de adultos  → frequencia-adultos.csv (todas as abas "Controle AAAA")
//
//   npm run attendance:csv --workspace=@geas/gestao -- <pasta com os Docs 12 e 45 (.xlsx)> <pasta de saída> [--detalhes]
//
// As pessoas são achadas no banco de DATABASE_ADMIN_URL (apps/gestao/.env.local): jovens pelo nome completo; adultos
// pelo apelido, senão pelo primeiro nome (quando só um adulto o tem). Os CSV saem com o id do app, o nome e o
// nascimento. No fim, passam pela mesma leitura e pré-visualização da tela /importar, contra os dados atuais.
// Os CSV têm dados de menores: nunca faça commit deles. O resumo mostra só contagens; nomes só com --detalhes.

import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";
import { displayCase } from "@geas/ui/lib/text";
import { planBatch, planTotals } from "@/lib/import/plan";
import { readImportFile, writeImportCsv } from "@/lib/import/read";
import { nameKey } from "@/lib/import/values";
import { state as importState } from "@/lib/server/import";
import { groupIdByName } from "@/lib/server/finance/reports";
import { ownerDb } from "@/lib/server/pg/db";
import { pool } from "@/lib/server/pg/client";

const base = process.env.INIT_CWD ?? process.cwd();
const args = process.argv.slice(2);
const details = args.includes("--detalhes");
const [dirArg, outArg] = args.filter((a) => !a.startsWith("--"));
if (!dirArg || !outArg)
  fail(
    "Uso: npm run attendance:csv --workspace=@geas/gestao -- <pasta com os Docs 12 e 45> <pasta de saída> [--detalhes]",
  );
const inDir = path.resolve(base, dirArg);
const outDir = path.resolve(base, outArg);
if (outDir.startsWith(path.resolve(import.meta.dirname, "../../..") + path.sep))
  console.warn(`Atenção: ${outDir} fica dentro do repositório. Os CSV têm dados de menores: não faça commit deles.`);
const GROUP_NAME = process.env.BOOTSTRAP_GROUP_NAME ?? "Grupo Escoteiro Albert Schweitzer";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Planilhas ---------------------------------------------------------------------------------------------------------

/** O .xlsx mais recente do Doc N na pasta. */
function findDoc(n: number) {
  if (!fs.existsSync(inDir)) fail(`Pasta não encontrada: ${inDir}`);
  const files = fs
    .readdirSync(inDir)
    .filter((f) => new RegExp(`^Doc ${n}\\b.*\\.xlsx$`, "i").test(f) && !f.startsWith("~$"))
    .map((f) => ({ f, at: fs.statSync(path.join(inDir, f)).mtimeMs }))
    .sort((a, b) => b.at - a.at);
  if (!files.length) fail(`Não achei o Doc ${n} (.xlsx) em ${inDir}.`);
  return path.join(inDir, files[0].f);
}

async function open(file: string) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  return wb;
}

function text(cell: ExcelJS.Cell): string {
  const v = cell.value as unknown;
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { result?: unknown; richText?: { text: string }[]; text?: string };
    if (o.richText)
      return o.richText
        .map((t) => t.text)
        .join("")
        .trim();
    if (o.result !== undefined && o.result !== null && typeof o.result !== "object") return String(o.result).trim();
    return (o.text ?? "").trim();
  }
  return String(v).trim();
}

const filled = (cell: ExcelJS.Cell) => {
  const fill = cell.fill as ExcelJS.FillPattern | undefined;
  return !!fill && fill.type === "pattern" && fill.pattern !== "none";
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const monthOf = (value: string) => {
  const key = nameKey(value).slice(0, 3);
  const i = MONTHS.indexOf(key);
  return i < 0 ? null : i + 1;
};
/** "05", "1º", "10-14" → primeiro dia. */
const dayOf = (value: string) => {
  const match = value.match(/^(\d{1,2})\s*º?/);
  const day = match ? Number(match[1]) : NaN;
  return day >= 1 && day <= 31 ? day : null;
};
const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
const br = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
const isSaturday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 6;

const YOUTH_MARKS: Record<string, string> = {
  OK: "OK",
  F: "F",
  FJ: "FJ",
  "?": "?",
  "-": "-",
  "---": "-",
  "-----": "-",
};
const ADULT_MARKS: Record<string, string> = { SIM: "SIM", NÃO: "NÃO", NAO: "NÃO", "-": "-", "---": "-", "-----": "-" };

const BRANCH_OF_BLOCK: [RegExp, string][] = [
  [/^ALCATEIA/, "lobinho"],
  [/^TROPA ESCOTEIRA/, "escoteiro"],
  [/^TROPA S[ÊE]NIOR/, "senior"],
  [/^CL[ÃA] PIONEIRO/, "pioneiro"],
];

async function main() {
  // Banco ---------------------------------------------------------------------------------------------------------------

  const envFile = path.resolve(import.meta.dirname, "../../.env.local");
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const url = process.env.DATABASE_ADMIN_URL;
  if (!url) fail("sem DATABASE_ADMIN_URL (apps/gestao/.env.local).");
  pool(url);
  const db = ownerDb();
  const groupId = await groupIdByName(db, GROUP_NAME);
  if (!groupId) fail(`grupo "${GROUP_NAME}" não encontrado.`);
  const current = await importState(db, groupId);
  const people = current.people;
  const problems: string[] = [];
  const problem = (summary: string, detail: string) => problems.push(details ? `${summary}: ${detail}` : summary);

  // Jovens: Doc 12 ------------------------------------------------------------------------------------------------------

  const youthRows: string[][] = [];
  {
    const wb = await open(findDoc(12));
    const ws = wb.worksheets[0];
    let year = 0;
    for (let r = 1; r <= 8 && !year; r++)
      ws.getRow(r).eachCell((cell) => {
        const match = text(cell).match(/^(20\d\d)$/);
        if (match && !year) year = Number(match[1]);
      });
    if (!year) fail("Doc 12: não achei o ano no cabeçalho.");

    const unmatched = new Set<string>();
    type Block = { section: string; columns: { col: number; date: string }[]; first: number };
    let block: Block | null = null;
    const blocks: Block[] = [];
    const rowsOf = new Map<Block, number[]>();
    for (let r = 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const head = text(row.getCell(1)).toUpperCase();
      const branch = BRANCH_OF_BLOCK.find(([re]) => re.test(head))?.[1];
      if (branch) {
        const months = ws.getRow(r - 1);
        const columns: { col: number; date: string }[] = [];
        for (let c = 2; c <= ws.columnCount; c++) {
          const day = dayOf(text(row.getCell(c)));
          const month = monthOf(text(months.getCell(c)));
          if (day && month) columns.push({ col: c, date: iso(year, month, day) });
        }
        // cabeçalho de seção: o nome do ramo e as datas na mesma linha (um nome de pessoa não tem datas)
        if (columns.length < 5) {
          if (block) rowsOf.get(block)!.push(r);
          continue;
        }
        const sections = current.sections.filter((s) => s.branch === branch && s.active);
        if (sections.length !== 1)
          fail(`Doc 12: ${sections.length} seções ativas do ramo ${branch} no app (esperava 1).`);
        block = { section: sections[0].name, columns, first: r + 1 };
        blocks.push(block);
        rowsOf.set(block, []);
        for (const { date } of columns)
          if (!isSaturday(date)) problem(`Doc 12: ${br(date)} não é sábado (${sections[0].name})`, br(date));
        continue;
      }
      if (!block) continue;
      if (!head || head.startsWith("PRESENTES") || head.startsWith("LEGENDA")) {
        if (head.startsWith("PRESENTES") || !head) block = head ? null : block;
        continue;
      }
      rowsOf.get(block)!.push(r);
    }

    const youthPeople = people.filter((p) => p.branch !== "adulto");
    const find = (sheetName: string) => {
      const key = nameKey(sheetName);
      const exact = people.filter((p) => nameKey(p.name) === key);
      if (exact.length === 1) return exact[0];
      const tokens = new Set(key.split(" "));
      const loose = youthPeople.filter((p) => {
        const own = nameKey(p.name).split(" ");
        return own.every((t) => tokens.has(t)) || [...tokens].every((t) => own.includes(t));
      });
      return loose.length === 1 ? loose[0] : undefined;
    };

    let marks = 0;
    let off = 0;
    for (const b of blocks) {
      const rowNumbers = rowsOf.get(b)!;
      for (const { col, date } of b.columns) {
        if (!isSaturday(date)) continue;
        const cells = rowNumbers.map((r) => ws.getRow(r).getCell(col));
        const empty = cells.filter((cell) => !text(cell));
        if (cells.length && empty.filter(filled).length >= cells.length * 0.8) {
          youthRows.push(["", "", "", b.section, br(date), "sem atividade"]);
          off++;
        }
      }
      for (const r of rowNumbers) {
        const sheetName = text(ws.getRow(r).getCell(1));
        const person = find(sheetName);
        if (!person) {
          unmatched.add(sheetName);
          continue;
        }
        for (const { col, date } of b.columns) {
          if (!isSaturday(date)) continue;
          const raw = text(ws.getRow(r).getCell(col)).toUpperCase();
          if (!raw) continue;
          const mark = YOUTH_MARKS[/^-+$/.test(raw) ? "-" : raw];
          if (!mark) {
            problem(`Doc 12: marca desconhecida "${raw}" (linha ${r})`, sheetName);
            continue;
          }
          youthRows.push([person.id, person.name, person.birth ? br(person.birth) : "", b.section, br(date), mark]);
          marks++;
        }
      }
    }
    for (const name of unmatched) problem("Doc 12: jovem não encontrado no app", name);
    console.log(`Doc 12 (${year}): ${marks} marcas, ${off} sábados sem atividade, ${unmatched.size} nomes sem par.`);
  }

  // Adultos: Doc 45 -----------------------------------------------------------------------------------------------------

  const adultRows: string[][] = [];
  {
    const wb = await open(findDoc(45));
    const adults = people.filter((p) => p.branch === "adulto");
    const firstName = (name: string) => nameKey(name).split(" ")[0];
    const find = (short: string) => {
      const key = nameKey(short);
      const byNickname = adults.filter((p) => p.nickname && nameKey(p.nickname) === key);
      if (byNickname.length === 1) return { person: byNickname[0] };
      const byName = adults.filter((p) => nameKey(p.name) === key);
      if (byName.length === 1) return { person: byName[0] };
      const byFirst = adults.filter((p) => firstName(p.name) === key);
      if (byFirst.length === 1) return { person: byFirst[0] };
      const active = byFirst.filter((p) => p.active);
      if (active.length === 1) return { person: active[0] };
      return { candidates: byFirst.length };
    };
    /** Rótulo: uma palavra curta fica como sigla (CDE, EPUD); o resto em caixa de título. */
    const labelOf = (raw: string) => {
      const clean = raw.replace(/\s+/g, " ").trim();
      if (!clean) return "";
      const label = /^\S{1,4}$/.test(clean) ? clean.toUpperCase() : displayCase(clean.toLowerCase());
      return label.slice(0, 40);
    };

    for (const ws of wb.worksheets) {
      const sheetYear = ws.name.match(/(20\d\d)/)?.[1];
      if (!sheetYear || !/controle/i.test(ws.name)) continue;
      const year = Number(sheetYear);
      const groups = ws.getRow(6);
      const names = ws.getRow(8);
      const columns: { col: number; person: (typeof people)[number] }[] = [];
      const unmatched: string[] = [];
      for (let c = 4; c <= ws.columnCount; c++) {
        const short = text(names.getCell(c));
        if (!short || /^data$/i.test(text(groups.getCell(c)))) continue;
        const found = find(short);
        if (found.person) columns.push({ col: c, person: found.person });
        else unmatched.push(`${short}${found.candidates ? ` (${found.candidates} adultos com esse nome)` : ""}`);
      }
      let sessions = 0;
      let marks = 0;
      for (let r = 9; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const month = monthOf(text(row.getCell(1)));
        const day = dayOf(text(row.getCell(2)));
        if (!month || !day) continue;
        const date = iso(year, month, day);
        const label = labelOf(text(row.getCell(3)));
        sessions++;
        let any = false;
        for (const { col, person } of columns) {
          const raw = text(row.getCell(col)).toUpperCase();
          if (!raw) continue;
          const mark = ADULT_MARKS[/^-+$/.test(raw) ? "-" : raw];
          if (!mark) {
            problem(`Doc 45 ${year}: marca desconhecida "${raw}" (linha ${r})`, person.name);
            continue;
          }
          adultRows.push([br(date), label, person.id, person.name, person.birth ? br(person.birth) : "", mark]);
          marks++;
          any = true;
        }
        if (!any) adultRows.push([br(date), label, "", "", "", ""]);
      }
      for (const name of unmatched) problem(`Doc 45 ${year}: adulto não encontrado no app`, name);
      console.log(`Doc 45 ${ws.name}: ${sessions} lançamentos, ${marks} marcas, ${unmatched.length} nomes sem par.`);
    }
  }

  // Saída e conferência -------------------------------------------------------------------------------------------------

  fs.mkdirSync(outDir, { recursive: true });
  const files = [
    {
      name: "frequencia-jovens.csv",
      csv: writeImportCsv(["pessoa id", "pessoa", "nascimento", "seção", "sábado", "marca"], youthRows),
    },
    {
      name: "frequencia-adultos.csv",
      csv: writeImportCsv(["data", "lançamento", "pessoa id", "pessoa", "nascimento", "marca"], adultRows),
    },
  ];
  const read = files.map(({ name, csv }) => {
    fs.writeFileSync(path.join(outDir, name), csv);
    const result = readImportFile(name, csv);
    if (!result.file) fail(`${name}: ${result.error}`);
    return result.file;
  });
  const plan = planBatch(read, current, { filhotes: false, today: new Date().toISOString().slice(0, 10) });
  let errors = plan.errors.length;
  for (const file of plan.files) {
    const totals = planTotals(file);
    errors += totals.erro;
    console.log(
      `${file.name}: ${totals.nova} novas, ${totals.atualiza} atualizam, ${totals.igual} iguais, ${totals.erro} com erro` +
        (file.creations.length ? `, ${file.creations.length} lançamentos novos` : ""),
    );
    for (const row of file.rows.filter((r) => r.action === "erro").slice(0, details ? 50 : 10))
      console.log(`  linha ${row.line}: ${details ? `${row.label}: ` : ""}${row.errors.join("; ")}`);
  }
  for (const message of plan.errors) console.log(`  ${message}`);
  if (problems.length) {
    console.log(`\nConferir (${problems.length}, ficaram de fora dos CSV):`);
    for (const message of [...new Set(problems)]) console.log(`  ${message}`);
    if (!details) console.log("  (nomes com --detalhes)");
  }
  console.log(`\nCSV em ${outDir}`);
  await pool().end();
  // nomes sem par e marcas desconhecidas ficam de fora e são avisados; só erro de linha (o /importar recusaria) falha
  return errors ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => fail(error instanceof Error ? error.message : String(error)),
);
