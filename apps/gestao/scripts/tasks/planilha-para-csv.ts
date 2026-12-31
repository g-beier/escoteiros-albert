// Converte a aba CADASTRO do Doc 04 – Programa de Grupo (copiada como CSV) em acoes-eventos.csv e acoes.csv do
// contrato de importação (docs/importacao.md). Os responsáveis seguem como texto da planilha: a conciliação com áreas e
// pessoas é feita na prévia de /importar (e fica guardada no grupo). Confere a saída com o mesmo leitor da tela.
//
// Uso: npm run tasks:csv --workspace=@geas/gestao -- <CADASTRO.csv> <pasta de saída> [--ano 2027]

import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseCsvRecords } from "@/lib/csv-reader";
import { readImportFile, writeImportCsv } from "@/lib/import/read";
import { nameKey } from "@/lib/import/values";
import { TASK_TITLE_MAX } from "@/lib/tasks/model";

const ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ORGANIZERS: Record<string, string> = {
  grupo: "GEAS",
  geas: "GEAS",
  "cml e entorno": "Comunidade e entorno",
  cml: "Comunidade e entorno",
  distrito: "Distrito",
  regiao: "Região",
  nacional: "Nacional",
  mundial: "Mundial",
  cursos: "Cursos",
};
const COLUMNS = {
  code: "Código",
  part: "Parte",
  responsible: "Responsável",
  title: "Ação / Evento",
  prepTitle: "Título da preparação",
  dateText: "DATA",
  origin: "Indicador / Origem",
  eventDate: "Data do evento",
  prepMonths: "Meses de preparação",
  months: "Meses",
  bySection: "Por seção",
  stage: "Etapa",
  initial: "Valor inicial",
  scope: "Âmbito",
} as const;
type Row = Record<keyof typeof COLUMNS, string> & { line: number };

const EVENT_HEADERS = ["ano", "órgão", "evento", "início", "fim", "código"] as const;
const TASK_HEADERS = [
  "ano",
  "tipo",
  "ação",
  "evento",
  "data do evento",
  "responsáveis",
  "acompanhamento",
  "início",
  "data",
  "data em texto",
  "meses",
  "seções",
  "origem",
  "observação",
  "por",
  "etapas",
  "prazo",
  "código",
] as const;
type TaskOut = Partial<Record<(typeof TASK_HEADERS)[number], string>>;

/** Mês como {ano, mês}: `nov/26`, `jan`, `dez/2026`. */
type Month = { year: number; month: number };
function parseMonth(token: string, year: number): Month | null {
  const [name, yy] = token.trim().toLowerCase().split("/");
  const n = ABBR.indexOf(
    name
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .slice(0, 3),
  );
  if (n < 0) return null;
  const y = yy ? (yy.length === 2 ? 2000 + Number(yy) : Number(yy)) : year;
  return Number.isInteger(y) ? { year: y, month: n + 1 } : null;
}
const monthIndex = (m: Month) => m.year * 12 + m.month - 1;
const fromIndex = (i: number): Month => ({ year: Math.floor(i / 12), month: (i % 12) + 1 });

/** "fev-dez", "jul, dez", "mar, mai-dez", "nov/26-mar", "todos" → meses em ordem, sem repetir. */
function parseMonths(text: string, year: number): Month[] | null {
  if (!text.trim()) return [];
  if (/^tod[oa]s?$/i.test(text.trim())) return Array.from({ length: 12 }, (_, i) => ({ year, month: i + 1 }));
  const out = new Map<number, Month>();
  for (const part of text
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean)) {
    const [a, b = a] = part.split(/\s*[-–]\s*/);
    const from = parseMonth(a, year);
    // "dez/26-fev": o fim sem ano é do ano do plano
    const to = parseMonth(b, year);
    if (!from || !to || monthIndex(to) < monthIndex(from)) return null;
    for (let i = monthIndex(from); i <= monthIndex(to); i++) out.set(i, fromIndex(i));
  }
  return [...out.keys()].sort((x, y) => x - y).map((i) => out.get(i)!);
}

