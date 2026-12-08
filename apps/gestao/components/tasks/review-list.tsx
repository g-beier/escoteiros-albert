"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconCheck } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Link } from "@geas/ui/components/link";
import type { ReviewArea } from "@/lib/server/review-undo";
import { UndoReview } from "@/components/shell/undo-review";
import { reviewItems, setEventOutcome } from "@/app/(acoes)/acoes/actions";
import type { ReviewItem } from "@/lib/tasks/review";

const GROUPS: { kind: ReviewItem["kind"]; label: string; field: string }[] = [
  { kind: "task", label: "Ações", field: "task" },
  { kind: "event", label: "Eventos", field: "event" },
  { kind: "check", label: "Marcas do acompanhamento", field: "check" },
];

const REVIEW_AREAS: Record<ReviewItem["kind"], ReviewArea> = {
  task: "task",
  event: "taskEvent",
  check: "taskCheck",
};

/** Para revisar (Editor): itens por tipo, com seleção e "Marcar revisados" em lote. */
export function ReviewList({ items }: { items: ReviewItem[] }) {
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const keyOf = (item: ReviewItem) => `${item.kind}:${item.id}`;
  const all = picked.size === items.length;
  const toggle = (key: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  return (
    <form
      // toast direto: a lista some da tela quando tudo foi revisado
      action={(data) =>
        start(async () => {
          const result = await reviewItems({}, data);
          if (result.error) toast.error(result.error);
          else {
            toast.success(result.success);
            setPicked(new Set());
          }
        })
      }
      className="grid gap-3"
    >
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={all}
            indeterminate={picked.size > 0 && !all}
            onCheckedChange={(on) => setPicked(on ? new Set(items.map(keyOf)) : new Set())}
          />
          Selecionar tudo
        </label>
        <Button type="submit" disabled={pending || picked.size === 0} className="ml-auto">
          <IconCheck data-icon="inline-start" aria-hidden />
          {pending ? "Marcando…" : `Aceitar${picked.size ? ` (${picked.size})` : ""}`}
        </Button>
      </div>
      {GROUPS.map((group) => {
        const list = items.filter((item) => item.kind === group.kind);
        if (!list.length) return null;
        return (
          <section key={group.kind} aria-label={group.label} className="surface">
            <h3 className="m-0 border-b px-3 py-2 text-xs font-semibold text-muted-foreground uppercase">
              {group.label} ({list.length})
            </h3>
            <ul className="m-0 list-none p-0">
              {list.map((item) => {
                const key = keyOf(item);
                const id = `revisar-${key.replace(":", "-")}`;
                return (
                  <li key={key} className="flex items-center gap-3 border-b px-3 py-2 last:border-b-0">
                    <Checkbox
                      id={id}
                      name={group.field}
                      value={item.id}
                      checked={picked.has(key)}
                      onCheckedChange={(on) => toggle(key, Boolean(on))}
                    />
                    <label htmlFor={id} className="grid min-w-0 flex-1 text-sm">
                      <span className="truncate font-medium">{item.title}</span>
                      {item.detail && <span className="text-xs text-muted-foreground">{item.detail}</span>}
                    </label>
                    <Link href={item.href} className="text-xs font-medium text-primary hover:underline">
                      Corrigir
                    </Link>
                    <UndoReview area={REVIEW_AREAS[item.kind]} id={item.id} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </form>
  );
}

/** Evento que passou: realizado ou cancelado (adiar = mudar a data no evento). */
export function EventOutcomeButtons({ eventId, title }: { eventId: string; title: string }) {
  const [pending, start] = useTransition();
  const send = (outcome: string) => {
    const data = new FormData();
    data.set("eventId", eventId);
    data.set("outcome", outcome);
    // toast direto: o evento confirmado sai da lista
    start(async () => {
      const result = await setEventOutcome({}, data);
      if (result.error) toast.error(result.error);
      else toast.success(result.success);
    });
  };
  return (
    <div role="group" className="flex flex-wrap gap-1" aria-label={`Realização de ${title}`}>
      <Button size="sm" disabled={pending} onClick={() => send("realizado")}>
        Realizado
      </Button>
      <Button size="sm" variant="outline" disabled={pending} onClick={() => send("cancelado")}>
        Cancelado
      </Button>
      <Link
        href={`/acoes/eventos#evento-${eventId}`}
        className="inline-flex h-7 items-center px-2 text-xs font-medium text-primary hover:underline"
      >
        Mudou a data
      </Link>
    </div>
  );
}
