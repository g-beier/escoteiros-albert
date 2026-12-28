import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  findHelpArticles,
  parsePop,
  helpHref,
  helpImageKey,
  helpContentDirectory,
  renderPop,
  sortPops,
  HELP_SECTIONS,
  helpSectionOf,
} from "./pops";
import { helpArticlePath } from "./ajuda";
import helpImages from "@/content/ajuda/imagens.json";

const doc = (front: string, body = "Texto.") => `---\n${front}\n---\n${body}`;

describe("parsePop", () => {
  it("lê o frontmatter com padrões", () => {
    expect(parsePop("a-b", doc("title: Fazer algo\nupdated: 2026-12-04"))).toMatchObject({
      slug: "a-b",
      title: "Fazer algo",
      module: "geral",
      updated: "2026-12-04",
      draft: false,
      body: "Texto.",
    });
  });

  it("recusa com o arquivo e o campo", () => {
    expect(() => parsePop("x", "sem frontmatter")).toThrow(/POP "x": falta o frontmatter/);
    expect(() => parsePop("x", doc("summary: só"))).toThrow(/POP "x": title/);
    expect(() => parsePop("x", doc("title: T\nmodule: tesouraria"))).toThrow(/POP "x": module/);
    expect(() => parsePop("x", doc("title: T\nupdated: 4/12/2026"))).toThrow(/AAAA-MM-DD/);
    expect(() => parsePop("Com Espaço", doc("title: T"))).toThrow(/nome do arquivo/);
  });
});

describe("findHelpArticles", () => {
  const articles = [
    parsePop("a", doc("title: Conciliar o mês\nsummary: Extrato do banco\nmodule: financeiro")),
    parsePop("b", doc("title: Importar o extrato\nmodule: financeiro")),
    parsePop("c", doc("title: Inscrição de jovens\ncode: POP 01")),
  ];
  const found = (...terms: string[]) => findHelpArticles(articles, terms).map(({ slug }) => slug);

  it("procura no título, no resumo, na seção e no código; o título vem primeiro", () => {
    expect(found("extrato")).toEqual(["b", "a"]);
    expect(found("financeiro", "mes")).toEqual(["a"]);
    expect(found("pop", "01")).toEqual(["c"]);
    expect(found("extrato", "jovens")).toEqual([]);
    expect(found()).toEqual([]);
  });
});

describe("renderPop", () => {
  it("GFM, links entre POPs e sem HTML cru", () => {
    const { html } = renderPop(
      "| a | b |\n| - | - |\n| 1 | 2 |\n\n[outro](outro-pop.md#passo) [site](https://exemplo.org) <script>x</script>",
    );
    expect(html).toContain('<div class="geas-prose__table" tabindex="0" role="group" aria-label="Tabela"><table>');
    expect(html).toContain('href="/ajuda/pops/outro-pop#passo"');
    expect(html).toContain('href="https://exemplo.org"');
    expect(html).not.toContain("<script>");
  });

  it("índice com âncoras únicas e 'Voltar ao índice' a partir da 2ª seção", () => {
    const { html, toc } = renderPop("## Triagem – DA\n\n### 1. Recepção\n\n## Resumo\n\n### 1. Recepção\n");
    expect(toc).toEqual([
      { id: "triagem-da", text: "Triagem – DA", depth: 2 },
      { id: "1-recepcao", text: "1. Recepção", depth: 3 },
      { id: "resumo", text: "Resumo", depth: 2 },
      { id: "1-recepcao-2", text: "1. Recepção", depth: 3 },
    ]);
    expect(html).toContain('<h2 id="triagem-da">');
    expect(html.match(/geas-prose__top/g)).toHaveLength(1);
    expect(html.indexOf("geas-prose__top")).toBeLessThan(html.indexOf('id="resumo"'));
  });

  it("checklist vira caixa desenhada, sem input", () => {
    const { html } = renderPop("- [ ] Conferir vaga\n- [x] Feito\n");
    expect(html).not.toContain("<input");
    expect(html.match(/<span class="geas-prose__box" aria-hidden="true"><\/span>/g)).toHaveLength(2);
  });

  it("resolve links locais, entre módulos e entre guias e POPs", () => {
    expect(helpHref("./a-b.md", "financeiro")).toBe("/ajuda/financeiro/a-b");
    expect(helpHref("../inventario/a-b.md#passo", "financeiro")).toBe("/ajuda/inventario/a-b#passo");
    expect(helpHref("../../pops/inscricao-de-jovens.md", "associados")).toBe("/ajuda/pops/inscricao-de-jovens");
    expect(helpHref("../ajuda/associados/a-b.md", "procedimentos")).toBe("/ajuda/associados/a-b");
    expect(helpHref("../docs/x.md", "financeiro")).toBe("../docs/x.md");
    expect(helpHref("/financeiro", "financeiro")).toBe("/financeiro");
  });
});