/** Trechos contínuos de meses: [fev..jun], [ago..dez]. */
function runs(months: Month[]): Month[][] {
  const out: Month[][] = [];
  for (const m of months) {
    const last = out.at(-1);
    if (last && monthIndex(m) === monthIndex(last.at(-1)!) + 1) last.push(m);
    else out.push([m]);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");
const firstDay = (m: Month) => `01/${pad(m.month)}/${m.year}`;
const monthText = (m: Month, year: number) =>
  `${ABBR[m.month - 1]}${m.year === year ? "" : `/${String(m.year).slice(2)}`}`;
const rangeText = (run: Month[], year: number) =>
  run.length === 1 ? monthText(run[0], year) : `${monthText(run[0], year)}-${monthText(run.at(-1)!, year)}`;

/** "18.01.2027" → "18/01/2027". */
function eventDate(text: string): string | null {
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text.trim());
  return m ? `${pad(Number(m[1]))}/${pad(Number(m[2]))}/${m[3]}` : null;
}
const iso = (br: string) => br.split("/").reverse().join("-");

/** Último dia pelo texto de DATA ("16–17.01", "29.4-20.5", "30-02.11"), quando depois do início. */
function eventEnd(dateText: string, start: string): string | null {
  const m = /^(\d{1,2})(?:\.(\d{1,2}))?\s*[–-]\s*(\d{1,2})\.(\d{1,2})\b/.exec(dateText.trim());
  if (!m) return null;
  const [d, mo, y] = start.split("/").map(Number);
  let year = y;
  if (Number(m[4]) < mo) year += 1;
  const end = `${pad(Number(m[3]))}/${pad(Number(m[4]))}/${year}`;
  void d;
  return iso(end) > iso(start) ? end : null;
}

/** "(069-070-071; 085)" → "069-070-071; 085"; "(calendário)" → "Calendário"; "Doc01" fica; "(???)", "(outros)" saem. */
function origins(text: string): string {
  const names: Record<string, string> = { calendario: "Calendário" };
  return text
    .split(";")
    .map((p) =>
      p
        .trim()
        .replace(/^\(|\)$/g, "")
        .trim(),
    )
    .filter((p) => p && !/^\?+$/.test(p) && nameKey(p) !== "outros")
    .map((p) => names[nameKey(p)] ?? p)
    .join("; ");
}

/** Título até `max`: acima disso, a primeira frase vai para o título e o texto todo para a observação. */
function splitTitle(text: string, max: number): { title: string; notes: string } | { error: string } {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= max) return { title: clean, notes: "" };
  const first = /^(.+?)[.!?](\s|$)/.exec(clean)?.[1]?.trim();
  if (first && first.length <= max) return { title: first, notes: clean };
  // frase única longa: corta na palavra, com reticências (o texto inteiro fica na observação)
  const cut = clean.slice(0, max - 1).replace(/[\s,;:–-]+\S*$/, "");
  return { title: `${cut}…`, notes: clean };
}

