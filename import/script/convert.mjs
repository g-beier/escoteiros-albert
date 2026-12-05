import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
const local = path.join(repo, "import");
const [folder = path.join(local, "input")] = process.argv.slice(2);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (process.argv.length > 3) {
  fail("Uso: npm run import:csv -- [pasta dentro de import/input]");
}

const selected = path.resolve(process.env.INIT_CWD ?? process.cwd(), folder);
if (!existsSync(selected) || !statSync(selected).isDirectory()) fail(`Pasta inexistente: ${selected}`);
const input = realpathSync(selected);
const inputRoot = path.join(local, "input");
if (input !== inputRoot && !input.startsWith(inputRoot + path.sep)) fail("Escolha uma pasta dentro de import/input.");

const modules = [
  {
    name: "associates",
    script: "associates:csv",
    files: ["Doc 10.xlsx", "Doc 13.xlsx", "Doc 14.xlsx", "Doc 22.xlsx"],
  },
  { name: "life", script: "scout-life:csv", files: ["Linha do Tempo.xlsx"] },
  { name: "inventory", script: "inventory:csv", files: ["Doc 31.xlsx"] },
  { name: "finance", script: "finance:csv", files: ["Movimentacao Financeira.csv"] },
  { name: "actions", script: "tasks:csv", files: ["Doc 04 - CADASTRO 2027.csv"] },
];

// Também verifica os pais existentes para manter entradas e saídas na pasta selecionada.
function checkPath(file, root) {
  for (let current = file; current !== root; current = path.dirname(current)) {
    if (lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) {
      fail(`Use arquivos e diretórios locais no lote: ${current}`);
    }
  }
}

const batches = modules.filter(({ files }) => files.some((file) => existsSync(path.join(input, file))));
if (!batches.length) fail("Nenhum arquivo de entrada com nome reconhecido na pasta selecionada.");
for (const { name, files } of batches) {
  for (const file of files) {
    const source = path.join(input, file);
    checkPath(source, input);
    if (!existsSync(source) || !statSync(source).isFile()) fail(`Falta ${file} no lote de ${name}.`);
  }
}

process.umask(0o077);
for (const { name, script, files } of batches) {
  const output = path.join(local, "output", name);
  const outputs = {
    associates: ["pessoas.csv", "funcoes.csv", "responsaveis.csv", "controle.csv"],
    life: ["vida-escoteira.csv"],
    inventory: ["inventario-lotes.csv", "inventario-pecas.csv"],
    finance: ["lancamentos.csv"],
    actions: ["acoes-eventos.csv", "acoes.csv"],
  };
  for (const file of outputs[name]) checkPath(path.join(output, file), repo);
  const source = name === "associates" ? input : path.join(input, files[0]);
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, "run", script, "--workspace=@geas/gestao", "--", source, output],
    {
      cwd: repo,
      stdio: "inherit",
    },
  );
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exitCode = 1;
}
