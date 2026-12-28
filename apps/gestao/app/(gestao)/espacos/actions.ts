"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { date, id, notes, optionalId, text } from "@/app/(acoes)/acoes/form-data";
import { memberOrError, permissionOrError } from "@/lib/server/session";
import * as bookings from "@/lib/server/tasks/bookings";

// Quem reserva por qual seção, os sábados e a sobreposição ficam nas funções SQL (`task_booking_*`).

function revalidate() {
  revalidatePath("/espacos");
  revalidatePath("/");
}

function time(data: FormData, key: string, label: string) {
  const value = text(data, key);
  if (!value) return null;
  if (!/^\d{2}:\d{2}$/.test(value)) throw new InputError(`Confira ${label}.`, key);
  return value;
}

export async function saveBooking(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(memberOrError, async ({ db, groupId }) => {
    const bookingId = optionalId(formData, "bookingId");
    const spaceId = optionalId(formData, "spaceId");
    const bookedOn = date(formData, "bookedOn", "o sábado", true);
    const startsAt = time(formData, "startsAt", "o início");
    const endsAt = time(formData, "endsAt", "o fim");
    if (startsAt && !endsAt) throw new InputError("Informe o fim.", "endsAt");
    if (endsAt && !startsAt) throw new InputError("Informe o início.", "startsAt");
    if (startsAt && endsAt && endsAt <= startsAt) throw new InputError("O fim precisa ser depois do início.", "endsAt");
    // espaço da Comunidade: horário novo só com a declaração de que o pedido já foi feito
    const day = await bookings.bookingsData(db, groupId, { from: bookedOn, to: bookedOn });
    const current = day.bookings.find((b) => b.id === bookingId);
    const slotChanged =
      !current || current.spaceId !== spaceId || current.startsAt !== startsAt || current.endsAt !== endsAt;
    const onRequest = !!day.spaces.find((s) => s.id === spaceId)?.needsRequest;
    if (onRequest && slotChanged && text(formData, "requestSent") !== "on")
      throw new InputError("Faça o pedido e marque esta caixa para reservar.", "requestSent");
    await bookings.saveBooking(db, groupId, {
      id: bookingId,
      spaceId,
      bookedOn,
      startsAt,
      endsAt,
      eventId: optionalId(formData, "eventId"),
      sectionId: optionalId(formData, "sectionId"),
      areaId: optionalId(formData, "areaId"),
      notes: notes(formData, "notes", 300, "Observação") ?? "",
    });
    revalidate();
    if (!spaceId) return "Marcado como fora da sede.";
    if (onRequest && (slotChanged || current?.status === "pedido"))
      return "Horário guardado. Falta a resposta da Comunidade.";
    return bookingId ? "Reserva salva." : "Espaço reservado.";
  });
}

export async function setBookingStatus(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("espacos:confirmar-reservas"),
    async ({ db }) => {
      const status = text(formData, "status") === "confirmado" ? "confirmado" : "pedido";
      await bookings.setBookingStatus(db, id(formData, "bookingId"), status);
      revalidate();
      return status === "confirmado" ? "Reserva confirmada." : "A reserva voltou a aguardar confirmação.";
    },
  );
}

export async function deleteBooking(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(memberOrError, async ({ db }) => {
    await bookings.removeBooking(db, id(formData, "bookingId"));
    revalidate();
    return "Reserva cancelada.";
  });
}

/** Sábados do ano com alguma reserva, para as marcas do seletor de data. */
export async function bookedSaturdays(year: number): Promise<string[]> {
  const member = await memberOrError();
  if ("error" in member || !Number.isInteger(year) || year < 2000 || year > 2100) return [];
  const data = await bookings.bookingsData(member.db, member.groupId, { from: `${year}-01-01`, to: `${year}-12-31` });
  return [...new Set(data.bookings.map((b) => b.bookedOn))];
}
