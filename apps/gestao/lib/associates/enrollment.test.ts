import { describe, expect, it } from "vitest";
import {
  tooOldForYouth,
  branchForAge,
  enrollmentChecks,
  enrollmentPending,
  enrollmentSteps,
  isEnrollmentKey,
  medicalDueOn,
  monthsOld,
  sameAsPerson,
  VISITOR,
  type EnrollmentContext,
} from "./enrollment";
import { sectionVacancy, vacancyLabel } from "./model";

const base: EnrollmentContext = {
  flow: "inscricao",
  modality: "provisorio",
  origin: "novo",
  minor: true,
  adultPioneer: false,
};
const ids = (ctx: EnrollmentContext) => enrollmentSteps(ctx).map((s) => s.id);
const keys = (ctx: EnrollmentContext) => enrollmentChecks(ctx).map((c) => c.key);

describe("passos do assistente", () => {
  it("provisório: sem admissão nem acolhida (ficam para a efetivação)", () => {
    expect(ids(base)).toEqual(["triagem", "responsaveis", "documentos", "cadastro", "orientacao", "comunicacao"]);
    expect(keys(base)).toContain("doc06c");
    expect(keys(base)).not.toContain("doc06a");
    expect(keys(base)).toContain("doc07_entregue");
  });

  it("definitivo direto: ficha de associação em vez do 06c, admissão e acolhida", () => {
    const ctx = { ...base, modality: "definitivo" as const, origin: "transferencia" as const };
    expect(ids(ctx)).toEqual([
      "triagem",
      "responsaveis",
      "documentos",
      "cadastro",
      "orientacao",
      "admissao",
      "acolhida",
      "comunicacao",
    ]);
    expect(keys(ctx)).not.toContain("doc06c");
    expect(keys(ctx)).toContain("doc06a");
    expect(keys(ctx)).toContain("integracao_doc05");
    expect(keys(ctx)).toContain("transferencia_paxtu");
  });

  it("efetivação: continuidade, ficha médica, pagamento, admissão, acolhida, conclusão", () => {
    const ctx = { ...base, flow: "efetivacao" as const };
    expect(ids(ctx)).toEqual(["continuidade", "ficha_medica", "pagamento", "admissao", "acolhida", "comunicacao"]);
    expect(enrollmentSteps(ctx).every((s) => !s.draft)).toBe(true);
    expect(keys(ctx)).toContain("doc06a");
  });

  it("maior de idade: sem autorização do responsável; pioneiro maior usa o 06b", () => {
    const ctx = { ...base, minor: false, adultPioneer: true, modality: "definitivo" as const };
    expect(keys(ctx)).not.toContain("autorizacao_previa");
    expect(enrollmentChecks(ctx).find((c) => c.key === "doc06a")?.label).toContain("06b");
    expect(keys(ctx)).not.toContain("convite_familia");
  });

  it("chaves válidas para o banco e sem repetição", () => {
    for (const ctx of [
      base,
      { ...base, modality: "definitivo" as const },
      { ...base, flow: "efetivacao" as const },
      { ...base, origin: "transferencia" as const, minor: false },
    ]) {
      const all = keys(ctx);
      expect(all.every(isEnrollmentKey)).toBe(true);
      expect(new Set(all).size).toBe(all.length);
    }
    expect(VISITOR.checks.every((c) => isEnrollmentKey(c.key))).toBe(true);
  });

  it("todo passo tem fala ou item", () => {
    for (const step of enrollmentSteps({ ...base, modality: "definitivo" }))
      expect(step.speech.length + step.checks.length).toBeGreaterThan(0);
  });
});

describe("pendências", () => {
  const ctx = { ...base, flow: "efetivacao" as const };
  it("o que falta, com o prazo da ficha médica e atraso", () => {
    const pending = enrollmentPending(
      ctx,
      { continuidade: { at: "2026-12-01T10:00:00Z", by: null } },
      { medical_due_on: "2026-12-10" },
      "2026-12-17",
    );
    expect(pending.map((p) => p.key)).not.toContain("continuidade");
    const medical = pending.find((p) => p.key === "doc07_recebida");
    expect(medical).toMatchObject({ due: "2026-12-10", overdue: true, step: "ficha_medica" });
  });
  it("tudo assinalado = nada pendente", () => {
    const marks = Object.fromEntries(keys(ctx).map((k) => [k, { at: "x", by: null }]));
    expect(enrollmentPending(ctx, marks, {}, "2026-12-17")).toEqual([]);
  });
});

