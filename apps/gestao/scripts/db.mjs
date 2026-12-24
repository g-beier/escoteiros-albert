// Banco do Gestão sem o CLI do Supabase. Uso (de apps/gestao):
//   node scripts/db.mjs start     sobe a infra local (db/compose.yaml), cria o papel do app, inicializa um banco vazio,
//                                 prepara o Azurite e grava o bloco gerado de .env.local (o resto do arquivo fica)
//   node scripts/db.mjs stop      para a infra local (os dados ficam nos volumes)
//   node scripts/db.mjs init      inicializa um banco vazio em DATABASE_ADMIN_URL (local ou Azure)
//   node scripts/db.mjs reset     recria o banco LOCAL do zero (apaga os dados), inicializa e cria o grupo com o
//                                 administrador padrão (BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_GROUP_NAME mudam os padrões)
//   node scripts/db.mjs test      roda db/tests com pg_prove dentro do container (cada arquivo desfaz o que fez)
//   node scripts/db.mjs status    informa se o schema inicial está presente
// Os arquivos db/init/roles.sql e db/init/schema.sql só são aplicados em banco vazio.
// APP_DB_ROLE (ex.: geas_app) recebe os papéis usados pelo app após a inicialização.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const initDir = resolve(root, "db/init");
const compose = ["compose", "-f", resolve(root, "db/compose.yaml")];
const envFile = resolve(root, ".env.local");

const LOCAL = {
  port: Number(process.env.GEAS_DB_PORT ?? 54330),
  blobPort: Number(process.env.GEAS_BLOB_PORT ?? 10000),
  database: "geas",
  appRole: "geas_app",
  appPassword: "geas_app_local",
};
const localAdminUrl = (database = LOCAL.database) => `postgres://postgres:postgres@127.0.0.1:${LOCAL.port}/${database}`;
// Conta e chave públicas e fixas do Azurite (documentadas pela Microsoft); só valem no emulador local.
const AZURITE_ACCOUNT = "devstoreaccount1";
const AZURITE_KEY = "Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==";

function loadEnv() {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}

const isLocalUrl = (url) => ["localhost", "127.0.0.1", "[::1]", "::1"].includes(new URL(url).hostname);

function connect(url, options = {}) {
  return postgres(url, { max: 1, onnotice: () => {}, ...options });
}

async function schemaInitialized(sql) {
  const [state] = await sql`
    select
      to_regclass('public.groups') is not null as groups,
      to_regclass('public.memberships') is not null as memberships,
      to_regclass('public.planning_indicators') is not null as indicators,
      to_regclass('auth.users') is not null as auth_users,
      exists (
        select 1
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
      ) as public_objects,
      exists (select 1 from pg_namespace where nspname = 'auth') as auth_schema
  `;
  const core = [state.groups, state.memberships, state.indicators, state.auth_users];
  if (core.every(Boolean)) return true;
  if (core.some(Boolean) || state.public_objects || state.auth_schema)
    throw new Error("O banco contém um schema parcial ou inesperado; inicialização interrompida sem alterar dados.");
  return false;
}

async function clearLegacyTracking(sql) {
  const [legacy] = await sql`select to_regclass('geas_meta.migrations') is not null as present`;
  if (!legacy.present) return;
  await sql`drop table geas_meta.migrations`;
  await sql`drop schema geas_meta`;
}

/** Fuso do grupo (o mesmo do app: lib/server/pg/client.ts, lib/associates/model.ts `todayISO`). */
const TIME_ZONE = "America/Sao_Paulo";

async function initialize(url) {
  const sql = connect(url);
  try {
    await sql`select pg_advisory_lock(hashtext('geas_schema_init'))`;
    if (await schemaInitialized(sql)) {
      await clearLegacyTracking(sql);
      console.log("Schema já inicializado; nenhuma alteração aplicada.");
    } else {
      process.stdout.write("Inicializando o banco vazio…\n");
      const roles = readFileSync(resolve(initDir, "roles.sql"), "utf8");
      const schema = readFileSync(resolve(initDir, "schema.sql"), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(roles);
        await tx.unsafe(schema);
      });
      console.log("Schema inicial aplicado.");
    }
    await setGroupTimezone(sql);
    const appRole = process.env.APP_DB_ROLE;
    if (appRole) await grantAppRole(sql, appRole);
  } finally {
    await sql.end();
  }
}

/**
 * Fuso do grupo no banco: `current_date`/`now()::date` das funções SQL e de quem conecta (app, psql dos testes) contam
 * "hoje" em America/Sao_Paulo. Em UTC (padrão do CI e do Azure), entre 21h e 0h o banco já estaria amanhã e o app
 * (que conta em Brasília) ainda hoje. Idempotente: roda em todo `init`, também em banco já inicializado.
 */
async function setGroupTimezone(sql) {
  const [{ ddl }] =
    await sql`select format('alter database %I set timezone to %L', current_database(), ${TIME_ZONE}::text) as ddl`;
  await sql.unsafe(ddl);
}

