"use client";

import type { KeyboardEvent, MouseEvent } from "react";
import { IconAlertCircle, IconCircleCheck, IconInfoCircle } from "@tabler/icons-react";
import { toast, Toaster as Sonner, useSonner } from "sonner";

/**
 * Notificações curtas: verde = sucesso, vermelho = falha, cinza = neutro (paleta do Albert). Texto longo para em quatro
 * linhas, com reticências; tocar nele (ou Enter) mostra tudo e o aviso fica até ser fechado.
 */
export function Toaster() {
  const { toasts } = useSonner();

  const open = (event: MouseEvent | KeyboardEvent) => {
    const target = event.target as Element;
    const item = target.closest<HTMLElement>("[data-sonner-toast]");
    const title = item?.querySelector("[data-title]");
    if (!item || !title || target.closest("button") || title.scrollHeight <= title.clientHeight) return;
    const current = toasts[Number(item.dataset.index)];
    if (!current || typeof current.title !== "string") return;
    // atualizar o aviso (e não só o estilo) faz a biblioteca medir a altura de novo
    // pelo mesmo tipo, para manter a cor e o ícone
    const { type } = current;
    const show = type === "success" || type === "error" || type === "info" || type === "warning" ? toast[type] : toast;
    show(
      <span data-full className="block max-h-[60dvh] touch-pan-y overflow-y-auto overscroll-contain">
        {current.title}
      </span>,
      { id: current.id, duration: Infinity },
    );
  };

  return (
    <div
      className="contents"
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === "Enter") open(event);
      }}
    >
      <Sonner
        position="top-center"
        duration={15_000}
        closeButton
        icons={{
          success: <IconCircleCheck className="size-4" aria-hidden />,
          error: <IconAlertCircle className="size-4" aria-hidden />,
          info: <IconInfoCircle className="size-4" aria-hidden />,
        }}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast:
              "group relative flex w-full items-center gap-2 rounded-lg border border-border bg-muted px-3 py-2 pr-8 font-sans text-xs font-medium shadow-md",
            success: "border-success/40 bg-success-soft text-success",
            error: "border-destructive/40 bg-destructive-soft text-destructive",
            info: "border-border bg-muted text-muted-foreground",
            icon: "flex shrink-0 items-center",
            content: "min-w-0",
            title: "line-clamp-4 leading-snug wrap-anywhere has-data-full:line-clamp-none",
            closeButton:
              "absolute top-1/2 right-1.5 left-auto flex size-5 -translate-y-1/2 items-center justify-center rounded-full opacity-60 hover:opacity-100 [&_svg]:size-3",
          },
        }}
      />
    </div>
  );
}
