"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconPencil, IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";
import { setCheck } from "@/app/(acoes)/acoes/actions";
import { TaskDialog, type TaskFormContext } from "@/components/tasks/task-dialog";
import type { TaskState } from "@/lib/tasks/periods";
import {
  CHECK_HELP,
  CHECK_LABELS,
  CHECK_VALUES,
  type CheckValue,
  type TaskCheck,
  type TaskKind,
  type TaskRow,
} from "@/lib/tasks/model";

export type CardRow = {
  key: string;
  /** "FEVEREIRO", "NOV/26" ou o nome da seção. */
  label: string;
  period: string | null;
  sectionId: string | null;
  check: TaskCheck | null;
  current: boolean;
};

export type TaskCard = {
  task: TaskRow;
  fill: string;
  responsible: string;
  date: string;
  origin: string;
  rows: CardRow[];
  canMark: boolean;
  canEdit: boolean;
  state: TaskState;
};

export type BoardBlock = { label: string; cards: TaskCard[] };

const STATE_BADGE: Partial<Record<TaskState, { label: string; variant: "destructive" | "caution" | "success" }>> = {
  atrasada: { label: "Atrasada", variant: "destructive" },
  sem_marca: { label: "Mês sem marca", variant: "caution" },
  feita: { label: "Feita", variant: "success" },
};

/**
 * Página do mês como a planilha: blocos por tipo (ou por responsável), um cartão por ação com responsável colorido,
 * o que é, a data e a origem; embaixo, uma linha por mês acompanhado (os anteriores em tom claro), seção ou a marca
 * única. Quem responde pela ação (ou um Editor) marca OK / NÃO / — e escreve a observação ali mesmo.
 */
export function MonthBoard({
  blocks,
  context,
  canCreate,
  defaultKind,
}: {
  blocks: BoardBlock[];
  context: TaskFormContext;
  canCreate: boolean;
  defaultKind?: TaskKind;
}) {
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [creating, setCreating] = useState<TaskKind | null>(null);
  return (
    <div className="grid gap-6">
      {blocks.map((block) => (
        <section key={block.label} aria-label={block.label} className="grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-base font-bold tracking-wide uppercase">{block.label}</h2>
            {canCreate && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCreating(block.cards[0]?.task.kind ?? defaultKind ?? "pontual")}
              >
                <IconPlus aria-hidden /> Ação
              </Button>
            )}
          </div>
          {block.cards.length === 0 ? (
            <p className="m-0 text-xs text-muted-foreground">Nenhuma ação neste mês.</p>
          ) : (
            block.cards.map((card) => <Card key={card.task.id} card={card} onEdit={() => setEditing(card.task)} />)
          )}
        </section>
      ))}
      {editing && (
        <TaskDialog open onOpenChange={(open) => !open && setEditing(null)} context={context} task={editing} />
      )}
      {creating && (
        <TaskDialog open onOpenChange={(open) => !open && setCreating(null)} context={context} defaultKind={creating} />
      )}
    </div>
  );
}

function Card({ card, onEdit }: { card: TaskCard; onEdit: () => void }) {
  const { task } = card;
  const badge = STATE_BADGE[card.state];
  return (
    <article className="overflow-hidden surface" aria-label={task.title}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] border-b sm:grid-cols-[minmax(0,1fr)_8rem_10rem]">
        <div className="flex min-w-0 items-stretch">
          <span className="flex items-center bg-muted px-3 text-[11px] font-semibold text-muted-foreground uppercase">
            Responsável
          </span>
          <span className="flex min-w-0 items-center px-3 py-1.5 text-sm font-bold" style={{ background: card.fill }}>
            <span className="truncate">{card.responsible}</span>
          </span>
        </div>
        <div className="hidden items-center justify-center bg-muted text-[11px] font-semibold text-muted-foreground uppercase sm:flex">
          Data
        </div>
        <div className="hidden items-center justify-center bg-muted text-[11px] font-semibold text-muted-foreground uppercase sm:flex">
          Origem
        </div>
      </div>
      <div className="grid grid-cols-1 border-b sm:grid-cols-[minmax(0,1fr)_8rem_10rem]">
        <div className="flex min-w-0 items-center gap-2 px-3 py-2">
          <h3 className="m-0 min-w-0 text-[15px] font-bold text-primary italic">{task.title}</h3>
          {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
          {card.canEdit && (
            <Button
              variant="ghost"
              size="icon-xs"
              className="ml-auto shrink-0"
              onClick={onEdit}
              aria-label={`Editar ${task.title}`}
            >
              <IconPencil aria-hidden />
            </Button>
          )}
        </div>
        <div className="flex items-center px-3 pb-2 num text-sm font-semibold text-primary sm:justify-center sm:border-l sm:pb-0">
          <span className="sr-only sm:hidden">Data: </span>
          {card.date || "—"}
        </div>
        <div className="flex items-center px-3 pb-2 text-sm text-primary sm:justify-center sm:border-l sm:pb-0">
          <span className="sr-only sm:hidden">Origem: </span>
          {card.origin || "—"}
        </div>
      </div>
      <div className="grid">
        {card.rows.map((row) => (
          <CheckLine key={row.key} row={row} card={card} />
        ))}
      </div>
    </article>
  );
}

