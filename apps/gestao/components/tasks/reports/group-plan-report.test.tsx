import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderReport } from "@/lib/server/reports";
import type { PlanGoal, PlanIndicator } from "@/lib/tasks/group-plan";
import { buildGroupPlanDoc } from "@/lib/tasks/group-plan-report";
import type { TaskRow } from "@/lib/tasks/model";
import { GroupPlanReport } from "./group-plan-report";

// Conteúdo e fumaça do Documento 2 em PDF, com textos fictícios. REPORT_OUT=/pasta/prefixo grava o PDF.

const indicator = (code: string, extra: Partial<PlanIndicator> = {}): PlanIndicator => ({
  code,
  area: "Valores",
  text: `Pergunta do indicador ${code}, escrita por extenso para o documento?`,
  merged: [],
  answer: "parcial",
  situation: "Há avanços, mas falta constância.",
  currentText: null,
  ...extra,
});
const goal = (id: string, codes: string[], extra: Partial<PlanGoal> = {}): PlanGoal => ({
  id,
  statement: "Ter *80%* dos jovens *participando das decisões*.",
  areaId: null,
  area: null,
  outcome: null,
  codes,
  dueYear: 2029,
  verification: "Contagem por semestre.",
  since: null,
  results: [],
  ...extra,
});
const task = (id: string, codes: string[], extra: Partial<TaskRow> = {}): TaskRow =>
  ({
    id,
    title: `Ação ${id}`,
    kind: "mes",
    cadence: "unica",
    dueOn: "2027-03-31",
    dueKind: "mes",
    startsOn: null,
    dateText: null,
    eventStartsOn: null,
    eventEndsOn: null,
    eventAlternatives: [],
    eventParts: [],
    months: [],
    position: 0,
    stages: [],
    responsibles: [{ associateId: null, areaId: "a", service: false, label: "DME", name: "DME" }],
    origins: codes.map((code) => ({ kind: "indicador", code })),
    pendingFields: [],
    eventPendingFields: [],
    ...extra,
  }) as TaskRow;

const input = {
  plan: { id: "p", startYear: 2027, status: "aprovado" as const },
  indicators: [
    indicator("002"),
    indicator("069", { area: "Recursos Humanos", merged: ["070", "071"], answer: null, situation: null }),
  ],
  goals: [
    goal("g1", ["002"]),
    goal("g2", ["002", "069"], {
      dueYear: 2028,
      results: [{ date: "2027-06-30", result: "72%", comment: null, own: true }],
    }),
  ],
  tasks: [
    task("junho", ["070", "002"], { dueOn: "2027-06-30" }),
    task("março", ["069"]),
    task("etapas", ["069"], {
      kind: "continua",
      cadence: "etapas",
      dueOn: null,
      stages: [
        { id: "1", label: "Aplicação", startsOn: "2027-02-01", endsOn: "2027-04-01" },
        { id: "2", label: "Revisão", startsOn: "2027-08-01", endsOn: "2027-08-01" },
      ],
    }),
    task("indefinida", ["002"], { responsibles: [], pendingFields: ["data"] }),
    task("de outro indicador", ["011"]),
  ],
  areas: [
    { short: "DME", name: "Diretoria de Métodos Educativos" },
    { short: "DF", name: "Diretoria Financeira" },
    { short: "Chefias", name: "Chefias de seção" },
  ],
  editions: new Map([["069", "15"]]),
  approvedOn: "2026-12-10",
  issuedOn: "2026-12-30",
};

describe("Documento 2", () => {
  const doc = buildGroupPlanDoc(input);
  const [first, second] = doc.indicators;

  it("lista os indicadores por área, só as que têm algum", () => {
    expect(doc.areas).toEqual([
      { name: "Valores", codes: ["002"] },
      { name: "Recursos Humanos", codes: ["069-070-071 (15 n.e.)"] },
    ]);
    expect(second.answer).toBe("Sem diagnóstico");
  });
  it("metas: o prazo aparece quando difere do usual, com o resultado", () => {
    expect(doc.dueYear).toBe(2029);
    expect(first.goals.map((item) => item.notes)).toEqual([[], ["Prazo: fim de 2028", "72% em 30/06/2027"]]);
  });
  it("ações na ordem do ano, as sem mês próprio por último; o código unido conta para o principal", () => {
    expect(second.actions.map((item) => item.id)).toEqual(["março", "junho", "etapas"]);
    expect(second.actions[2]).toMatchObject({
      steps: ["1. Aplicação", "2. Revisão"],
      dueSteps: ["1. fev-abr", "2. ago"],
    });
    expect(first.actions.find((item) => item.id === "indefinida")).toMatchObject({
      pending: { due: true, responsibles: true },
    });
  });
  it("a legenda traz só as siglas do texto", () => {
    expect(doc.legend.map((item) => item.short)).toEqual(["DME", "n.e."]);
  });
  it("avisa que o rascunho não foi aprovado", () => {
    const draft = buildGroupPlanDoc({ ...input, plan: { ...input.plan, status: "rascunho" }, approvedOn: null });
    expect(draft.title).toContain("Rascunho");
    expect(draft.notes[0]).toContain("ainda não aprovado");
  });
  it("gera o PDF com ações por várias páginas", async () => {
    const long = Array.from({ length: 40 }, (_, i) =>
      task(`${i + 1}: atividade com os jovens, com preparação, registro dos resultados e avaliação no fim do ciclo`, [
        i % 3 ? "002" : "069",
      ]),
    );
    const pdf = await renderReport(
      <GroupPlanReport
        doc={buildGroupPlanDoc({ ...input, tasks: [...input.tasks, ...long] })}
        footerName="Documento 2 - Plano de Grupo 2027"
        issuedOn="2026-12-30"
      />,
    );
    if (process.env.REPORT_OUT) writeFileSync(`${process.env.REPORT_OUT}-doc02.pdf`, pdf);
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(3);
  }, 20_000);
});
