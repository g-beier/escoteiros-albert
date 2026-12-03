import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { todayISO } from "../../apps/gestao/lib/associates/model";
import { FILHOTES_ENABLED } from "../../apps/gestao/lib/features";
import { planBatch, planTotals } from "../../apps/gestao/lib/import/plan";
import { readImportFile, writeImportCsv } from "../../apps/gestao/lib/import/read";
import * as imports from "../../apps/gestao/lib/server/import";
import { ownerDb, rows, userDb } from "../../apps/gestao/lib/server/pg/db";
import { pool } from "../../apps/gestao/lib/server/pg/client";
import { savePlan } from "../../apps/gestao/lib/server/tasks/catalog";

process.loadEnvFile(".env.local");
const adminUrl = process.env.DATABASE_ADMIN_URL;
if (
  ![adminUrl, process.env.DATABASE_URL].every(
    (value) => value && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname),
  )
) {
  throw new Error("Este script só pode usar o Postgres local.");
}
const mode = process.argv[2];
if (mode !== "preview" && mode !== "apply") throw new Error("Indique preview ou apply.");
const local = resolve(import.meta.dirname, "..");
const folder = resolve(local, "output", "actions");
process.umask(0o077);
mkdirSync(folder, { recursive: true });
const source = JSON.parse(readFileSync(resolve(local, "input/cadastro-2027.json"), "utf8")).rows as string[][];
function item(code: string) {
  const row = source.find((entry) => entry[0] === code);
  if (!row) throw new Error(`Código ausente no cadastro de 2027: ${code}`);
  return {
    title: String(row[5]),
    preparation: String(row[6]),
    date: String(row[9]),
    origins: String(row[8]).match(/\d{3}/g)?.join("; ") ?? "",
  };
}
const events = [
  { code: "d10B", end: "2027-01-17", startTracking: "2026-11-01" },
  { code: "d14J", end: "", startTracking: "2026-12-01" },
];
const calendar = writeImportCsv(
  ["ano", "órgão", "evento", "início", "fim"],
  events.map((event) => {
    const action = item(event.code);
    return ["2027", "GEAS", action.title, action.date, event.end];
  }),
);
const admin = pool(adminUrl);
try {
  const owners = await rows<{ group_id: string; user_id: string }>(
    ownerDb(),
    (sql) => sql`
    select m.group_id, m.user_id from public.memberships m join auth.users u on u.id = m.user_id
    where u.email = 'diretoria@escoteirosalbert.com.br'`,
  );
  if (owners.length !== 1) throw new Error("Esperava um único grupo local da conta de Diretoria.");
  const { group_id: groupId, user_id: userId } = owners[0];
  const db = userDb(userId);
  const state = await imports.state(db, groupId);
  state.tasks = await imports.tasksState(db, groupId);
  const sections = state.sections
    .filter((section) => section.active && section.branch !== "adulto")
    .map((section) => section.name)
    .join("; ");
  if (!sections) throw new Error("Cadastre as seções do grupo antes de importar a amostra.");
  const headers = [
    "ano",
    "tipo",
    "ação",
    "evento",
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
  ];
  const fullYear = "1;2;3;4;5;6;7;8;9;10;11;12";
  const fromFebruary = "2;3;4;5;6;7;8;9;10;11;12";
  const tasks: string[][] = events.map((event) => {
    const action = item(event.code);
    return [
      "2027",
      "evento",
      action.preparation,
      action.title,
      "DME",
      "mensal",
      event.startTracking,
      "",
      "",
      "",
      "",
      action.origins,
      "",
      "grupo",
      "",
      "",
    ];
  });
  const otherActions = [
    ["cont7", "contínua", "DF", "todo mês do ano", "", "", "Sempre", fullYear, "", "", "grupo", "", ""],
    [
      "cont17",
      "contínua",
      "DME; chefias",
      "todo mês do ano",
      "",
      "",
      "Semanalmente, a partir de fevereiro",
      fromFebruary,
      "",
      "",
      "grupo",
      "",
      "",
    ],
    [
      "cont22",
      "contínua",
      "DME; chefias",
      "todo mês do ano",
      "",
      "",
      "Antes de cada atividade",
      fullYear,
      "",
      "Os jovens participam com as chefias e a DME, conforme o Doc 02.",
      "grupo",
      "",
      "",
    ],
    ["acomp", "contínua", "DME", "mensal", "2027-01-01", "2027-12-31", "Mensalmente", "", "", "", "grupo", "", ""],
    [
      "inv",
      "pontual",
      "chefias",
      "uma vez",
      "2027-01-01",
      "2027-04-30",
      "Até abril",
      "",
      sections,
      "A atualização do inventário é feita pelas chefias com os jovens.",
      "seção",
      "",
      "até",
    ],
    ["pfa", "pontual", "DME", "uma vez", "2027-01-01", "2027-01-31", "Janeiro", "", "", "", "grupo", "", "no mês"],
    [
      "sdf34",
      "sem data fixa",
      "chefias",
      "por etapas",
      "",
      "",
      "Aplicação e revisão a cada ciclo",
      "",
      sections,
      "Os combinados são construídos com os jovens. Meses das etapas conforme a grade do Programa de Grupo.",
      "seção",
      "Aplicação: fev-nov; Revisão de julho: jul; Revisão de dezembro: dez",
      "",
    ],
    [
      "sdf166",
      "sem data fixa",
      "DME",
      "uma vez",
      "2027-01-01",
      "2027-06-30",
      "Primeiro semestre",
      "",
      "",
      "",
      "grupo",
      "",
      "até",
    ],
  ];
  for (const [
    code,
    kind,
    responsible,
    cadence,
    start,
    due,
    dueText,
    months,
    divisions,
    note,
    unit,
    stages,
    dueKind,
  ] of otherActions) {
    const { title, origins } = item(code);
    tasks.push([
      "2027",
      kind,
      title,
      "",
      responsible,
      cadence,
      start,
      due,
      dueText,
      months,
      divisions,
      origins,
      note,
      unit,
      stages,
      dueKind,
    ]);
  }
  const sources = [
    ["acoes-eventos.csv", calendar],
    ["acoes.csv", writeImportCsv(headers, tasks)],
  ];
  const files = sources.map(([name, csv]) => {
    writeFileSync(resolve(folder, name), csv, { mode: 0o600 });
    const result = readImportFile(name, csv);
    if (result.error || !result.file) throw new Error(result.error ?? name);
    return result.file;
  });
  const existing = state.tasks.plans.find((plan) => plan.year === 2027);
  const options = { filhotes: FILHOTES_ENABLED, today: todayISO() };
  function checkPlan() {
    const plan = planBatch(files, state, options);
    console.log(mode, JSON.stringify(plan.files.map((file) => [file.kind, planTotals(file)])));
    const errors = [
      ...plan.errors,
      ...plan.files.flatMap((file) =>
        file.rows.flatMap((row) => row.errors.map((error) => `${file.kind} linha ${row.line}: ${error}`)),
      ),
    ];
    if (errors.length) throw new Error(errors.join("\n"));
    return plan;
  }
  if (!existing) state.tasks.plans.push({ id: "00000000-0000-4000-8000-000000000027", year: 2027 });
  const planned = checkPlan();
  if (mode === "apply") {
    if (!existing) {
      await savePlan(db, groupId, {
        id: null,
        year: 2027,
        title: "Programa de Grupo 2027",
        startsOn: "2026-11-01",
        status: "rascunho",
        notes: "",
      });
      state.tasks = await imports.tasksState(db, groupId);
    }
    const saved = await imports.save(db, groupId, existing ? planned.files : checkPlan().files);
    console.log("Gravado", JSON.stringify(saved));
    state.tasks = await imports.tasksState(db, groupId);
    const verified = checkPlan();
    if (verified.files.some((file) => file.payload.length))
      throw new Error("A conferência ainda encontrou alterações.");
  }
} finally {
  await admin.end();
}
