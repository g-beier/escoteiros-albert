"use client";

import { useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import { IconGripVertical } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";

/** Onde a linha arrastada cai em relação à linha alvo. */
export type DropPlace = "before" | "after" | "inside";

export const DROP_CLASS: Record<DropPlace, string> = {
  before: "shadow-[inset_0_2px_0_0_var(--color-primary)]",
  after: "shadow-[inset_0_-2px_0_0_var(--color-primary)]",
  inside: "bg-primary/10 shadow-[inset_0_0_0_2px_var(--color-primary)]",
};

/** Seta apertada na alça: sobe, desce, entra na linha de cima (→) ou sai do pai (←). */
export type MoveKey = "up" | "down" | "in" | "out";

const MOVE_KEYS: Record<string, MoveKey> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowRight: "in",
  ArrowLeft: "out",
};

type Options = {
  /** Por que não dá para soltar `key` em `target` ("" = sem motivo a mostrar), ou null se dá. */
  dropError: (key: string, target: string, place: DropPlace) => string | null;
  onDrop: (key: string, target: string, place: DropPlace) => void;
  /** Linhas na ordem da tela, para mover com as setas. */
  order: string[];
  /** Pai de cada linha (null = raiz ou lista sem níveis). */
  parentOf?: (key: string) => string | null;
  /** Nome da linha, para anunciar o movimento. */
  labelOf: (key: string) => string;
  /** Lista sem níveis: metade de cima solta antes, a de baixo depois (nunca dentro). */
  flat?: boolean;
  /** Arrasto por toque a partir da alça. */
  touch?: boolean;
};

/** Onde a seta leva `key`: irmã de cima/baixo, dentro da irmã de cima ou logo depois do pai. */
export function keyboardDrop(
  key: string,
  move: MoveKey,
  order: string[],
  parentOf: (key: string) => string | null = () => null,
): { target: string; place: DropPlace } | null {
  const parent = parentOf(key);
  const siblings = order.filter((other) => parentOf(other) === parent);
  const index = siblings.indexOf(key);
  if (index < 0) return null;
  const before = siblings[index - 1];
  const after = siblings[index + 1];
  switch (move) {
    case "up":
      return before ? { target: before, place: "before" } : parent ? { target: parent, place: "before" } : null;
    case "down":
      return after ? { target: after, place: "after" } : parent ? { target: parent, place: "after" } : null;
    case "in":
      return before ? { target: before, place: "inside" } : null;
    case "out":
      return parent ? { target: parent, place: "after" } : null;
  }
}

const PLACE_TEXT: Record<DropPlace, string> = { before: "antes de", after: "depois de", inside: "dentro de" };

let liveRegion: HTMLElement | null = null;
/** Anuncia para leitores de tela (uma região viva só, criada na primeira vez). */
export function announce(text: string) {
  if (typeof document === "undefined") return;
  if (!liveRegion || !liveRegion.isConnected) {
    liveRegion = document.createElement("div");
    liveRegion.setAttribute("aria-live", "polite");
    liveRegion.className = "sr-only";
    document.body.append(liveRegion);
  }
  // Limpar antes repete o anúncio quando o texto é igual ao anterior.
  liveRegion.textContent = "";
  const region = liveRegion;
  requestAnimationFrame(() => (region.textContent = text));
}

