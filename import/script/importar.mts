import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { planBatch, planTotals } from "../../apps/gestao/lib/import/plan";
import { readImportFile } from "../../apps/gestao/lib/import/read";
import { responsibleRefLabel } from "../../apps/gestao/lib/import/task-responsibles";
import { FILHOTES_ENABLED } from "../../apps/gestao/lib/features";
import { todayISO } from "../../apps/gestao/lib/associates/model";
import * as imports from "../../apps/gestao/lib/server/import";
import { ownerDb, rows, userDb } from "../../apps/gestao/lib/server/pg/db";
import { pool } from "../../apps/gestao/lib/server/pg/client";

process.loadEnvFile(".env.local");
const adminUrl = process.env.DATABASE_ADMIN_URL;
const url = process.env.DATABASE_URL;
if (![adminUrl, url].every((value) => value && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname))) {
  throw new Error("A importação deste script só pode usar o Postgres local.");
}
const adminPool = pool(adminUrl);
const directory = resolve(import.meta.dirname, "..");
process.umask(0o077);
mkdirSync(resolve(directory, "log"), { recursive: true });
const [mode, ...modules] = process.argv.slice(2);
if (!["preview", "apply"].includes(mode) || !modules.length) throw new Error("Indique preview ou apply e os módulos.");
try {
  const owners = await rows<{ group_id: string; user_id: string }>(
    ownerDb(),
    (sql) => sql`
    select m.group_id, m.user_id from public.memberships m
    join auth.users u on u.id = m.user_id
    where u.email = 'diretoria@escoteirosalbert.com.br'`,
  );
  if (owners.length !== 1) throw new Error("Esperava um único grupo local da conta de Diretoria.");
  const { group_id: groupId, user_id: userId } = owners[0];
  const db = userDb(userId);
  for (const module of modules) {
    const folder = resolve(directory, "output", module);
    const files = readdirSync(folder)
      .filter((name) => name.endsWith(".csv"))
      .map((name) => {
        const result = readImportFile(name, readFileSync(resolve(folder, name), "utf8"));
        if (!result.file || result.error) throw new Error(`Arquivo inválido: ${name}.`);
        return result.file;
      });
    const state = await imports.state(db, groupId);
    // estado das Ações sempre que o lote tiver arquivos delas (pasta actions ou um lote completo)
    const hasTasks = files.some((file) => file.name.startsWith("acoes"));
    if (hasTasks) state.tasks = await imports.tasksState(db, groupId);
    // vínculos dos responsáveis das Ações (texto da planilha → refs), como na prévia de /importar
    const choicesFile = resolve(directory, "input", "acoes-responsaveis.json");
    const responsibleChoices =
      hasTasks && existsSync(choicesFile) ? JSON.parse(readFileSync(choicesFile, "utf8")) : undefined;
    const plan = planBatch(files, state, { filhotes: FILHOTES_ENABLED, today: todayISO(), responsibleChoices });
    writeFileSync(
      resolve(directory, "log", `revisao-${module}-${mode}.json`),
      JSON.stringify(
        {
          errors: plan.errors,
          responsibles: plan.responsibles.map(({ key, source, lines, status, refs, pending }) => ({
            key,
            source,
            lines: lines.length,
            status,
            refs: refs.map((ref) => (state.tasks ? responsibleRefLabel(state.tasks, ref) : ref)),
            pending,
          })),
          files: plan.files.map((file) => ({
            kind: file.kind,
            creations: file.creations,
            totals: planTotals(file),
            rejected: file.rows.filter((row) => row.errors.length).map(({ line, errors }) => ({ line, errors })),
            // campos alterados por linha "atualiza" (sem nomes: só o campo e quantas linhas)
            changedFields: Object.fromEntries(
              [...file.rows.flatMap((row) => (row.changes ?? []).map((change) => change.field))].reduce(
                (count, field) => count.set(field, (count.get(field) ?? 0) + 1),
                new Map<string, number>(),
              ),
            ),
            changeExamples: Object.fromEntries(
              file.rows
                .flatMap((row) => row.changes ?? [])
                .reverse()
                .map((change) => [change.field, `${change.before} → ${change.after}`]),
            ),
          })),
        },
        null,
        2,
      ),
    );
    console.log(module, JSON.stringify(plan.files.map((file) => [file.kind, planTotals(file), file.payload.length])));
    if (plan.errors.length) throw new Error(`Revisão com erros bloqueantes em ${module}.`);
    if (mode === "apply") {
      const saved = await imports.save(db, groupId, plan.files, plan.responsibleAliases);
      console.log("Gravado", module, JSON.stringify(saved));
    }
  }
} finally {
  await adminPool.end();
}
