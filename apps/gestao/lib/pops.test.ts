import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parsePop, popHref, renderPop, sortPops } from "./pops";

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

describe("renderPop", () => {
  it("GFM, links entre POPs e sem HTML cru", () => {
    const { html } = renderPop(
      "| a | b |\n| - | - |\n| 1 | 2 |\n\n[outro](outro-pop.md#passo) [site](https://exemplo.org) <script>x</script>",
    );
    expect(html).toContain("<table>");
    expect(html).toContain('href="/pops/outro-pop#passo"');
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

  it("popHref só mexe em links para .md do mesmo diretório", () => {
    expect(popHref("./a-b.md")).toBe("/pops/a-b");
    expect(popHref("../docs/x.md")).toBe("../docs/x.md");
    expect(popHref("/financeiro")).toBe("/financeiro");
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

it("todos os arquivos de content/pops são válidos", () => {
  const dir = path.join(__dirname, "..", "content", "pops");
  const files = fs.readdirSync(dir).filter((name) => name.endsWith(".md"));
  expect(files.length).toBeGreaterThan(0);
  const slugs = new Set(files.filter((name) => !name.startsWith("_")).map((name) => name.slice(0, -3)));
  for (const name of files) {
    const pop = parsePop(
      name.startsWith("_") ? name.slice(1, -3) : name.slice(0, -3),
      fs.readFileSync(path.join(dir, name), "utf8"),
    );
    // links para outros POPs apontam para arquivos que existem (o modelo usa um nome de exemplo)
    if (name.startsWith("_")) continue;
    for (const [, target] of renderPop(pop.body).html.matchAll(/href="\/pops\/([a-z0-9-]+)/g))
      expect(slugs, `${name} → ${target}.md`).toContain(target);
  }
});
