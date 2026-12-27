import { cache } from "react";
import fs from "node:fs/promises";
import path from "node:path";
import {
  parsePop,
  HELP_SECTIONS,
  POP_MODULES,
  helpSectionOf,
  helpSectionLabel,
  helpContentDirectory,
  renderPop,
  sortPops,
  SLUG,
  type HelpImages,
  type Pop,
  type PopMeta,
  type PopTocItem,
  PROCEDURES_SECTION,
} from "@/lib/pops";
import helpImages from "@/content/ajuda/imagens.json";

/** Catálogo das imagens dos guias (npm run ajuda:imagens). */
const IMAGES: HelpImages = helpImages;

/** Arquivos Markdown incluídos no deploy pelo outputFileTracingIncludes do Next.js. */
const CONTENT_DIR = path.join(process.cwd(), "content");

const readHelpArticles = cache(async (): Promise<Pop[]> => {
  const folders = await Promise.all(
    HELP_SECTIONS.map(async (section) => {
      const directory = helpContentDirectory(section);
      const dir = path.join(CONTENT_DIR, directory);
      const files = await fs.readdir(dir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      return Promise.all(
        files
          .filter((file) => file.isFile() && file.name.endsWith(".md") && !file.name.startsWith("_"))
          .map(async ({ name }) => {
            try {
              const pop = parsePop(name.slice(0, -3), await fs.readFile(path.join(dir, name), "utf8"));
              if (helpSectionOf(pop) !== section) throw new Error(`O artigo deve estar em "${helpSectionOf(pop)}"`);
              return pop;
            } catch (error) {
              console.error(`content/${directory}/${name}:`, error);
              return null;
            }
          }),
      );
    }),
  );
  return folders.flat().filter((pop): pop is Pop => pop !== null && !pop.draft);
});

/** Todos os artigos publicados, sem o texto, na ordem da lista. */
export const listHelpArticles = cache(async (): Promise<PopMeta[]> => {
  const pops = await readHelpArticles();
  return sortPops(
    pops.map(({ body, ...meta }) => {
      void body;
      return meta;
    }),
  );
});

export async function listHelpSections() {
  const pops = await listHelpArticles();
  return HELP_SECTIONS.map((id) => ({
    id,
    title: helpSectionLabel(id),
    items: pops.filter((pop) => helpSectionOf(pop) === id),
  })).filter(({ items }) => items.length > 0);
}

/** Um artigo com o HTML do texto e o índice; null quando não existe ou é rascunho. */
export async function getHelpArticle(
  segment: string,
  slug: string,
): Promise<(PopMeta & { html: string; toc: PopTocItem[] }) | null> {
  if (!SLUG.test(slug) || (segment !== "pops" && !POP_MODULES.some((module) => module === segment))) return null;
  const section = segment === "pops" ? PROCEDURES_SECTION : segment;
  const articles = await readHelpArticles();
  const pop =
    articles.find((item) => item.slug === slug && helpSectionOf(item) === section) ??
    // Os guias antes usavam /ajuda/pops/<slug>. O chamador redireciona para a seção correta.
    (segment === "pops" ? articles.find((item) => item.slug === slug) : undefined);
  if (!pop) return null;
  const { body, ...meta } = pop;
  return { ...meta, ...renderPop(body, helpSectionOf(pop), IMAGES) };
}

/** Uma imagem dos guias; só as do catálogo, então o endereço nunca vira caminho de outro arquivo. */
export async function getHelpImage(section: string, file: string): Promise<Buffer | null> {
  if (!Object.hasOwn(IMAGES, `${section}/${file}`)) return null;
  return fs.readFile(path.join(CONTENT_DIR, "ajuda", section, "imagens", file)).catch(() => null);
}