async function main() {
  const args = process.argv.slice(2);
  const yearArg = args.indexOf("--ano");
  const year = yearArg >= 0 ? Number(args[yearArg + 1]) : 2027;
  const [sourceArg, outputArg] = yearArg >= 0 ? args.filter((_, i) => i !== yearArg && i !== yearArg + 1) : args;
  if (!sourceArg || !outputArg || !Number.isInteger(year))
    throw new Error("Uso: npm run tasks:csv --workspace=@geas/gestao -- <CADASTRO.csv> <pasta de saída> [--ano 2027]");
  const base = process.env.INIT_CWD ?? process.cwd();
  const text = (await readFile(path.resolve(base, sourceArg), "utf8")).replace(/^﻿/, "");
  const delimiter = text.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
  const [header, ...records] = parseCsvRecords(text, delimiter);
  const index = Object.fromEntries(
    Object.entries(COLUMNS).map(([key, name]) => [key, header.findIndex((h) => h.trim() === name)]),
  ) as Record<keyof typeof COLUMNS, number>;
  const missing = Object.entries(index).filter(([, i]) => i < 0);
  if (missing.length)
    throw new Error(
      `Colunas ausentes no CADASTRO: ${missing.map(([k]) => COLUMNS[k as keyof typeof COLUMNS]).join(", ")}.`,
    );
  const rows: Row[] = records
    .map((record, i) => ({
      line: i + 2,
      ...(Object.fromEntries(Object.entries(index).map(([key, col]) => [key, (record[col] ?? "").trim()])) as Record<
        keyof typeof COLUMNS,
        string
      >),
    }))
    .filter((row) => row.code || row.title);

  const errors: string[] = [];
  const fail = (row: Row, message: string) => errors.push(`linha ${row.line} (${row.code || row.title}): ${message}`);
  const events: string[][] = [];
  const tasks: TaskOut[] = [];
  const eventByTitle = new Map<string, { date: string; organizer: string }[]>();
  const counts = { datas: 0, apoios: 0, mes: 0, continuas: 0, semData: 0, etapas: 0, iniciais: 0, semPreparacao: 0 };

  // eventos primeiro (as ações de apoio apontam para eles)
  for (const row of rows.filter((r) => nameKey(r.part) === "datas" && r.scope)) {
    counts.datas++;
    const organizer = ORGANIZERS[nameKey(row.scope)];
    const date = eventDate(row.eventDate);
    if (!organizer) fail(row, `Âmbito "${row.scope}" sem órgão conhecido`);
    if (!date) fail(row, `Data do evento "${row.eventDate}" não reconhecida (dd.mm.aaaa)`);
    if (!organizer || !date) continue;
    const title = row.title.replace(/\s+/g, " ").trim();
    if (title.length > 120) fail(row, "nome do evento com mais de 120 letras");
    events.push([String(year), organizer, title, date, eventEnd(row.dateText, date) ?? "", row.code]);
    const list = eventByTitle.get(nameKey(title)) ?? [];
    list.push({ date, organizer });
    eventByTitle.set(nameKey(title), list);
    const prep = parseMonths(row.prepMonths, year);
    if (prep === null) {
      fail(row, `Meses de preparação "${row.prepMonths}" não reconhecidos`);
      continue;
    }
    if (!prep.length) {
      counts.semPreparacao++;
      continue;
    }
    const named = splitTitle(row.prepTitle || `Preparação – ${title}`, TASK_TITLE_MAX);
    if ("error" in named) {
      fail(row, named.error);
      continue;
    }
    if (row.initial) counts.iniciais++;
    tasks.push({
      ano: String(year),
      tipo: "evento",
      ação: named.title,
      evento: title,
      "data do evento": date,
      responsáveis: row.responsible,
      início: firstDay(prep[0]),
      "data em texto": row.dateText,
      origem: origins(row.origin),
      observação: named.notes,
      código: row.code,
    });
  }
  const sameName = (title: string) => (eventByTitle.get(nameKey(title))?.length ?? 0) > 1;
  for (const task of tasks) if (task.evento && !sameName(task.evento)) task["data do evento"] = "";

  // ações (linhas com o mesmo código são as etapas de uma ação só)
  const byCode = new Map<string, Row[]>();
  for (const row of rows.filter((r) => !(nameKey(r.part) === "datas" && r.scope))) {
    const list = byCode.get(row.code) ?? [];
    list.push(row);
    byCode.set(row.code, list);
  }
  for (const [code, group] of byCode) {
    const row = group[0];
    const part = nameKey(row.part);
    if (!code) fail(row, "sem Código (rode Programa de Grupo → Atualizar acompanhamento na planilha)");
    const named = splitTitle(row.title, TASK_TITLE_MAX);
    if ("error" in named) {
      fail(row, named.error);
      continue;
    }
    if (group.some((r) => r.initial)) counts.iniciais++;
    const common: TaskOut = {
      ano: String(year),
      ação: named.title,
      responsáveis: row.responsible,
      "data em texto": row.dateText,
      origem: origins(row.origin),
      observação: named.notes,
      por: nameKey(row.bySection) === "sim" ? "seção" : "grupo",
      seções: nameKey(row.bySection) === "sim" ? "todas" : "",
      código: code,
    };

    if (part === "datas") {
      // apoio de seção a um evento de outro órgão ("Apoio da Tropa Escoteira – Feijoada")
      counts.apoios++;
      const date = eventDate(row.eventDate);
      const target = row.title.replace(/^apoio d[aoe]s?\s+[^–—-]+[–—-]\s*/i, "").trim();
      const found = eventByTitle.get(nameKey(target));
      if (!date) fail(row, `Data do evento "${row.eventDate}" não reconhecida`);
      if (!found?.length) fail(row, `evento "${target}" não está no CADASTRO`);
      if (!date || !found?.length) continue;
      tasks.push({
        ...common,
        tipo: "ação do mês",
        evento: target,
        "data do evento": found.length > 1 ? date : "",
        data: date,
        prazo: "no mês",
      });
      continue;
    }

    const months = parseMonths(row.months, year);
    if (months === null || (!months.length && part !== "datas")) {
      fail(row, `Meses "${row.months}" não reconhecidos`);
      continue;
    }
    if (part === "acoes por mes" || part === "continuas") {
      if (part === "acoes por mes" && months.length === 1) {
        counts.mes++;
        tasks.push({ ...common, tipo: "ação do mês", data: firstDay(months[0]), prazo: "no mês" });
        continue;
      }
      counts.continuas++;
      const outside = months.filter((m) => m.year !== year);
      if (outside.length) fail(row, `contínua com meses fora de ${year} (${row.months})`);
      tasks.push({ ...common, tipo: "contínua", meses: months.map((m) => String(m.month)).join(";") });
      continue;
    }
    if (part === "sem data fixa") {
      counts.semData++;
      const staged = group.some((r) => r.stage);
      const segments = staged
        ? group.flatMap((r) => {
            const ms = parseMonths(r.months, year);
            if (!ms?.length) {
              fail(r, `Meses "${r.months}" da etapa não reconhecidos`);
              return [];
            }
            const parts = runs(ms);
            const label = (r.stage || "Etapa").slice(0, parts.length > 1 ? 30 : 40);
            return parts.map((run) => ({
              label: parts.length > 1 ? `${label} (${rangeText(run, year)})` : label,
              run,
            }));
          })
        : // uma vez = meses do ano do plano; vários trechos (ou meses do ano anterior) viram etapas, uma marca em cada
          runs(months).length > 1 || months.some((m) => m.year !== year)
          ? runs(months).map((run) => ({ label: rangeText(run, year), run }))
          : [];
      if (segments.length) {
        counts.etapas++;
        tasks.push({
          ...common,
          tipo: "sem data fixa",
          acompanhamento: "por etapas",
          etapas: segments.map((s) => `${s.label}: ${rangeText(s.run, year)}`).join("; "),
        });
      } else {
        tasks.push({
          ...common,
          tipo: "sem data fixa",
          acompanhamento: "uma vez",
          meses: months.map((m) => String(m.month)).join(";"),
        });
      }
      continue;
    }
    fail(row, `Parte "${row.part}" desconhecida`);
  }
  if (errors.length) throw new Error(`CADASTRO com ${errors.length} problema(s):\n${errors.join("\n")}`);

  const outputs: [string, string][] = [
    ["acoes-eventos.csv", writeImportCsv(EVENT_HEADERS, events)],
    [
      "acoes.csv",
      writeImportCsv(
        TASK_HEADERS,
        tasks.map((t) => TASK_HEADERS.map((h) => t[h] ?? "")),
      ),
    ],
  ];
  for (const [name, csv] of outputs) {
    const { file, error } = readImportFile(name, csv);
    if (!file || error) throw new Error(`${name}: ${error ?? "não reconhecido pelo importador"}`);
    const invalid = file.rows.filter((r) => r.errors.length);
    if (invalid.length)
      throw new Error(`${name} inválido:\n${invalid.map((r) => `linha ${r.line}: ${r.errors.join("; ")}`).join("\n")}`);
  }
  const output = path.resolve(base, outputArg);
  await mkdir(output, { recursive: true, mode: 0o700 });
  for (const [name, csv] of outputs) await writeFile(path.join(output, name), csv, { mode: 0o600 });
  const responsibles = new Set(rows.map((r) => r.responsible).filter(Boolean));
  console.log(
    `Ações ${year}: ${events.length} eventos (${counts.semPreparacao} sem preparação); ${tasks.length} ações ` +
      `(${tasks.length - counts.apoios - counts.mes - counts.continuas - counts.semData} de evento, ${counts.apoios} apoios a eventos, ` +
      `${counts.mes} do mês, ${counts.continuas} contínuas, ${counts.semData} sem data fixa, ${counts.etapas} por etapas); ` +
      `${responsibles.size} textos de responsável (vinculados por nome na prévia); ` +
      `${counts.iniciais} valores iniciais ignorados (marcas não entram pelo CSV).`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
