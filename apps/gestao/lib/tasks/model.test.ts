import { describe, expect, it } from "vitest";
import { KIND_RULES, TASK_KINDS, defaultDueKind, kindShapeErrors } from "@/lib/tasks/model";

describe("tipos das Ações sem sobreposição (041)", () => {
  it("cada tipo aceita só o próprio acompanhamento e prazo", () => {
    expect(kindShapeErrors("evento", "mensal", null, "dia")).toEqual([]);
    expect(kindShapeErrors("evento", "unica", null, "dia")).toHaveLength(1);
    expect(kindShapeErrors("mes", "unica", "2027-09-30", "mes")).toEqual([]);
    expect(kindShapeErrors("mes", "unica", null, "mes")).toEqual(["Escolha o mês da ação do mês"]);
    expect(kindShapeErrors("mes", "etapas", "2027-09-30", "mes")).toHaveLength(1);
    expect(kindShapeErrors("sem_data", "unica", "2027-04-30", "ate")).toHaveLength(1);
    expect(kindShapeErrors("sem_data", "unica", null, "dia", [3, 6])).toEqual([]);
    expect(kindShapeErrors("sem_data", "unica", null, "dia", [])).toEqual([
      "Marque os meses em que a ação deve ser feita",
    ]);
    expect(kindShapeErrors("sem_data", "unica", null, "dia")).toEqual([]);
    expect(kindShapeErrors("sem_data", "etapas", null, "dia")).toEqual([]);
    expect(kindShapeErrors("sem_data", "continua", null, "dia")).toEqual([]);
    expect(kindShapeErrors("sem_data", "etapas", "2027-04-30", "ate")).toHaveLength(1);
    expect(kindShapeErrors("sem_data", "unica", "2027-04-30", "dia")).toHaveLength(1);
    expect(kindShapeErrors("sem_data", "mensal", null, "dia")).toHaveLength(1);
    expect(kindShapeErrors("continua", "continua", null, "dia")).toEqual([]);
    expect(kindShapeErrors("continua", "continua", "2027-04-30", "dia")).toEqual(["A ação contínua não tem prazo"]);
  });

  it("os padrões de cada tipo valem", () => {
    for (const kind of TASK_KINDS) {
      const cadence = KIND_RULES[kind].cadences[0];
      const due = kind === "mes" ? "2027-09-30" : null;
      expect(kindShapeErrors(kind, cadence, due, defaultDueKind(kind))).toEqual([]);
    }
  });
});
