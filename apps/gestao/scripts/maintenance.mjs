// Manutenção do banco do Gestão no Azure, rodada pelo SSH do App Service (o Postgres só é alcançável de dentro da
// VNet; passo a passo em db/README.md). Também roda localmente contra o banco do Docker. Uso:
//   node scripts/maintenance.mjs setup       cria (ou troca a senha de) o papel de login do app, inicializa o banco e
//                                             agenda a exclusão diária (cron)
//   node scripts/maintenance.mjs status      informa se o schema inicial está presente
//   node scripts/maintenance.mjs bootstrap   primeiro administrador e o grupo (só num banco sem grupo)
//   node scripts/maintenance.mjs cron        agenda no pg_cron a exclusão diária de associados em quarentena (06:15 UTC)
//   node scripts/maintenance.mjs purge       roda essa exclusão agora
//   node scripts/maintenance.mjs apply <arquivo>
//                                             aplica uma mudança de schema de db/changes (numa transação; repetir não estraga nada)
//
// Variáveis (no SSH, coladas na sessão e nunca gravadas no app):
//   DATABASE_ADMIN_URL      o dono dos objetos (administrador do servidor), com sslmode=verify-full no Azure
//   APP_DB_ROLE             papel de login do app (padrão geas_app)
//   APP_DB_PASSWORD         senha desse papel (setup)
//   BOOTSTRAP_ADMIN_EMAIL   e-mail Google do primeiro administrador (bootstrap)
//   BOOTSTRAP_GROUP_NAME    nome do grupo (padrão: Grupo Escoteiro Albert Schweitzer)
//
// Nada aqui imprime senhas, URLs de conexão ou dados do grupo.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const here = dirname(fileURLToPath(import.meta.url));
const APP_ROLE = process.env.APP_DB_ROLE || "geas_app";
const GROUP_NAME = process.env.BOOTSTRAP_GROUP_NAME || "Grupo Escoteiro Albert Schweitzer";
// exclusão diária no pg_cron: 06:15 UTC = 03:15 em Brasília (o pg_cron agenda em UTC)
const PURGE_JOB = "geas-purge";
const PURGE_SCHEDULE = "15 6 * * *";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} não configurada.`);
  return value;
}

const connect = () => postgres(required("DATABASE_ADMIN_URL"), { max: 1, onnotice: () => {}, connect_timeout: 30 });

/** O schema inicial fica com o runner (scripts/db.mjs), que também concede os papéis ao APP_DB_ROLE. */
function runDatabase(command = "init") {
  execFileSync(process.execPath, [join(here, "db.mjs"), command], {
    stdio: "inherit",
    env: { ...process.env, APP_DB_ROLE: APP_ROLE },
  });
}

async function setup() {
  const password = required("APP_DB_PASSWORD");
  if (password.length < 16) throw new Error("APP_DB_PASSWORD precisa de pelo menos 16 caracteres.");
  const sql = connect();
  try {
    const [role] = await sql`select 1 from pg_roles where rolname = ${APP_ROLE}`;
    // a senha vai como literal (DDL não aceita parâmetro); format('%L') escapa no próprio servidor
    const [{ ddl }] =
      await sql`select format(${role ? "alter role %I login noinherit password %L" : "create role %I login noinherit password %L"}, ${APP_ROLE}::text, ${password}::text) as ddl`;
    await sql.unsafe(ddl);
    console.log(role ? `Senha do papel ${APP_ROLE} atualizada.` : `Papel ${APP_ROLE} criado.`);
  } finally {
    await sql.end();
  }
  runDatabase();
  await cron();
}

async function bootstrap() {
  const email = required("BOOTSTRAP_ADMIN_EMAIL").trim().toLowerCase();
  const sql = connect();
  try {
    const [group] = await sql`select 1 from public.groups limit 1`;
    if (group)
      throw new Error("O banco já tem um grupo: o bootstrap só roda uma vez. Novos usuários entram por /usuarios.");
    await sql.begin(async (tx) => {
      await tx`insert into auth.users(email) values (${email}) on conflict (email) do nothing`;
      await tx`select public.admin_bootstrap_group(${email}, ${GROUP_NAME})`;
    });
    console.log("Grupo criado com o primeiro administrador.");
  } finally {
    await sql.end();
  }
}

/**
 * Agenda a exclusão diária no pg_cron (Azure: extensão liberada em `azure.extensions` e carregada por
 * `shared_preload_libraries`, ver infra/resources.bicep). O pg_cron vive no banco `postgres` e roda o comando no banco
 * do app com o administrador (dono de `associates_purge_due`). Idempotente: reagendar com o mesmo nome substitui.
 * Sem pg_cron (banco local), avisa e segue: localmente a exclusão é `npm run db:purge`.
 */
async function cron() {
  const url = new URL(required("DATABASE_ADMIN_URL"));
  const database = decodeURIComponent(url.pathname.slice(1));
  url.pathname = "/postgres";
  const sql = postgres(url.toString(), { max: 1, onnotice: () => {}, connect_timeout: 30 });
  try {
    const [available] = await sql`select 1 from pg_available_extensions where name = 'pg_cron'`;
    if (!available) {
      console.log("pg_cron indisponível neste servidor: exclusão diária não agendada (local: npm run db:purge).");
      return;
    }
    try {
      await sql`create extension if not exists pg_cron`;
    } catch (error) {
      if (String(error?.message).includes("shared_preload_libraries"))
        throw new Error(
          "pg_cron ainda não carregado: reinicie o servidor Postgres (db/README.md) e rode `cron` de novo.",
        );
      throw error;
    }
    await sql`select cron.schedule_in_database(${PURGE_JOB}, ${PURGE_SCHEDULE}, 'select public.associates_purge_due()', ${database})`;
    console.log(`Exclusão diária agendada no pg_cron (${PURGE_JOB}, ${PURGE_SCHEDULE} UTC).`);
  } finally {
    await sql.end();
  }
}

/** Exclusão definitiva dos associados cuja quarentena acabou (018). Só a contagem vai para o log, nunca nomes. */
async function purge() {
  const sql = connect();
  try {
    const [{ purged }] = await sql`select public.associates_purge_due() as purged`;
    console.log(`Associados excluídos de vez: ${purged}.`);
  } finally {
    await sql.end();
  }
}

/**
 * Mudança de schema num banco já inicializado: um arquivo de db/changes (o schema.sql já traz o mesmo para bancos
 * novos). Os arquivos são idempotentes (`create or replace`, `drop … if exists`) ou recusam a repetição, e trazem o
 * próprio begin/commit, então rodar de novo não estraga nada e um erro no meio não deixa nada pela metade.
 */
async function apply() {
  const name = process.argv[3];
  if (!name) throw new Error("Informe o arquivo: node scripts/maintenance.mjs apply db/changes/<arquivo>.sql");
  // só arquivos da pasta db/changes do pacote, pelo nome (aceita o caminho ou só o nome)
  const file = join(here, "..", "db", "changes", basename(name));
  const text = readFileSync(file, "utf8");
  const sql = connect();
  try {
    await sql.unsafe(text);
    console.log(`Mudança aplicada: ${basename(file)}.`);
  } finally {
    await sql.end();
  }
}

const commands = {
  apply,
  setup,
  status: () => runDatabase("status"),
  bootstrap,
  cron,
  purge,
};

const command = commands[process.argv[2]];
if (!command) {
  console.error(`Uso: node scripts/maintenance.mjs <${Object.keys(commands).join("|")}>`);
  process.exit(1);
}
try {
  await command();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
