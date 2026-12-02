import { describe, expect, it } from "vitest";
import { taskEventsCsv, tasksCsv } from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { parseMonths } from "@/lib/import/plan-tasks";
import { readImportFile } from "@/lib/import/read";
import { EMPTY_STATE, type ImportState, type StateTasks } from "@/lib/import/state";

const options = { filhotes: false, today: "2026-12-01" };
const tasks: StateTasks = {
  plans: [{ id: "p27", year: 2027 }],
  organizers: [{ id: "o1", name: "GEAS", short: "GEAS" }],
  areas: [
    { id: "a1", short: "DME", name: "Diretoria de Métodos Educativos" },
    { id: "a2", short: "Presidente", name: "Presidência" },
  ],
  adults: [{ id: "ad1", name: "Pessoa Fictícia", nickname: "Fic" }],
  indicators: ["059", "069", "070", "124"],
  events: [],
  tasks: [],
};
const state: ImportState = {
  ...EMPTY_STATE,
  sections: [{ id: "s1", branch: "lobinho", name: "Alcateia", active: true }],
  tasks,
};
const read = (name: string, text: string) => {
  const result = readImportFile(name, text);
  if (!result.file) throw new Error(result.error);
  return result.file;
};

describe("importação das Ações", () => {
  it("evento novo e a ação dele no mesmo envio (preparação é lido como evento)", () => {
    const events = read(
      "acoes-eventos.csv",
      "ano;órgão;evento;nome curto;início;fim;seções;presença\n2027;GEAS;Acampamento Geral;AGG;01/05/2027;02/05/2027;Alcateia;sim\n2027;Distrito;Encontro;;10/04/2027;;;\n",
    );
    const list = read(
      "acoes.csv",
      'ano;tipo;ação;evento;responsáveis;início;origem\n2027;preparação;Preparação do AGG;AGG;"Presidente; DME";01/02/2027;069-070\n2027;contínua;Comprovantes;;Fic;;124\n',
    );
    const plan = planBatch([events, list], state, options);
    expect(plan.errors).toEqual([]);
    const [ev, ac] = plan.files;
    expect(ev.rows.map((r) => r.action)).toEqual(["nova", "nova"]);
    expect(ev.creations).toEqual(['Novo órgão "Distrito" (de fora do grupo)']);
    expect(ev.payload[0]).toMatchObject({ organizer: "GEAS", section_ids: ["s1"], attendance: true });
    expect(ac.rows[0].errors).toEqual([]);
    expect(ac.rows[0].action).toBe("nova");
    expect(ac.payload[0]).toMatchObject({
      kind: "evento",
      cadence: "mensal",
      event_title: "Acampamento Geral",
      responsibles: [{ area_id: "a2" }, { area_id: "a1" }],
    });
    // contínua sem meses: erro
    expect(ac.rows[1].action).toBe("erro");
    expect(ac.rows[1].errors).toContain("contínua precisa dos meses");
  });

  it("erros: plano inexistente, responsável e indicador desconhecidos", () => {
    const list = read("acoes.csv", "ano;tipo;ação;responsáveis;origem\n2030;pontual;X;Ninguém;999\n");
    const row = planBatch([list], state, options).files[0].rows[0];
    expect(row.action).toBe("erro");
    expect(row.errors.join(" | ")).toMatch(/não há Programa de Grupo de 2030/);
    expect(row.errors.join(" | ")).toMatch(/responsável "Ninguém" não encontrado/);
    expect(row.errors.join(" | ")).toMatch(/indicador 999/);
  });

  it("tipo, acompanhamento e prazo que não combinam são erro; pontual é lido como ação do mês", () => {
    const list = read(
      "acoes.csv",
      [
        "ano;tipo;ação;responsáveis;acompanhamento;data;prazo;meses",
        "2027;contínua;Contínua com prazo;DME;;30/04/2027;;3",
        "2027;sem data fixa;Etapas com prazo;DME;por etapas;30/04/2027;até;",
        "2027;ação do mês;Mês sem mês;DME;;;;",
        "2027;pontual;Revisão do plano;DME;;01/09/2027;no mês;",
      ].join("\n") + "\n",
    );
    const rows = planBatch([list], state, options).files[0].rows;
    expect(rows[0].errors).toContain("a ação contínua não tem prazo");
    expect(rows[1].errors.join(" | ")).toMatch(/só “até” uma data/);
    expect(rows[2].errors).toContain("escolha o mês da ação do mês");
    expect(rows[3].errors).toEqual([]);
  });

  it("sem acesso às Ações, as linhas são erro", () => {
    const list = read("acoes.csv", "ano;tipo;ação;responsáveis\n2027;pontual;X;DME\n");
    const row = planBatch([list], { ...state, tasks: undefined }, options).files[0].rows[0];
    expect(row.errors).toEqual(["só editores das Ações importam ações"]);
  });

  it("exportar e reimportar dá tudo igual", () => {
    const full: ImportState = {
      ...state,
      tasks: {
        ...tasks,
        events: [
          {
            id: "00000000-0000-4000-8000-0000000000e1",
            year: 2027,
            organizer: "GEAS",
            title: "Acampamento Geral",
            short: "AGG",
            startsOn: "2027-05-01",
            endsOn: "2027-05-02",
            timeText: null,
            location: "Sítio",
            theme: null,
            sectionIds: ["s1"],
            highlight: true,
            registrationUntil: null,
            link: null,
            attendance: true,
            notes: null,
          },
        ],
        tasks: [
          {
            id: "00000000-0000-4000-8000-0000000000a1",
            year: 2027,
            kind: "evento",
            cadence: "mensal",
            title: "Preparação do AGG",
            short: null,
            eventId: "00000000-0000-4000-8000-0000000000e1",
            startsOn: "2027-02-01",
            dueOn: null,
            dateText: null,
            months: [],
            sectionIds: [],
            remindDays: 15,
            notes: null,
            responsibles: ["r:a2", "r:a1", "a:ad1"],
            origins: "069; 070; calendário",
            unit: "pessoa",
            groupLine: false,
            stages: [],
            people: ["ad1"],
            dueKind: "dia",
          },
          {
            id: "00000000-0000-4000-8000-0000000000a2",
            year: 2027,
            kind: "continua",
            cadence: "continua",
            title: "Comprovantes",
            short: null,
            eventId: null,
            startsOn: null,
            dueOn: null,
            dateText: "Sempre",
            months: [3, 4, 5],
            sectionIds: ["s1"],
            remindDays: null,
            notes: null,
            responsibles: ["a:ad1"],
            origins: "124",
            unit: "secao",
            groupLine: true,
            stages: [],
            people: [],
            dueKind: "dia",
          },
          {
            id: "00000000-0000-4000-8000-0000000000a3",
            year: 2027,
            kind: "sem_data",
            cadence: "etapas",
            title: "Calendário impresso",
            short: null,
            eventId: null,
            startsOn: null,
            dueOn: null,
            dateText: "A cada ciclo de programa",
            months: [],
            sectionIds: ["s1"],
            remindDays: null,
            notes: null,
            responsibles: ["r:a1"],
            origins: "124",
            unit: "secao",
            groupLine: false,
            stages: [
              { id: "st1", label: "Escolha", startsOn: "2026-11-01", endsOn: "2027-02-01" },
              { id: "st2", label: "1º ciclo", startsOn: "2027-07-01", endsOn: "2027-07-01" },
              { id: "st3", label: "2º ciclo", startsOn: "2027-08-01", endsOn: "2027-12-01" },
            ],
            people: [],
            dueKind: "dia",
          },
        ],
      },
    };
    const sections = full.sections;
    const plan = planBatch(
      [
        read("acoes-eventos.csv", taskEventsCsv(full.tasks!, sections)),
        read("acoes.csv", tasksCsv(full.tasks!, sections)),
      ],
      full,
      options,
    );
    expect(plan.errors).toEqual([]);
    expect(plan.files.flatMap((f) => f.rows.flatMap((r) => r.errors))).toEqual([]);
    for (const file of plan.files)
      expect(file.rows.map((r) => [r.action, r.changes, r.errors])).toEqual(file.rows.map(() => ["igual", [], []]));
  });

  it("lê os meses por número ou nome", () => {
    expect(parseMonths("3;4;5")).toEqual([3, 4, 5]);
    expect(parseMonths("mar; abril, Maio")).toEqual([3, 4, 5]);
    expect(parseMonths("xyz")).toBeNull();
  });
});