/** O papel de login do app só troca para `authenticated`, `geas_auth` e `anon` (API pública) (NOINHERIT: sozinho não lê nada). */
async function grantAppRole(sql, role) {
  await sql`grant authenticated, geas_auth, anon to ${sql(role)}`;
  await sql`alter role ${sql(role)} noinherit`;
}

async function status(url) {
  const sql = connect(url);
  try {
    console.log((await schemaInitialized(sql)) ? "✓ Schema inicializado." : "· Schema ainda não inicializado.");
  } finally {
    await sql.end();
  }
}

function docker(args, options = {}) {
  return execFileSync("docker", [...compose, ...args], { stdio: "inherit", ...options });
}

async function waitForDb() {
  for (let attempt = 0; attempt < 60; attempt++) {
    const sql = connect(localAdminUrl("postgres"), { connect_timeout: 2 });
    try {
      await sql`select 1`;
      return;
    } catch {
      await new Promise((done) => setTimeout(done, 1000));
    } finally {
      await sql.end({ timeout: 1 });
    }
  }
  throw new Error(`Postgres local não respondeu em 127.0.0.1:${LOCAL.port}.`);
}

async function ensureLocalDatabase() {
  const sql = connect(localAdminUrl("postgres"));
  try {
    const [exists] = await sql`select 1 from pg_database where datname = ${LOCAL.database}`;
    if (!exists) await sql`create database ${sql(LOCAL.database)}`;
    const [role] = await sql`select 1 from pg_roles where rolname = ${LOCAL.appRole}`;
    if (!role) await sql.unsafe(`create role ${LOCAL.appRole} login noinherit password '${LOCAL.appPassword}'`);
  } finally {
    await sql.end();
  }
}

async function setupBlob() {
  const { BlobServiceClient } = await import("@azure/storage-blob");
  const service = BlobServiceClient.fromConnectionString(azuriteConnectionString());
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await service.getContainerClient("comprovantes").createIfNotExists();
      await service.setProperties({
        cors: [
          {
            allowedOrigins: "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3210,http://127.0.0.1:3210",
            allowedMethods: "GET,PUT,HEAD,OPTIONS",
            allowedHeaders: "*",
            exposedHeaders: "*",
            maxAgeInSeconds: 3600,
          },
        ],
      });
      return;
    } catch (error) {
      if (attempt === 29) throw error;
      await new Promise((done) => setTimeout(done, 1000));
    }
  }
}

const azuriteConnectionString = () =>
  `DefaultEndpointsProtocol=http;AccountName=${AZURITE_ACCOUNT};AccountKey=${AZURITE_KEY};BlobEndpoint=http://127.0.0.1:${LOCAL.blobPort}/${AZURITE_ACCOUNT};`;

// .env.local = bloco gerado (entre os marcadores, reescrito a cada `infra:start`) + o resto, que é de quem desenvolve
// (segredos do Google, E2E_LOGIN, toggles) e é mantido como está. Modelo comentado em .env.example.
const BLOCK_START = "# >>> gerado por `npm run infra:start` (não edite: é reescrito) >>>";
const BLOCK_END = "# <<< fim do bloco gerado; abaixo, as suas variáveis (ver .env.example) <<<";
const USER_TEMPLATE = [
  "",
  "# Login com Google (README › Ambiente local e segredos). Sem isso, use E2E_LOGIN=1.",
  "# GOOGLE_CLIENT_ID=",
  "# GOOGLE_CLIENT_SECRET=",
  "# E2E_LOGIN=1",
];

function userLines(text, managed) {
  const lines = text.split("\n");
  const start = lines.indexOf(BLOCK_START);
  const end = lines.indexOf(BLOCK_END);
  // Arquivo de antes dos marcadores: tudo menos o cabeçalho antigo.
  const rest =
    start >= 0 && end > start
      ? [...lines.slice(0, start), ...lines.slice(end + 1)]
      : lines.filter((line) => !line.startsWith("# Gerado por"));
  // Uma chave gerada repetida fora do bloco valeria por cima dele: sai.
  const kept = rest.filter((line) => !managed.has(line.split("=")[0].trim()));
  while (kept.length && !kept.at(-1).trim()) kept.pop();
  return kept;
}

function writeLocalEnv() {
  const generated = {
    DATABASE_URL: `postgres://${LOCAL.appRole}:${LOCAL.appPassword}@127.0.0.1:${LOCAL.port}/${LOCAL.database}`,
    DATABASE_ADMIN_URL: localAdminUrl(),
    AZURE_STORAGE_CONNECTION_STRING: azuriteConnectionString(),
    NEXT_PUBLIC_SITE_URL: "http://localhost:4321",
  };
  const user = existsSync(envFile)
    ? userLines(readFileSync(envFile, "utf8"), new Set(Object.keys(generated)))
    : USER_TEMPLATE;
  const lines = [
    BLOCK_START,
    ...Object.entries(generated).map(([key, value]) => `${key}=${value}`),
    BLOCK_END,
    ...user,
    "",
  ];
  writeFileSync(envFile, lines.join("\n"), { mode: 0o600 });
  console.log(`Configuração local gravada em ${envFile}`);
  warnMissingLogin();
}

