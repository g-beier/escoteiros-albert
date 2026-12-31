import { describe, expect, it } from "vitest";
import { copyEnd, monthlyDates } from "./duplicate";
import { duplicateIssues } from "./validation";

describe("datas das cópias de um evento", () => {
  it("uma por mês até dezembro, na mesma terça do mês", () =>
    expect(monthlyDates("2027-08-10", 2027)).toEqual(["2027-09-14", "2027-10-12", "2027-11-09", "2027-12-14"]));
  it("a quinta semana vale como a última", () =>
    // 30/3/2027 é a 5ª terça; abril só tem quatro
    expect(monthlyDates("2027-03-30", 2027).slice(0, 3)).toEqual(["2027-04-27", "2027-05-25", "2027-06-29"]));
  it("da transição, segue pelo ano do plano; em dezembro não há próximo", () => {
    expect(monthlyDates("2026-12-08", 2027)).toHaveLength(12);
    expect(monthlyDates("2027-12-14", 2027)).toEqual([]);
  });
  it("pula os meses que já têm o evento", () =>
    expect(monthlyDates("2027-09-14", 2027, ["2027-11-30"])).toEqual(["2027-10-12", "2027-12-14"]));
  it("mantém a duração", () => {
    expect(copyEnd({ startsOn: "2027-01-30", endsOn: "2027-02-01" }, "2027-03-31")).toBe("2027-04-02");
    expect(copyEnd({ startsOn: "2027-01-30", endsOn: null }, "2027-03-31")).toBeNull();
  });
});

describe("duplicateIssues", () => {
  const data = (...dates: string[]) => {
    const form = new FormData();
    for (const date of dates) form.append("copyStartsOn", date);
    return form;
  };
  const limits = { from: "2026-11-01", year: 2027, taken: ["2027-02-09"] };
  const found = (...dates: string[]) => duplicateIssues(data(...dates), limits).map((i) => `${i.index}: ${i.message}`);

  it("datas livres no ano não têm erro", () => expect(found("2026-12-08", "2027-12-31")).toEqual([]));
  it("diz qual cópia está sem data, repetida, ocupada ou fora do ano", () =>
    expect(found("", "2027-03-09", "2027-03-09", "2027-02-09", "2028-01-11")).toEqual([
      "0: Informe a data ou remova a linha.",
      "2: Data repetida.",
      "3: Já existe este evento nesta data.",
      "4: Fora do ano de 2027.",
    ]));
  it("ano ainda sendo digitado não acusa", () => expect(found("0002-03-09")).toEqual([]));
});
