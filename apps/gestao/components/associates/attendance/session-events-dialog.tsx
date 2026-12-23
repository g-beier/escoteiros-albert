"use client";

import { useState, useTransition } from "react";
import { IconCalendarEvent } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@geas/ui/components/dialog";
import { EmptyState } from "@geas/ui/components/empty-state";
import { addEventSession, deleteSession } from "@/app/(associados)/associados/frequencia/actions";
import { confirmRemoveSession } from "./session-remove";
import { longDay } from "@/lib/associates/attendance";
import type { SessionEvent } from "@/lib/server/associates/attendance";

export function SessionEventsDialog({ year, events }: { year: number; events: SessionEvent[] }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  async function toggle(event: SessionEvent) {
    if (pending) return;
    const sessionId = event.session_id;
    if (
      sessionId &&
      !(await confirmRemoveSession({
        linked: true,
        label: event.title,
        date: event.day ? longDay(event.day) : "Data a definir",
      }))
    )
      return;

    setError("");
    startTransition(async () => {
      try {
        const result = sessionId ? await deleteSession(sessionId) : await addEventSession(event.id);
        if (result.error) setError(result.error);
      } catch {
        setError("Não foi possível salvar. Confira a conexão e tente de novo.");
      }
    });
  }

  return (
    <Dialog
      // cada caixa grava na hora: não há nada a descartar ao fechar
      confirmDiscard={false}
      onOpenChange={(open) => {
        if (open) setError("");
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="lg" />}>
        <IconCalendarEvent data-icon="inline-start" aria-hidden /> Eventos
      </DialogTrigger>
      <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>Eventos na frequência</DialogTitle>
          <DialogDescription>
            Marque os eventos do Ações que aparecem na Frequência dos adultos em {year}.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="m-0 text-destructive">
            {error}
          </p>
        ) : (
          <p role="status" className="sr-only">
            {pending ? "Salvando…" : ""}
          </p>
        )}
        {events.length ? (
          <ul className="m-0 list-none divide-y surface p-0" aria-busy={pending}>
            {events.map((event) => (
              <li key={event.id}>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted">
                  <Checkbox
                    checked={!!event.session_id}
                    disabled={pending}
                    onCheckedChange={() => void toggle(event)}
                    aria-labelledby={`attendance-event-title-${event.id}`}
                    aria-describedby={`attendance-event-date-${event.id}`}
                  />
                  <span className="min-w-0">
                    <span id={`attendance-event-title-${event.id}`} className="block text-sm font-medium">
                      {event.title}
                    </span>
                    <span id={`attendance-event-date-${event.id}`} className="block text-xs text-muted-foreground">
                      {event.day ? longDay(event.day) : "Data a definir"}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={`Nenhum evento em ${year}.`} description="Os eventos são cadastrados no módulo Ações." />
        )}
      </DialogContent>
    </Dialog>
  );
}
