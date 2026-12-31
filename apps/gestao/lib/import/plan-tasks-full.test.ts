import { describe, expect, it } from "vitest";
import {
  taskAreasCsv,
  taskBookingsCsv,
  taskCommentsCsv,
  taskChecksCsv,
  taskEventsCsv,
  taskOrganizersCsv,
  taskPlanCsv,
  tasksCsv,
  taskSpacesCsv,
} from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { readImportFile } from "@/lib/import/read";
import { EMPTY_STATE, type ImportState, type StateTasks, type StateTasksExtra } from "@/lib/import/state";

// Ida e volta das Ações inteiras: exportar (os mesmos escritores da tela) e planejar contra o mesmo estado dá "igual";
// contra um banco novo cria tudo com os ids do arquivo e sem erros.

const options = { filhotes: false, today: "2026-12-01" };
const COMMENT = "00000000-0000-4000-8000-0000000000c1";
const REPLY = "00000000-0000-4000-8000-0000000000c2";
const ADULT = "00000000-0000-4000-8000-0000000000a1";
const EVENT = "00000000-0000-4000-8000-0000000000e1";
const TASK = "00000000-0000-4000-8000-0000000000f1";
const SECTION = { id: "s1", branch: "lobinho", name: "Alcateia", active: true };

const extra: StateTasksExtra = {
  plans: [{ id: "p27", year: 2027, title: "Programa 2027", startsOn: "2026-11-01", status: "aprovado", notes: null }],
  months: [
    { year: 2027, month: "2026-11-01", serviceSectionId: "s1", notes: null },
    { year: 2027, month: "2027-03-01", serviceSectionId: null, notes: "Março cheio" },
  ],
  organizers: [
    { id: "o1", name: "GEAS", short: "GEAS", external: false, commemorative: false, courses: false },
    { id: "o2", name: "Distrito", short: null, external: true, commemorative: false, courses: false },
  ],
  areas: [
    {
      id: "a1",
      short: "DME",
      name: "Diretoria de Métodos Educativos",
      color: "azul",
      sectionId: null,
      members: [ADULT],
      membersFrom: null,
      directorates: [],
      alerts: ["educativos"],
    },
    {
      id: "a2",
      short: "Alcateia",
      name: "Alcateia",
      color: null,
      sectionId: "s1",
      members: [],
      membersFrom: null,
      directorates: [],
      alerts: [],
    },
  ],
  spaces: [{ id: "sp1", name: "Sede", needsRequest: true, requestUrl: "https://forms.gle/exemplo" }],
  bookings: [
    {
      id: "b1",
      spaceId: "sp1",
      date: "2027-05-08",
      startsAt: "08:00",
      endsAt: "12:00",
      eventId: EVENT,
      sectionId: "s1",
      areaId: "a1",
      status: "confirmado",
      notes: "Chave com a DME",
    },
    // fora da sede: quem reserva entra na chave, senão a segunda seria "mesma reserva"
    {
      id: "b2",
      spaceId: null,
      date: "2027-05-15",
      startsAt: null,
      endsAt: null,
      eventId: null,
      sectionId: "s1",
      areaId: null,
      status: "confirmado",
      notes: null,
    },
    {
      id: "b3",
      spaceId: null,
      date: "2027-05-15",
      startsAt: null,
      endsAt: null,
      eventId: null,
      sectionId: null,
      areaId: "a1",
      status: "confirmado",
      notes: null,
    },
  ],
  comments: [
    // a resposta vem antes no estado: no arquivo, ela sai depois do que responde
    {
      id: REPLY,
      taskId: TASK,
      eventId: null,
      parentId: COMMENT,
      associateId: ADULT,
      body: `@[${ADULT}] linha 1\nlinha 2; "aspas"`,
      createdAt: "2027-03-02T21:30:05",
      editedAt: "2027-03-03T08:00:00",
    },
    {
      id: COMMENT,
      taskId: TASK,
      eventId: null,
      parentId: null,
      associateId: null,
      body: null,
      createdAt: "2027-03-01T10:00:00",
      editedAt: null,
    },
  ],
  checks: [
    {
      taskId: TASK,
      period: null,
      stageId: null,
      sectionId: null,
      associateId: null,
      value: "ok",
      doneOn: "2027-03-20",
      note: "Feita",
    },
  ],
};

