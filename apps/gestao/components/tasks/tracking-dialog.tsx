"use client";

import { createContext, useContext, useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { Button } from "@geas/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@geas/ui/components/dialog";
import { loadTrackingCard } from "@/app/(acoes)/acoes/actions";
import { TaskCardView, TaskEditDialog, useDeleteTask, type TaskCard } from "@/components/tasks/task-card";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import type { TaskRow } from "@/lib/tasks/model";

const OpenTracking = createContext<(taskId: string, returnTo: HTMLButtonElement | null) => void>(() => {});

type Loaded = { card: TaskCard; canReview: boolean } | { error: string };

/**
 * Janela "Acompanhar ação" (Calendário e Plano de Grupo): a página não leva os cartões; ao abrir, pede o cartão da ação clicada
 * (`loadTrackingCard`) e mostra o mesmo cartão do Acompanhamento (menu ⋯, grade, fila sem sinal). Depois de cada marca,
 * edição ou revisão, pede de novo só esse cartão.
 */
export function TrackingDialog({
  context,
  userId,
  children,
}: {
  context: TaskFormContext;
  userId?: string;
  children: ReactNode;
}) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [loading, start] = useTransition();
  const returnTo = useRef<HTMLButtonElement | null>(null);
  // respostas fora de ordem (abrir outra ação antes da anterior chegar) não valem
  const latest = useRef<string | null>(null);
  const close = () => {
    latest.current = null;
    setTaskId(null);
    setLoaded(null);
  };
  const { onDelete, removing } = useDeleteTask(close);
  const load = (id: string) => {
    latest.current = id;
    start(async () => {
      const result = await loadTrackingCard(id);
      if (latest.current !== id) return;
      setLoaded(
        result.card
          ? {
              card: { ...result.card.card, canMark: result.card.canMark, canEdit: result.card.canEdit },
              canReview: result.card.canReview,
            }
          : { error: result.error ?? "Não foi possível abrir o acompanhamento." },
      );
    });
  };
  const card = loaded && "card" in loaded ? loaded.card : null;

  return (
    <OpenTracking.Provider
      value={(id, trigger) => {
        returnTo.current = trigger;
        setTaskId(id);
        setLoaded(null);
        load(id);
      }}
    >
      {children}
      {/* a grade grava sozinha: fechar não perde nada */}
      <Dialog open={Boolean(taskId)} onOpenChange={(open) => !open && close()} confirmDiscard={false}>
        <DialogContent className="w-[min(64rem,calc(100%-2rem))] lg:max-w-[calc(100%-2rem)]" finalFocus={returnTo}>
          <DialogHeader>
            <DialogTitle className={card ? "sr-only" : undefined}>{card?.task.title ?? "Acompanhar ação"}</DialogTitle>
            <DialogDescription>
              {!card
                ? loaded && "error" in loaded
                  ? loaded.error
                  : "Carregando o acompanhamento…"
                : card.canMark
                  ? "Selecione uma célula para registrar o resultado, a data ou uma observação."
                  : "Acompanhamento disponível para consulta."}
            </DialogDescription>
          </DialogHeader>
          {card ? (
            <div className={loading ? "min-w-0 opacity-60 transition-opacity" : "min-w-0"} aria-busy={loading}>
              <TaskCardView
                key={card.task.id}
                card={card}
                canReview={loaded && "card" in loaded ? loaded.canReview : false}
                userId={userId}
                onSaved={() => taskId && load(taskId)}
                onEdit={() => setEditing(card.task)}
                onDelete={removing ? undefined : () => onDelete(card.task)}
              />
            </div>
          ) : loaded && taskId ? (
            <Button variant="outline" className="justify-self-start" disabled={loading} onClick={() => load(taskId)}>
              {loading ? "Tentando…" : "Tentar de novo"}
            </Button>
          ) : (
            <div aria-hidden className="h-40 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
          )}
        </DialogContent>
      </Dialog>
      {editing && (
        <TaskEditDialog
          task={editing}
          context={context}
          onClose={() => {
            setEditing(null);
            if (taskId) load(taskId);
          }}
        />
      )}
    </OpenTracking.Provider>
  );
}

export function TrackingButton({
  taskId,
  children,
  className,
  style,
  title,
  label,
  onOpen,
  returnFocus,
}: {
  taskId: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  title?: string;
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
      style={style}
      title={title}
      onClick={(event) => {
        open(taskId, returnFocus ? returnFocus() : event.currentTarget);
        onOpen?.();
      }}
    >
      {children}
    </button>
  );
}
