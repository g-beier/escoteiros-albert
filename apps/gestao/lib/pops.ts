import { posix } from "node:path";
import { normalizeSearch } from "@/lib/inventory/search";
import { HELP_PATH, helpArticlePath, PROCEDURES_SECTION } from "@/lib/ajuda";

export { PROCEDURES_SECTION } from "@/lib/ajuda";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

/**
 * Procedimentos operacionais padrão (POPs) e guias do Gestão: arquivos Markdown em `content/pops` e `content/ajuda/<módulo>`, com
 * frontmatter YAML (como as coleções do Astro). Aqui fica só o que é puro: ler o frontmatter, validar e gerar o HTML.
 * A leitura dos arquivos está em `lib/server/pops.ts`.
 */

export const POP_MODULES = ["geral", "financeiro", "inventario", "associados", "acoes"] as const;
export const HELP_SECTIONS = ["geral", PROCEDURES_SECTION, "financeiro", "inventario", "associados", "acoes"] as const;
export type HelpSection = (typeof HELP_SECTIONS)[number];

export type PopModule = (typeof POP_MODULES)[number];

export const POP_MODULE_LABELS: Record<PopModule, string> = {
  geral: "Geral",
  financeiro: "Financeiro",
  inventario: "Inventário",
  associados: "Associados",
  acoes: "Ações",
};

