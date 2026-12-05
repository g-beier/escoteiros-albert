import fs from "node:fs/promises";
import path from "node:path";
import { parsePop, renderPop, sortPops, SLUG, type Pop, type PopMeta, type PopTocItem } from "@/lib/pops";

/**
 * Arquivos dos POPs (`content/pops/*.md`). Entram na imagem pelo `outputFileTracingIncludes` do next.config.ts.
 * Lidos a cada pedido (são poucos e pequenos): editar um arquivo aparece sem reiniciar o servidor de desenvolvimento.
 */
export const POPS_DIR = path.join(process.cwd(), "content", "pops");

async function readPop(slug: string): Promise<Pop> {
  return parsePop(slug, await fs.readFile(path.join(POPS_DIR, `${slug}.md`), "utf8"));
}

/** Todos os POPs publicados, sem o texto, na ordem da lista. */
export async function listPops(): Promise<PopMeta[]> {
  const files = (await fs.readdir(POPS_DIR)).filter((name) => name.endsWith(".md") && !name.startsWith("_"));
  // um arquivo com erro (frontmatter inválido) sai da lista sem derrubá-la; o teste de content/pops pega antes no CI
  const read = await Promise.all(
    files.map((name) =>
      readPop(name.slice(0, -3)).catch((error: Error) => {
        console.error(`content/pops/${name}: ${error.message}`);
        return null;
      }),
    ),
  );
  const pops = read.filter((pop): pop is Pop => pop !== null);
  const meta = (pop: Pop): PopMeta => {
    const { body, ...rest } = pop;
    void body;
    return rest;
  };
  return sortPops(pops.filter((pop) => !pop.draft).map(meta));
}

/** Um POP com o HTML do texto e o índice; null quando não existe ou é rascunho. */
export async function getPop(slug: string): Promise<(PopMeta & { html: string; toc: PopTocItem[] }) | null> {
  if (!SLUG.test(slug)) return null;
  let pop: Pop;
  try {
    pop = await readPop(slug);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  if (pop.draft) return null;
  const { body, ...meta } = pop;
  return { ...meta, ...renderPop(body) };
}
