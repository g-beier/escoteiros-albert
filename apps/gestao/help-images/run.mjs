// Imagens dos guias da Ajuda. Uso (de apps/gestao, com a infra local no ar):
//   npm run ajuda:imagens                      todas
//   npm run ajuda:imagens -- ler-o-calendario  só as de um guia
// Sobe um servidor próprio, com relógio fixo, sobre um banco descartável (geas_ajuda) com dados fictícios (seed.sql):
// o banco `geas` e o `npm run dev` aberto não são tocados. Só roda à mão; nunca na CI. Ver content/ajuda/imagens.json.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATABASE = "geas_ajuda";
/** Quarta-feira. A sessão vence por esta data: quando ela passar, escolha outra e ajuste o ano do seed.sql. */
const TODAY = "2027-04-14";
if (new Date(TODAY) < new Date())
  throw new Error(`TODAY (${TODAY}) já passou: escolha outra data em run.mjs e seed.sql.`);

const host = `127.0.0.1:${process.env.GEAS_DB_PORT ?? 54330}`;
const adminUrl = (database) => `postgres://postgres:postgres@${host}/${database}`;
const connect = (database) => postgres(adminUrl(database), { max: 1, onnotice: () => {} });
const env = {
  ...process.env,
  DATABASE_ADMIN_URL: adminUrl(DATABASE),
  DATABASE_URL: `postgres://geas_app:geas_app_local@${host}/${DATABASE}`,
  APP_DB_ROLE: "geas_app",
  HELP_IMAGES: "1",
  HELP_IMAGES_TODAY: TODAY,
};
const run = (command, args) => spawnSync(command, args, { cwd: root, env, stdio: "inherit" }).status ?? 1;

async function dropDatabase() {
  const sql = connect("postgres");
  await sql`drop database if exists ${sql(DATABASE)} with (force)`;
  return sql;
}

// o `next dev` reescreve next-env.d.ts com a pasta dele
const nextEnv = resolve(root, "next-env.d.ts");
const nextEnvBefore = existsSync(nextEnv) ? readFileSync(nextEnv) : null;
let status = 1;
try {
  const server = await dropDatabase();
  await server`create database ${server(DATABASE)}`;
  await server.end();
  if (run("node", ["scripts/db.mjs", "init"]) !== 0) throw new Error("Não deu para criar o banco das imagens.");
  const sql = connect(DATABASE);
  for (const file of ["seed.sql", "seed-modulos.sql"])
    await sql.unsafe(readFileSync(resolve(root, "help-images", file), "utf8"));
  await sql.end();
  const guides = process.argv.slice(2);
  status = run("npx", [
    "playwright",
    "test",
    "--config=help-images/playwright.config.ts",
    ...(guides.length ? ["--grep", guides.join("|")] : []),
  ]);
} catch (error) {
  if (error.code === "ECONNREFUSED") console.error("Banco local fora do ar: rode `npm run infra:start`.");
  else throw error;
} finally {
  if (nextEnvBefore) writeFileSync(nextEnv, nextEnvBefore);
  await dropDatabase().then(
    (sql) => sql.end(),
    () => {},
  );
}
process.exitCode = status;
