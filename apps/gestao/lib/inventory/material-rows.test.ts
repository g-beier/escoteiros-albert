import { describe, expect, it } from "vitest";
import { listedMaterial, stockLine } from "./material-rows";
import type { MaterialRow, StockRow } from "./model";

const material: MaterialRow = {
  id: "m1",
  name: "Barraca",
  tracking: "lot",
  consumable: false,
  minimum_quantity: null,
  active: true,
  quantity: 4,
  next_expiry: null,
  below_minimum: false,
  for_sale: false,
  sale_price_cents: null,
};
const stock: StockRow = {
  material_id: "m1",
  location_id: "l1",
  quantity: 4,
  value_cents: 0,
  next_expiry: null,
  worst_condition: null,
  conditions: {},
  min_unit_cents: null,
  max_unit_cents: null,
};
const line = (changes: Partial<StockRow> = {}, previous: [number | null, number | null] = [null, null]) => ({
  ...stock,
  ...changes,
  material,
  previous,
});

describe("linhas compactas da lista de Materiais", () => {
  it("leva só os campos preenchidos", () => {
    expect(listedMaterial(material)).toEqual({ id: "m1", name: "Barraca", lot: true });
    expect(stockLine(line(), 0)).toEqual({ m: 0, quantity: 4 });
  });

  it("leva mínimo, total e marcas do material", () => {
    expect(
      listedMaterial({ ...material, tracking: "unit", minimum_quantity: 0, consumable: true, active: false }),
    ).toEqual({ id: "m1", name: "Barraca", total: 4, minimum: 0, consumable: true, inactive: true });
    expect(listedMaterial({ ...material, minimum_quantity: 9, below_minimum: true })).toMatchObject({
      total: 4,
      minimum: 9,
      below: true,
    });
  });

  it("leva estados, contagens, valores e venda da divisão", () => {
    const row = stockLine(
      line(
        {
          worst_condition: "ruim",
          conditions: { bom: 3, ruim: 1 },
          min_unit_cents: 0,
          max_unit_cents: 500,
          value_cents: 1500,
          sale_quantity: 2,
          min_sale_cents: 2500,
        },
        [0, null],
      ),
      3,
      0,
    );
    expect(row).toEqual({
      m: 3,
      l: 0,
      quantity: 4,
      condition: "ruim",
      breakdown: "1 ruim · 3 bom",
      previous: [0, null],
      unit: [0, 500],
      value: 1500,
      sale: [2, 2500, 2500],
    });
  });

  it("não detalha um estado só", () => {
    expect(stockLine(line({ worst_condition: "bom", conditions: { bom: 4, ruim: 0 } }), 0)).not.toHaveProperty(
      "breakdown",
    );
  });
});