const isoDate = (field: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${field} deve ser AAAA-MM-DD`);

const frontmatterSchema = z.object({
  title: z.string().trim().min(1, "title é obrigatório"),
  /** Número do POP no grupo (ex.: "POP 01"), mostrado antes do título. */
  code: z.string().trim().min(1).optional(),
  summary: z.string().trim().min(1).optional(),
  module: z.enum(POP_MODULES).default("geral"),
  /** Responsável (ex.: "DA (Diretoria Administrativa)", "Tesouraria"). */
  owner: z.string().trim().min(1).optional(),
  /** Quem executa os passos (ex.: "DA, DME, DF e chefia de seção"). */
  execution: z.string().trim().min(1).optional(),
  /** Onde se faz (ex.: "Atendimento administrativo do GEAS"). */
  local: z.string().trim().min(1).optional(),
  /** Criação do procedimento, AAAA-MM-DD. */
  created: isoDate("created").optional(),
  /** Data da versão atual do texto (revisão), AAAA-MM-DD. */
  updated: isoDate("updated").optional(),
  /** Normas e documentos de referência (texto corrido). */
  references: z.string().trim().min(1).optional(),
  /** Siglas usadas no texto (ex.: "DA: Diretoria Administrativa; DF: Diretoria Financeira"). */
  glossary: z.string().trim().min(1).optional(),
  /** Data de aprovação pela Diretoria de Grupo; sem ela, o POP aparece como "Aguardando aprovação". */
  approved: isoDate("approved").optional(),
  /** Posição dentro do módulo (menor primeiro); sem ela, ordem alfabética depois dos numerados. */
  order: z.number().int().optional(),
  /** Rascunho: não aparece na lista nem abre. */
  draft: z.boolean().default(false),
  /** Assistente do procedimento no Gestão (caminho interno, ex.: "/associados/inscricao/nova"): botão no cabeçalho. */
  wizard: z
    .string()
    .regex(/^\/[a-z0-9/_-]+$/, "wizard: caminho interno começando por /")
    .optional(),
});

export type PopMeta = z.infer<typeof frontmatterSchema> & { slug: string };
export type Pop = PopMeta & { body: string };

/** A numeração identifica os procedimentos oficiais do Grupo. */
export function helpSectionOf(article: Pick<PopMeta, "code" | "module">): HelpSection {
  return article.code ? PROCEDURES_SECTION : article.module;
}

export function helpSectionLabel(section: HelpSection): string {
  return section === PROCEDURES_SECTION ? "Procedimentos (POPs)" : POP_MODULE_LABELS[section];
}

/** Nome do arquivo sem `.md`: letras minúsculas, números e hífens. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Separa e valida o frontmatter; o erro diz o arquivo e o campo, para quem escreveu corrigir. */
export function parsePop(slug: string, source: string): Pop {
  if (!SLUG.test(slug)) throw new Error(`POP "${slug}": nome do arquivo só com letras minúsculas, números e hífens`);
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(source);
  if (!match) throw new Error(`POP "${slug}": falta o frontmatter (--- no início e no fim)`);
  const data = frontmatterSchema.safeParse(parseYaml(match[1]) ?? {});
  if (!data.success) {
    const issue = data.error.issues[0];
    throw new Error(`POP "${slug}": ${issue.path.join(".") || "frontmatter"}: ${issue.message}`);
  }
  return { ...data.data, slug, body: match[2] };
}

/**
 * Ordem da lista: primeiro os procedimentos do grupo (com `code`), por `order` e código; depois os guias do Gestão
 * (sem código), por módulo (na ordem de POP_MODULES), `order` e título.
 */
export function sortPops<T extends PopMeta>(pops: T[]): T[] {
  const last = Number.MAX_SAFE_INTEGER;
  return [...pops].sort(
    (a, b) =>
      Number(!a.code) - Number(!b.code) ||
      (a.code ? 0 : POP_MODULES.indexOf(a.module) - POP_MODULES.indexOf(b.module)) ||
      (a.order ?? last) - (b.order ?? last) ||
      (a.code ?? "").localeCompare(b.code ?? "", "pt-BR", { numeric: true }) ||
      a.title.localeCompare(b.title, "pt-BR"),
  );
}

/** Busca do Início: artigos com todas as palavras (`searchTerms`) no título, código, seção ou resumo; os do título primeiro. */
export function findHelpArticles<T extends PopMeta>(articles: T[], terms: string[]): T[] {
  if (!terms.length) return [];
  const has = (text: string) => {
    const normalized = normalizeSearch(text);
    return terms.every((term) => normalized.includes(term));
  };
  const title = (article: T) => `${article.code ?? ""} ${article.title}`;
  const found = articles.filter((article) =>
    has(`${title(article)} ${helpSectionLabel(helpSectionOf(article))} ${article.summary ?? ""}`),
  );
  return [...found.filter((article) => has(title(article))), ...found.filter((article) => !has(title(article)))];
}

type MdNode = { type: string; url?: string; children?: MdNode[] };

export function helpContentDirectory(section: HelpSection): string {
  return section === PROCEDURES_SECTION ? "pops" : `ajuda/${section}`;
}

/** Resolve o caminho relativo a partir da pasta do Markdown, mantendo a âncora. */
export function helpHref(url: string, from: HelpSection): string {
  const match = /^([a-z0-9./-]+)\.md(#.*)?$/.exec(url);
  if (!match || match[1].startsWith("/")) return url;

  const target = posix.join(helpContentDirectory(from), match[1]);
  const section = HELP_SECTIONS.find((item) => helpContentDirectory(item) === posix.dirname(target));
  const slug = posix.basename(target);
  if (!section || !SLUG.test(slug)) return url;
  return `${helpArticlePath(section, slug)}${match[2] ?? ""}`;
}

function rewriteLinks(section: HelpSection) {
  return (tree: MdNode) => {
    const visit = (node: MdNode) => {
      if ((node.type === "link" || node.type === "definition") && node.url) node.url = helpHref(node.url, section);
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

/**
 * Imagens dos guias (`content/ajuda/<módulo>/imagens/*.webp`), geradas por `npm run ajuda:imagens` com dados fictícios. O
 * catálogo `content/ajuda/imagens.json` tem a chave "<módulo>/<arquivo>.webp" e, em `sources`, as telas fotografadas.
 */
export type HelpImage = { width: number; height: number; hash: string; sources: string[] };
export type HelpImages = Record<string, HelpImage>;

/** Chave do catálogo para o endereço escrito no Markdown ("imagens/x.webp"); nula para qualquer outro endereço. */
export function helpImageKey(url: string, section: HelpSection): string | null {
  const match = /^imagens\/([a-z0-9]+(?:-[a-z0-9]+)*\.webp)$/.exec(url);
  return match && section !== PROCEDURES_SECTION ? `${section}/${match[1]}` : null;
}

export type PopTocItem = { id: string; text: string; depth: 2 | 3 };

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const hastText = (node: HastNode): string =>
  node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(hastText).join("");

/** Âncora legível e estável: "3. Modalidade de registro" → "3-modalidade-de-registro". */
export function headingId(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "secao"
  );
}