function warnMissingLogin() {
  const values = Object.fromEntries(
    readFileSync(envFile, "utf8")
      .split("\n")
      .filter((line) => /^[A-Z_0-9]+=/.test(line))
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).trim()]),
  );
  if (values.GOOGLE_CLIENT_ID && values.GOOGLE_CLIENT_SECRET) return;
  console.warn(
    values.E2E_LOGIN === "1"
      ? "Login: só o de teste (E2E_LOGIN=1). Para entrar com Google, preencha GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET em .env.local."
      : "⚠️  Sem login configurado: preencha GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET em .env.local, ou E2E_LOGIN=1 para o login de teste (README › Ambiente local e segredos).",
  );
}

async function start() {
  docker(["up", "-d", "--build", "--wait"]);
  await waitForDb();
  await ensureLocalDatabase();
  process.env.APP_DB_ROLE = LOCAL.appRole;
  await initialize(localAdminUrl());
  await setupBlob();
  writeLocalEnv();
}

async function reset() {
  loadEnv();
  const url = process.env.DATABASE_ADMIN_URL ?? localAdminUrl();
  if (!isLocalUrl(url))
    throw new Error(`reset só roda no banco local (DATABASE_ADMIN_URL aponta para ${new URL(url).hostname}).`);
  const sql = connect(localAdminUrl("postgres"));
  try {
    await sql`drop database if exists ${sql(LOCAL.database)} with (force)`;
  } finally {
    await sql.end();
  }
  await ensureLocalDatabase();
  process.env.APP_DB_ROLE = LOCAL.appRole;
  await initialize(localAdminUrl());
  await bootstrapLocalGroup(localAdminUrl());
}

/** Banco local recém-criado: o grupo e o primeiro administrador (todos os módulos), como `maintenance.mjs bootstrap`. */
async function bootstrapLocalGroup(url) {
  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || "diretoria@escoteirosalbert.com.br").trim().toLowerCase();
  const name = process.env.BOOTSTRAP_GROUP_NAME || "Grupo Escoteiro Albert Schweitzer";
  const sql = connect(url);
  try {
    const [group] = await sql`select 1 from public.groups limit 1`;
    if (group) return;
    await sql.begin(async (tx) => {
      await tx`insert into auth.users(email) values (${email}) on conflict (email) do nothing`;
      await tx`select public.admin_bootstrap_group(${email}, ${name})`;
    });
    console.log(`Grupo "${name}" criado com ${email} (Administrador em todos os módulos).`);
  } finally {
    await sql.end();
  }
}

function test() {
  // pgTAP só no banco local/CI, fora do schema public (não entra nos tipos gerados nem vai para o Azure).
  docker([
    "exec",
    "-T",
    "db",
    "psql",
    "-U",
    "postgres",
    "-d",
    LOCAL.database,
    "-qc",
    "create schema if not exists extensions; create extension if not exists pgtap schema extensions; grant usage on schema extensions to authenticated; grant execute on all functions in schema extensions to authenticated;",
  ]);
  const tests = readdirSync(resolve(root, "db/tests"))
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => `/tests/${name}`);
  docker([
    "exec",
    "-T",
    "-w",
    "/tests",
    "-e",
    // Fuso do grupo: as funções contam "hoje" em America/Sao_Paulo; com a sessão em UTC (CI), o current_date
    // dos testes passa a ser amanhã entre 21h e 0h e os testes que comparam datas falham.
    "PGOPTIONS=-c search_path=public,extensions -c timezone=America/Sao_Paulo",
    "db",
    "pg_prove",
    "-U",
    "postgres",
    "-d",
    LOCAL.database,
    "--failures",
    ...tests,
  ]);
}

function adminUrl() {
  loadEnv();
  const url = process.env.DATABASE_ADMIN_URL;
  if (!url) throw new Error("DATABASE_ADMIN_URL não configurada (local: `npm run infra:start` grava em .env.local).");
  return url;
}

/** Exclusão definitiva dos associados que passaram da quarentena (018); no Azure, o pg_cron agendado por `maintenance.mjs setup`. */
async function purge(url) {
  const sql = connect(url);
  try {
    const [{ purged }] = await sql`select public.associates_purge_due() as purged`;
    console.log(`Associados excluídos de vez: ${purged}.`);
  } finally {
    await sql.end();
  }
}

const commands = {
  start,
  stop: () => docker(["stop"]),
  init: () => initialize(adminUrl()),
  status: () => status(adminUrl()),
  purge: () => purge(adminUrl()),
  reset,
  test,
};

const command = commands[process.argv[2]];
if (!command) {
  console.error(`Uso: node scripts/db.mjs <${Object.keys(commands).join("|")}>`);
  process.exit(1);
}
try {
  await command();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
