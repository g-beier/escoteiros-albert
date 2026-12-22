"use client";

import { useMemo, useState, useTransition } from "react";
import { IconCalendarPlus, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { deleteSession, saveSession } from "@/app/(associados)/associados/frequencia/actions";
import { confirmRemoveSession } from "./session-remove";
import { MONTH_LONG, isoDate, longDay } from "@/lib/associates/attendance";

type SessionDay = { id: string; day: string; label: string | null };

/**
 * Datas dos lançamentos de adultos: um calendário do ano. Clicar num dia sem lançamento inclui um; num dia com um
 * lançamento só, oferece excluir. Mais de um na mesma data: "Outro lançamento nesta data" na barra da
 * grade, com a linha selecionada.
 */
export function SessionDates({ year, sessions, today }: { year: number; sessions: SessionDay[]; today: string }) {
  const [month, setMonth] = useState(() => (today.startsWith(String(year)) ? Number(today.slice(5, 7)) - 1 : 0));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const byDay = useMemo(() => {
    const map = new Map<string, SessionDay[]>();
    for (const s of sessions) map.set(s.day, [...(map.get(s.day) ?? []), s]);
    return map;
  }, [sessions]);

  const weeks = useMemo(() => {
    const first = new Date(Date.UTC(year, month, 1));
    const start = new Date(first);
    start.setUTCDate(1 - first.getUTCDay());
    const days: { iso: string; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setUTCDate(start.getUTCDate() + i);
      days.push({ iso: isoDate(d), inMonth: d.getUTCMonth() === month });
    }
    return Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7)).filter((w) => w.some((d) => d.inMonth));
  }, [year, month]);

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
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Mês anterior"
            disabled={month === 0}
            onClick={() => setMonth((m) => m - 1)}
          >
            <IconChevronLeft />
          </Button>
          <p className="text-sm font-semibold capitalize" aria-live="polite">
            {MONTH_LONG[month]} {year}
          </p>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Próximo mês"
            disabled={month === 11}
            onClick={() => setMonth((m) => m + 1)}
          >
            <IconChevronRight />
          </Button>
        </div>
        {/* a regra antiga de `table` (theme.css, @layer legacy) dá largura mínima de 720px, faixa no th e borda no td */}
        <table className="w-auto min-w-0 border-separate border-spacing-0.5" aria-busy={pending}>
          <thead>
            <tr>
              {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
                <th
                  key={i}
                  className="h-6 w-8 bg-transparent p-0 text-center text-[11px] font-semibold text-muted-foreground"
                >
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, w) => (
              <tr key={w}>
                {week.map(({ iso, inMonth }) => {
                  const count = byDay.get(iso)?.length ?? 0;
                  const saturday = new Date(`${iso}T12:00:00Z`).getUTCDay() === 6;
                  return (
                    <td key={iso} className="border-0 p-0">
                      {inMonth && (
                        <button
                          type="button"
                          disabled={pending}
                          aria-pressed={count > 0}
                          aria-label={`${longDay(iso)}${count ? `: ${count} ${count === 1 ? "lançamento" : "lançamentos"}` : ""}`}
                          onClick={() => toggle(iso)}
                          className={cn(
                            "relative flex size-8 items-center justify-center rounded-md num text-xs tabular-nums transition-colors",
                            count
                              ? "bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
                              : "hover:bg-muted",
                            !count && saturday && "font-semibold",
                            iso === today && "ring-1 ring-ring",
                          )}
                        >
                          {Number(iso.slice(8, 10))}
                          {count > 1 && (
                            <span className="absolute top-0.5 right-0.5 text-[11px] leading-none">{count}</span>
                          )}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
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
