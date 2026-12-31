import { describe, expect, it } from "vitest";
import { taskEventsCsv, tasksCsv } from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { parseMonths } from "@/lib/import/plan-tasks";
import { readImportFile } from "@/lib/import/read";
import { batchPayload } from "@/lib/import/task-responsibles";
import { EMPTY_STATE, type ImportState, type StateTasks } from "@/lib/import/state";

const options = { filhotes: false, today: "2026-12-01" };
const tasks: StateTasks = {
  plans: [{ id: "p27", year: 2027 }],
  organizers: [{ id: "o1", name: "GEAS", short: "GEAS" }],
  areas: [
    { id: "a1", short: "DME", name: "Diretoria de Métodos Educativos" },
    { id: "a2", short: "Presidente", name: "Presidência" },
  ],
  adults: [{ id: "ad1", name: "Pessoa Fictícia", nickname: "Fic", active: true }],
  indicators: ["059", "069", "070", "124"],
  events: [],
  tasks: [],
  aliases: [],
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
      "ano;órgão;evento;nome curto;início;fim;seções\n2027;GEAS;Acampamento Geral;AGG;01/05/2027;02/05/2027;Alcateia\n2027;Distrito;Encontro;;10/04/2027;;\n",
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
    expect(ev.payload[0]).toMatchObject({ organizer: "GEAS", section_ids: ["s1"] });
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

  it("ano sem plano cria o plano; erros: responsável e indicador desconhecidos", () => {
    const list = read("acoes.csv", "ano;tipo;ação;responsáveis;origem\n2030;pontual;X;Ninguém;999\n");
    const file = planBatch([list], state, options).files[0];
    const row = file.rows[0];
    expect(file.creations.join()).toMatch(/Programa de Grupo 2030 \(rascunho/);
    expect(row.action).toBe("erro");
    expect(row.errors.join(" | ")).not.toMatch(/Programa de Grupo/);
    expect(row.errors.join(" | ")).toMatch(/responsável "Ninguém" sem vínculo/);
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
    expect(rows[1].errors.join(" | ")).toMatch(/os meses marcados fazem o papel do prazo/);
    expect(rows[2].errors).toContain("escolha o mês da ação do mês");
    expect(rows[3].errors).toEqual([]);
  });

  it("sem data fixa feita uma vez: só meses (vazio = todos); data e início são erro", () => {
    const list = read(
      "acoes.csv",
      [
        "ano;tipo;ação;responsáveis;por;início;data;meses",
        '2027;sem data fixa;Com meses;DME;grupo;;;"mar;jun"',
        "2027;sem data fixa;Sem meses;DME;grupo;;;",
        "2027;sem data fixa;Com prazo;DME;grupo;;30/04/2027;4",
        "2027;sem data fixa;Com início;DME;grupo;01/03/2027;;4",
      ].join("\n") + "\n",
    );
    const file = planBatch([list], state, options).files[0];
    const rows = file.rows;
    expect(rows[0].errors).toEqual([]);
    expect(rows[1].errors).toEqual([]);
    expect(file.payload.map((p) => (p as { months: number[] }).months)).toEqual([
      [3, 6],
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    ]);
    expect(rows[2].errors.join(" | ")).toMatch(/os meses marcados fazem o papel do prazo/);
    expect(rows[3].errors.join(" | ")).toMatch(/deixe início vazio/);
  });

  it("sem acesso às Ações, as linhas são erro", () => {
    const list = read("acoes.csv", "ano;tipo;ação;responsáveis\n2027;pontual;X;DME\n");
    const row = planBatch([list], { ...state, tasks: undefined }, options).files[0].rows[0];
    expect(row.errors).toEqual(["só editores das Ações importam ações"]);
  });

  it("evento de fora com supersábado não, no mesmo dia, não tira o do mês; o do grupo que era dele, tira", () => {
    const event = (organizer: string, title: string, mark: string) => `2027;${organizer};${title};06/03/2027;${mark}`;
    const list = read(
      "acoes-eventos.csv",
      [
        "ano;órgão;evento;início;supersábado",
        event("GEAS", "Palestra", "sim"),
        event("Distrito", "Indaba", "não"),
      ].join("\n") + "\n",
    );
    const marks = (from: ImportState) =>
      planBatch([list], from, options).files[0].payload.map((p) => (p as { super_saturday?: boolean }).super_saturday);
    expect(marks(state)).toEqual([true, undefined]);

    const current = {
      id: "00000000-0000-4000-8000-0000000000e9",
      year: 2027,
      organizer: "GEAS",
      title: "Palestra",
      short: null,
      startsOn: "2027-03-06",
      endsOn: null,
      timeText: null,
      location: null,
      theme: null,
      sectionIds: [],
      superSaturday: true,
      registrationUntil: null,
      link: null,
      notes: null,
      importCode: null,
    };
    const off = read(
      "acoes-eventos.csv",
      ["ano;órgão;evento;início;supersábado", event("GEAS", "Palestra", "não")].join("\n") + "\n",
    );
    const plan = planBatch([off], { ...state, tasks: { ...tasks, events: [current] } }, options).files[0];
    expect(plan.payload).toMatchObject([{ id: current.id, super_saturday: false }]);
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
            superSaturday: true,
            registrationUntil: null,
            link: null,
            notes: null,
            importCode: null,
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
            responsiblePending: false,
            importCode: null,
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
            responsiblePending: false,
            importCode: null,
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
            responsiblePending: false,
            importCode: null,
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

describe("importação das Ações: responsáveis, código e eventos com o mesmo nome", () => {
  const rich: StateTasks = {
    ...tasks,
    areas: [
      ...tasks.areas,
      { id: "a3", short: "chefias", name: "Chefias de seção" },
      { id: "a4", short: "DF", name: "Diretoria Financeira" },
      { id: "a5", short: "Alcateia", name: "Alcateia" },
    ],
    adults: [...tasks.adults, { id: "ad2", name: "Outra Pessoa", nickname: "Outra", active: true }],
  };
  const base: ImportState = { ...state, tasks: rich };
  const header = "ano;tipo;ação;responsáveis;meses;código\n";

  it("palavras reservadas: seção de serviço e a definir", () => {
    const list = read(
      "acoes.csv",
      header +
        '2027;contínua;Quebra-gelo;"DME; Chefia da seção de serviço – {SERVIÇO}";2;q1\n' +
        "2027;contínua;Almoço;A confirmar;2;q2\n",
    );
    const plan = planBatch([list], base, options);
    const [a, b] = plan.files[0].payload as Record<string, unknown>[];
    expect(plan.files[0].rows.map((r) => r.errors)).toEqual([[], []]);
    expect(a.responsibles).toEqual([{ area_id: "a1" }, { service: true }]);
    expect(a).toMatchObject({ responsible_pending: false, import_code: "q1" });
    expect(b).toMatchObject({ responsibles: [], responsible_pending: true });
  });

  it("cada pedaço do texto é vinculado à parte: nomes exatos entram, parecidos e siglas são sugeridos", () => {
    const list = read(
      "acoes.csv",
      header +
        "2027;contínua;Palestras;DME e Chefia da Alcateia;2;\n" +
        "2027;contínua;Reels;Fic e Ninguém;2;\n" +
        "2027;contínua;Contas;Presidente e DA, com apoio da DF;2;\n" +
        "2027;contínua;Mídia;Ninguém, DRI e Outra;2;\n",
    );
    const plan = planBatch([list], base, options);
    const rows = plan.files[0].rows;
    expect(rows[0].errors).toEqual([]);
    expect(rows[1].errors.join()).toMatch(/"Ninguém" sem vínculo/);
    expect(rows[2].errors).toEqual([]);
    expect(plan.files[0].payload[1]).toMatchObject({
      responsibles: [{ area_id: "a2" }, { new_area: "DA" }, { area_id: "a4" }],
    });
    const forms = Object.fromEntries(plan.responsibles.map((f) => [f.source, f]));
    expect(Object.keys(forms).sort()).toEqual(["Chefia da Alcateia", "DA", "DRI", "Ninguém"]);
    expect(forms["Chefia da Alcateia"]).toMatchObject({ status: "sugerido", refs: ["r:a5"] });
    expect(forms["DRI"]).toMatchObject({ status: "sugerido", refs: ["n:DRI"], lines: [5] });
    expect(forms["Ninguém"]).toMatchObject({ status: "sem-vinculo", refs: [], lines: [3, 5] });
    // sem vínculo primeiro na lista; sugestões aceitas vão para os vínculos a guardar
    expect(plan.responsibles[0].status).toBe("sem-vinculo");
    expect(plan.responsibleAliases.map((a) => a.source).sort()).toEqual(["Chefia da Alcateia", "DA", "DRI"]);
  });

  it("a escolha da prévia resolve o pedaço em todas as linhas e é guardada; o vínculo salvo vale na próxima vez", () => {
    const list = read("acoes.csv", header + "2027;contínua;Reels;Fic e Ninguém;2;\n2027;contínua;Live;Ninguém;3;\n");
    const chosen = planBatch([list], base, {
      ...options,
      responsibleChoices: { ninguem: { refs: ["a:ad2"], pending: false } },
    });
    expect(chosen.files[0].rows.map((r) => r.errors)).toEqual([[], []]);
    expect(chosen.files[0].payload[0]).toMatchObject({
      responsibles: [{ associate_id: "ad1" }, { associate_id: "ad2" }],
    });
    expect(chosen.files[0].payload[1]).toMatchObject({ responsibles: [{ associate_id: "ad2" }] });
    expect(chosen.responsibleAliases).toEqual([
      { source_key: "ninguem", source: "Ninguém", refs: [{ associate_id: "ad2" }], pending: false },
    ]);
    const saved = planBatch(
      [list],
      {
        ...base,
        tasks: { ...rich, aliases: [{ key: "ninguem", source: "Ninguém", refs: ["a:ad2"], pending: false }] },
      },
      options,
    );
    expect(saved.files[0].payload[0]).toMatchObject({
      responsibles: [{ associate_id: "ad1" }, { associate_id: "ad2" }],
    });
    expect(saved.responsibles[0].status).toBe("salvo");
    expect(saved.responsibleAliases).toEqual([]);
  });

  it("código acha a ação mesmo com o título mudado; seções todas", () => {
    const current = {
      id: "00000000-0000-4000-8000-0000000000b1",
      year: 2027,
      kind: "sem_data",
      cadence: "unica",
      title: "Título antigo",
      short: null,
      eventId: null,
      startsOn: null,
      dueOn: null,
      dateText: null,
      months: [],
      sectionIds: ["s1"],
      remindDays: null,
      notes: null,
      responsibles: ["r:a1"],
      unit: "secao",
      groupLine: false,
      stages: [],
      people: [],
      dueKind: "dia",
      origins: "",
      responsiblePending: false,
      importCode: "sdf9",
    };
    const list = read(
      "acoes.csv",
      "ano;tipo;ação;responsáveis;por;seções;código\n2027;sem data fixa;Título novo;DME;seção;todas;SDF9\n",
    );
    const plan = planBatch([list], { ...base, tasks: { ...rich, tasks: [current] } }, options);
    const row = plan.files[0].rows[0];
    expect(row.action).toBe("atualiza");
    expect(row.changes.map((c) => c.field)).toEqual(["ação"]);
    expect(plan.files[0].payload[0]).toMatchObject({ id: current.id, section_ids: ["s1"] });
  });

  it("dois eventos com o mesmo nome: a data do evento escolhe", () => {
    const events = read(
      "acoes-eventos.csv",
      "ano;órgão;evento;início;código\n2027;GEAS;Almoço;20/02/2027;e1\n2027;GEAS;Almoço;11/12/2027;e2\n",
    );
    const list = read(
      "acoes.csv",
      "ano;tipo;ação;evento;data do evento;responsáveis;início;código\n" +
        "2027;evento;Preparação do Almoço;Almoço;11/12/2027;DME;01/10/2027;e2\n" +
        "2027;evento;Preparação do outro Almoço;Almoço;;DME;01/01/2027;e1\n",
    );
    const plan = planBatch([events, list], base, options);
    const [, ac] = plan.files;
    expect(plan.files[0].payload.map((p) => (p as { import_code: string }).import_code)).toEqual(["e1", "e2"]);
    expect(ac.payload[0]).toMatchObject({ event_title: "Almoço", event_starts_on: "2027-12-11", import_code: "e2" });
    expect(ac.rows[1].errors.join()).toMatch(/informe a data do evento/);
  });

  it("exportar e reimportar com seção de serviço, a definir e código dá tudo igual", () => {
    const full: ImportState = {
      ...base,
      tasks: {
        ...rich,
        tasks: [
          {
            id: "00000000-0000-4000-8000-0000000000c1",
            year: 2027,
            kind: "continua",
            cadence: "continua",
            title: "Quebra-gelo",
            short: null,
            eventId: null,
            startsOn: null,
            dueOn: null,
            dateText: "Mensalmente",
            months: [2, 3],
            sectionIds: [],
            remindDays: null,
            notes: null,
            responsibles: ["s:servico", "r:a1"],
            unit: "grupo",
            groupLine: false,
            stages: [],
            people: [],
            dueKind: "dia",
            origins: "059",
            responsiblePending: true,
            importCode: "quebra",
          },
        ],
      },
    };
    const plan = planBatch([read("acoes.csv", tasksCsv(full.tasks!, full.sections))], full, {
      ...options,
    });
    expect(plan.files[0].rows.map((r) => [r.action, r.changes, r.errors])).toEqual([["igual", [], []]]);
  });
});

describe("ordem do envio dos vínculos de responsáveis", () => {
  const alias = { source_key: "ana", source: "Ana", refs: [{ associate_id: "p1" }], pending: false };
  const file = (kind: string) => ({ kind, payload: [{}] });

  it("vão logo antes de acoes, depois das pessoas e áreas do mesmo envio", () => {
    const kinds = batchPayload([file("pessoas"), file("funcoes"), file("acoes-areas"), file("acoes")], [alias]).map(
      (f) => f.kind,
    );
    expect(kinds).toEqual(["pessoas", "funcoes", "acoes-areas", "acoes-responsaveis", "acoes"]);
  });

  it("sem acoes no envio, vão no fim; sem vínculos, nada muda; arquivo sem linhas não vai", () => {
    expect(batchPayload([file("pessoas")], [alias]).map((f) => f.kind)).toEqual(["pessoas", "acoes-responsaveis"]);
    expect(batchPayload([file("pessoas"), { kind: "acoes", payload: [] }], []).map((f) => f.kind)).toEqual(["pessoas"]);
  });
});
