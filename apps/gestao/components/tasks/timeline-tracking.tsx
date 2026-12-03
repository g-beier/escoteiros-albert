"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@geas/ui/components/dialog";
import { Link } from "@geas/ui/components/link";
import { CheckGrid } from "@/components/tasks/check-grid";
import type { MonthCard } from "@/lib/tasks/monthly";

export type TimelineTrackingCard = { card: MonthCard; canMark: boolean; canReview?: boolean };

const OpenTracking = createContext<(taskId: string, returnTo: HTMLButtonElement | null) => void>(() => {});

export function TimelineTracking({
  cards,
  children,
}: {
  cards: Record<string, TimelineTrackingCard>;
  children: ReactNode;
}) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const returnTo = useRef<HTMLButtonElement | null>(null);
  const selected = taskId ? cards[taskId] : undefined;

  return (
    <OpenTracking.Provider
      value={(id, trigger) => {
        returnTo.current = trigger;
        setTaskId(id);
      }}
    >
      {children}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setTaskId(null);
        }}
      >
        <DialogContent className="w-[min(64rem,calc(100%-2rem))] lg:max-w-[calc(100%-2rem)]" finalFocus={returnTo}>
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.card.task.title}</DialogTitle>
                <DialogDescription>
                  {selected.canMark
                    ? "Selecione uma célula para registrar o resultado, a data ou uma observação."
                    : "Acompanhamento disponível para consulta."}
                </DialogDescription>
              </DialogHeader>
              <div className="min-w-0">
                <CheckGrid
                  key={selected.card.task.id}
                  card={selected.card}
                  canMark={selected.canMark}
                  canReview={selected.canReview}
                />
              </div>
              <Link
                href={`/acoes/${selected.card.task.id}`}
                className="w-fit text-xs font-medium text-primary hover:underline"
              >
                Ver detalhes da ação
              </Link>
            </>
          )}
        </DialogContent>
      </Dialog>
    </OpenTracking.Provider>
  );
}

export function TimelineTrackingButton({
  taskId,
  children,
  className,
  label,
  onOpen,
  returnFocus,
}: {
  taskId: string;
  children: ReactNode;
  className?: string;
  label?: string;
  onOpen?: () => void;
  returnFocus?: () => HTMLButtonElement | null;
}) {
  const open = useContext(OpenTracking);
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      className={className}
      onClick={(event) => {
        open(taskId, returnFocus ? returnFocus() : event.currentTarget);
        onOpen?.();
      }}
    >
      {children}
    </button>
  );
}
