"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { saveAttendanceSettings } from "@/app/(associados)/associados/frequencia/actions";
import { periodSaturdays, saturdaysOf, type AttendancePeriod } from "@/lib/associates/attendance";

type Range = { startsOn: string; endsOn: string };
type Draft = { periods: Record<number, Range>; highlight: string };

function initial(years: number[], periods: (AttendancePeriod & { year: number })[], pct: number | null): Draft {
  const map: Draft["periods"] = {};
  for (const year of years) {
    const p = periods.find((x) => x.year === year);
    map[year] = { startsOn: p?.startsOn ?? "", endsOn: p?.endsOn ?? "" };
  }
  return { periods: map, highlight: pct === null ? "" : String(pct) };
}

/** Problema de um ano no rascunho (o servidor confere de novo). */
function periodError(year: number, { startsOn, endsOn }: Range): string | null {
  if (!startsOn && !endsOn) return null;
  if (!startsOn || !endsOn) return "Informe as duas datas, ou nenhuma.";
  if (!startsOn.startsWith(`${year}-`) || !endsOn.startsWith(`${year}-`)) return `As datas precisam ser de ${year}.`;
  if (startsOn > endsOn) return "O reinício vem antes do encerramento.";
  return null;
}

const dateBR = (iso: string) => (iso ? iso.split("-").reverse().join("/") : "–");

/**
 * Configurações › Frequência: um rascunho só (período de atividades por ano + destaque dos adultos), gravado de uma
 * vez no rodapé, como o Plano do ano das Ações. Cada ano mostra ao vivo quantos sábados a grade vai ter.
 */