/**
 * Depois do Markdown virar HTML: id em cada h2/h3 (índice "Nesta página" e links para um passo), link "Voltar ao
 * índice" antes de cada seção a partir da segunda (só no celular, pelo CSS) e caixas do checklist só desenhadas
 * (o `<input disabled>` do GFM era lido como "caixa de seleção indisponível" e não marcava nada).
 */
function figureOf(node: HastNode, section: HelpSection, images: HelpImages): HastNode | null | undefined {
  const [image, ...others] = node.tagName === "p" ? (node.children ?? []) : [];
  if (image?.tagName !== "img" || others.length) return undefined;
  const key = helpImageKey(String(image.properties?.src ?? ""), section);
  const data = key ? images[key] : undefined;
  if (!data) return null;
  const src = `${HELP_PATH}/imagens/${key}?v=${data.hash}`;
  const caption = image.properties?.title;
  return {
    type: "element",
    tagName: "figure",
    properties: { className: ["geas-prose__figure"], style: `max-width:${data.width}px` },
    children: [
      {
        type: "element",
        tagName: "a",
        properties: { href: src, title: "Ampliar", ariaHasPopup: "dialog" },
        children: [
          {
            type: "element",
            tagName: "img",
            properties: { src, alt: image.properties?.alt, width: data.width, height: data.height, loading: "lazy" },
            children: [],
          },
        ],
      },
      ...(caption
        ? [
            {
              type: "element",
              tagName: "figcaption",
              properties: {},
              children: [{ type: "text", value: String(caption) }],
            },
          ]
        : []),
    ],
  };
}

function decorate(toc: PopTocItem[], section: HelpSection, images: HelpImages) {
  return (tree: HastNode) => {
    const used = new Map<string, number>();
    const visit = (node: HastNode) => {
      const children = node.children;
      if (!children) return;
      const next: HastNode[] = [];
      for (const child of children) {
        // imagem sozinha no parágrafo vira figura; fora do catálogo não aparece (lib/pops.test.ts acusa)
        const figure = figureOf(child, section, images);
        if (figure !== undefined) {
          if (figure) next.push(figure);
          continue;
        }
        if (child.type === "element" && (child.tagName === "h2" || child.tagName === "h3")) {
          const text = hastText(child).trim();
          const base = headingId(text);
          const count = (used.get(base) ?? 0) + 1;
          used.set(base, count);
          const id = count === 1 ? base : `${base}-${count}`;
          child.properties = { ...child.properties, id };
          if (child.tagName === "h2" && toc.some((item) => item.depth === 2))
            next.push({
              type: "element",
              tagName: "a",
              properties: { href: "#indice", className: ["geas-prose__top"] },
              children: [{ type: "text", value: "Voltar ao índice" }],
            });
          toc.push({ id, text, depth: child.tagName === "h2" ? 2 : 3 });
        }
        if (child.type === "element" && child.tagName === "table") {
          next.push({
            type: "element",
            tagName: "div",
            properties: { className: ["geas-prose__table"], tabIndex: 0, role: "group", ariaLabel: "Tabela" },
            children: [child],
          });
          continue;
        }
        if (child.type === "element" && child.tagName === "input" && child.properties?.type === "checkbox") {
          next.push({
            type: "element",
            tagName: "span",
            properties: { className: ["geas-prose__box"], ariaHidden: "true" },
            children: [],
          });
          continue;
        }
        visit(child);
        next.push(child);
      }
      node.children = next;
    };
    visit(tree);
  };
}

/**
 * Markdown → HTML (GFM: tabelas, listas de tarefas, riscado) e o índice dos títulos. HTML cru escrito no Markdown
 * não passa (`remark-rehype` sem `allowDangerousHtml`): o texto é do repositório, mas a página não precisa dele.
 */
export function renderPop(
  body: string,
  section: HelpSection = PROCEDURES_SECTION,
  images: HelpImages = {},
): { html: string; toc: PopTocItem[] } {
  const toc: PopTocItem[] = [];
  const html = String(
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(rewriteLinks, section)
      .use(remarkRehype)
      .use(() => decorate(toc, section, images))
      .use(rehypeStringify)
      .processSync(body),
  );
  return { html, toc };
}
