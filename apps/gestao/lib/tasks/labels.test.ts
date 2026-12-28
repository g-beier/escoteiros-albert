import { describe, expect, it } from "vitest";
import {
  resolveService,
  responsiblesLabel,
  scouterBranches,
  sectionFill,
  serviceResolver,
  shortTitle,
  taskDateLabel,
  taskEventContext,
  taskFill,
} from "@/lib/tasks/labels";
import { AREA_COLOR_FILL, parseResponsibleRef, responsibleRef, SERVICE_REF, type Responsible } from "@/lib/tasks/model";

const resp = (over: Partial<Responsible>): Responsible => ({
  associateId: null,
  areaId: null,
  service: false,
  label: "?",
  name: "?",
  color: null,
  sectionId: null,
  ...over,
});
const dme = resp({ areaId: "a1", label: "DME", name: "Diretoria de Métodos Educativos" });
const service = resp({ service: true, label: "Seção de serviço", name: "Seção de serviço" });
const areas = [
  { id: "a1", name: "Diretoria de Métodos Educativos", short: "DME", color: null, sectionId: null },
  { id: "a2", name: "Clã Pioneiro", short: "Clã Pioneiro", color: null, sectionId: "s-cla" },
  { id: "a3", name: "Alcateia", short: "Alcateia", color: null, sectionId: "s-alc" },
];
const months = [
  { planId: "p27", month: "2027-03-01", serviceSectionId: "s-cla" },
  { planId: "p27", month: "2027-04-01", serviceSectionId: "s-alc" },
];

describe("data da preparação", () => {
  const task = {
    kind: "evento" as const,
    cadence: "mensal" as const,
    dateText: "01–05.02 (data a escolher)",
    dueOn: null,
    eventStartsOn: "2027-01-05",
    eventEndsOn: "2027-01-08",
    eventRegistrationUntil: null,
  };

  it("mostra a data atual do evento mesmo com a data antiga importada em texto", () => {
    expect(taskDateLabel(task, 2027)).toBe("5-8.1");
    expect(taskDateLabel({ ...task, eventStartsOn: "2027-03-02", eventEndsOn: "2027-03-04" }, 2027)).toBe("2-4.3");
  });

  it("usa o rótulo escolhido na preparação e volta à data do evento quando ele é apagado", () => {
    expect(taskDateLabel({ ...task, eventDateLabel: "Primeira semana de janeiro" }, 2027)).toBe(
      "Primeira semana de janeiro",
    );
    expect(taskDateLabel({ ...task, eventDateLabel: null }, 2027)).toBe("5-8.1");
  });

  it("preserva o texto do prazo próprio e o de ações desvinculadas", () => {
    expect(taskDateLabel({ ...task, dueOn: "2027-01-04", dateText: "Até 4.1" }, 2027)).toBe("Até 4.1");
    expect(taskDateLabel({ ...task, eventStartsOn: null, eventEndsOn: null }, 2027)).toBe(task.dateText);
  });
});

describe("tema do evento no acompanhamento", () => {
  it("mostra o tema da edição sem alterar o nome compacto na grade", () => {
    expect(shortTitle({ title: "CDE", short: null })).toBe("CDE");
    expect(
      taskEventContext({ kind: "evento", eventTitle: "CDE", eventTheme: "ECA Digital", eventPendingFields: [] }),
    ).toBe("ECA Digital");
  });

  it("identifica o evento em uma ação vinculada e respeita a ausência de tema", () => {
    const task = { kind: "mes", eventTitle: "Acampamento de Grupo" } as const;
    expect(taskEventContext({ ...task, eventPendingFields: [], eventTheme: "Vida ao Ar Livre" })).toBe(
      "Acampamento de Grupo · Vida ao Ar Livre",
    );
    expect(taskEventContext({ ...task, eventPendingFields: [], eventTheme: null })).toBeNull();
    expect(taskEventContext({ ...task, eventPendingFields: ["tema"], eventTheme: null })).toBe(
      "Acampamento de Grupo · Tema a definir",
    );
  });
});

describe("responsável seção de serviço", () => {
  it("vira a área da seção de serviço de cada mês do plano", () => {
    const of = serviceResolver(months, areas);
    expect(responsiblesLabel(resolveService([dme, service], of("p27", "2027-03-01")))).toBe("DME e Clã Pioneiro");
    expect(responsiblesLabel(resolveService([dme, service], of("p27", "2027-04-01")))).toBe("DME e Alcateia");
    expect(resolveService([service], of("p27", "2027-04-01"))[0]).toMatchObject({ areaId: "a3", sectionId: "s-alc" });
  });

  it("sem seção no mês (ou em outro plano) fica 'Seção de serviço'; não repete área já listada", () => {
    const of = serviceResolver(months, areas);
    expect(of("p27", "2027-05-01")).toBeNull();
    expect(of("p28", "2027-03-01")).toBeNull();
    expect(responsiblesLabel(resolveService([dme, service], null))).toBe("DME e Seção de serviço");
    const cla = resp({ areaId: "a2", label: "Clã Pioneiro" });
    expect(resolveService([cla, service], of("p27", "2027-03-01"))).toHaveLength(1);
  });

  it("valor do campo: s:servico ida e volta", () => {
    expect(responsibleRef(service)).toBe(SERVICE_REF);
    expect(parseResponsibleRef(SERVICE_REF)).toEqual({ service: true });
    const uuid = "00000000-0000-4000-8000-0000000000a1";
    expect(parseResponsibleRef(responsibleRef({ ...dme, areaId: uuid }))).toEqual({ areaId: uuid });
    expect(parseResponsibleRef("r:x")).toBeNull();
  });
});

describe("cor da ação", () => {
  const scouterBranchOf = scouterBranches(
    [
      { id: "chefe", scouterSectionIds: ["s-tropa"] },
      { id: "antigo", scouterSectionIds: ["s-fechada"] },
      { id: "dirigente", scouterSectionIds: [] },
    ],
    [
      { id: "s-fechada", branch: "lobinho", active: false },
      { id: "s-tropa", branch: "escoteiro", active: true },
    ],
  );
  const person = (associateId: string) => resp({ associateId });
  const fill = (...responsibles: Responsible[]) =>
    taskFill(responsibles, (id) => (id === "s-cla" ? "pioneiro" : null), scouterBranchOf);

  it("escotista em primeiro leva a cor do ramo em que atua", () => {
    expect(fill(person("chefe"), dme)).toBe(sectionFill("escoteiro"));
    expect(fill(person("chefe"))).not.toBe(AREA_COLOR_FILL.azul);
  });

  it("dirigente e quem só atuou em seção inativa ficam em azul", () => {
    for (const id of ["dirigente", "antigo", "desconhecido"]) expect(fill(person(id))).toBe(AREA_COLOR_FILL.azul);
  });

  it("vale só o primeiro responsável; a área segue a cor escolhida ou o ramo da seção", () => {
    expect(fill(dme, person("chefe"))).toBe(AREA_COLOR_FILL.azul);
    expect(fill(resp({ areaId: "a2", sectionId: "s-cla" }), person("chefe"))).toBe(sectionFill("pioneiro"));
    expect(fill(resp({ areaId: "a2", sectionId: "s-cla", color: "lilas" }))).toBe(AREA_COLOR_FILL.lilas);
  });
});
