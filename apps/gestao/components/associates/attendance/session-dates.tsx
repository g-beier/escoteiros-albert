"use client";

import { createContext, useContext, useMemo, useState, useTransition, type ComponentProps } from "react";
import { IconCalendarPlus } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Calendar, CalendarDayButton } from "@geas/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@geas/ui/components/popover";
import { parseISODate, toISODate } from "@geas/ui/lib/iso-date";
import { deleteSession, saveSession } from "@/app/(associados)/associados/frequencia/actions";
import { confirmRemoveSession } from "./session-remove";
import { longDay } from "@/lib/associates/attendance";

type SessionDay = { id: string; day: string; label: string | null };

/** Quantos lançamentos há em cada dia, para o botão do dia (que é componente fixo, ver `Calendar`). */
const DayCounts = createContext<Map<string, number>>(new Map());

function DayButton({ children, ...props }: ComponentProps<typeof CalendarDayButton>) {
  const count = useContext(DayCounts).get(toISODate(props.day.date)) ?? 0;
  return (
    <CalendarDayButton {...props}>
      {children}
      {count > 1 && <span className="absolute top-0.5 right-1 text-2xs leading-none">{count}</span>}
    </CalendarDayButton>
  );
}
const DAY_COMPONENTS = { DayButton };

/**
 * Datas dos lançamentos de adultos: um calendário do ano. Clicar num dia sem lançamento inclui um; num dia com um
 * lançamento só, oferece excluir. Mais de um na mesma data: "Outro lançamento nesta data" na barra da
 * grade, com a linha selecionada.
 */
export function SessionDates({ year, sessions, today }: { year: number; sessions: SessionDay[]; today: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const byDay = useMemo(() => {
    const map = new Map<string, SessionDay[]>();
    for (const s of sessions) map.set(s.day, [...(map.get(s.day) ?? []), s]);
    return map;
  }, [sessions]);
  const counts = useMemo(() => new Map([...byDay].map(([day, list]) => [day, list.length])), [byDay]);

  // a confirmação fica fora da transição: dentro dela o diálogo só apareceria depois que a transição acabasse
  const toggle = async (iso: string) => {
    setError("");
    const existing = byDay.get(iso) ?? [];
    if (existing.length > 1) {
      setError(
        `Há ${existing.length} lançamentos em ${longDay(iso)}. Clique na data, na grade, para excluir um deles.`,
      );
      return;
    }
    const s = existing[0];
    if (s && !(await confirmRemoveSession({ label: s.label, date: longDay(iso) }))) return;
    startTransition(async () => {
      try {
        const result = s ? await deleteSession(s.id) : await saveSession(null, iso, "");
        if (result.error) setError(result.error);
      } catch {
        setError("Não foi possível salvar. Confira a conexão e tente de novo.");
      }
    });
  };

  return (
    <Popover onOpenChange={() => setError("")}>
      <PopoverTrigger data-session-dates render={<Button variant="outline" size="lg" />}>
        <IconCalendarPlus data-icon="inline-start" aria-hidden />
        Datas
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[var(--available-height)] gap-3 overflow-y-auto">
        <PopoverHeader>
          <PopoverTitle>Datas avulsas</PopoverTitle>
          <PopoverDescription>
            Clique no dia para incluir ou excluir. O nome da atividade se edita na grade.
          </PopoverDescription>
        </PopoverHeader>
        <DayCounts value={counts}>
          <Calendar
            mode="multiple"
            autoFocus
            aria-busy={pending}
            className="mx-auto p-0 [--cell-size:--spacing(8)]"
            today={parseISODate(today)!}
            defaultMonth={parseISODate(today.startsWith(String(year)) ? today : `${year}-01-01`)!}
            startMonth={new Date(year, 0)}
            endMonth={new Date(year, 11)}
            showOutsideDays={false}
            selected={[...counts.keys()].map((iso) => parseISODate(iso)!)}
            // a seleção é o que está gravado: o clique grava ou pergunta, nunca muda a seleção por conta própria
            onSelect={(_, day) => !pending && toggle(toISODate(day))}
            modifiers={{ saturday: { dayOfWeek: [6] } }}
            modifiersClassNames={{ saturday: "[&>button]:font-semibold" }}
            labels={{
              labelDayButton: (day) => {
                const iso = toISODate(day);
                const count = counts.get(iso);
                return `${longDay(iso)}${count ? `: ${count} ${count === 1 ? "lançamento" : "lançamentos"}` : ""}`;
              },
            }}
            components={DAY_COMPONENTS}
          />
        </DayCounts>
        {error ? (
          <p role="alert" className="m-0 text-destructive">
            {error}
          </p>
        ) : (
          <p role="status" className="m-0 min-h-4 text-muted-foreground">
            {pending ? "Salvando…" : ""}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
