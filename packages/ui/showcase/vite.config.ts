import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

// Vitrine do @geas/ui (`npm run dev:ui`): só para desenvolvimento, fora do app publicado. Sem Next: `next/link` e
// `next/navigation` são trocados por versões mínimas (showcase/next), e os SVGs chegam como no Next, `{ src }`.

const here = path.dirname(fileURLToPath(import.meta.url));

const nextImages: Plugin = {
  name: "geas-next-images",
  enforce: "pre",
  resolveId(source, importer) {
    if (!source.endsWith(".svg") || !importer) return null;
    return `\0next-image:${path.resolve(path.dirname(importer), source)}.js`;
  },
  load(id) {
    if (!id.startsWith("\0next-image:")) return null;
    const file = id.slice("\0next-image:".length, -".js".length);
    return `import src from ${JSON.stringify(`${file}?url`)};\nexport default { src };`;
  },
};

export default defineConfig({
  root: here,
  plugins: [nextImages, tailwindcss()],
  resolve: {
    alias: {
      "next/link": path.join(here, "next/link.tsx"),
      "next/navigation": path.join(here, "next/navigation.ts"),
    },
    dedupe: ["react", "react-dom"],
  },
  server: { port: 4330 },
  build: { outDir: "dist", emptyOutDir: true },
});
