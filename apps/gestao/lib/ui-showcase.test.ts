import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// Vitrine do @geas/ui (packages/ui/showcase, `npm run dev:ui`): todo componente do pacote tem um exemplo, ou está em
// WITHOUT_VISUAL com o motivo.

const ui = join(__dirname, "../../../packages/ui");
const read = (file: string) => readFileSync(join(ui, "showcase", file), "utf8");

it("todo componente do pacote aparece na vitrine", () => {
  const demos = readdirSync(join(ui, "showcase/demos")).map((file) => read(`demos/${file}`));
  const shown = demos.flatMap((text) =>
    [...text.matchAll(/\bof: \[([^\]]+)\]/g)].flatMap(([, list]) => [...list.matchAll(/"([\w-]+)"/g)].map((m) => m[1])),
  );
  const index = read("components.tsx");
  const exempt = [...index.slice(index.indexOf("WITHOUT_VISUAL")).matchAll(/^ {2}"?([\w-]+)"?: "/gm)].map((m) => m[1]);
  const known = new Set([...shown, ...exempt]);
  const components = readdirSync(join(ui, "src/components")).map((file) => file.replace(".tsx", ""));
  expect(components.length).toBeGreaterThan(40);
  expect(components.filter((name) => !known.has(name))).toEqual([]);
});
