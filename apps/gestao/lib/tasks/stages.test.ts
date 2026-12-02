import { describe, expect, it } from "vitest";
import { stagePreset } from "@/lib/tasks/model";
import { parseStagesText, stagesText } from "@/lib/tasks/stages";

describe("etapas em texto", () => {
  it("lê nome e meses, com mês único e do ano anterior", () => {
    expect(parseStagesText("Escolha: nov/26-fev; 1º ciclo: jul; 2º ciclo: 8-12", 2027)).toEqual({
      stages: [
        { id: null, label: "Escolha", startsOn: "2026-11-01", endsOn: "2027-02-01" },
        { id: null, label: "1º ciclo", startsOn: "2027-07-01", endsOn: "2027-07-01" },
        { id: null, label: "2º ciclo", startsOn: "2027-08-01", endsOn: "2027-12-01" },
      ],
    });
  });

  it("1;2, 1 ou 2 viram os semestres", () => {
    expect(parseStagesText("1;2", 2027)).toEqual({ stages: stagePreset("semestres", 2027) });
    expect(parseStagesText("2", 2027)).toEqual({ stages: [stagePreset("semestres", 2027)[1]] });
  });

  it("recusa etapa sem meses ou invertida", () => {
    expect(parseStagesText("Escolha", 2027)).toHaveProperty("error");
    expect(parseStagesText("Escolha: jul-mar", 2027)).toHaveProperty("error");
    expect(parseStagesText("Escolha: xyz", 2027)).toHaveProperty("error");
  });

  it("escreve e relê igual", () => {
    const stages = stagePreset("bimestres", 2027);
    expect(stagesText(stages, 2027)).toBe(
      "1º bimestre: jan-fev; 2º bimestre: mar-abr; 3º bimestre: mai-jun; 4º bimestre: jul-ago; 5º bimestre: set-out; 6º bimestre: nov-dez",
    );
    expect(parseStagesText(stagesText(stages, 2027), 2027)).toEqual({ stages });
  });
});
