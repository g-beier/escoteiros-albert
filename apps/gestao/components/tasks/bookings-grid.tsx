"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { cn } from "@geas/ui/lib/utils";
import { deleteBooking, saveBooking, setBookingStatus } from "@/app/(acoes)/acoes/actions";
import { ActionDialog, type FormAction } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import { bookingTime } from "@/lib/tasks/bookings";
import { dayMonth } from "@/lib/tasks/dates";
import type { Area, Booking, EventRow, SectionInfo, Space } from "@/lib/tasks/model";

export type BookingView = Booking & { fill: string; who: string; canEdit: boolean };

const WEEKDAYS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

/**
 * Grade de reservas do mês: linhas = dias (sábados, dias de evento e dias reservados), colunas = espaços. Cada reserva
 * mostra o horário com a cor da seção ou área; "pedido" até um Editor confirmar. Clicar numa célula vazia reserva.
 */
export function BookingsGrid({
  days,
  spaces,
  bookings,
  events,
  sections,
  areas,
  canWrite,
  canReview,
}: {
  days: string[];
  spaces: Space[];
  bookings: BookingView[];
  events: EventRow[];
  sections: SectionInfo[];
  areas: Area[];
  canWrite: boolean;
  canReview: boolean;
}) {
  const [editing, setEditing] = useState<{ booking: BookingView | null; spaceId: string; day: string } | null>(null);
  const eventsOn = (day: string) => events.filter((e) => e.startsOn <= day && (e.endsOn ?? e.startsOn) >= day);
  return (
    <div className="scroll-x-reserved surface">
      <table className="border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-48 bg-card px-2 py-2 text-left">Data</th>
            {spaces.map((s) => (
              <th key={s.id} className="min-w-32 border-l px-2 py-2 text-center">
                {s.name}
                {s.needsRequest && <span className="block font-normal text-muted-foreground">(pedir)</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => {
            const dayEvents = eventsOn(day);
            const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
            return (
              <tr key={day}>
                <td className="sticky left-0 z-10 border-t bg-card px-2 py-1.5 align-top">
                  <span className="num font-semibold">{dayMonth(day)}</span>{" "}
                  <span className="text-muted-foreground">{WEEKDAYS[weekday]}</span>
                  {dayEvents.map((e) => (
                    <span key={e.id} className="block truncate font-medium uppercase">
                      {e.short ?? e.title}
                    </span>
                  ))}
                </td>
                {spaces.map((s) => {
                  const here = bookings.filter((b) => b.spaceId === s.id && b.bookedOn === day);
                  return (
                    <td key={s.id} className="border-t border-l p-1 align-top">
                      <div className="grid gap-1">
                        {here.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            disabled={!b.canEdit}
                            onClick={() => setEditing({ booking: b, spaceId: s.id, day })}
                            className={cn(
                              "rounded-sm px-1.5 py-1 text-left",
                              b.status === "pedido" && "border border-dashed border-foreground/40",
                            )}
                            style={{ background: b.fill }}
                            aria-label={`${s.name}, ${dayMonth(day)}: ${bookingTime(b)} ${b.who}${b.status === "pedido" ? " (pedido)" : ""}`}
                          >
                            <span className="block num font-semibold">{bookingTime(b)}</span>
                            <span className="block truncate">{b.who}</span>
                            {b.status === "pedido" && <span className="block text-[10px] uppercase">pedido</span>}
                          </button>
                        ))}
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => setEditing({ booking: null, spaceId: s.id, day })}
                            className="flex min-h-6 items-center justify-center rounded-sm text-muted-foreground opacity-0 hover:bg-muted hover:opacity-100 focus-visible:opacity-100"
                            aria-label={`Reservar ${s.name} em ${dayMonth(day)}`}
                          >
                            <IconPlus className="size-3.5" aria-hidden />
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      {editing && (
        <BookingDialog
          booking={editing.booking}
          spaceId={editing.spaceId}
          day={editing.day}
          spaces={spaces}
          events={events}
          sections={sections}
          areas={areas}
          canReview={canReview}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function BookingDialog({
  booking,
  spaceId,
  day,
  spaces,
  events,
  sections,
  areas,
  canReview,
  onClose,
}: {
  booking: BookingView | null;
  spaceId: string;
  day: string;
  spaces: Space[];
  events: EventRow[];
  sections: SectionInfo[];
  areas: Area[];
  canReview: boolean;
  onClose: () => void;
}) {
  const [space, setSpace] = useState(booking?.spaceId ?? spaceId);
  const [who, setWho] = useState(
    booking?.sectionId ? `s:${booking.sectionId}` : booking?.areaId ? `r:${booking.areaId}` : "",
  );
  const [eventId, setEventId] = useState(
    booking?.eventId ?? events.find((e) => e.startsOn <= day && (e.endsOn ?? e.startsOn) >= day)?.id ?? "",
  );
  const [busy, start] = useTransition();
  /** Confirmar e cancelar ficam fora do formulário da reserva (sem formulário aninhado). */
  const run = (action: FormAction, fields: Record<string, string>) => {
    const data = new FormData();
    for (const [k, v] of Object.entries(fields)) data.set(k, v);
    start(async () => {
      const result = await action({}, data);
      if (result.error) toast.error(result.error);
      else {
        if (result.success) toast.success(result.success);
        onClose();
      }
    });
  };
  const whoOptions = [
    ...sections.filter((s) => s.active).map((s) => ({ value: `s:${s.id}`, label: s.name })),
    ...areas.filter((a) => !a.sectionId).map((a) => ({ value: `r:${a.id}`, label: a.short, detail: a.name })),
  ];
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={booking ? "Reserva" : "Reservar espaço"}
      description={
        booking?.status === "pedido"
          ? "Pedido: aguarda um Editor das Ações confirmar."
          : canReview
            ? undefined
            : "A reserva fica como pedido até um Editor das Ações confirmar."
      }
      action={saveBooking}
      submitLabel={booking ? "Salvar" : "Reservar"}
      hidden={{
        bookingId: booking?.id ?? "",
        spaceId: space,
        eventId,
        sectionId: who.startsWith("s:") ? who.slice(2) : "",
        areaId: who.startsWith("r:") ? who.slice(2) : "",
      }}
      footerStart={
        booking ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => run(deleteBooking, { bookingId: booking.id })}
            >
              Cancelar reserva
            </Button>
            {canReview && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run(setBookingStatus, {
                    bookingId: booking.id,
                    status: booking.status === "pedido" ? "confirmado" : "pedido",
                  })
                }
              >
                {booking.status === "pedido" ? "Confirmar" : "Voltar para pedido"}
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      <Field id="booking-space" name="spaceId" label="Espaço">
        <OptionSelect
          id="booking-space"
          value={space}
          onValueChange={setSpace}
          options={spaces.map((s) => ({ value: s.id, label: s.name }))}
        />
      </Field>
      <Field id="booking-day" name="bookedOn" label="Data">
        <Input
          id="booking-day"
          name="bookedOn"
          type="date"
          defaultValue={booking?.bookedOn ?? day}
          className="num"
          required
        />
      </Field>
      <Field id="booking-start" name="startsAt" label="Início" hint="Vazio = o dia todo.">
        <Input id="booking-start" name="startsAt" type="time" defaultValue={booking?.startsAt ?? ""} className="num" />
      </Field>
      <Field id="booking-end" name="endsAt" label="Fim">
        <Input id="booking-end" name="endsAt" type="time" defaultValue={booking?.endsAt ?? ""} className="num" />
      </Field>
      <Field id="booking-who" name="sectionId" label="Para">
        <OptionSelect id="booking-who" value={who} onValueChange={setWho} options={whoOptions} emptyLabel="Grupo" />
      </Field>
      <Field id="booking-event" name="eventId" label="Evento">
        <OptionSelect
          id="booking-event"
          value={eventId}
          onValueChange={setEventId}
          options={events.map((e) => ({ value: e.id, label: e.short ?? e.title, detail: dayMonth(e.startsOn) }))}
          emptyLabel="Nenhum"
        />
      </Field>
      <Field id="booking-notes" name="notes" label="Observação" className="sm:col-span-2">
        <Input id="booking-notes" name="notes" defaultValue={booking?.notes ?? ""} maxLength={300} />
      </Field>
      {booking && (
        <div className="sm:col-span-2">
          <Badge variant={booking.status === "pedido" ? "caution" : "success"}>
            {booking.status === "pedido" ? "Pedido" : "Confirmada"}
          </Badge>
        </div>
      )}
    </ActionDialog>
  );
}
