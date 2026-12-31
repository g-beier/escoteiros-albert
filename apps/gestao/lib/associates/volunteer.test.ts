import { describe, expect, it } from "vitest";
import { ENROLLMENT_CHECK_LABELS, isEnrollmentKey } from "./enrollment";
import {
  missingLabels,
  missingRequired,
  volunteerAgeIssue,
  originOfPerson,
  resumeStep,
  trialLengthNote,
  VOLUNTEER_ORIGINS,
  volunteerChecks,
  suggestedTrialEnd,
  volunteerDue,
  volunteerPhase,
  volunteerSteps,
  type VolunteerProgress,
} from "./volunteer";

const mark = { at: "2026-05-01T12:00:00Z", by: null };
const marked = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, mark]));
const progress = (over: Partial<VolunteerProgress> = {}): VolunteerProgress => ({
  origin: "novo",
  marks: {},
  interviewOn: "2026-05-01",
  enrolledOn: null,
  medicalDueOn: null,
  functionId: "f1",
  trialStart: null,
  trialEnd: null,
  ...over,
});

describe("catálogo do POP 03", () => {
  it("chaves válidas, únicas e sem repetir as do POP 01", () => {
    for (const origin of VOLUNTEER_ORIGINS) {
      const keys = volunteerChecks(origin).map((c) => c.key);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.every(isEnrollmentKey)).toBe(true);
      expect(keys.filter((key) => key in ENROLLMENT_CHECK_LABELS)).toEqual([]);
    }
  });

  it("adulto do grupo pula o cadastro; quem já teve registro confere o anterior", () => {
    expect(volunteerSteps("adulto").map((s) => s.id)).not.toContain("cadastro");
    expect(volunteerSteps("novo").map((s) => s.id)).toContain("cadastro");
    const keys = (origin: (typeof VOLUNTEER_ORIGINS)[number]) => volunteerChecks(origin).map((c) => c.key);
    expect(keys("novo")).not.toContain("v_registro_anterior");
    expect(keys("retorno")).toContain("v_registro_anterior");
  });

  it("situação pelo cadastro que já existe", () => {
    expect(originOfPerson({ active: false, branch: "lobinho" })).toBe("retorno");
    expect(originOfPerson({ active: true, branch: "pioneiro" })).toBe("pioneiro");
    expect(originOfPerson({ active: true, branch: "adulto" })).toBe("adulto");
    expect(originOfPerson({ active: true, branch: "senior" })).toBeNull();
  });
});

describe("requisitos", () => {
  it("o cadastro pede só a seleção; a experiência pede também o registro e o ATV", () => {
    const first = missingRequired("novo", {}, "cadastro").map((c) => c.key);
    expect(first).toEqual(["v_ingresso", "v_documentos", "v_idoneidade", "v_curso"]);
    expect(missingRequired("novo", marked(first), "experiencia").map((c) => c.key)).toEqual([
      "v_doc06d",
      "v_aceites",
      "v_efetivado",
      "v_atv",
    ]);
  });
});

describe("andamento", () => {
  it("fases", () => {
    expect(volunteerPhase(progress())).toBe("candidato");
    expect(volunteerPhase(progress({ enrolledOn: "2026-05-05" }))).toBe("registro");
    expect(volunteerPhase(progress({ enrolledOn: "2026-05-05", trialStart: "2026-05-09" }))).toBe("experiencia");
  });

  it("prazo: meta de início, e nenhum depois de começar", () => {
    expect(volunteerDue(progress(), "2026-05-02")).toMatchObject({ kind: "inicio", on: "2026-05-15", tone: "soon" });
    expect(volunteerDue(progress(), "2026-05-16")).toMatchObject({ tone: "late" });
    // começada a experiência, o fim do ATV é do Controle de dados
    const trial = progress({ enrolledOn: "2026-05-05", trialStart: "2026-05-09", trialEnd: "2026-08-09" });
    expect(volunteerDue(trial, "2026-08-01")).toBeNull();
  });

  it("início marcado para depois: cobra a função no dia e reabre na experiência", () => {
    const later = progress({
      marks: marked(volunteerChecks("novo").map((c) => c.key)),
      enrolledOn: "2026-05-05",
      functionId: null,
      trialStart: "2026-06-10",
      trialEnd: "2026-09-10",
    });
    expect(volunteerDue(later, "2026-05-10")).toMatchObject({ kind: "funcao", on: "2026-06-10", tone: "later" });
    expect(volunteerDue(later, "2026-06-11")).toMatchObject({ kind: "funcao", tone: "late" });
    expect(resumeStep(later, "2026-06-09")).toBe("conclusao");
    expect(resumeStep(later, "2026-06-10")).toBe("experiencia");
  });

  it("reabre no primeiro passo por fazer e nunca passa do cadastro sem cadastrar", () => {
    expect(resumeStep(progress(), "2026-05-10")).toBe("entrevista");
    const all = marked(volunteerChecks("novo").map((c) => c.key));
    expect(resumeStep(progress({ marks: all }), "2026-05-10")).toBe("cadastro");
    expect(resumeStep(progress({ marks: all, enrolledOn: "2026-05-05" }), "2026-05-10")).toBe("experiencia");
    const trial = { marks: all, enrolledOn: "2026-05-05", trialStart: "2026-05-09", trialEnd: "2026-08-09" };
    expect(resumeStep(progress(trial), "2026-05-10")).toBe("conclusao");
  });

  it("voluntário tem 18 anos completos na data de ingresso, que também é obrigatória", () => {
    expect(volunteerAgeIssue("2008-12-31", "2026-12-30")).toMatch(/18 anos/);
    expect(volunteerAgeIssue("2008-12-31", "2026-12-31")).toBeNull();
    const ready = { origin: "novo" as const, marks: marked(missingRequired("novo", {}, "cadastro").map((c) => c.key)) };
    expect(missingLabels({ ...ready, boardApprovedOn: null }, "cadastro")).toEqual(["Data da decisão de ingresso"]);
    expect(missingLabels({ ...ready, boardApprovedOn: "2026-12-31" }, "cadastro")).toEqual([]);
  });

  it("sugere três meses de experiência, sem passar do fim do mês", () => {
    expect(suggestedTrialEnd("2026-12-31")).toBe("2027-03-31");
    expect(suggestedTrialEnd("2026-11-30")).toBe("2027-02-28");
    expect(suggestedTrialEnd("2027-02-06")).toBe("2027-05-06");
    expect(suggestedTrialEnd("")).toBe("");
    expect(trialLengthNote("2026-11-30", suggestedTrialEnd("2026-11-30"))).toBeNull();
  });

  it("avisa fora de um a quatro meses", () => {
    expect(trialLengthNote("2026-05-09", "2026-05-30")).toMatch(/Menos de um mês/);
    expect(trialLengthNote("2026-05-09", "2026-06-09")).toBeNull();
    expect(trialLengthNote("2026-05-09", "2026-09-09")).toBeNull();
    expect(trialLengthNote("2026-05-09", "2026-09-10")).toMatch(/Mais de quatro meses/);
    expect(trialLengthNote("2026-05-09", "2026-11-09")).toMatch(/Mais de quatro meses/);
    expect(trialLengthNote("2026-05-09", "")).toBeNull();
  });
});