export function AttendanceSettings({
  years,
  periods,
  highlight,
  canEdit,
}: {
  years: number[];
  periods: (AttendancePeriod & { year: number })[];
  highlight: number | null;
  canEdit: boolean;
}) {
  const saved = useMemo(() => initial(years, periods, highlight), [years, periods, highlight]);
  const [draft, setDraft] = useState(saved);
  const [source, setSource] = useState(saved);
  if (source !== saved) {
    setSource(saved);
    setDraft(saved);
  }
  const [pending, startTransition] = useTransition();

  const changedYears = years.filter(
    (y) =>
      draft.periods[y].startsOn !== saved.periods[y].startsOn || draft.periods[y].endsOn !== saved.periods[y].endsOn,
  );
  const highlightChanged = draft.highlight !== saved.highlight;
  const changes = changedYears.length + (highlightChanged ? 1 : 0);
  const errors = Object.fromEntries(years.map((y) => [y, periodError(y, draft.periods[y])]));
  const pct = draft.highlight === "" ? null : Number(draft.highlight);
  const highlightError = pct !== null && (pct < 1 || pct > 100) ? "De 1 a 100." : null;
  const invalid = changedYears.some((y) => errors[y]) || (highlightChanged && !!highlightError);

  const setRange = (year: number, range: Partial<Range>) =>
    setDraft((d) => ({ ...d, periods: { ...d.periods, [year]: { ...d.periods[year], ...range } } }));

  const save = () =>
    startTransition(async () => {
      const result = await saveAttendanceSettings({
        periods: changedYears.map((year) => ({ year, ...draft.periods[year] })),
        highlight: highlightChanged ? draft.highlight : undefined,
      });
      if (result.error) toast.error(result.error);
      else toast.success("Configurações da frequência salvas.");
    });

  return (
    <SectionCard aria-label="Frequência">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canEdit && changes && !invalid) save();
        }}
      >
        <SectionHeader
          title="Período de atividades dos jovens"
          description="A grade dos jovens mostra só os sábados entre o reinício e o encerramento de cada ano. Marcas fora do período ficam guardadas. Sem datas, o ano inteiro."
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Ano</TableHead>
              <TableHead className="w-44">Reinício</TableHead>
              <TableHead className="w-44">Encerramento</TableHead>
              <TableHead>Na grade</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {years.map((year) => {
              const value = draft.periods[year];
              const error = errors[year];
              const set = !!(value.startsOn || value.endsOn);
              const count = !error && value.startsOn ? periodSaturdays(year, value).length : saturdaysOf(year).length;
              return (
                <TableRow key={year} className={cn(changedYears.includes(year) && "bg-accent")}>
                  <TableCell className="num font-semibold">{year}</TableCell>
                  {canEdit ? (
                    <>
                      <TableCell>
                        <Label htmlFor={`start-${year}`} className="sr-only">
                          Reinício das atividades em {year}
                        </Label>
                        <Input
                          id={`start-${year}`}
                          type="date"
                          className="w-40 num"
                          min={`${year}-01-01`}
                          max={value.endsOn || `${year}-12-31`}
                          value={value.startsOn}
                          aria-invalid={!!error || undefined}
                          onChange={(e) => setRange(year, { startsOn: e.target.value })}
                        />
                      </TableCell>
                      <TableCell>
                        <Label htmlFor={`end-${year}`} className="sr-only">
                          Encerramento das atividades em {year}
                        </Label>
                        <Input
                          id={`end-${year}`}
                          type="date"
                          className="w-40 num"
                          min={value.startsOn || `${year}-01-01`}
                          max={`${year}-12-31`}
                          value={value.endsOn}
                          aria-invalid={!!error || undefined}
                          onChange={(e) => setRange(year, { endsOn: e.target.value })}
                        />
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell className="num">{dateBR(value.startsOn)}</TableCell>
                      <TableCell className="num">{dateBR(value.endsOn)}</TableCell>
                    </>
                  )}
                  <TableCell>
                    <div className="flex min-h-6 items-center gap-2">
                      {error ? (
                        <span className="text-xs text-destructive">{error}</span>
                      ) : (
                        <span className="text-sm">
                          <span className="num font-semibold">{count}</span> sábados
                          {!value.startsOn && <span className="text-muted-foreground"> · ano inteiro</span>}
                        </span>
                      )}
                      {canEdit && set && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="ml-auto text-muted-foreground"
                          aria-label={`Voltar ${year} para o ano inteiro`}
                          title="Voltar para o ano inteiro"
                          onClick={() => setRange(year, { startsOn: "", endsOn: "" })}
                        >
                          <IconX aria-hidden />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        <div className="border-t">
          <SectionHeader
            title="Frequência dos adultos"
            description="Na grade dos adultos, o percentual de presença, SIM ÷ (SIM + NÃO), abaixo deste valor fica em vermelho. Vazio = sem destaque."
          />
          <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3", highlightChanged && "bg-accent")}>
            <Label htmlFor="adult-highlight">Destacar abaixo de</Label>
            {canEdit ? (
              <div className="flex items-center gap-1.5">
                <Input
                  id="adult-highlight"
                  inputMode="numeric"
                  className="w-16 text-right num"
                  placeholder="70"
                  value={draft.highlight}
                  aria-invalid={(highlightChanged && !!highlightError) || undefined}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, highlight: e.target.value.replace(/[^\d]/g, "").slice(0, 3) }))
                  }
                />
                <span className="text-sm text-muted-foreground">%</span>
              </div>
            ) : (
              <span className="num text-sm font-semibold">
                {saved.highlight ? `${saved.highlight}%` : "sem destaque"}
              </span>
            )}
            {highlightChanged && highlightError && <span className="text-xs text-destructive">{highlightError}</span>}
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-2.5">
            <p role="status" className="m-0 mr-auto text-sm text-muted-foreground">
              {changes === 0
                ? "Nenhuma alteração."
                : `${changes} ${changes === 1 ? "alteração ainda não salva" : "alterações ainda não salvas"}.`}
            </p>
            <Button type="button" variant="ghost" disabled={pending || changes === 0} onClick={() => setDraft(saved)}>
              Descartar
            </Button>
            <Button
              type="submit"
              data-ctrl-enter
              aria-keyshortcuts="Control+Enter Meta+Enter"
              disabled={pending || changes === 0 || invalid}
            >
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        )}
      </form>
    </SectionCard>
  );
}
