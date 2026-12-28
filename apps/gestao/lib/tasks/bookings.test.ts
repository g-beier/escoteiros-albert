import { describe, expect, it } from "vitest";
import {
  bookingOwners,
  bookingViews,
  gridRange,
  gridSlots,
  overlaps,
  parseSaturday,
  shiftEnd,
  slotSpan,
  timeOptions,
  type BookingsData,
} from "@/lib/tasks/bookings";

const at = (startsAt: string | null, endsAt: string | null) => ({ startsAt, endsAt });

describe("sábado da tela", () => {
  it("usa o da URL só se for um sábado de verdade; senão, o próximo (hoje conta)", () => {
    expect(parseSaturday("2027-01-16", "2027-01-04")).toBe("2027-01-16");
    expect(parseSaturday("2027-01-15", "2027-01-04")).toBe("2027-01-09");
    expect(parseSaturday("2027-02-30", "2027-01-04")).toBe("2027-01-09");
    expect(parseSaturday("2027-99-99", "2027-01-09")).toBe("2027-01-09");
    expect(parseSaturday(undefined, "2027-01-10")).toBe("2027-01-16");
  });
});

describe("grade do dia", () => {
  it("vai das 13h às 19h e cresce com reservas fora dessa faixa", () => {
    expect(gridSlots(gridRange([at("14:00", "15:00"), at(null, null)]))).toHaveLength(12);
    expect(gridRange([at("09:15", "10:00"), at("18:00", "20:10")])).toEqual({ start: 9 * 60, end: 20 * 60 + 30 });
  });
  it("horário encostado não sobrepõe; dia todo sobrepõe tudo", () => {
    expect(overlaps(at("14:30", "15:45"), at("15:45", "16:30"))).toBe(false);
    expect(overlaps(at("14:30", "15:45"), at("15:00", "16:30"))).toBe(true);
    expect(overlaps(at(null, null), at("15:00", "16:30"))).toBe(true);
  });
  it("a seleção para antes de uma reserva, nos dois sentidos", () => {
    const booked = [at("15:00", "16:00")];
    expect(slotSpan(14 * 60, 17 * 60, booked)).toEqual({ from: 14 * 60, to: 15 * 60 });
    expect(slotSpan(17 * 60, 14 * 60, booked)).toEqual({ from: 16 * 60, to: 17 * 60 + 30 });
    expect(slotSpan(13 * 60, 13 * 60, booked)).toEqual({ from: 13 * 60, to: 13 * 60 + 30 });
  });
});

describe("horários do formulário", () => {
  it("o fim só oferece horários depois do início, com a duração", () => {
    const ends = timeOptions("15:30", "14:00");
    expect(ends[0]).toEqual({ value: "14:15", label: "14:15", detail: "15 min" });
    expect(ends.find((o) => o.value === "15:30")?.detail).toBe("1 h 30");
  });
  it("mantém um horário importado fora do passo", () => {
    expect(timeOptions("14:10").map((o) => o.value)).toContain("14:10");
  });
  it("mudar o início leva o fim junto, sem passar da meia-noite", () => {
    expect(shiftEnd("14:00", "15:30", "16:00")).toBe("17:30");
    expect(shiftEnd("14:00", "17:00", "21:45")).toBe("23:45");
  });
});

describe("quem reserva", () => {
  const data: BookingsData = {
    spaces: [{ id: "q", name: "Quadra", needsRequest: false, requestUrl: null, position: 0 }],
    sections: [
      { id: "a", name: "Alcateia", branch: "lobinho", active: true, mine: true },
      { id: "t", name: "Tropa", branch: "escoteiro", active: true, mine: false },
    ],
    areas: [{ id: "d", name: "Diretoria", short: "Dir.", color: "azul", mine: false }],
    bookings: ["a", "t", null].map((sectionId, i) => ({
      id: String(i),
      spaceId: sectionId ? "q" : null,
      bookedOn: "2027-01-16",
      startsAt: null,
      endsAt: null,
      eventId: null,
      sectionId,
      areaId: null,
      status: "confirmado" as const,
      notes: null,
    })),
    events: [],
  };
  it("só as seções e a Diretoria que o banco libera, sem o grupo", () => {
    expect(bookingOwners(data)).toEqual([{ value: "s:a", label: "Alcateia", fill: "#FFFF99" }]);
    const board = { ...data, areas: data.areas.map((a) => ({ ...a, mine: true })) };
    expect(bookingOwners(board).at(-1)).toMatchObject({ value: "r:d", label: "Diretoria" });
  });
  it("mexe só nas suas, até o dia; quem gerencia, em todas", () => {
    const editable = (manager: boolean, today: string) => bookingViews(data, manager, today).map((b) => b.canEdit);
    expect(editable(false, "2027-01-16")).toEqual([true, false, false]);
    expect(editable(false, "2027-01-17")).toEqual([false, false, false]);
    expect(editable(true, "2027-01-17")).toEqual([true, true, true]);
    expect(bookingViews(data, false, "2027-01-16")[2]).toMatchObject({ who: "Grupo", space: "Fora da sede" });
  });
});