describe("ramo pela idade", () => {
  const years = (y: number, m = 0) => y * 12 + m;
  it("faixas sem o Filhote", () => {
    expect(branchForAge(years(6)).branch).toBeNull();
    expect(branchForAge(years(6, 6), false).branch).toBe("lobinho");
    expect(branchForAge(years(9, 11), false).branch).toBe("lobinho");
    expect(branchForAge(years(10, 3), false)).toMatchObject({ branch: "escoteiro", alternative: "lobinho" });
    expect(branchForAge(years(12), false).branch).toBe("escoteiro");
    expect(branchForAge(years(14, 6), false)).toMatchObject({ branch: "senior", alternative: "escoteiro" });
    expect(branchForAge(years(17, 11), false)).toMatchObject({ branch: "senior", alternative: null });
    expect(branchForAge(years(18), false).branch).toBe("pioneiro");
    expect(branchForAge(years(22), false).branch).toBeNull();
    expect(branchForAge(null).branch).toBeNull();
  });
  it("com o Filhote, o Lobinho começa aos 7", () => {
    expect(branchForAge(years(5), true).branch).toBe("filhote");
    expect(branchForAge(years(6, 8), true)).toMatchObject({ branch: "lobinho", alternative: "filhote" });
    expect(branchForAge(years(7), true).branch).toBe("lobinho");
  });
  it("meses completos", () => {
    expect(monthsOld("2016-03-15", "2026-03-14")).toBe(119);
    expect(monthsOld("2016-03-15", "2026-03-15")).toBe(120);
    expect(monthsOld("2027-01-01", "2026-03-15")).toBeNull();
  });
});

describe("vagas por seção", () => {
  it("limites por ramo; clã sem limite", () => {
    expect(sectionVacancy("lobinho", 18)).toEqual({ count: 18, capacity: 24, free: 6, full: false });
    expect(sectionVacancy("escoteiro", 32).full).toBe(true);
    expect(sectionVacancy("senior", 40)).toMatchObject({ free: 0, full: true });
    expect(sectionVacancy("filhote", 9)).toMatchObject({ capacity: 10, free: 1 });
    expect(sectionVacancy("pioneiro", 50)).toMatchObject({ capacity: null, full: false });
  });
  it("rótulos", () => {
    expect(vacancyLabel(sectionVacancy("lobinho", 23))).toBe("23/24 · 1 vaga");
    expect(vacancyLabel(sectionVacancy("lobinho", 24))).toBe("24/24 · lotada");
    expect(vacancyLabel(sectionVacancy("pioneiro", 1))).toBe("1 jovem · sem limite");
  });
});

describe("outros", () => {
  it("prazo da ficha médica: 30 dias da entrada", () => {
    expect(medicalDueOn("2026-12-17")).toBe("2027-01-16");
  });
  it("mesma pessoa: nome sem acento/caixa, ou primeiro e último nome com o mesmo nascimento", () => {
    expect(sameAsPerson({ name: "JOÃO  Silva", birth: null }, { name: "joao silva", birth_date: "2015-01-01" })).toBe(
      true,
    );
    expect(
      sameAsPerson({ name: "Joao Silva", birth: "2015-01-02" }, { name: "João Silva", birth_date: "2015-01-01" }),
    ).toBe(false);
    expect(
      sameAsPerson({ name: "Joao Pedro Silva", birth: "2015-01-01" }, { name: "João Silva", birth_date: "2015-01-01" }),
    ).toBe(true);
    expect(
      sameAsPerson({ name: "Ana Souza", birth: "2015-01-01" }, { name: "Bia Souza", birth_date: "2015-01-01" }),
    ).toBe(false);
  });
});

describe("idade máxima do jovem", () => {
  it("menos de 22 anos", () => {
    expect(tooOldForYouth("2005-01-01", "2026-12-31")).toBe(false);
    expect(tooOldForYouth("2004-12-31", "2026-12-31")).toBe(true);
  });
});
