/**
 * Confere se o "Exportar tudo" leva 100% dos dados (lib/import/coverage.ts). No banco LOCAL:
 *   1. exporta todos os arquivos do ZIP do grupo, como o Administrador de todos os módulos;
 *   2. cria um banco vazio no mesmo servidor (geas_export_check), aplica o schema e cria o grupo;
 *   3. importa os arquivos ali, como a tela Importar (lê, planeja e grava num envio só);
 *   4. compara as duas bases tabela por tabela, ignorando quem/quando gravou e a revisão.
 *
 *   npm run export:check --workspace=@geas/gestao [-- --grupo "<nome>"] [--manter] [--detalhes]
 *
 * Os dados nunca saem da máquina. Por padrão a saída mostra só tabelas, colunas e contagens; `--detalhes` mostra os
 * valores divergentes (podem ter nomes: não cole em lugar nenhum). `--manter` deixa o banco de destino para inspecionar.
 * `--tabela public.x` mostra só essa tabela, com os valores divergentes.
 * Sai com código 1 se faltar tabela na lista de cobertura, se a importação recusar algo ou se algum dado divergir.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres, { type Sql } from "postgres";
import { todayISO } from "@/lib/associates/model";
import { FILHOTES_ENABLED } from "@/lib/features";
import { fileSpec } from "@/lib/import/contract";
import { COVERAGE, GROUP_SCOPE, IGNORED_COLUMNS, schemaTables } from "@/lib/import/coverage";
import { EXPORTABLE } from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { readImportFile, type ReadFile } from "@/lib/import/read";
import { ExportSource, exportCsv, save, state, tasksState } from "@/lib/server/import";
import { pool } from "@/lib/server/pg/client";
import { userDb } from "@/lib/server/pg/db";

const root = resolve(__dirname, "..");
const envFile = resolve(root, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const GROUP_NAME = option("--grupo") ?? "Grupo Escoteiro Albert Schweitzer";
const KEEP = flag("--manter");
const ONLY = option("--tabela");
const DETAILS = flag("--detalhes") || Boolean(ONLY);
const TARGET = "geas_export_check";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} não configurada (rode npm run infra:start).`);
  return value;
}

const adminUrl = required("DATABASE_ADMIN_URL");
const appUrl = required("DATABASE_URL");
for (const url of [adminUrl, appUrl])
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
    throw new Error("export:check só roda no banco local (cria e apaga um banco no servidor).");

const withDatabase = (url: string, database: string) => {
  const next = new URL(url);
  next.pathname = `/${database}`;
  return next.toString();
};
const connect = (url: string) => postgres(url, { max: 1, onnotice: () => {} });
/** Sem valores entre aspas (nomes) na saída padrão. */
const mask = (text: string) => (DETAILS ? text : text.replace(/"[^"]*"|“[^”]*”/g, '"…"'));

type Who = { groupId: string; userId: string; email: string };

async function personWithEverything(sql: Sql, groupName: string): Promise<Who> {
  const [group] = await sql<{ id: string }[]>`select id from public.groups where name = ${groupName}`;
  if (!group) throw new Error(`Grupo não encontrado: ${groupName} (use --grupo).`);
  const [user] = await sql<{ id: string; email: string }[]>`
    select u.id, u.email from public.memberships m join auth.users u on u.id = m.user_id
    where m.group_id = ${group.id} and not exists (select 1 from public.permissions p
      where p.code <> 'associados:ver-minha-secao' and not exists (select 1 from public.membership_permissions mp
        where mp.group_id = m.group_id and mp.user_id = m.user_id and mp.permission = p.code))
    order by u.email limit 1`;
  if (!user) throw new Error("O grupo precisa de alguém com todas as permissões.");
  return { groupId: group.id, userId: user.id, email: user.email };
}

/** O pool do app é um por processo: fecha o da origem antes de abrir o do destino. */
async function switchPool(url: string) {
  await pool().end();
  delete (globalThis as { geasSql?: Sql }).geasSql;
  pool(url);
}

async function exportAll(who: Who) {
  const source = new ExportSource(userDb(who.userId), who.groupId);
  const files: { name: string; text: string }[] = [];
  for (const kind of EXPORTABLE) files.push({ name: fileSpec(kind).file, text: await exportCsv(source, kind) });
  return files;
}

async function createTarget(email: string): Promise<Who> {
  const server = connect(withDatabase(adminUrl, "postgres"));
  try {
    await server.unsafe(`drop database if exists ${TARGET} with (force)`);
    await server.unsafe(`create database ${TARGET}`);
  } finally {
    await server.end();
  }
  const targetAdmin = withDatabase(adminUrl, TARGET);
  execFileSync(process.execPath, [resolve(root, "scripts/db.mjs"), "init"], {
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, DATABASE_ADMIN_URL: targetAdmin, APP_DB_ROLE: new URL(appUrl).username },
  });
  const sql = connect(targetAdmin);
  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users(email) values (${email}) on conflict (email) do nothing`;
      await tx`select public.admin_bootstrap_group(${email}, ${GROUP_NAME})`;
    });
    return await personWithEverything(sql, GROUP_NAME);
  } finally {
    await sql.end();
  }
}

async function importAll(who: Who, files: { name: string; text: string }[]) {
  const read: ReadFile[] = [];
  for (const { name, text } of files) {
    const result = readImportFile(name, text);
    if (result.error || !result.file) throw new Error(`${name}: ${mask(result.error ?? "não foi possível ler")}`);
    read.push(result.file);
  }
  const db = userDb(who.userId);
  const current = await state(db, who.groupId);
  current.tasks = await tasksState(db, who.groupId);
  const plan = planBatch(read, current, {
    filhotes: FILHOTES_ENABLED,
    today: todayISO(),
    sectionChoices: {},
    categoryChoices: {},
    responsibleChoices: {},
  });
  const rowErrors = plan.files.flatMap((file) =>
    file.rows.flatMap((row) => row.errors.map((error) => `${fileSpec(file.kind).file} linha ${row.line}: ${error}`)),
  );
  const errors = [...plan.errors, ...rowErrors];
  if (errors.length) {
    console.log(`✗ A importação recusaria ${errors.length} linha(s):`);
    for (const error of errors.slice(0, 40)) console.log(`  - ${mask(error)}`);
    if (errors.length > 40) console.log(`  … e mais ${errors.length - 40}.`);
  }
  await save(db, who.groupId, plan.files, plan.responsibleAliases);
  return errors.length;
}

// ── Comparação ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>;
/** Colunas, chave primária, colunas que apontam para usuários e chaves estrangeiras de uma coluna (coluna → tabela). */
type TableInfo = { columns: string[]; key: string[]; userColumns: string[]; refs: Map<string, string> };

async function tableInfo(sql: Sql, table: string): Promise<TableInfo> {
  const columns = (
    await sql<{ name: string }[]>`
      select attname as name from pg_attribute
      where attrelid = ${table}::regclass and attnum > 0 and not attisdropped order by attnum`
  ).map((row) => row.name);
  const key = (
    await sql<{ name: string }[]>`
      select a.attname as name from pg_index i
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = ${table}::regclass and i.indisprimary order by array_position(i.indkey, a.attnum)`
  ).map((row) => row.name);
  // sem chave primária (training_lines), vale a restrição de unicidade
  if (!key.length)
    key.push(
      ...(
        await sql<{ name: string }[]>`
          select a.attname as name from (select conkey from pg_constraint where conrelid = ${table}::regclass
            and contype = 'u' order by conname limit 1) c
          cross join lateral unnest(c.conkey) with ordinality k(num, place)
          join pg_attribute a on a.attrelid = ${table}::regclass and a.attnum = k.num order by k.place`
      ).map((row) => row.name),
    );
  // em chaves compostas ((group_id, x) → (group_id, id), (x, ramo) → (id, ramo)) vale a coluna que aponta para o id
  const fks = await sql<{ name: string; ref: string }[]>`
    select a.attname as name, c.confrelid::regclass::text as ref from pg_constraint c
    cross join lateral unnest(c.conkey, c.confkey) as k(local, remote)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.local
    join pg_attribute r on r.attrelid = c.confrelid and r.attnum = k.remote
    where c.conrelid = ${table}::regclass and c.contype = 'f' and (r.attname = 'id' or cardinality(c.conkey) = 1)`;
  const qualified = (ref: string) => (ref.includes(".") ? ref : `public.${ref}`);
  const userColumns = fks.filter((fk) => qualified(fk.ref) === "auth.users").map((fk) => fk.name);
  const refs = new Map(
    fks
      .filter((fk) => !["auth.users", "public.groups"].includes(qualified(fk.ref)))
      .map((fk) => [fk.name, qualified(fk.ref)] as const),
  );
  return { columns, key, userColumns, refs };
}

async function groupRows(sql: Sql, table: string, info: TableInfo, groupId: string): Promise<Row[]> {
  const scope = GROUP_SCOPE[table];
  const query = info.columns.includes("group_id")
    ? `select to_jsonb(t) as j from ${table} t where t.group_id = $1`
    : scope
      ? `select to_jsonb(t) as j from ${table} t where t.${scope.column} in (select id from ${scope.parent} where group_id = $1)`
      : null;
  if (!query) throw new Error(`${table}: sem group_id nem regra em GROUP_SCOPE (lib/import/coverage.ts).`);
  return (await sql.unsafe<{ j: Row }[]>(query, [groupId])).map((row) => row.j);
}

/** Troca a posição pela ordem dentro do grupo (0, 1, 2…): compara a ordem, não os números. */
function rankColumn(rows: Row[], column: string, within: readonly string[]) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = within.map((c) => JSON.stringify(row[c])).join("|");
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  for (const list of groups.values())
    list
      .sort((x, y) => Number(x[column]) - Number(y[column]))
      .forEach((row, index) => {
        row[column] = index;
      });
}

/** Espaço não separável (o "R$ 1,00" do Intl) e o espaço comum são o mesmo texto: o CSV não guarda a diferença. */
const sameText = (value: unknown) => (typeof value === "string" ? value.replace(/[\u00a0\u202f]/g, " ") : value);

/** Origem → destino dos ids de cada tabela: os ids preservados casam direto; os outros, pelo conteúdo. */
type IdMap = Map<string, Map<string, string>>;

type Loaded = { table: string; info: TableInfo; skip: Set<string>; source: Row[]; target: Row[] };

/** Ordem em que as referências já estão casadas: pais antes dos filhos (autorreferência resolve em passadas). */
function dependencyOrder(loaded: Loaded[]) {
  const pending = new Map(loaded.map((entry) => [entry.table, entry]));
  const ordered: Loaded[] = [];
  while (pending.size) {
    const ready = [...pending.values()].filter((entry) =>
      [...entry.info.refs.values()].every((ref) => ref === entry.table || !pending.has(ref)),
    );
    const next = ready.length ? ready : [pending.values().next().value!];
    for (const entry of next) {
      ordered.push(entry);
      pending.delete(entry.table);
    }
  }
  return ordered;
}

type Diff = { missing: number; extra: number; changed: Map<string, number> };

function matchTable(entry: Loaded, ids: IdMap) {
  const { table, info, skip } = entry;
  const compared = info.columns.filter((column) => !skip.has(column));
  const valueOf = (row: Row, column: string, side: "source" | "target") => {
    const value = sameText(row[column] ?? null);
    const ref = info.refs.get(column);
    if (side === "target" || value === null || !ref) return JSON.stringify(value);
    const mapped = ids.get(ref)?.get(String(value));
    return JSON.stringify(mapped ?? `?${String(value)}`);
  };
  const signature = (row: Row, side: "source" | "target", columns: string[]) =>
    columns.map((column) => valueOf(row, column, side)).join("\u0001");
  const diff: Diff = { missing: 0, extra: 0, changed: new Map() };
  const samples: string[] = [];
  const pairs: [Row, Row][] = [];
  const hasId = info.columns.includes("id");
  let source = entry.source;
  let target = entry.target;

  if (hasId) {
    const map = ids.get(table) ?? new Map<string, string>();
    ids.set(table, map);
    // 1. ids preservados
    const targetById = new Map(target.map((row) => [String(row.id), row]));
    const rest: Row[] = [];
    for (const row of source) {
      const other = targetById.get(String(row.id));
      if (other) {
        pairs.push([row, other]);
        map.set(String(row.id), String(other.id));
        targetById.delete(String(row.id));
      } else rest.push(row);
    }
    source = rest;
    target = [...targetById.values()];
    // 2. pelo conteúdo (sem o id), em passadas enquanto a autorreferência casar mais linhas
    const content = compared.filter((column) => column !== "id");
    for (let progress = true; progress && source.length && target.length;) {
      progress = false;
      const pool = new Map<string, Row[]>();
      for (const row of target) {
        const sig = signature(row, "target", content);
        pool.set(sig, [...(pool.get(sig) ?? []), row]);
      }
      const left: Row[] = [];
      for (const row of source) {
        const candidates = pool.get(signature(row, "source", content));
        const other = candidates?.shift();
        if (!other) {
          left.push(row);
          continue;
        }
        progress = true;
        pairs.push([row, other]);
        map.set(String(row.id), String(other.id));
      }
      const used = new Set(pairs.map(([, other]) => other));
      source = left;
      target = target.filter((row) => !used.has(row));
    }
  } else {
    const keyColumns = info.key.filter((column) => column !== "group_id");
    const keyOf = (row: Row, side: "source" | "target") =>
      keyColumns.length ? signature(row, side, keyColumns) : "grupo";
    const targetByKey = new Map(target.map((row) => [keyOf(row, "target"), row]));
    const rest: Row[] = [];
    for (const row of source) {
      const other = targetByKey.get(keyOf(row, "source"));
      if (other) {
        pairs.push([row, other]);
        targetByKey.delete(keyOf(row, "source"));
      } else rest.push(row);
    }
    source = rest;
    target = [...targetByKey.values()];
  }

  const note = (row: Row, other: Row, columns: string[]) => {
    for (const column of columns) {
      diff.changed.set(column, (diff.changed.get(column) ?? 0) + 1);
      if (DETAILS && (!ONLY || ONLY === table) && samples.length < 8)
        samples.push(`${column}: ${valueOf(row, column, "source")} → ${valueOf(other, column, "target")}`);
    }
  };
  const differing = (row: Row, other: Row) =>
    compared.filter((column) => column !== "id" && valueOf(row, column, "source") !== valueOf(other, column, "target"));
  for (const [row, other] of pairs) note(row, other, differing(row, other));

  // quase iguais (até 3 colunas diferentes): contam como diferença naquelas colunas, para achar a causa
  if (source.length * target.length <= 4_000_000) {
    const left: Row[] = [];
    const free = new Set(target);
    for (const row of source) {
      let best: { other: Row; columns: string[] } | null = null;
      for (const other of free) {
        const columns = differing(row, other);
        if (columns.length <= 3 && (!best || columns.length < best.columns.length)) best = { other, columns };
        if (best?.columns.length === 1) break;
      }
      if (!best) {
        left.push(row);
        continue;
      }
      free.delete(best.other);
      if (hasId) ids.get(table)!.set(String(row.id), String(best.other.id));
      note(row, best.other, best.columns);
    }
    source = left;
    target = [...free];
  }
  diff.missing = source.length;
  diff.extra = target.length;
  return { diff, samples };
}

async function compareAll(source: Sql, target: Sql, sourceGroup: string, targetGroup: string) {
  const tables = schemaTables(readFileSync(resolve(root, "db/init/schema.sql"), "utf8"));
  let problems = 0;
  const unlisted = tables.filter((table) => !COVERAGE[table]);
  const stale = Object.keys(COVERAGE).filter((table) => !tables.includes(table));
  for (const table of unlisted) console.log(`✗ ${table}: fora da lista de cobertura (lib/import/coverage.ts).`);
  for (const table of stale) console.log(`✗ ${table}: na lista de cobertura, mas não existe no schema.`);
  problems += unlisted.length + stale.length;

  for (const table of tables) {
    if (COVERAGE[table]?.status !== "pendente") continue;
    const info = await tableInfo(source, table);
    const count = (await groupRows(source, table, info, sourceGroup)).length;
    if (count) {
      problems++;
      console.log(`✗ ${table}: ${count} linha(s), mas ainda não vai no ZIP (pendente em lib/import/coverage.ts).`);
    } else console.log(`· ${table}: vazia (pendente, não vai no ZIP).`);
  }

  const loaded: Loaded[] = [];
  for (const table of tables) {
    const coverage = COVERAGE[table];
    if (coverage?.status !== "exportado") continue;
    const info = await tableInfo(source, table);
    // referências a tabelas fora do ZIP não são comparadas (no destino ficam vazias)
    const outside = [...info.refs].filter(([, ref]) => COVERAGE[ref]?.status !== "exportado").map(([c]) => c);
    for (const column of outside) info.refs.delete(column);
    const skip = new Set<string>([...IGNORED_COLUMNS, ...info.userColumns, ...outside, ...(coverage.ignore ?? [])]);
    const [a, b] = await Promise.all([
      groupRows(source, table, info, sourceGroup),
      groupRows(target, table, info, targetGroup),
    ]);
    if (coverage.rank) for (const side of [a, b]) rankColumn(side, coverage.rank.column, coverage.rank.within);
    loaded.push({ table, info, skip, source: a, target: b });
  }

  const ids: IdMap = new Map();
  const results = new Map<string, string>();
  for (const entry of dependencyOrder(loaded)) {
    const { diff, samples } = matchTable(entry, ids);
    if (!diff.missing && !diff.extra && !diff.changed.size) {
      results.set(entry.table, `✓ ${entry.table} (${entry.source.length})`);
      continue;
    }
    problems++;
    const changed = [...diff.changed].map(([column, n]) => `${column} ×${n}`).join(", ");
    results.set(
      entry.table,
      [
        `✗ ${entry.table}: origem ${entry.source.length}, destino ${entry.target.length}` +
          (diff.missing ? `; faltam ${diff.missing}` : "") +
          (diff.extra ? `; sobram ${diff.extra}` : "") +
          (changed ? `; diferentes: ${changed}` : ""),
        ...samples.map((sample) => `    ${sample}`),
      ].join("\n"),
    );
  }
  for (const entry of loaded) if (!ONLY || entry.table === ONLY) console.log(results.get(entry.table));
  if (ONLY) {
    const entry = loaded.find((e) => e.table === ONLY);
    if (entry)
      console.log(`    referências: ${[...entry.info.refs].map(([c, r]) => `${c}→${r}`).join(", ") || "nenhuma"}`);
    console.log(
      `    ordem: ${dependencyOrder(loaded)
        .map((e) => e.table.replace("public.", ""))
        .join(" > ")}`,
    );
  }
  const skipped = tables.filter((table) => COVERAGE[table]?.status === "fora");
  console.log(`· ${skipped.length} tabelas fora do ZIP de propósito (motivos em lib/import/coverage.ts).`);
  return problems;
}

async function main() {
  const sourceSql = connect(adminUrl);
  let target: Who;
  let refused = 0;
  let problems = 0;
  try {
    const sourceWho = await personWithEverything(sourceSql, GROUP_NAME);
    console.log(`Exportando "${GROUP_NAME}"…`);
    const files = await exportAll(sourceWho);
    console.log(`${files.length} arquivos. Criando o banco vazio ${TARGET}…`);
    target = await createTarget(sourceWho.email);
    await switchPool(withDatabase(appUrl, TARGET));
    console.log("Importando…");
    refused = await importAll(target, files);
    const targetSql = connect(withDatabase(adminUrl, TARGET));
    try {
      console.log("Comparando…");
      problems = await compareAll(sourceSql, targetSql, sourceWho.groupId, target.groupId);
    } finally {
      await targetSql.end();
    }
  } finally {
    await sourceSql.end();
    await pool()
      .end()
      .catch(() => {});
    if (!KEEP) {
      const server = connect(withDatabase(adminUrl, "postgres"));
      await server.unsafe(`drop database if exists ${TARGET} with (force)`).catch(() => {});
      await server.end();
    }
  }
  const failed = problems + (refused ? 1 : 0);
  console.log(failed ? `\n✗ Export incompleto: ${problems} tabela(s) com diferença.` : "\n✓ Export completo.");
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(mask(error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