const tasks: StateTasks = {
  plans: [{ id: "p27", year: 2027 }],
  organizers: extra.organizers.map(({ id, name, short }) => ({ id, name, short })),
  areas: extra.areas.map(({ id, short, name }) => ({ id, short, name })),
  adults: [{ id: ADULT, name: "Pessoa Fictícia", nickname: "Fic", active: true }],
  indicators: [],
  events: [
    {
      id: EVENT,
      year: 2027,
      organizer: "GEAS",
      title: "Curso Fictício",
      short: null,
      startsOn: "2027-03-01",
      endsOn: "2027-05-08",
      timeText: null,
      location: null,
      theme: null,
      sectionIds: ["s1"],
      superSaturday: false,
      registrationUntil: null,
      link: null,
      notes: null,
      importCode: "c01",
      parts: [
        { mode: "ead", startsOn: "2027-03-01", endsOn: "2027-03-31", location: null },
        { mode: "presencial", startsOn: "2027-05-08", endsOn: null, location: "Sede" },
      ],
      alternatives: [],
      pendingFields: ["local"],
      outcome: null,
    },
  ],
  tasks: [
    {
      id: TASK,
      year: 2027,
      kind: "mes",
      cadence: "unica",
      title: "Ação Fictícia",
      short: null,
      eventId: null,
      startsOn: "2027-03-01",
      dueOn: "2027-03-31",
      dateText: null,
      months: [],
      sectionIds: [],
      remindDays: null,
      notes: null,
      responsibles: ["r:a1"],
      responsiblePending: false,
      importCode: "c02",
      unit: "grupo",
      groupLine: false,
      stages: [],
      people: [],
      dueKind: "mes",
      origins: "Calendário; Assembleia",
      datePending: true,
      color: "lilas",
      outcome: "cancelada",
      outcomeNote: "Sem quórum",
      outcomeOn: "2027-03-02",
    },
  ],
  aliases: [],
  extra,
};

const person = {
  id: ADULT,
  name: "Pessoa Fictícia",
  nickname: "Fic",
  birth: "1980-01-01",
  branch: "adulto",
  sectionId: null,
  patrolId: null,
  registration: "definitivo",
  joined: null,
  promise: null,
  active: true,
  left: null,
  notes: null,
};
const state: ImportState = { ...EMPTY_STATE, sections: [SECTION], people: [person], tasks };
const sections = [SECTION];
const people = [{ id: ADULT, name: person.name, birth: person.birth }];

function files() {
  return {
    "acoes-plano.csv": taskPlanCsv(extra, sections),
    "acoes-orgaos.csv": taskOrganizersCsv(extra),
    "acoes-areas.csv": taskAreasCsv(extra, tasks, sections),
    "acoes-espacos.csv": taskSpacesCsv(extra),
    "acoes-eventos.csv": taskEventsCsv(tasks, sections),
    "acoes.csv": tasksCsv(tasks, sections),
    "acoes-acompanhamento.csv": taskChecksCsv(extra, tasks, sections, people),
    "acoes-reservas.csv": taskBookingsCsv(extra, tasks, sections),
    "acoes-comentarios.csv": taskCommentsCsv(extra, tasks, people),
  };
}

const plan = (current: ImportState) =>
  planBatch(
    Object.entries(files()).map(([name, text]) => readImportFile(name, text).file!),
    current,
    options,
  );

