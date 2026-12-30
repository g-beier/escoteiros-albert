import { describe, expect, it } from "vitest";
import {
  groupIndicatorsCsv,
  groupPlanGoalsCsv,
  groupPlanResultsCsv,
  groupPlansCsv,
  groupPlanVersionsCsv,
} from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { readImportFile } from "@/lib/import/read";
import type { PlanSnapshot } from "@/lib/tasks/group-plan-diff";
import { EMPTY_GROUP_PLAN, EMPTY_STATE, EMPTY_TASKS, type ImportState, type StateGroupPlan } from "@/lib/import/state";

const GOAL = "00000000-0000-4000-8000-000000000001";
const indicator = (code: string, area = "Valores") => ({
  code,
  area,
  text: `Indicador ${code}, com vírgula?`,
  priority: code === "002" ? 1 : null,
  edition: code === "002" ? "02" : null,
  active: true,
});
const group: StateGroupPlan = {
  indicators: [indicator("002"), indicator("059", "Programa de Jovens"), indicator("G01")],
  plans: [
    {
      id: "p",
      startYear: 2027,
      status: "rascunho",
      indicators: [
        {
          code: "002",
          area: "Valores",
          text: "Texto do momento da escolha?",
          answer: "parcial",
          situation: "Vai bem.\nFalta constância; e registro.",
        },
        { code: "G01", area: "Valores", text: "Outro texto?", answer: null, situation: null },
      ],
      goals: [
        {
          id: GOAL,
          statement: 'Ter *80%*; "sempre"\nde tudo',
          area: "DME",
          outcome: null,
          codes: ["002", "G01"],
          dueYear: 2028,
          verification: "Lista;\nde nomes",
          continues: null,
          results: [{ date: "2027-06-30", result: "72%", comment: "Quase; falta um" }],
        },
      ],
    },
    { id: "q", startYear: 2028, status: "rascunho", indicators: [], goals: [] },
  ],
};
const stateWith = (groupPlan: StateGroupPlan): ImportState => ({
  ...EMPTY_STATE,
  tasks: {
    ...EMPTY_TASKS,
    areas: [{ id: "a", short: "DME", name: "Diretoria de Métodos Educativos" }],
    indicators: groupPlan.indicators.map((item) => item.code),
    groupPlan,
  },
});
const csv = {
  "indicadores.csv": groupIndicatorsCsv(group),
  "plano-de-grupo.csv": groupPlansCsv(group),
  "plano-metas.csv": groupPlanGoalsCsv(group),
  "plano-resultados.csv": groupPlanResultsCsv(group),
};
const plan = (files: Record<string, string>, groupPlan = group) =>
  planBatch(
    Object.entries(files).map(([name, text]) => readImportFile(name, text).file!),
    stateWith(groupPlan),
    { filhotes: false, today: "2026-12-29" },
  ).files;
const errors = (files: Record<string, string>, groupPlan = group) =>
  plan(files, groupPlan).flatMap((file) => file.rows.flatMap((row) => row.errors));

