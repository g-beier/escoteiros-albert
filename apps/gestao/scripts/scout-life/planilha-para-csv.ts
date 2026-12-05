import ExcelJS from "exceljs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { todayISO } from "@/lib/associates/model";
import { readImportFile, writeImportCsv } from "@/lib/import/read";
import { nameKey, parseDate } from "@/lib/import/values";

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const COLORS = new Map([
  ["FFFF99", "lobinho"],
  ["8DE38D", "escoteiro"],
  ["D89CB6", "sênior"],
  ["FF8B8B", "pioneiro"],
  ["99CCFF", "adulto"],
  ["D9D9D9", "honorífico"],
]);
const HEADERS = ["pessoa", "tipo", "ramo", "início", "fim", "data", "título", "descrição"] as const;
const FILE = "vida-escoteira.csv";

type Entry = Partial<Record<(typeof HEADERS)[number], string>>;
type Month = { column: number; year: number; month: number; start: string; label: string };
type TimelineCell = Month & { branch?: string; date?: string; text: string; detail: string; borderDate: boolean };

function readMonths(sheet: ExcelJS.Worksheet): Month[] {
  const firstYear = sheet.getRow(1).getCell(8).text.trim();
  if (!/^(19|20)\d{2}$/.test(firstYear)) throw new Error("Ano inicial inválido na célula H1 da aba Resgates.");
  const months: Month[] = [];
  for (let column = 8; column <= sheet.columnCount; column++) {
    const offset = column - 8;
    const month = (offset % 12) + 1;
    const year = Number(firstYear) + Math.floor(offset / 12);
    const yearCell = sheet.getRow(1).getCell(column);
    const monthCell = sheet.getRow(2).getCell(column);
    if (
      (month === 1 && yearCell.text.trim() !== String(year)) ||
      monthCell.text.trim().toUpperCase() !== MONTHS[month - 1]
    )
      throw new Error(`Calendário inesperado em Resgates, coluna ${column}.`);
    const padded = String(month).padStart(2, "0");
    months.push({ column, year, month, start: `${year}-${padded}-01`, label: `${padded}/${year}` });
  }
  return months;
}

function readCell(cell: ExcelJS.Cell, month: Month): TimelineCell {
  const fill = cell.fill;
  const color =
    fill?.type === "pattern" && fill.pattern === "solid" ? fill.fgColor?.argb?.slice(-6).toUpperCase() : undefined;
  const branch = color ? COLORS.get(color) : undefined;
  if (fill && !(fill.type === "pattern" && fill.pattern === "none") && !branch) {
    throw new Error(`Cor sem ramo definido em Resgates!${cell.address} (${color ?? "sem RGB"}).`);
  }
  const text = cell.text.trim();
  const match = /^(\d{1,2})[./](\d{1,2})(?!\d)(.*)$/.exec(text);
  const date =
    match && Number(match[2]) === month.month ? parseDate(`${match[1]}/${match[2]}/${month.year}`).value : undefined;
  const detail = date ? (match?.[3] ?? "").trim().replace(/^[-–]\s*/, "") : "";
  const borderDate = !!date && (!detail || /^\(\d+\)$/.test(detail) || /^(passagem|partida)$/i.test(detail));
  return { ...month, branch, date, text, detail, borderDate };
}

