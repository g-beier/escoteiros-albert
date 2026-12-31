import { IconCheck } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";
import { fadedFill } from "@/components/tasks/timeline-legend";
import { TrackingButton } from "@/components/tasks/tracking-dialog";
import type { MonthNote } from "@/lib/tasks/timeline";

/** Vermelho sobre as cores só se lê numa etiqueta branca, como em `EventDays`. */
const RED_LABEL = "rounded-sm bg-card px-1.5 py-px font-semibold text-destructive";

/**
 * "Ações do mês" de um mês: quantas estão feitas e uma célula por ação, na cor de quem responde, como na planilha. As
 * células têm todas a mesma largura e nunca passam da divisa do mês: o título ocupa até duas linhas (inteiro no `title` e
 * no acompanhamento, que a célula abre) e embaixo vai o responsável. Feita = riscada, desbotada e com o visto; cancelada = cinza e riscada; atrasada =
 * etiqueta vermelha. `stacked`: uma por linha (celular).
 */
export function MonthNotes({
  notes,
  closed = false,
  stacked = false,
}: {
  notes: MonthNote[];
  /** Faixa recolhida: só a contagem. */
  closed?: boolean;
  stacked?: boolean;
}) {
  if (!notes.length) return null;
  const done = notes.filter((n) => n.struck).length;
  const late = notes.filter((n) => n.late).length;
  const open = notes.filter((n) => !n.closed).length;
  const left = notes.length - open;
  return (
    <div className="grid min-w-0 gap-1.5">
      {/* na grade, a contagem acompanha a rolagem ao lado da coluna dos rótulos */}
      <p
        className={cn(
          "m-0 num text-muted-foreground",
          !stacked && "sticky left-[calc(var(--timeline-label)+0.625rem)] w-max",
        )}
      >
        {open > 0 && `${done} de ${open} ${open === 1 ? "feita" : "feitas"}`}
        {left > 0 && `${open > 0 ? " · " : ""}${left} ${left === 1 ? "cancelada" : "canceladas"}`}
        {late > 0 && (
          <>
            {" · "}
            <span className="font-semibold text-destructive">
              {late} {late === 1 ? "atrasada" : "atrasadas"}
            </span>
          </>
        )}
      </p>
      {!closed && (
        <ul
          className={cn("m-0 grid list-none gap-1 p-0", !stacked && "grid-cols-[repeat(auto-fill,minmax(20rem,1fr))]")}
        >
          {notes.map((n) => (
            <li key={n.taskId} className="min-w-0">
              <NoteCell note={n} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NoteCell({ note: n }: { note: MonthNote }) {
  const soft = n.struck || Boolean(n.closed);
  const undecided = n.pending.includes("responsavel") && !soft;
  const state = n.closed ? n.closed.toLowerCase() : n.struck ? "feita" : n.late ? "atrasada" : "a fazer";
  return (
    <TrackingButton
      taskId={n.taskId}
      label={`Acompanhar ação: ${n.title}, ${state}${n.responsible ? `, responsável: ${n.responsible}` : ""}`}
      title={[n.title, n.responsible && `Resp.: ${n.responsible}`, n.origin].filter(Boolean).join(" · ")}
      className={cn(
        "flex h-full min-h-11 w-full cursor-pointer flex-col justify-between gap-0.5 rounded-md px-2 py-1 text-left outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring",
        soft && "text-muted-foreground",
      )}
      style={{ background: soft && !n.closed ? fadedFill(n.fill) : n.fill }}
    >
      <span className={cn("line-clamp-2 wrap-anywhere", soft ? "line-through" : "font-semibold")}>{n.title}</span>
      <span className="flex w-full min-w-0 items-center gap-1.5">
        {n.struck && <IconCheck className="size-3.5 shrink-0" aria-hidden />}
        {n.closed && <span className="shrink-0 font-semibold">{n.closed}</span>}
        {n.late && <span className={cn(RED_LABEL, "shrink-0")}>Atrasada</span>}
        <span className={cn("min-w-0 truncate", undecided && RED_LABEL)}>{n.responsible}</span>
      </span>
    </TrackingButton>
  );
}
