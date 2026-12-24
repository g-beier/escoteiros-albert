import { describe, expect, it } from "vitest";
import { buildDoc22, buildPendingReport, pendingItem, type PendingPart } from "./control-reports";
import { controlBlocks } from "./control-rows";
import { controlInput, controlItems } from "./control-reports.fixture";

// Nomes fictícios (fixture do Doc 10 com itens e situações em control-reports.fixture.ts). Hoje: 20/11/2026.

const summary = (part: PendingPart) =>
  [...part.blocks.map((b) => ({ title: b.title, families: b.families })), { title: "-", families: part.removals }].map(
    (b) => [b.title, b.families.map((f) => f.map((p) => [p.name, p.items.map((i) => `${i.item} (${i.status})`)]))],
  );

describe("controlBlocks", () => {
  it("jovens com responsáveis (sem o responsável que é associado ativo); adultos com as funções", () => {
    const { blocks, homes } = controlBlocks({ ...controlInput, audience: "jovem" });
    expect(blocks.map((b) => b.person.id)).toEqual(["bia", "caio", "davi", "isa", "sol", "leo"]);
    expect(blocks[0].relatives.map((r) => [r.id, r.detail])).toEqual([["pai", "Pai"]]);
    expect(homes.get("pai")).toBe("bia");
    expect(homes.get("luana")).toBe("sol");
    const adults = controlBlocks({ ...controlInput, audience: "adulto" }).blocks;
    expect(adults.find((b) => b.person.id === "ana")?.person.detail).toBe("Escotista · Diretor eleito");
    expect(adults.every((b) => b.relatives.length === 0)).toBe(true);
  });

  it("include escolhe quem entra (ex.: desligados)", () => {
    const { blocks } = controlBlocks({ ...controlInput, audience: "jovem", include: (p) => !p.active });
    expect(blocks.map((b) => b.person.id)).toEqual(["ex"]);
  });

  it("exibe somente jovens com registro definitivo e mantém o familiar sob o irmão elegível", () => {
    const associates = controlInput.associates.map((a) =>
      a.id === "bia" || a.id === "ex" ? { ...a, registration: "provisorio" as const } : a,
    );
    const input = { ...controlInput, associates };
    const { blocks, homes } = controlBlocks({ ...input, audience: "jovem", include: () => true });
    expect(blocks.map((b) => b.person.id)).toEqual(["caio", "davi", "isa", "sol", "leo"]);
    expect(homes.get("pai")).toBe("davi");
    expect(controlBlocks({ ...input, audience: "adulto" }).blocks.some((b) => b.person.id === "eva")).toBe(true);

    const [youth] = buildDoc22(input).parts;
    expect(youth.blocks.flatMap((b) => b.families.flat().map((r) => r.name))).not.toContain("Bia Lobinha");
    const [pending] = buildPendingReport(input).parts;
    expect(pending.removals).toEqual([]);
  });
});

