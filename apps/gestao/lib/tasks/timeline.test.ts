import { describe, expect, it } from "vitest";
import type { EventRow, Organizer, TaskRow } from "@/lib/tasks/model";
import { columnOf, monthSpans, packLanes, timelineColumns, timelineRows } from "@/lib/tasks/timeline";

const organizer = (id: string, position: number): Organizer => ({
  id,
  name: id,
  short: null,
  external: false,
  position,
});
const event = (id: string, startsOn: string, endsOn: string | null = null, organizerId = "geas"): EventRow => ({
  id,
  planId: "p",
  planYear: 2027,
  organizerId,
  organizerName: organizerId,
  organizerShort: null,
  external: false,
  organizerPosition: 0,
  title: `Evento ${id}`,
  short: id.toUpperCase(),
  startsOn,
  endsOn,
  timeText: null,
  location: null,
  theme: null,
  highlight: false,
  registrationUntil: null,
  link: null,
  attendance: false,
  notes: null,
  createdBy: null,
  sectionIds: [],
});

describe("colunas", () => {
  const columns = timelineColumns(2027);
  it("um sábado por semana, agrupados por mês", () => {
    expect(columns[0].saturday).toBe("2027-01-02");
    expect(monthSpans(columns)[0]).toEqual({ month: "2027-01-01", start: 0, span: 5 });
    expect(timelineColumns(2027, 2)[0].saturday).toBe("2027-07-03");
  });
  it("cada data cai na semana do sábado seguinte", () => {
    expect(columnOf(columns, "2027-01-02")).toBe(0);
    expect(columnOf(columns, "2027-01-03")).toBe(1);
    expect(columnOf(columns, "2027-01-09")).toBe(1);
    expect(columnOf(columns, "2026-12-31")).toBe(0);
    expect(columnOf(columns, "2026-12-20")).toBeNull();
  });
});

describe("faixas", () => {
  it("itens que não se encostam dividem a faixa", () => {
    const lanes = packLanes([
      { id: "a", from: 0, end: 2 },
      { id: "b", from: 2, end: 4 },
      { id: "c", from: 4, end: 5 },
    ]);
    expect(lanes.map((l) => l.map((i) => i.id))).toEqual([["a", "c"], ["b"]]);
  });

  it("evento com preparação começa na preparação; agrupa por órgão na ordem", () => {
    const columns = timelineColumns(2027);
    const prep = {
      id: "t1",
      kind: "preparacao",
      eventId: "cde",
      startsOn: "2027-01-02",
      responsibles: [{ label: "DME" }],
    } as unknown as TaskRow;
    const rows = timelineRows({
      columns,
      organizers: [organizer("dir", 1), organizer("geas", 0)],
      events: [event("cde", "2027-01-25", "2027-01-29"), event("fax", "2027-02-20", null, "dir")],
      tasks: [prep],
    });
    expect(rows.map((r) => r.organizer.id)).toEqual(["dir", "geas"].filter((id) => id !== "x"));
    const cde = rows.find((r) => r.organizer.id === "geas")!.lanes[0][0];
    expect([cde.from, cde.start, cde.end, cde.prepLabel]).toEqual([0, 4, 4, "DME"]);
  });
});
