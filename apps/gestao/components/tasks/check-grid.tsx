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
 * Grade compacta do acompanhamento, como a planilha: linhas = grupo, seções ou pessoas; colunas = meses, etapas ou
 * uma só, todas com a mesma largura (6rem) e alinhadas à direita. As caixas levam a cor da seção (ou do responsável);
 * o nome da linha fica sem fundo. Cada caixa mostra só o que foi preenchido ("04.4", "OK", "NÃO" em vermelho, "-----"
 * ou vazio) e um canto marcado quando tem observação; quem pode marcar clica (ou Enter) e abre um editor pequeno.
 */
export function CheckGrid({ card, canMark }: { card: MonthCard; canMark: boolean }) {
  const { columns, rows, cells } = card;
  const hasHeader = columns.some((c) => c.label);
  const hasRowLabels = rows.some((r) => r.label);
  return (
    <div className="overflow-x-auto px-3 pt-1 pb-3">
      <table
        className="ml-auto w-auto min-w-0 border-separate border-spacing-0 text-xs"
        aria-label={`Acompanhamento: ${card.task.title}`}
      >
        {hasHeader && (
          <thead>
            <tr>
              {hasRowLabels && <th className="border-0 bg-transparent" aria-hidden />}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "w-24 max-w-24 min-w-24 border-0 bg-transparent px-1 py-1 text-center align-bottom text-[11px] leading-tight font-medium uppercase",
                    !c.sub && "whitespace-nowrap",
                    c.current ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {c.label}
                  {c.sub && <span className="block text-[10px] font-normal text-muted-foreground">{c.sub}</span>}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row, r) => (
            <tr key={row.key}>
              {hasRowLabels && (
                <th
                  scope="row"
                  className="border-0 bg-transparent py-1 pr-3 pl-2 text-right text-[11px] font-semibold whitespace-nowrap uppercase"
                >
                  {row.label}
                </th>
              )}
              {columns.map((c, i) => (
                <td
                  key={c.key}
                  className={cn(
                    "relative w-24 max-w-24 min-w-24 border-0 border-b border-l border-foreground/30 p-0 text-center",
                    r === 0 && "border-t",
                    i === columns.length - 1 && "border-r",
                  )}
                  style={{ background: row.fill ?? card.fill }}
                >
                  <Cell
                    card={card}
                    period={c.period}
                    stageId={c.stageId}
                    sectionId={row.sectionId}
                    associateId={row.associateId}
                    cell={cells[r][i]}
                    label={[row.label, c.label].filter(Boolean).join(", ") || card.task.title}
                    canMark={canMark && !cells[r][i].na}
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
  stageId,
  sectionId,
  associateId,
  cell,
  label,
  canMark,
}: {
  card: MonthCard;
  period: string | null;
  stageId: string | null;
  sectionId: string | null;
  associateId: string | null;
  cell: GridCellView;
  label: string;
  canMark: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [doneOn, setDoneOn] = useState(cell.check?.doneOn ?? "");
  const [note, setNote] = useState(cell.check?.note ?? "");
  const tone = cn(
    "block min-h-7 w-full px-1 py-1 num text-sm font-semibold whitespace-nowrap text-foreground",
    cell.check?.value === "nao" && "text-destructive",
  );
  const text = cell.text;
  // canto marcado quando há observação (como o comentário da planilha)
  const noteMark = cell.check?.note ? (
    <span
      aria-hidden
      className="pointer-events-none absolute top-0 right-0 size-0 border-t-[6px] border-l-[6px] border-t-foreground/60 border-l-transparent"
    />
  ) : null;
  if (!canMark)
    return (
      <>
        <span className={tone} title={cell.check?.note ?? undefined}>
          {text}
        </span>
        {noteMark}
      </>
    );

  const save = (value: CheckValue | null, nextDone: string, nextNote: string) => {
    const data = new FormData();
    data.set("taskId", card.task.id);
    data.set("cadence", card.task.cadence);
    if (period) data.set("period", period);
    if (stageId) data.set("stageId", stageId);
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
  const id = `check-${card.task.id}-${period ?? stageId ?? "u"}-${sectionId ?? associateId ?? "g"}`;
  return (
    <>
      {noteMark}
      <Popover
        open={open}
        onOpenChange={(next) => {
          // ao abrir, parte da marca atual (a tela pode ter mudado desde a última vez: Limpar, outra pessoa, data gravada)
          if (next) {
            setDoneOn(cell.check?.doneOn ?? "");
            setNote(cell.check?.note ?? "");
          }
          setOpen(next);
        }}
      >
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
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !doneOn}
                onClick={() => save(null, doneOn, note)}
              >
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
    </>
  );
}