describe("Relatório de pendências", () => {
  const [youth, adults] = buildPendingReport(controlInput).parts;

  it("jovens por seção: só famílias com pendência; responsável compartilhado uma vez; desligados só a remover", () => {
    expect(summary(youth)).toEqual([
      [
        "Alcateia",
        [
          [
            ["Bia Lobinha", []],
            ["PAI", ["WhatsApp Só Avisos (Pendente)"]],
          ],
          [["Caio Lobinho", ["Ficha de associação (Sem registro)", "Validade do registro (Sem registro)"]]],
        ],
      ],
      [
        "Tropa",
        [
          [["Isa Escoteira", ["Validade do registro: 01/01/26 (Desatualizado)"]]],
          [
            ["Sol Escoteira", []],
            ["LUANA", ["WhatsApp Só Avisos (Sem registro)"]],
          ],
        ],
      ],
      [
        "Escoteiro (sem seção)",
        [[["Leo Solto", ["Ficha de associação (Sem registro)", "Validade do registro (Sem registro)"]]]],
      ],
      ["-", [[["Ex Desligado", ["Ficha de associação (A remover)"]]]]],
    ]);
    expect([youth.people, youth.pending]).toEqual([6, 8]);
    expect(youth.blocks[0]).toMatchObject({ people: 2, pending: 3 });
  });

  it("nome em vermelho para cadastro a revisar; detalhe só do responsável (o jovem já está na seção)", () => {
    const caio = youth.blocks[0].families[1][0];
    expect(caio).toMatchObject({ red: true, detail: null });
    expect(youth.blocks[0].families[0][1]).toMatchObject({ relative: true, detail: "Pai" });
  });

  it("adultos por função (escotista > diretor > comissão fiscal > outras > sem função), com as funções no detalhe", () => {
    expect(summary(adults)).toEqual([
      ["Diretores", [[["Eva Diretora", ["WhatsApp Só Avisos (Pendente)"]]]]],
      ["Sem função", [[["Sara Sem Função", ["Ficha de aptidão (A verificar)"]]]]],
      ["-", []],
    ]);
    expect(adults.blocks[0].families[0][0].detail).toBe("Diretor nomeado");
  });

  it("diretorias ocultas ficam de fora", () => {
    const [part] = buildPendingReport({ ...controlInput, hidden: ["comunicacao"] }).parts;
    expect(part.blocks.map((b) => b.title)).toEqual(["Alcateia", "Tropa", "Escoteiro (sem seção)"]);
    expect(part.blocks[0].families.map((f) => f.map((p) => p.name))).toEqual([["Caio Lobinho"]]);
  });

  it("pendingItem: item (com o valor) e situação", () => {
    const validade = controlItems.find((i) => i.id === "validade")!;
    expect(pendingItem(validade, undefined, "sem_registro")).toEqual({
      item: "Validade do registro",
      status: "Sem registro",
    });
    expect(
      pendingItem(
        validade,
        controlInput.statuses.find((r) => r.associate_id === "isa" && r.item_id === "validade"),
        "desatualizado",
      ),
    ).toEqual({ item: "Validade do registro: 01/01/26", status: "Desatualizado" });
  });
});

describe("Doc 22", () => {
  const [youth, adults] = buildDoc22(controlInput).parts;

  it("colunas por diretoria (itens ativos do público; jovens incluem os de responsável)", () => {
    expect(youth.groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ["Métodos Educativos", ["ficha", "aptidao"]],
      ["Administrativa", ["validade"]],
      ["Comunicação", ["whats"]],
    ]);
    const [part] = buildDoc22({ ...controlInput, hidden: ["metodos_educativos"] }).parts;
    expect(part.groups.map((g) => g.directorate)).toEqual(["administrativa", "comunicacao"]);
  });

  it("todos os ativos, por seção, com a família junta; célula vazia fora do público; valor da data", () => {
    expect(youth.blocks.map((b) => [b.title, b.families.map((f) => f.map((r) => r.name))])).toEqual([
      ["Alcateia", [["Bia Lobinha", "PAI"], ["Caio Lobinho"]]],
      ["Tropa", [["Davi Escoteiro"], ["Isa Escoteira", "ROBERTO", "INES"], ["Sol Escoteira", "LUANA"]]],
      ["Escoteiro (sem seção)", [["Leo Solto"]]],
    ]);
    const [bia, pai] = youth.blocks[0].families[0];
    expect(bia.cells.map((c) => c.text)).toEqual(["OK", "", "31/03/27", ""]);
    expect(pai.cells.map((c) => [c.text, c.pending])).toEqual([
      ["", false],
      ["OK", false],
      ["", false],
      ["Pend.", true],
    ]);
    const isa = youth.blocks[1].families[1][0];
    expect(isa.cells[2]).toEqual({ text: "01/01/26", tone: "warn", applies: true, pending: true });
  });

  it("totais por coluna e pendências", () => {
    expect(youth.totals).toEqual([
      { ok: 4, total: 6 },
      { ok: 4, total: 4 },
      { ok: 3, total: 6 },
      { ok: 2, total: 4 },
    ]);
    expect(youth.pending).toBe(7);
    expect(adults.blocks.map((b) => b.title)).toEqual([
      "Escotistas",
      "Diretores",
      "Comissão Fiscal",
      "Outras funções",
      "Sem função",
    ]);
    expect(adults.pending).toBe(2);
  });
});