function CheckLine({ row, card }: { row: CardRow; card: TaskCard }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState<CheckValue | null>(row.check?.value ?? null);
  const [note, setNote] = useState(row.check?.note ?? "");
  const [doneOn, setDoneOn] = useState(row.check?.doneOn ?? "");
  const byDate = card.task.cadence === "por_secao" || card.task.cadence === "unica";

  function save(next: { value?: CheckValue | null; note?: string; doneOn?: string }) {
    const data = new FormData();
    data.set("taskId", card.task.id);
    data.set("cadence", card.task.cadence);
    if (row.period) data.set("period", row.period);
    if (row.sectionId) data.set("sectionId", row.sectionId);
    const v = next.value !== undefined ? next.value : value;
    data.set("value", v ?? "");
    data.set("note", next.note ?? note);
    data.set("doneOn", next.doneOn ?? doneOn);
    start(async () => {
      const result = await setCheck({}, data);
      if (result.error) {
        toast.error(result.error);
        setValue(row.check?.value ?? null);
        setNote(row.check?.note ?? "");
        setDoneOn(row.check?.doneOn ?? "");
      }
    });
  }

  const label = `${card.task.title}, ${row.label}`;
  return (
    <div
      className={cn(
        "grid grid-cols-[7rem_minmax(0,1fr)] items-stretch border-b last:border-b-0 sm:grid-cols-[8rem_auto_minmax(0,1fr)]",
        !row.current && "bg-muted/50",
      )}
      aria-busy={pending || undefined}
    >
      <div className="flex items-center border-r px-3 py-1.5 text-xs font-medium uppercase">{row.label}</div>
      <div
        className="flex flex-wrap items-center gap-2 border-r px-2 py-1"
        style={value === "ok" ? { background: card.fill } : undefined}
      >
        {card.canMark ? (
          <ToggleGroup
            value={value ? [value] : []}
            onValueChange={(next) => {
              const v = (next[0] as CheckValue | undefined) ?? null;
              setValue(v);
              save({ value: v });
            }}
            aria-label={`Marca: ${label}`}
            size="sm"
          >
            {CHECK_VALUES.map((v) => (
              <ToggleGroupItem key={v} value={v} title={CHECK_HELP[v]} className="min-w-10 font-semibold">
                {CHECK_LABELS[v]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : (
          <span className="min-w-10 text-center text-sm font-semibold">{value ? CHECK_LABELS[value] : ""}</span>
        )}
        {byDate &&
          (card.canMark ? (
            <Input
              type="date"
              value={doneOn}
              onChange={(e) => setDoneOn(e.target.value)}
              onBlur={() => doneOn !== (row.check?.doneOn ?? "") && save({ doneOn })}
              aria-label={`Feita em: ${label}`}
              className="h-7 w-36 num"
            />
          ) : (
            doneOn && <span className="num text-xs">{doneOn.split("-").reverse().join("/")}</span>
          ))}
      </div>
      <div className="col-span-2 flex items-center px-2 py-1 sm:col-span-1">
        {card.canMark ? (
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (row.check?.note ?? "") && save({ note })}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            aria-label={`Observação: ${label}`}
            placeholder={row.current ? "Observação" : ""}
            maxLength={500}
            className="h-7 border-transparent bg-transparent shadow-none focus-visible:border-input"
          />
        ) : (
          <span className="px-2 text-sm">{note}</span>
        )}
      </div>
    </div>
  );
}
