import { describe, expect, it } from "vitest";
import { calendarDays, calendarRange } from "./home-calendar";

describe("calendarRange", () => {
  it("é o primeiro e o último dia que o calendário mostra", () => {
    for (const today of ["2026-12-20", "2026-12-24", "2026-12-26"]) {
      const days = calendarDays([], today);
      expect(calendarRange(today)).toEqual({ from: days[0].date, to: days.at(-1)!.date });
    }
  });
});

describe("calendarDays", () => {
  it("vai do domingo desta semana ao sábado da quarta semana, atravessando o ano", () => {
    const days = calendarDays([], "2026-12-24");
    expect(days).toHaveLength(28);
    expect(days[0].date).toBe("2026-12-20");
    expect(days[27].date).toBe("2027-01-16");
  });

  it("no domingo, começa no próprio dia", () => {
    expect(calendarDays([], "2026-12-20")[0].date).toBe("2026-12-20");
  });

  it("junta os itens do mesmo dia e deixa de fora os que não cabem", () => {
    const item = (date: string, title: string) => ({ date, title, kind: "Ação", mark: "agenda" as const });
    const days = calendarDays(
      [item("2026-12-26", "A"), item("2026-12-26", "B"), item("2027-01-17", "C")],
      "2026-12-24",
    );
    expect(days.filter((day) => day.items.length).map((day) => [day.date, day.items.map((i) => i.title)])).toEqual([
      ["2026-12-26", ["A", "B"]],
    ]);
  });
});