/** Volta o foco para a alça depois que a linha muda de lugar (o React move o nó e o foco cai no body). */
function keepFocus(id: string) {
  let frames = 90;
  const tick = () => {
    const handle = document.querySelector<HTMLElement>(`[data-drag-handle="${CSS.escape(id)}"]`);
    const active = document.activeElement;
    if (handle && active !== handle && (active === document.body || active === null)) handle.focus();
    else if (active !== handle && active !== document.body) return;
    if (--frames > 0) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/**
 * Arrastar linhas de uma árvore em tabela (rubricas, divisões): o terço de cima da linha alvo solta antes,
 * o de baixo depois e o meio dentro (`flat`: só antes/depois). `rowProps` vai no `<tr>` (ou num elemento com
 * `data-drag-row`, a imagem do arrasto); `DragHandle` é a alça na primeira célula.
 * Pelo teclado, a alça é um botão: ↑/↓ trocam de lugar com a irmã, → põe dentro da irmã de cima, ← sai do pai.
 */
export function useTreeDrag({ dropError, onDrop, order, parentOf, labelOf, flat = false, touch = false }: Options) {
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ key: string; place: DropPlace } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const touchDrag = useRef<{ id: number; list: HTMLElement } | null>(null);

  const end = () => {
    setDragKey(null);
    setDrop(null);
    setHint(null);
  };
  const placeFor = (row: HTMLElement, clientY: number): DropPlace => {
    const rect = row.getBoundingClientRect();
    const y = (clientY - rect.top) / rect.height;
    if (flat) return y < 0.5 ? "before" : "after";
    return y < 0.3 ? "before" : y > 0.7 ? "after" : "inside";
  };

  const touchTarget = (key: string, event: PointerEvent<HTMLElement>) => {
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-drag-row]");
    const target = row?.dataset.dragRow;
    if (!row || !target || target === key || !touchDrag.current?.list.contains(row)) return null;
    const place = placeFor(row, event.clientY);
    return dropError(key, target, place) === null ? { key: target, place } : null;
  };

  return {
    dragKey,
    /** Mensagem de por que não dá para soltar aqui (durante o arrasto). */
    hint,
    dropFor: (key: string) => (drop?.key === key ? drop.place : null),
    rowProps: (key: string) => ({
      ...(touch ? { "data-drag-row": key } : {}),
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!dragKey) return;
        const place = placeFor(event.currentTarget, event.clientY);
        const error = dropError(dragKey, key, place);
        if (error === null) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          if (drop?.key !== key || drop.place !== place) setDrop({ key, place });
          if (hint) setHint(null);
        } else {
          if (drop) setDrop(null);
          if (hint !== (error || null)) setHint(error || null);
        }
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        event.preventDefault();
        if (dragKey && drop?.key === key) onDrop(dragKey, key, drop.place);
        end();
      },
    }),
    handleProps: (key: string): HandleProps => ({
      label: labelOf(key),
      onDragStart: () => setDragKey(key),
      onDragEnd: end,
      touchHandlers: touch
        ? {
            onPointerDown: (event) => {
              if (event.pointerType !== "touch" || !event.isPrimary) return;
              const list = event.currentTarget.closest<HTMLElement>("[data-drag-row]")?.parentElement;
              if (!list) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              touchDrag.current = { id: event.pointerId, list };
              setDragKey(key);
            },
            onPointerMove: (event) => {
              if (touchDrag.current?.id === event.pointerId) setDrop(touchTarget(key, event));
            },
            onPointerUp: (event) => {
              if (touchDrag.current?.id !== event.pointerId) return;
              const target = touchTarget(key, event);
              touchDrag.current = null;
              end();
              if (target) onDrop(key, target.key, target.place);
            },
            onLostPointerCapture: (event) => {
              if (touchDrag.current?.id !== event.pointerId) return;
              touchDrag.current = null;
              end();
            },
          }
        : undefined,
      onKeyMove: (move) => {
        const drop = keyboardDrop(key, move, order, parentOf);
        if (!drop) return;
        const error = dropError(key, drop.target, drop.place);
        if (error !== null) {
          announce(error || "Não dá para mover para lá.");
          return;
        }
        onDrop(key, drop.target, drop.place);
        announce(`${labelOf(key)}: ${PLACE_TEXT[drop.place]} ${labelOf(drop.target)}.`);
      },
    }),
  };
}

export type HandleProps = {
  /** Nome da linha (o botão se chama "Mover <nome>"). */
  label: string;
  onDragStart: () => void;
  onDragEnd: () => void;
  /** Seta apertada com a alça em foco. */
  onKeyMove?: (move: MoveKey) => void;
  touchHandlers?: Pick<
    React.ComponentProps<"button">,
    "onPointerDown" | "onPointerMove" | "onPointerUp" | "onLostPointerCapture"
  >;
};

/**
 * Alça de arrastar; a imagem do arrasto é a linha inteira. É um botão: com foco, as setas movem a linha
 * (`onKeyMove`); `disabled` a mantém no lugar (e com o foco) enquanto uma mudança grava.
 */
export function DragHandle({
  id,
  label,
  onDragStart,
  onDragEnd,
  onKeyMove,
  touchHandlers,
  disabled = false,
  className,
}: HandleProps & { id: string; disabled?: boolean; className?: string }) {
  const keyHelp = onKeyMove ? "; com o teclado, use as setas" : "";
  return (
    <button
      {...(disabled ? undefined : touchHandlers)}
      type="button"
      draggable={!disabled}
      data-drag-handle={id}
      aria-label={`Mover ${label}`}
      aria-disabled={disabled || undefined}
      aria-keyshortcuts={onKeyMove ? "ArrowUp ArrowDown ArrowLeft ArrowRight" : undefined}
      title={`Arraste para mover${keyHelp}`}
      className={cn(
        "-ml-1 shrink-0 cursor-grab rounded border-0 bg-transparent p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing aria-disabled:cursor-default aria-disabled:opacity-50",
        touchHandlers && "touch-none",
        className,
      )}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        const move = MOVE_KEYS[event.key];
        if (!move || !onKeyMove || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        if (disabled) return;
        onKeyMove(move);
        keepFocus(id);
      }}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", id);
        const row = event.currentTarget.closest<HTMLElement>("tr, [data-drag-row]");
        if (row) event.dataTransfer.setDragImage(row, 16, row.offsetHeight / 2);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
    >
      <IconGripVertical className="size-4" aria-hidden />
    </button>
  );
}

/** Espaço da alça, para alinhar as linhas que não se movem. */
export function DragHandleSpacer() {
  return <span className="-ml-1 w-5 shrink-0" aria-hidden />;
}
