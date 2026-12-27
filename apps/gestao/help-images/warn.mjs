// Aviso do pre-commit: o commit muda uma tela que aparece nas imagens da Ajuda. Só avisa; nunca barra o commit.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

try {
  const staged = execFileSync("git", ["diff", "--cached", "--name-only", "--relative"], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
  const images = Object.entries(JSON.parse(readFileSync("content/ajuda/imagens.json", "utf8")));
  const outdated = images
    .filter(([key]) => !staged.includes(`content/ajuda/${key.replace("/", "/imagens/")}`))
    .filter(([, { sources }]) => staged.some((file) => sources.some((source) => file.startsWith(source))))
    .map(([key]) => key);
  if (outdated.length)
    console.warn(
      `\nAjuda: este commit muda telas que aparecem em imagens dos guias:\n${outdated.map((key) => `  ${key}`).join("\n")}\n` +
        "Se a mudança for visível, rode `npm run ajuda:imagens` e confira as imagens.\n",
    );
} catch {
  // sem git ou sem catálogo: o aviso é dispensável
}