describe("exportar e reimportar as Ações inteiras", () => {
  it("no mesmo banco: tudo igual", () => {
    const result = plan(state);
    expect(result.errors).toEqual([]);
    for (const file of result.files)
      expect(file.rows.map((row) => [file.name, row.action, row.errors])).toEqual(
        file.rows.map(() => [file.name, "igual", []]),
      );
  });

  it("num banco novo: cria tudo com os ids do arquivo", () => {
    const fresh: ImportState = {
      ...EMPTY_STATE,
      people: [person],
      tasks: {
        ...tasks,
        plans: [],
        organizers: [{ id: "x1", name: "GEAS", short: "GEAS" }],
        areas: [],
        events: [],
        tasks: [],
        extra: {
          plans: [],
          months: [],
          organizers: [
            { id: "x1", name: "GEAS", short: "GEAS", external: false, commemorative: false, courses: false },
          ],
          areas: [],
          spaces: [],
          bookings: [],
          checks: [],
        },
      },
    };
    // a seção vem de secoes.csv do mesmo envio
    const secoes = readImportFile("secoes.csv", "ramo;seção\nlobinho;Alcateia\n").file!;
    const result = planBatch(
      [secoes, ...Object.entries(files()).map(([name, text]) => readImportFile(name, text).file!)],
      fresh,
      options,
    );
    expect(result.errors).toEqual([]);
    for (const file of result.files)
      expect(file.rows.map((row) => [file.name, row.line, row.errors])).toEqual(
        file.rows.map((row) => [file.name, row.line, []]),
      );
    const byName = Object.fromEntries(result.files.map((file) => [file.name, file]));
    expect(byName["acoes-eventos.csv"]!.payload[0]).toMatchObject({
      presetId: EVENT,
      section_ids: ["n:Alcateia"],
      pending_fields: ["local"],
      parts: [
        expect.objectContaining({ mode: "ead" }),
        expect.objectContaining({ mode: "presencial", location: "Sede" }),
      ],
    });
    expect(byName["acoes.csv"]!.payload[0]).toMatchObject({
      presetId: TASK,
      date_pending: true,
      color: "lilas",
      responsibles: [{ new_area: "DME" }],
      origins: [
        { kind: "outra", name: "Calendário" },
        { kind: "outra", name: "Assembleia" },
      ],
      outcome: "cancelada",
      outcome_note: "Sem quórum",
      outcome_on: "2027-03-02",
    });
    expect(byName["acoes-acompanhamento.csv"]!.payload[0]).toMatchObject({ taskId: TASK, value: "ok", note: "Feita" });
    expect(byName["acoes-reservas.csv"]!.payload[0]).toMatchObject({
      space: "Sede",
      eventId: EVENT,
      section: "Alcateia",
      area: "DME",
      status: "confirmado",
    });
    expect(byName["acoes-reservas.csv"]!.payload.slice(1).map((row) => row.space)).toEqual([
      "Fora da sede",
      "Fora da sede",
    ]);
    expect(byName["acoes-comentarios.csv"]!.payload).toEqual([
      expect.objectContaining({ id: COMMENT, deleted: true, body: null, createdAt: "2027-03-01T10:00:00" }),
      expect.objectContaining({
        id: REPLY,
        taskId: TASK,
        parentId: COMMENT,
        body: `@[${ADULT}] linha 1\nlinha 2; "aspas"`,
        createdAt: "2027-03-02T21:30:05",
        editedAt: "2027-03-03T08:00:00",
      }),
    ]);
  });

  it("arquivo antigo: “outros” sai e “Doc01 C185” vira Doc01, com C185 na observação", () => {
    const text = [
      "ano;tipo;ação;responsáveis;data;prazo;origem;observação",
      "2027;ação do mês;Antiga;DME;01/04/2027;no mês;calendário; outros;Já tinha".replace(
        "calendário; outros",
        '"calendário; outros"',
      ),
      "2027;ação do mês;Do documento;DME;01/04/2027;no mês;Doc01 C185;Já tinha",
      "2027;ação do mês;Nova;DME;01/04/2027;no mês;059, 060, 061;",
    ].join("\n");
    const known = {
      ...state,
      tasks: { ...tasks, indicators: ["059", "060", "061"], mergedIndicators: { "061": "060" } },
    };
    const [file] = planBatch([readImportFile("acoes.csv", text).file!], known, options).files;
    expect(file!.rows.map((row) => row.errors)).toEqual([[], [], []]);
    expect(file!.payload.map((row) => row.origins)).toEqual([
      [{ kind: "outra", name: "Calendário" }],
      [{ kind: "outra", name: "Doc01" }],
      [
        { kind: "indicador", code: "059" },
        { kind: "indicador", code: "060" },
      ],
    ]);
    expect(file!.payload[1]!.notes).toBe("C185\nJá tinha");
  });

  it("recusa observação sem situação", () => {
    const text = [
      "ano;tipo;ação;responsáveis;meses;situação;observação da situação",
      "2027;contínua;Outra;DME;1,2;;Motivo",
      "2027;contínua;Certa;DME;1,2;cancelada;Motivo",
    ].join("\n");
    const [file] = planBatch([readImportFile("acoes.csv", text).file!], state, options).files;
    expect(file!.rows.map((row) => row.errors.join())).toEqual([expect.stringContaining("precisam da situação"), ""]);
  });
});
