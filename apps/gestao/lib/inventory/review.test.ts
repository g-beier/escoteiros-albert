import { describe, expect, it } from "vitest";
import { answerLabel, describeMovement, movementUnit } from "./movements";
import { correctedStock, correctionOf, refusalOf, reviewItem, reviewLabel } from "./review";

const paths = new Map([
  ["a", "Sede"],
  ["b", "Sede › Armário"],
]);
const lot = {
  id: 1,
  kind: "entrada" as const,
  quantity: 12,
  from_location_id: null,
  to_location_id: "b",
  item_location_id: "b",
  item_quantity: 9,
  from_condition: null,
  to_condition: "bom" as const,
  write_off_reason: null,
  details: {},
  lot_id: "l",
  unit_id: null,
  unit_label: null,
  channel: "web" as const,
  notes: null,
  material_id: "m",
  material_name: "Caneca",
};
const unit = { ...lot, lot_id: null, unit_id: "u", unit_label: "GEAS-001-0001", quantity: 1, item_quantity: null };

describe("corrigir", () => {
  it("a diferença vale sobre o que o lote tem hoje", () => {
    const entry = correctionOf(lot);
    expect(entry).toMatchObject({ field: "quantity", registered: 12, stock: 9 });
    if (entry?.field !== "quantity") throw new Error();
    expect(correctedStock(entry, 10)).toBe(7);
    const out = correctionOf({ ...lot, kind: "baixa", quantity: 3, write_off_reason: "perda" });
    if (out?.field !== "quantity") throw new Error();
    expect(correctedStock(out, 1)).toBe(11);
  });
  it("ajuste parte da contagem gravada", () =>
    expect(correctionOf({ ...lot, kind: "ajuste", quantity: 1, details: { from: 8, to: 9 } })).toMatchObject({
      registered: 9,
      label: "Quantas havia",
    }));
  it("transferência e condição: a peça não tem quantidade", () => {
    const move = { kind: "transferencia" as const, from_location_id: "a" };
    expect(correctionOf({ ...lot, ...move })).toEqual({ field: "location", from: "a", to: "b", quantity: 12 });
    expect(correctionOf({ ...unit, ...move })).toMatchObject({ quantity: null });
    expect(correctionOf({ ...unit, kind: "condicao" })).toMatchObject({ field: "condition", to: "bom" });
  });
  it("entrada de peça, edição e venda não têm um campo só a acertar", () => {
    expect(correctionOf(unit)).toBeNull();
    expect(correctionOf({ ...lot, kind: "edicao", details: { action: "lot_updated" } })).toBeNull();
    expect(correctionOf({ ...lot, kind: "baixa", write_off_reason: "venda" })).toBeNull();
  });
});

describe("recusar", () => {
  it("diz o que volta", () => {
    expect(refusalOf({ ...lot, item_quantity: 12 }, paths)).toEqual({ effect: "O lote passa de 12 para 0." });
    expect(refusalOf({ ...lot, kind: "ajuste", details: { from: 8, to: 9 } }, paths)?.effect).toBe(
      "O lote passa de 9 para 8.",
    );
    expect(refusalOf({ ...lot, kind: "transferencia", from_location_id: "a" }, paths)?.effect).toBe(
      "As 12 unidades voltam para Sede.",
    );
    expect(refusalOf({ ...unit, kind: "condicao", from_condition: "ruim" }, paths)?.effect).toBe(
      "A peça volta para Ruim.",
    );
  });
  it("bloqueia quando as unidades já saíram", () => expect(refusalOf(lot, paths)?.blocked).toBe(true));
  it("venda se resolve no Financeiro; unificação, no material", () => {
    expect(refusalOf({ ...lot, kind: "baixa", write_off_reason: "venda" }, paths)).toBeNull();
    expect(refusalOf({ ...lot, kind: "edicao", details: { action: "material_merged" } }, paths)).toBeNull();
  });
});

describe("textos", () => {
  it("descreve o movimento", () => {
    expect(describeMovement(lot, paths)).toBe("12 un. em Sede › Armário, bom");
    const out = {
      ...lot,
      kind: "baixa" as const,
      from_location_id: "a",
      quantity: 3,
      write_off_reason: "perda" as const,
    };
    expect(describeMovement(out, paths)).toBe("Perda de 3 un. em Sede");
    expect(describeMovement(out, paths, { units: false })).toBe("Perda em Sede");
  });
  it("título com a peça; a etiqueta da peça recusada fica nos detalhes", () => {
    expect(reviewItem(unit, paths).title).toBe("Entrada de Caneca (GEAS-001-0001)");
    expect(movementUnit({ ...unit, unit_id: null, unit_label: null, details: { tag: "GEAS-001-0002" } })).toBe(
      "GEAS-001-0002",
    );
  });
  it("resultado da revisão", () => {
    expect(reviewLabel({ review_status: "revisado", details: { outcome: "recusada" } })).toBe("Recusada");
    expect(reviewLabel({ review_status: "revisado", details: {} })).toBe("Revisado");
    expect(answerLabel({ answers: { id: 1, kind: "baixa", outcome: "corrigida" } })).toBe("Correção de baixa");
    expect(answerLabel({})).toBeNull();
  });
});
