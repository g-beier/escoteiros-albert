"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { setCheck } from "@/app/(acoes)/acoes/actions";
import type { GridCellView, MonthCard } from "@/lib/tasks/monthly";
import { CHECK_HELP, CHECK_LABELS, CHECK_VALUES, type CheckValue } from "@/lib/tasks/model";

/**
 * Grade compacta do acompanhamento, como a planilha: linhas = grupo, seções (na cor do ramo) ou pessoas; colunas = meses,
 * semestres ou uma só. Cada célula mostra só o que foi preenchido ("04.4", "OK", "NÃO", "-----" ou vazio); quem pode
 * marcar clica (ou Enter) e abre um editor pequeno: data feita, OK, NÃO, "-----", observação, limpar.
 */
export function CheckGrid({ card, canMark }: { card: MonthCard; canMark: boolean }) {
  const { columns, rows, cells } = card;
  const hasHeader = columns.some((c) => c.label);
  const hasRowLabels = rows.some((r) => r.label);
  // uma linha só (grupo): como a página mensal da planilha, um período por linha com a marca e a observação
  if (rows.length === 1 && !hasRowLabels) {
    return (
      <table
        className="w-full border-separate border-spacing-0 text-xs"
        aria-label={`Acompanhamento: ${card.task.title}`}
      >
        <tbody>
          {columns.map((c, i) => (
            <tr key={c.key} className={cn(!c.current && "bg-muted/50")}>
              {hasHeader && (
                <th
                  scope="row"
                  className="w-28 border-0 border-t px-3 py-1 text-left text-[11px] font-medium uppercase"
                >
                  {c.label}
                </th>
              )}
              <td
                className="w-28 border-0 border-t border-l p-0 text-center"
                style={{ background: cells[0][i].done && !cells[0][i].na ? card.fill : undefined }}
              >
                <Cell
                  card={card}
                  period={c.period}
                  sectionId={null}
                  associateId={null}
                  cell={cells[0][i]}
                  label={c.label || card.task.title}
                  canMark={canMark && !cells[0][i].na}
                  current={c.current}
                />
              </td>
              <td className="border-0 border-t border-l px-3 py-1 text-sm">{cells[0][i].check?.note ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table
        className="w-full border-separate border-spacing-0 text-xs"
        aria-label={`Acompanhamento: ${card.task.title}`}
      >
        {hasHeader && (
          <thead>
            <tr>
              {hasRowLabels && <th className="w-36 border-0 bg-transparent" aria-hidden />}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "min-w-20 border-0 border-l px-2 py-1 text-center text-[11px] font-medium uppercase",
                    c.current ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, r) => (
            <tr key={row.key}>
              {hasRowLabels && (
                <th scope="row" className="border-0 border-t px-3 py-1 text-right text-[11px] font-semibold uppercase">
                  {row.label}
                </th>
              )}
              {columns.map((c, i) => (
                <td
                  key={c.key}
                  className="border-0 border-t border-l p-0 text-center"
                  style={{ background: row.fill ?? (cells[r][i].done && !cells[r][i].na ? `${card.fill}` : undefined) }}
                >
                  <Cell
                    card={card}
                    period={c.period}
                    sectionId={row.sectionId}
                    associateId={row.associateId}
                    cell={cells[r][i]}
                    label={[row.label, c.label].filter(Boolean).join(", ") || card.task.title}
                    canMark={canMark && !cells[r][i].na}
                    current={c.current}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({
  card,
  period,
  sectionId,
  associateId,
  cell,
  label,
  canMark,
  current,
}: {
  card: MonthCard;
  period: string | null;
  sectionId: string | null;
  associateId: string | null;
  cell: GridCellView;
  label: string;
  canMark: boolean;
  current: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [doneOn, setDoneOn] = useState(cell.check?.doneOn ?? "");
  const [note, setNote] = useState(cell.check?.note ?? "");
  const tone = cn(
    "block min-h-7 w-full px-2 py-1 text-sm font-semibold",
    cell.check?.value === "nao" && "text-destructive",
    cell.late && "bg-destructive/10 text-destructive",
    !current && !cell.late && "opacity-80",
  );
  const text = cell.text || (cell.late ? "atrasada" : "");
  if (!canMark)
    return (
      <span className={tone} title={cell.check?.note ?? undefined}>
        {text}
      </span>
    );

  const save = (value: CheckValue | null, nextDone: string, nextNote: string) => {
    const data = new FormData();
    data.set("taskId", card.task.id);
    data.set("cadence", card.task.cadence);
    if (period) data.set("period", period);
    if (sectionId) data.set("sectionId", sectionId);
    if (associateId) data.set("associateId", associateId);
    data.set("value", value ?? "");
    data.set("doneOn", nextDone);
    data.set("note", nextNote);
    start(async () => {
      const result = await setCheck({}, data);
      if (result.error) toast.error(result.error);
      else setOpen(false);
    });
  };
  const id = `check-${card.task.id}-${period ?? "u"}-${sectionId ?? associateId ?? "g"}`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              tone,
              "cursor-pointer hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring",
              pending && "opacity-50",
            )}
            aria-label={`${label}: ${cell.text || "sem marca"}${cell.check?.note ? `, ${cell.check.note}` : ""}`}
            title={cell.check?.note ?? undefined}
          />
        }
      >
        {text || <span className="sr-only">Marcar</span>}
      </PopoverTrigger>
      <PopoverContent className="w-72 gap-2.5">
        <p className="m-0 text-xs font-semibold">{label}</p>
        <div className="flex flex-wrap gap-1">
          {CHECK_VALUES.map((v) => (
            <Button
              key={v}
              size="sm"
              variant={cell.check?.value === v ? "default" : "outline"}
              title={CHECK_HELP[v]}
              disabled={pending}
              onClick={() => save(v, v === "na" ? "" : doneOn, note)}
            >
              {CHECK_LABELS[v]}
            </Button>
          ))}
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-done`}>Feita em</Label>
          <div className="flex gap-1">
            <Input
              id={`${id}-done`}
              type="date"
              value={doneOn}
              onChange={(e) => setDoneOn(e.target.value)}
              className="h-7 num"
            />
            <Button size="sm" variant="outline" disabled={pending || !doneOn} onClick={() => save(null, doneOn, note)}>
              Salvar
            </Button>
          </div>
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-note`}>Observação</Label>
          <Input
            id={`${id}-note`}
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save(cell.check?.value ?? null, doneOn, note)}
            className="h-7"
          />
        </div>
        <div className="flex justify-between gap-2 border-t pt-2">
          <Button
            size="sm"
            variant="ghost"
            disabled={pending || (!cell.check && !note && !doneOn)}
            onClick={() => save(null, "", "")}
          >
            Limpar
          </Button>
          <Button size="sm" disabled={pending} onClick={() => save(cell.check?.value ?? null, doneOn, note)}>
            {pending ? "Salvando…" : "Salvar observação"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
