import { describe, expect, it } from "vitest";
import {
  compareVariants,
  variantOrder,
  variantRows,
  variantSave,
  type VariantDraft,
  type VariantLot,
} from "./variants";

const lot = (variant: string | null, quantity: number, forSale = false, price: number | null = null): VariantLot => ({
  variant,
  quantity,
  for_sale: forSale,
  sale_price_cents: price,
});

describe("compareVariants", () => {
  it("sem variação primeiro, depois as ordenadas, depois as outras pelo nome", () => {
    const order = compareVariants(
      new Map([
        ["P", 0],
        ["M", 1],
        ["G", 2],
      ]),
    );
    expect(["GG", "G", null, "M", "EG", "P"].sort(order)).toEqual([null, "P", "M", "G", "EG", "GG"]);
  });

  it("sem posição, pelo nome com números em ordem natural", () => {
    expect(["10", "2", "1"].sort(compareVariants(new Map()))).toEqual(["1", "2", "10"]);
  });
});

describe("variantRows", () => {
  it("soma o saldo por variação e resume a venda", () => {
    const rows = variantRows(
      [lot("M", 3, true, 3500), lot("M", 2, true, 3500), lot("P", 4), lot("G", 1, true, 3500), lot("G", 2)],
      [
        { variant: "P", position: 0 },
        { variant: "M", position: 1 },
        { variant: "G", position: 2 },
      ],
    );
    expect(rows).toEqual([
      { variant: "P", quantity: 4, sale: "nao", priceCents: null, mixedPrice: false },
      { variant: "M", quantity: 5, sale: "sim", priceCents: 3500, mixedPrice: false },
      { variant: "G", quantity: 3, sale: "misto", priceCents: 3500, mixedPrice: false },
    ]);
  });

  it("preços diferentes viram mixedPrice; variação esgotada com posição aparece com 0", () => {
    const rows = variantRows(
      [lot(null, 1), lot("M", 1, true, 3000), lot("M", 1, true, 3500), lot("GG", 0, true, 4000)],
      [{ variant: "GG", position: 0 }],
    );
    expect(rows.map((row) => [row.variant, row.quantity, row.priceCents, row.mixedPrice])).toEqual([
      [null, 1, null, false],
      ["GG", 0, null, false],
      ["M", 2, null, true],
    ]);
  });
});

describe("variantSave", () => {
  const draft = (row: Partial<VariantDraft> & { variant: string | null }): VariantDraft => ({
    quantity: 1,
    sale: "nao",
    priceCents: null,
    mixedPrice: false,
    dirty: false,
    ...row,
  });

  it("só as linhas mexidas levam a venda; misto não mexe", () => {
    expect(
      variantSave([
        draft({ variant: "P" }),
        draft({ variant: "M", sale: "sim", priceCents: 3500, dirty: true }),
        draft({ variant: "G", sale: "nao", priceCents: 3500, dirty: true }),
        draft({ variant: "GG", sale: "misto", dirty: true }),
      ]),
    ).toEqual({
      items: [
        { variant: "P", forSale: null, priceCents: null },
        { variant: "M", forSale: true, priceCents: 3500 },
        { variant: "G", forSale: false, priceCents: null },
        { variant: "GG", forSale: null, priceCents: null },
      ],
    });
  });

  it("à venda sem preço é erro", () => {
    expect(variantSave([draft({ variant: null, sale: "sim", dirty: true })])).toEqual({
      error: "Informe o preço de venda de Sem variação.",
    });
  });
});

it("variantOrder deixa a sem variação de fora", () => {
  expect(variantOrder([{ variant: null }, { variant: "P" }, { variant: "M" }])).toEqual(["P", "M"]);
});
