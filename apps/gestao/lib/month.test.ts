import { expect, it } from "vitest";
import { isMonth, monthRangeTitle, monthsOfYear, monthTitle } from "@geas/ui/lib/month";

it("escreve um mês e um período de meses", () => {
  expect(monthTitle("2027-03")).toBe("Março de 2027");
  expect(monthRangeTitle({ from: "2027-03", to: "2027-03" })).toBe("Março de 2027");
  expect(monthRangeTitle({ from: "2027-03", to: "2027-05" })).toBe("Mar – mai de 2027");
  expect(monthRangeTitle({ from: "2026-11", to: "2027-02" })).toBe("Nov de 2026 – fev de 2027");
  expect(monthRangeTitle({ from: "", to: "" })).toBe("");
});

it("os doze meses do ano são válidos", () => {
  expect(monthsOfYear(2027)).toHaveLength(12);
  expect(monthsOfYear(2027).every(isMonth)).toBe(true);
  expect(isMonth("2027-13")).toBe(false);
});
