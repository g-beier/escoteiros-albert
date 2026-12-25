"use client";

import { useState } from "react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Label } from "@geas/ui/components/label";
import { OptionCombobox } from "@geas/ui/components/option-controls";
import { QUICK_FIELDS } from "@/components/shell/quick-fields";
import { longDay } from "@/lib/associates/attendance";
import type { ForecastResponse, ForecastSession } from "@/lib/server/associates/attendance-forecast";
import { ForecastAnswer, ForecastButtons } from "./forecast-answer";
import { forecastKey, useForecastAnswers } from "./use-forecast-answers";

type Person = { id: string; name: string; nickname: string | null };
type DatedSession = ForecastSession & { day: string };

/** Previsão no celular: uma atividade por linha, SIM, NÃO ou – de um toque, gravado na hora. */
export function QuickForecast({
  sessions,
  people,
  responses,
  ownId,
  canAdmin,
  today,
}: {
  sessions: DatedSession[];
  people: Person[];
  responses: ForecastResponse[];
  ownId: string | null;
  canAdmin: boolean;
  today: string;
}) {
  const [personId, setPersonId] = useState(ownId ?? "");
  const { answers, save, status } = useForecastAnswers(responses);
  const person = people.find((p) => p.id === (canAdmin ? personId : ownId));
  const upcoming = sessions.filter((session) => session.day >= today);
  const past = canAdmin ? sessions.filter((session) => session.day < today) : [];
  const missing = person ? upcoming.filter((s) => !answers.has(forecastKey(s.id, person.id))).length : 0;

  const list = (items: DatedSession[], who: Person) => (
    <ul className="divide-y rounded-lg border bg-card">
      {items.map((session) => {
        const response = answers.get(forecastKey(session.id, who.id));
        const review = response?.review_status === "para_revisar";
        const cell = { sessionId: session.id, associateId: who.id, dateRevision: session.date_revision };
        const name = session.label ?? "Atividade";
        return (
          <li key={`${who.id}:${session.id}`} className="space-y-2 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <strong className="block break-words">{name}</strong>
                <span className="num text-muted-foreground">{longDay(session.day)}</span>
              </span>
              <ForecastButtons
                label={`${name}, ${longDay(session.day)}: ${who.name} vai participar?`}
                mark={response?.mark ?? null}
                review={review}
                onMark={(mark) => void save([cell], mark)}
                className="shrink-0"
                itemClassName="h-11 min-w-12 text-sm"
              />
            </div>
            {review && (
              <p className="rounded-md bg-caution-soft px-2.5 py-2 text-xs text-caution">
                <strong>Para revisar.</strong> A data mudou. Toque na resposta para confirmar ou trocar.
              </p>
            )}
            {response && (
              <div className="flex items-center justify-between gap-3">
                <p className="m-0 min-w-0 break-words text-muted-foreground">{response.note}</p>
                <ForecastAnswer
                  key={session.date_revision}
                  session={session}
                  personName={who.name}
                  current={response}
                  review={review}
                  own={who.id === ownId}
                  onSave={(mark, note) => save([cell], mark, { note, quiet: true })}
                  className="h-11 shrink-0 pointer-coarse:h-11"
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="space-y-3">
      {canAdmin && people.length > 0 && (
        <div className={`space-y-1.5 ${QUICK_FIELDS}`}>
          <Label htmlFor="forecast-person">Voluntário</Label>
          <OptionCombobox
            id="forecast-person"
            value={personId}
            onValueChange={setPersonId}
            options={people.map((p) => ({ value: p.id, label: p.name, detail: p.nickname ?? undefined }))}
            placeholder="Buscar voluntário"
          />
        </div>
      )}
      {person && upcoming.length > 0 && (
        <div className="flex min-h-5 items-center justify-between gap-3 text-xs text-muted-foreground">
          <span aria-live="polite">
            {missing ? `${missing} sem resposta de ${upcoming.length}` : "Todas as próximas atividades respondidas"}
          </span>
          <span role="status">{status}</span>
        </div>
      )}
      {!person ? (
        canAdmin && (
          <EmptyState title="Escolha um voluntário." description="As atividades do ano aparecem aqui para responder." />
        )
      ) : upcoming.length ? (
        list(upcoming, person)
      ) : (
        <EmptyState title="Nenhuma atividade pela frente." description="As datas são cadastradas na Frequência." />
      )}
      {person && past.length > 0 && (
        <details className="space-y-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
            Atividades passadas ({past.length})
          </summary>
          {list(past.toReversed(), person)}
        </details>
      )}
    </div>
  );
}
