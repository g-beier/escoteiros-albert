"use client";

import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Button } from "@geas/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@geas/ui/components/dialog";
import { loadTrackingCards } from "@/app/(acoes)/acoes/actions";
import { cn } from "@geas/ui/lib/utils";
import { TaskCardView, TaskEditDialog, useDeleteTask, type TaskCard } from "@/components/tasks/task-card";
import { Conversation } from "@/components/tasks/conversation";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { TaskMotives } from "@/components/tasks/task-motives";
import type { TrackingTarget } from "@/lib/server/tasks/card";
import type { TaskMotive } from "@/lib/tasks/group-plan";
import type { TaskRow } from "@/lib/tasks/model";

type OpenTrackingDialog = (
  target: TrackingTarget,
  returnTo?: HTMLButtonElement | null,
  /** Aberta pelos comentários: rola até a conversa. */
  comments?: boolean,
) => void;

const OpenTracking = createContext<OpenTrackingDialog>(() => {});

/** Abre a janela de acompanhamento de uma ação, ou de todas as de um evento (dentro de `TrackingDialog`). */
export const useOpenTracking = () => useContext(OpenTracking);

type Loaded = { cards: { card: TaskCard; canReview: boolean; motives: TaskMotive[] }[] } | { error: string };

/**
 * Janela "Acompanhar ação" (Lista, Calendário, Eventos e Plano de Grupo): a página não leva os cartões; ao abrir, pede
 * o da ação clicada, ou os de todas as ações do evento (`loadTrackingCards`), e mostra o mesmo cartão do
 * Acompanhamento (menu ⋯, grade, fila sem sinal). Depois de cada marca, edição ou revisão, pede de novo. Embaixo, a conversa
 * da ação ou do evento; um evento sem ações abre só com ela.
 */
export function TrackingDialog({
  context,
  userId,
  initialEventId,
  children,
}: {
  context: TaskFormContext;
  userId?: string;
  /** Evento que já abre com a página (`?conversa=`, o link do sininho). */
  initialEventId?: string;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<TrackingTarget | null>(null);
  const [atComments, setAtComments] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [loading, start] = useTransition();
  const returnTo = useRef<HTMLButtonElement | null>(null);
  // respostas fora de ordem (abrir outra ação antes da anterior chegar) não valem
  const latest = useRef<TrackingTarget | null>(null);
  const close = () => {
    latest.current = null;
    setTarget(null);
    setLoaded(null);
  };
  const load = (next: TrackingTarget) => {
    latest.current = next;
    start(async () => {
      const result = await loadTrackingCards(next);
      if (latest.current !== next) return;
      setLoaded(
        result.cards ? { cards: result.cards } : { error: result.error ?? "Não foi possível abrir o acompanhamento." },
      );
    });
  };
  const show = (next: TrackingTarget, comments: boolean) => {
    setTarget(next);
    setAtComments(comments);
    setLoaded(null);
    load(next);
  };
  const openInitial = useEffectEvent((eventId: string) => show({ eventId }, true));
  useEffect(() => {
    if (!initialEventId) return;
    const frame = requestAnimationFrame(() => openInitial(initialEventId));
    return () => cancelAnimationFrame(frame);
  }, [initialEventId]);
  const reload = () => target && load(target);
  const cards = loaded && "cards" in loaded ? loaded.cards : [];
  // excluir uma das ações do evento deixa as outras à vista
  const { onDelete, removing } = useDeleteTask(() => (cards.length > 1 ? reload() : close()));
  const single = cards.length === 1 ? cards[0]!.card.task : null;
  const onlyEvent = Boolean(loaded && "cards" in loaded && !cards.length && target && "eventId" in target);
  const event =
    cards.find(({ card }) => card.task.eventTitle)?.card.task.eventTitle ??
    context.events.find((item) => target && "eventId" in target && item.id === target.eventId)?.title;

  return (
    <OpenTracking.Provider
      value={(next, trigger, comments = false) => {
        returnTo.current = trigger ?? null;
        show(next, comments);
      }}
    >
      {children}
      {/* a grade grava sozinha: fechar não perde nada */}
      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && close()} confirmDiscard={false}>
        <DialogContent className="w-[min(64rem,calc(100%-2rem))] lg:max-w-[calc(100%-2rem)]" finalFocus={returnTo}>
          <DialogHeader>
            <DialogTitle className={single ? "sr-only" : undefined}>
              {single
                ? single.title
                : cards.length
                  ? `Ações de ${event}`
                  : onlyEvent
                    ? (event ?? "Comentários do evento")
                    : "Acompanhar ação"}
            </DialogTitle>
            <DialogDescription>
              {onlyEvent
                ? "Evento sem ações de acompanhamento."
                : !cards.length
                  ? loaded && "error" in loaded
                    ? loaded.error
                    : "Carregando o acompanhamento…"
                  : cards.some(({ card }) => card.canMark)
                    ? "Selecione uma célula para registrar o resultado, a data ou uma observação."
                    : "Acompanhamento disponível para consulta."}
            </DialogDescription>
          </DialogHeader>
          {cards.length ? (
            <div className={cn("grid min-w-0 gap-8", loading && "opacity-60 transition-opacity")} aria-busy={loading}>
              {cards.map(({ card, canReview, motives }) => (
                <div key={card.task.id} className="grid min-w-0 gap-5">
                  <TaskCardView
                    card={card}
                    canReview={canReview}
                    userId={userId}
                    showComments={!single}
                    onSaved={reload}
                    onEdit={() => setEditing(card.task)}
                    onDelete={removing ? undefined : () => onDelete(card.task)}
                  />
                  <TaskMotives motives={motives} year={card.task.planYear} />
                </div>
              ))}
            </div>
          ) : onlyEvent ? null : loaded ? (
            <Button variant="outline" className="justify-self-start" disabled={loading} onClick={reload}>
              {loading ? "Tentando…" : "Tentar de novo"}
            </Button>
          ) : (
            <div aria-hidden className="h-40 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
          )}
          {/* do evento inteiro quando a janela é dele; numa ação vinculada, a conversa é a dela */}
          {target && (cards.length > 0 || onlyEvent) && (
            <Conversation
              key={"taskId" in target ? target.taskId : target.eventId}
              target={target}
              title={cards.length > 1 ? "Comentários do evento" : undefined}
              focus={atComments}
            />
          )}
        </DialogContent>
      </Dialog>
      {editing && (
        <TaskEditDialog
          task={editing}
          context={context}
          onClose={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </OpenTracking.Provider>
  );
}

export function TrackingButton({
  taskId,
  eventId,
  children,
  className,
  style,
  title,
  label,
  comments = false,
  onOpen,
  returnFocus,
}: ({ taskId: string; eventId?: never } | { eventId: string; taskId?: never }) & {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  title?: string;
  label?: string;
  /** Abre já na conversa. */
  comments?: boolean;
  onOpen?: () => void;
  returnFocus?: () => HTMLButtonElement | null;
}) {
  const open = useOpenTracking();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      className={className}
      style={style}
      title={title}
      onClick={(event) => {
        open(eventId ? { eventId } : { taskId: taskId! }, returnFocus ? returnFocus() : event.currentTarget, comments);
        onOpen?.();
      }}
    >
      {children}
    </button>
  );
}
