"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { setAttendance } from "@/app/(acoes)/acoes/actions";
import { ATTENDANCE_ANSWERS, ATTENDANCE_LABELS, type AttendanceAnswer } from "@/lib/tasks/model";

export type AttendanceColumn = { id: string; label: string; name: string; editable: boolean };
export type AttendanceGroup = { label: string; fill: string; columns: AttendanceColumn[] };
export type AttendanceEvent = { id: string; date: string; label: string; title: string };
export type AttendanceCell = { answer: AttendanceAnswer | null; code: string | null };

const cellText = (c: AttendanceCell | undefined) => (c?.code ? c.code : c?.answer ? ATTENDANCE_LABELS[c.answer] : "");

/**
 * Previsão de presença (aba da planilha): uma linha por evento que pede presença, uma coluna por adulto, agrupados
 * pela seção em que é escotista e pela diretoria. Cada um responde a própria coluna (o Editor responde por todos):
 * SIM, NÃO, PARCIAL ou um código curto (curso, "SÁB").
 */
export function AttendanceMatrix({
  groups,
  events,
  cells,
}: {
  groups: AttendanceGroup[];
  events: AttendanceEvent[];
  cells: Record<string, AttendanceCell>;
}) {
  const columns = groups.flatMap((g) => g.columns.map((c) => ({ ...c, fill: g.fill })));
  return (
    <div className="scroll-x-reserved surface">
      <table className="border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 w-20 min-w-20 bg-card px-2 py-1 text-left" rowSpan={2}>
              Data
            </th>
            <th className="sticky left-20 z-10 min-w-40 bg-card px-2 py-1 text-left" rowSpan={2}>
              Evento
            </th>
            {groups.map((g) => (
              <th
                key={g.label}
                colSpan={g.columns.length}
                className="border-l px-2 py-1 text-center"
                style={{ background: g.fill }}
              >
                {g.label}
              </th>
            ))}
            <th className="border-l px-2 py-1" rowSpan={2}>
              Sim
            </th>
          </tr>
          <tr>
            {columns.map((c) => (
              <th
                key={c.id}
                className="border-l px-1 py-1 text-center font-semibold normal-case"
                style={{ background: c.fill }}
                title={c.name}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {events.map((e) => {
            const yes = columns.filter((c) => cells[`${e.id}|${c.id}`]?.answer === "sim").length;
            return (
              <tr key={e.id}>
                <td className="sticky left-0 z-10 w-20 min-w-20 border-t bg-card px-2 py-1 num font-medium whitespace-nowrap">
                  {e.date}
                </td>
                <td className="sticky left-20 z-10 border-t bg-card px-2 py-1" title={e.title}>
                  {e.label}
                </td>
                {columns.map((c) => (
                  <td key={c.id} className="border-t border-l p-0 text-center">
                    <Cell event={e} column={c} cell={cells[`${e.id}|${c.id}`]} />
                  </td>
                ))}
                <td className="border-t border-l px-2 text-center num font-semibold">{yes}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Cell({
  event,
  column,
  cell,
}: {
  event: AttendanceEvent;
  column: AttendanceColumn & { fill: string };
  cell?: AttendanceCell;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [code, setCode] = useState(cell?.code ?? "");
  const text = cellText(cell);
  const tone = cell?.answer === "nao" ? "text-destructive" : cell?.answer === "sim" ? "font-semibold" : "";
  if (!column.editable) {
    return <span className={cn("block min-w-12 px-1 py-1", tone)}>{text}</span>;
  }
  const save = (answer: AttendanceAnswer | null, nextCode: string) => {
    const data = new FormData();
    data.set("eventId", event.id);
    data.set("associateId", column.id);
    data.set("answer", answer ?? "");
    data.set("code", nextCode);
    start(async () => {
      const result = await setAttendance({}, data);
      if (result.error) toast.error(result.error);
      else setOpen(false);
    });
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              "block h-full min-h-7 w-full min-w-12 px-1 py-1 hover:bg-muted",
              tone,
              pending && "opacity-50",
            )}
            aria-label={`${column.name} em ${event.title}: ${text || "sem resposta"}`}
          />
        }
      >
        {text}
      </PopoverTrigger>
      <PopoverContent className="w-60 gap-2">
        <p className="m-0 text-xs font-semibold">
          {column.label} · {event.label}
        </p>
        <div className="flex flex-wrap gap-1">
          {ATTENDANCE_ANSWERS.map((a) => (
            <Button
              key={a}
              size="sm"
              variant={cell?.answer === a ? "default" : "outline"}
              onClick={() => save(a, "")}
              disabled={pending}
            >
              {ATTENDANCE_LABELS[a]}
            </Button>
          ))}
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`code-${event.id}-${column.id}`}>Ou um código (curso, “SÁB”)</Label>
          <div className="flex gap-1">
            <Input
              id={`code-${event.id}-${column.id}`}
              value={code}
              maxLength={8}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save(null, code)}
              className="h-7"
            />
            <Button size="sm" variant="outline" onClick={() => save(null, code)} disabled={pending || !code.trim()}>
              Salvar
            </Button>
          </div>
        </div>
        {text && (
          <Button size="sm" variant="ghost" onClick={() => save(null, "")} disabled={pending}>
            Limpar
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