it("sortPops: procedimentos com código primeiro (por código), depois guias por módulo, order, título", () => {
  const meta = (slug: string, module: "geral" | "financeiro", title: string, order?: number, code?: string) =>
    ({ slug, module, title, order, code, draft: false }) as const;
  expect(
    sortPops([
      meta("c", "financeiro", "B"),
      meta("d", "financeiro", "Z", 1),
      meta("pop10", "financeiro", "X", undefined, "POP 10"),
      meta("a", "geral", "Á"),
      meta("pop2", "geral", "Y", undefined, "POP 02"),
      meta("b", "financeiro", "A"),
    ]).map((p) => p.slug),
  ).toEqual(["pop2", "pop10", "a", "d", "b", "c"]);
});

it("agrupa procedimentos separados mesmo quando tratam de um módulo", () => {
  expect(HELP_SECTIONS.slice(0, 2)).toEqual(["geral", "procedimentos"]);
  expect(helpSectionOf({ code: "POP 01", module: "associados" })).toBe("procedimentos");
  expect(helpSectionOf({ module: "associados" })).toBe("associados");
});

it("todos os artigos da Ajuda e seus links são válidos", () => {
  const dir = path.join(__dirname, "..", "content");
  parsePop("modelo", fs.readFileSync(path.join(dir, "pops", "_modelo.md"), "utf8"));
  const files = HELP_SECTIONS.flatMap((section) =>
    fs
      .readdirSync(path.join(dir, helpContentDirectory(section)))
      .filter((name) => name.endsWith(".md") && !name.startsWith("_"))
      .map((name) => {
        const pop = parsePop(
          name.slice(0, -3),
          fs.readFileSync(path.join(dir, helpContentDirectory(section), name), "utf8"),
        );
        expect(helpSectionOf(pop), `${section}/${name}`).toBe(section);
        return pop;
      }),
  );
  expect(files.length).toBeGreaterThan(0);
  const slugs = new Set(files.map(({ slug }) => slug));
  const published = new Set(
    files.filter(({ draft }) => !draft).map((item) => helpArticlePath(helpSectionOf(item), item.slug)),
  );
  expect(slugs.size).toBe(files.length);
  for (const pop of files.filter(({ draft }) => !draft)) {
    const { html } = renderPop(pop.body, helpSectionOf(pop));
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      const target = href.split("#")[0];
      if (target.startsWith("/ajuda/")) expect(published, `${pop.slug} → ${target}`).toContain(target);
      else expect(target, `${pop.slug} → ${target}`).not.toMatch(/\.md$/);
    }
  }
});

describe("imagens dos guias", () => {
  const images = { "acoes/tela.webp": { width: 300, height: 200, hash: "abc", sources: [] } };

  it("vira figura com legenda, tamanho e endereço da rota com sessão", () => {
    const { html } = renderPop('![Tela com um evento.](imagens/tela.webp "Um evento.")', "acoes", images);
    expect(html).toContain('<figure class="geas-prose__figure" style="max-width:300px">');
    expect(html).toContain(
      'src="/ajuda/imagens/acoes/tela.webp?v=abc" alt="Tela com um evento." width="300" height="200"',
    );
    expect(html).toContain("<figcaption>Um evento.</figcaption>");
  });

  it("não mostra imagem fora do catálogo nem de outro endereço", () => {
    for (const url of ["imagens/outra.webp", "../geral/imagens/tela.webp", "https://example.org/tela.webp"])
      expect(renderPop(`![x](${url})`, "acoes", images).html).not.toContain("<img");
  });

  // conferência leve, sem abrir navegador: quem refaz as imagens é `npm run ajuda:imagens`
  it("artigos, catálogo e arquivos batem", () => {
    const dir = path.join(__dirname, "..", "content", "ajuda");
    const used = new Set<string>();
    for (const section of HELP_SECTIONS.filter((s) => s !== "procedimentos"))
      for (const name of fs.readdirSync(path.join(dir, section)).filter((file) => file.endsWith(".md")))
        for (const [, alt, url] of fs
          .readFileSync(path.join(dir, section, name), "utf8")
          .matchAll(/!\[([^\]]*)\]\(([^\s)]+)/g)) {
          const key = helpImageKey(url, section);
          expect(alt.trim(), `${name}: ${url} sem descrição`).not.toBe("");
          expect(key && key in helpImages, `${name}: ${url} fora do catálogo`).toBe(true);
          used.add(key!);
        }
    expect([...used].sort()).toEqual(Object.keys(helpImages).sort());
    for (const [key, { sources }] of Object.entries(helpImages)) {
      const file = path.join(dir, key.replace("/", "/imagens/"));
      expect(fs.statSync(file).size, `${key} passa de 150 KB`).toBeLessThan(150 * 1024);
      for (const source of sources)
        expect(
          fs.existsSync(path.join(__dirname, "..", source)) || source.endsWith("timeline-"),
          `${key}: ${source}`,
        ).toBe(true);
    }
  });
});
