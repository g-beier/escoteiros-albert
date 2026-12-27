import { describe, expect, it } from "vitest";
import { holidaySaturday, holidaySaturdays, isKnownHoliday, saturdaysNearHolidays } from "@/lib/tasks/holidays";

describe("feriados no Calendário", () => {
  it("nacionais, do RS e de Porto Alegre já vêm marcados", () => {
    const known = ["2027-01-01", "2027-02-02", "2027-02-08", "2027-03-26", "2027-05-27", "2027-09-20", "2027-12-25"];
    expect(known.every(isKnownHoliday)).toBe(true);
    expect(isKnownHoliday("2027-04-23")).toBe(false); // Dia do Escoteiro
  });

  it("de sexta a segunda, cinza escuro; terça e quinta, claro; quarta, nenhum", () => {
    expect(holidaySaturday("2027-03-26")).toEqual({ saturday: "2027-03-27", bridge: false }); // sexta
    expect(holidaySaturday("2027-05-01")).toEqual({ saturday: "2027-05-01", bridge: false }); // sábado
    expect(holidaySaturday("2027-05-02")).toEqual({ saturday: "2027-05-01", bridge: false }); // domingo
    expect(holidaySaturday("2027-09-20")).toEqual({ saturday: "2027-09-18", bridge: false }); // segunda
    expect(holidaySaturday("2027-09-07")).toEqual({ saturday: "2027-09-04", bridge: true }); // terça
    expect(holidaySaturday("2027-05-27")).toEqual({ saturday: "2027-05-29", bridge: true }); // quinta
    expect(holidaySaturday("2027-04-21")).toBeNull(); // quarta
  });

  it("feriado de vários dias e dois feriados no mesmo sábado: o cinza escuro vence", () => {
    const carnaval = { title: "Carnaval", startsOn: "2027-02-08", endsOn: "2027-02-09" };
    expect(holidaySaturdays(carnaval)).toEqual([{ saturday: "2027-02-06", bridge: false }]);
    const near = saturdaysNearHolidays([{ title: "Outro", startsOn: "2027-02-04", endsOn: null }, carnaval]);
    expect([...near]).toEqual([["2027-02-06", { bridge: false, names: ["Outro", "Carnaval"] }]]);
  });
});
