import { describe, expect, it } from "vitest";
import { resolveService, responsiblesLabel, serviceResolver, shortTitle, taskEventContext } from "@/lib/tasks/labels";
import { parseResponsibleRef, responsibleRef, SERVICE_REF, type Responsible } from "@/lib/tasks/model";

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