function dayBefore(iso: string) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function convertRow(row: ExcelJS.Row, months: Month[], today: string): Entry[] {
  const cells = months.map((month) => readCell(row.getCell(month.column), month));
  const entries: Entry[] = [];
  for (let i = 0; i < cells.length;) {
    const first = cells[i]!;
    let end = i + 1;
    if (first.branch) {
      while (end < cells.length && cells[end]!.branch === first.branch) end++;
    }
    const last = cells[end - 1]!;
    const next = cells[end];

    if (first.branch === "honorífico") {
      entries.push({ tipo: "anotação", descrição: `Período honorífico: ${first.label} a ${last.label}.` });
    } else if (first.branch) {
      const hasEndDate = end - i > 1 && last.borderDate && last.date && last.date <= today;
      const dateStartsGap = hasEndDate && !next?.branch;
      // O contrato converte o último dia inclusivo para a fronteira exclusiva do período.
      const nextPassage =
        next?.branch && next.branch !== "honorífico" && next.borderDate && next.date && next.date <= today
          ? next.date
          : undefined;
      entries.push({
        tipo: "período",
        ramo: first.branch,
        início: first.borderDate && first.date && first.date <= today ? first.date : first.label,
        fim: nextPassage
          ? dayBefore(nextPassage)
          : dateStartsGap
            ? dayBefore(last.date!)
            : last.start === today.slice(0, 7) + "-01"
              ? ""
              : last.label,
      });
      if (hasEndDate && next?.branch && next.branch !== "honorífico") {
        entries.push({ tipo: "evento", data: last.date, título: "Passagem" });
      }
    }

    for (let j = i; j < end; j++) {
      const cell = cells[j]!;
      if (!cell.text || /^\d+$/.test(cell.text)) continue;
      if (
        first.branch &&
        first.branch !== "honorífico" &&
        cell.borderDate &&
        cell.date! <= today &&
        (j === i || (j === end - 1 && (!next?.branch || next.branch !== "honorífico")))
      )
        continue;
      if (cell.date && !cell.detail) continue;
      entries.push({ tipo: "anotação", descrição: `${cell.label} — ${cell.text}` });
    }
    i = end;
  }
  return entries;
}

async function main() {
  const [sourceArg, outputArg] = process.argv.slice(2);
  if (!sourceArg || !outputArg)
    throw new Error("Uso: npm run scout-life:csv --workspace=@geas/gestao -- <planilha.xlsx> <pasta de saída>");
  const base = process.env.INIT_CWD ?? process.cwd();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(path.resolve(base, sourceArg));
  const sheet = workbook.getWorksheet("Resgates");
  if (!sheet) throw new Error("A planilha precisa ter uma aba Resgates.");

  const today = todayISO();
  const months = readMonths(sheet).filter((month) => month.start <= today);
  const names = new Map<string, number>();
  const entries: Entry[] = [];
  sheet.eachRow((row, index) => {
    if (index < 3) return;
    const person = row.getCell(1).text.trim();
    const facts = convertRow(row, months, today);
    if (!facts.length) return;
    if (!person) throw new Error(`Linha ${index} da aba Resgates tem dados sem pessoa.`);
    const key = nameKey(person);
    if (names.has(key)) throw new Error(`Pessoa repetida nas linhas ${names.get(key)} e ${index} de Resgates.`);
    names.set(key, index);
    entries.push(...facts.map((fact) => ({ pessoa: person, ...fact })));
  });
  if (!entries.length) throw new Error("Nenhum histórico encontrado na aba Resgates.");

  const csv = writeImportCsv(
    [...HEADERS],
    entries.map((row) => HEADERS.map((header) => row[header])),
  );
  const { file, error } = readImportFile(FILE, csv);
  if (!file || error) throw new Error(error ?? "CSV não reconhecido pelo importador.");
  const invalid = file.rows.filter((row) => row.errors.length);
  if (invalid.length) throw new Error(`CSV inválido nas linhas ${invalid.map((row) => row.line).join(", ")}.`);

  const output = path.resolve(base, outputArg);
  await mkdir(output, { recursive: true, mode: 0o700 });
  await writeFile(path.join(output, FILE), csv, { mode: 0o600 });
  console.log(
    `Vida Escoteira: ${names.size} pessoas; ${entries.filter((r) => r.tipo === "período").length} períodos, ${entries.filter((r) => r.tipo === "evento").length} eventos e ${entries.filter((r) => r.tipo === "anotação").length} anotações.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
