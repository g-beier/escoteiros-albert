// Monta pdf-worker/pdf-worker.mjs: a worker de PDF (lib/server/pdf-worker.tsx) com os componentes dos relatórios,
// o react e o @react-pdf num arquivo só, fora do bundle do Next. Roda no `npm run build`; o deploy
// (infra/scripts/deploy-app.sh) copia a pasta para o pacote. lib/server/reports.ts usa a worker só em produção.
import { build } from "esbuild";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

await build({
  absWorkingDir: root,
  entryPoints: ["lib/server/pdf-worker.tsx"],
  outfile: "pdf-worker/pdf-worker.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  jsx: "automatic",
  tsconfig: "tsconfig.json",
  define: { "process.env.NODE_ENV": '"production"' },
  // pacotes CommonJS dentro do bundle ESM ainda chamam require() de módulos do Node
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
  plugins: [
    {
      // o pdfkit carrega as fontes padrão (Helvetica…) com um require criado em tempo de execução, que o esbuild não
      // segue: vira require() comum, e o esbuild resolve "#standard-fonts/*" pelo package.json e embute as fontes
      name: "pdfkit-standard-fonts",
      setup(builder) {
        builder.onLoad({ filter: /pdfkit[\\/]js[\\/]pdfkit\.node\.mjs$/ }, async ({ path: file }) => {
          const source = await readFile(file, "utf8");
          const contents = source.replaceAll("require$1('#standard-fonts/", "require('#standard-fonts/");
          if (contents === source) throw new Error("pdfkit mudou: revise o plugin pdfkit-standard-fonts");
          return { contents, loader: "js" };
        });
      },
    },
  ],
  legalComments: "none",
  logLevel: "warning",
});
// o pdfkit aponta (new URL relativo ao bundle) para o perfil de cor do PDF/A: a cópia fica ao lado
const pdfkitData = path.join(path.dirname(createRequire(import.meta.url).resolve("pdfkit")), "data");
await mkdir(path.join(root, "pdf-worker", "data"), { recursive: true });
await copyFile(
  path.join(pdfkitData, "sRGB_IEC61966_2_1.icc"),
  path.join(root, "pdf-worker", "data", "sRGB_IEC61966_2_1.icc"),
);
console.log("pdf-worker/pdf-worker.mjs pronto");