describe("Plano de Grupo em CSV", () => {
  it("volta igual", () => {
    for (const file of plan(csv)) {
      expect(file.warnings).toEqual([]);
      expect(file.rows.map((row) => row.action)).toEqual(file.rows.map(() => "igual"));
      expect(file.payload).toEqual([]);
    }
  });
  it("num banco só com o catálogo, cria os próprios, o plano e as metas", () => {
    const files = plan(csv, {
      ...EMPTY_GROUP_PLAN,
      indicators: group.indicators.filter((item) => !item.code.startsWith("G")),
    });
    expect(files.map((file) => file.rows.map((row) => row.action))).toEqual([
      ["igual", "igual", "nova"],
      ["nova", "nova"],
      ["nova"],
      ["nova"],
    ]);
    expect(files[1]!.payload[0]).toMatchObject({ startYear: 2027, code: "002", text: "Texto do momento da escolha?" });
    expect(files[2]!.payload[0]).toMatchObject({
      id: GOAL,
      startYear: 2027,
      codes: ["002", "G01"],
      area: "DME",
      dueYear: 2028,
    });
    expect(files[3]!.payload[0]).toMatchObject({ goal: GOAL, date: "2027-06-30", result: "72%" });
  });
  it("sem o arquivo de indicadores, usa o texto do cadastro", () => {
    const file = plan({ "plano-de-grupo.csv": "ano do plano;código;diagnóstico\n2027;59;em parte\n" })[0]!;
    expect(file.payload[0]).toMatchObject({ code: "059", text: "Indicador 059, com vírgula?", answer: "parcial" });
  });
  it("recusa o que não existe ou não está no plano", () => {
    expect(errors({ "indicadores.csv": "código;área;indicador\n140;Valores;Um novo?\n" }).join()).toContain("catálogo");
    expect(errors({ "plano-metas.csv": "ano do plano;meta;indicadores\n2027;Ter *100%*;059\n" }).join()).toContain(
      "não está no Plano de Grupo 2027",
    );
    expect(errors({ "plano-metas.csv": "ano do plano;meta;indicadores\n2030;Ter *100%*;002\n" }).join()).toContain(
      "não há Plano de Grupo 2030",
    );
  });
  it("plano aprovado não muda por aqui, mas volta igual", () => {
    const approved = { ...group, plans: [{ ...group.plans[0]!, status: "aprovado" }] };
    expect(errors({ "plano-de-grupo.csv": groupPlansCsv(approved) }, approved)).toEqual([]);
    expect(
      errors({ "plano-de-grupo.csv": "ano do plano;código;diagnóstico\n2027;002;sim\n" }, approved).join(),
    ).toContain("reabra na tela");
  });

  describe("situação do ano", () => {
    const empty = { ...group, plans: [] };
    const old = (year: string, plan: string) => ({
      "acoes-plano.csv": `ano;título;situação\n2027;Programa 2027;${year}\n`,
      "plano-de-grupo.csv": `ano do plano;situação do plano;código\n2027;${plan};002\n`,
    });
    it("arquivo antigo: “em execução” é aprovado, e a repetida igual não avisa", () => {
      const [year, chosen] = plan(old("em execução", "aprovado"), empty);
      expect(year!.payload[0]).toMatchObject({ year: 2027, status: "aprovado" });
      expect(chosen!.rows[0]).toMatchObject({ action: "nova", errors: [], warnings: [] });
      expect(chosen!.payload[0]).toMatchObject({ startYear: 2027, status: "aprovado" });
    });
    it("divergente: vale a aprovada, com aviso na prévia", () => {
      for (const [year, chosen] of [
        ["rascunho", "aprovado"],
        ["em execução", "rascunho"],
        ["encerrado", "aprovado"],
      ] as const) {
        const file = plan(old(year, chosen), empty)[1]!;
        expect(file.payload[0]).toMatchObject({ status: "aprovado" });
        expect(file.rows[0]!.warnings.join()).toContain("o ano fica aprovado");
      }
    });
    it("a repetida não reabre um ano aprovado no app", () => {
      const approved = { ...group, plans: [{ ...group.plans[0]!, status: "aprovado" }] };
      const [file] = plan(
        { "plano-de-grupo.csv": "ano do plano;situação do plano;código\n2027;rascunho;002\n" },
        approved,
      );
      expect(file!.rows[0]).toMatchObject({ action: "igual", errors: [] });
      expect(file!.rows[0]!.warnings.join()).toContain("o ano fica aprovado");
      expect(file!.payload).toEqual([]);
    });
  });

  describe("versões", () => {
    const content: PlanSnapshot = {
      scope: "ano",
      indicators: [],
      goals: [
        {
          id: GOAL,
          statement: "Dois  espaços",
          dueYear: 2029,
          verification: null,
          areaId: "a",
          outcome: null,
          codes: ["002"],
        },
      ],
      tasks: [],
      events: [],
    };
    const version = { number: 1, label: "Plano aprovado", createdAt: "2026-12-10", content };
    const withVersion = { ...group, plans: [{ ...group.plans[0]!, versions: [version] }] };
    const text = groupPlanVersionsCsv(withVersion, [{ id: "a", short: "DME", name: "DME" }]);
    it("saem com a área pela sigla e não mudam o que já existe", () => {
      const [same] = plan({ "plano-versoes.csv": text }, withVersion);
      expect(same!.rows.map((row) => row.action)).toEqual(["igual"]);
      const [added] = plan({ "plano-versoes.csv": text });
      expect(added!.payload).toEqual([
        {
          line: 2,
          year: 2027,
          number: 1,
          label: "Plano aprovado",
          createdAt: "2026-12-10",
          content: { ...content, goals: [expect.objectContaining({ statement: "Dois  espaços", area: "DME" })] },
        },
      ]);
    });
    it("recusa conteúdo que não é do app e ano que não existe", () => {
      const row = (year: number, cell: string) =>
        `ano;número;nome;data;conteúdo\n${year};1;Aprovado;10/12/2026;${cell}\n`;
      expect(errors({ "plano-versoes.csv": row(2027, "texto") }).join()).toContain("formato exportado");
      expect(errors({ "plano-versoes.csv": row(2027, "{}") }).join()).toContain("formato exportado");
      expect(errors({ "plano-versoes.csv": text.replace("2027", "2031") }).join()).toContain("acoes-plano.csv");
    });
  });
});
