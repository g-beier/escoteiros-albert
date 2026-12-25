import { describe, expect, it } from "vitest";
import { eventDays, homeEvents, nextSaturday, saturdayAgenda } from "./home-agenda";
import type { Booking, EventRow } from "./model";

const event = (over: Partial<EventRow>) =>
  ({
    id: "e1",
    planYear: 2027,
    organizerId: "grupo",
    external: false,
    title: "Acampamento de teste",
    short: null,
    startsOn: "2027-01-16",
    endsOn: "2027-01-17",
    timeText: null,
    location: null,
    pendingFields: [],
    parts: [],
    outcome: null,
    ...over,
  }) as EventRow;

describe("homeEvents", () => {
  it("deixa de fora cancelados, comemorativas e externos sem ação", () => {
    const events = [
      event({ id: "grupo" }),
      event({ id: "cancelado", outcome: "cancelado" }),
      event({ id: "data", organizerId: "datas", external: true }),
      event({ id: "regiao", organizerId: "regiao", external: true }),
      event({ id: "regiao-com-acao", organizerId: "regiao", external: true }),
    ];
    const shown = homeEvents(events, new Set(["regiao-com-acao", "data"]), new Set(["datas"]));
    expect(shown.map((e) => e.id)).toEqual(["grupo", "regiao-com-acao"]);
  });
});

describe("eventDays", () => {
  const dates = (over: Partial<EventRow>) => eventDays([event(over)]).map((day) => day.date);

  it("marca cada dia do período, atravessando o mês", () => {
    expect(dates({ startsOn: "2027-01-30", endsOn: "2027-02-01" })).toEqual(["2027-01-30", "2027-01-31", "2027-02-01"]);
    expect(dates({ endsOn: null })).toEqual(["2027-01-16"]);
  });

  it("evento longo marca só o começo e o fim", () => {
    expect(dates({ startsOn: "2027-02-01", endsOn: "2027-02-07" })).toHaveLength(7);
    expect(eventDays([event({ startsOn: "2027-02-06", endsOn: "2027-02-25" })])).toMatchObject([
      { date: "2027-02-06", detail: "Evento · começa" },
      { date: "2027-02-25", detail: "Evento · termina" },
    ]);
  });

  it("data a definir marca só o primeiro dia, e diz isso", () => {
    expect(eventDays([event({ pendingFields: ["data"] })])).toMatchObject([
      { date: "2027-01-16", detail: "Evento · data a definir" },
    ]);
  });

  it("leva ao evento, no ano do plano dele e não no da data", () => {
    expect(eventDays([event({ startsOn: "2026-12-26", endsOn: null })])).toMatchObject([
      { date: "2026-12-26", href: "/acoes/eventos?ano=2027#evento-e1" },
    ]);
  });

  it("com partes, marca as partes e não o intervalo entre elas", () => {
    const parts: EventRow["parts"] = [
      { mode: "ead", startsOn: "2027-01-05", endsOn: null, location: "" },
      { mode: "presencial", startsOn: "2027-01-16", endsOn: "2027-01-17", location: "Sede" },
    ];
    expect(dates({ startsOn: "2027-01-05", endsOn: "2027-01-17", parts })).toEqual([
      "2027-01-05",
      "2027-01-16",
      "2027-01-17",
    ]);
  });
});

describe("saturdayAgenda", () => {
  it("no sábado vale o próprio dia; no domingo, o sábado seguinte", () => {
    expect(nextSaturday("2026-12-24")).toBe("2026-12-26");
    expect(nextSaturday("2026-12-26")).toBe("2026-12-26");
    expect(nextSaturday("2026-12-27")).toBe("2027-01-02");
  });

  it("junta seção de serviço, supersábado, eventos e espaços do dia", () => {
    const booking = (over: Partial<Booking>) =>
      ({
        id: "b1",
        spaceId: "s1",
        bookedOn: "2027-01-16",
        startsAt: null,
        endsAt: null,
        sectionId: null,
        status: "confirmado",
        ...over,
      }) as Booking;
    const agenda = saturdayAgenda({
      date: "2027-01-16",
      events: [event({ location: "Sede", pendingFields: ["horario"] }), event({ id: "e2", startsOn: "2027-01-17" })],
      bookings: [
        booking({ startsAt: "14:30", endsAt: "16:00", sectionId: "tropa", status: "pedido" }),
        booking({ id: "b2", bookedOn: "2027-01-23" }),
      ],
      spaces: [{ id: "s1", name: "Salão", needsRequest: true, position: 0 }],
      sections: [{ id: "tropa", name: "Tropa", branch: "escoteiro" }],
      month: { serviceSectionId: "tropa", superSaturday: "2027-01-16" },
    });
    expect(agenda).toEqual({
      date: "2027-01-16",
      serviceSection: { name: "Tropa", branch: "escoteiro" },
      superSaturday: true,
      events: [
        {
          id: "e1",
          title: "Acampamento de teste",
          detail: "Sede · horário a definir",
          href: "/acoes/eventos?ano=2027#evento-e1",
        },
      ],
      bookings: [{ id: "b1", space: "Salão", detail: "14:30–16:00 · Tropa · pedido" }],
    });
  });
});
