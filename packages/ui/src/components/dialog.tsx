"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "@geas/ui/lib/utils";

import { Button } from "@geas/ui/components/button";
import { ConfirmDialog } from "@geas/ui/components/confirm-dialog";
import { IconX } from "@tabler/icons-react";

/** Alterações digitadas na janela aberta (DialogContent marca; Dialog pergunta antes de descartar). */
type DiscardGuard = {
  /** Marca (ou limpa) que algo foi digitado desde a abertura. */
  setDirty: (dirty: boolean) => void;
  asking: boolean;
  answer: (discard: boolean) => void;
};
const DiscardContext = React.createContext<DiscardGuard | null>(null);

/** Esc, clique fora e o X fecham sem perguntar só quando nada foi digitado. */
const GUARDED_REASONS = new Set(["escape-key", "outside-press", "close-press"]);

/**
 * Janela. Com `confirmDiscard` (padrão), Esc, clique fora ou o X depois de digitar algo perguntam "Descartar o que foi
 * digitado?" em vez de perder tudo; "Cancelar" e o fechamento depois de salvar não perguntam. Desligue em janelas que
 * gravam sozinhas (acompanhamento) ou só filtram.
 */
function Dialog({
  onOpenChange,
  confirmDiscard = true,
  children,
  ...props
}: DialogPrimitive.Root.Props & { confirmDiscard?: boolean }) {
  const dirty = React.useRef(false);
  const [pending, setPending] = React.useState<(() => void) | null>(null);
  const guard = React.useMemo<DiscardGuard>(
    () => ({
      setDirty: (value) => {
        dirty.current = value;
      },
      asking: pending !== null,
      answer: (discard) => {
        const close = pending;
        setPending(null);
        if (discard && close) {
          dirty.current = false;
          close();
        }
      },
    }),
    [pending],
  );
  return (
    <DiscardContext.Provider value={confirmDiscard ? guard : null}>
      <DialogPrimitive.Root
        data-slot="dialog"
        onOpenChange={(open, details) => {
          // tocar num aviso (abrir o texto, fechar) não é clicar fora da janela
          if (
            details.reason === "outside-press" &&
            (details.event.target as Element).closest?.("[data-sonner-toaster]")
          ) {
            details.cancel();
            return;
          }
          if (!open && confirmDiscard && dirty.current && GUARDED_REASONS.has(details.reason)) {
            details.cancel();
            setPending(() => () => onOpenChange?.(false, details));
            return;
          }
          onOpenChange?.(open, details);
        }}
        {...props}
      >
        {children}
      </DialogPrimitive.Root>
    </DiscardContext.Provider>
  );
}

/**
 * Campo que recebe o foco ao abrir (no teclado e no mouse; no toque, o padrão, para não abrir o teclado do celular
 * sozinho): o marcado com `data-autofocus`, senão o primeiro campo de texto vazio (cadastro novo), senão o primeiro campo
 * (edição).
 */
const FIELD =
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not(:disabled), textarea:not(:disabled), select:not(:disabled), [role="combobox"]:not([aria-disabled="true"])';
const TEXT =
  'input:is(:not([type]), [type="text"], [type="search"], [type="email"], [type="number"]):not(:disabled), textarea:not(:disabled)';
function firstField(popup: HTMLElement | null): HTMLElement | null {
  const body = popup?.querySelector<HTMLElement>('[data-slot="dialog-body"]');
  if (!body) return null;
  const marked = body.querySelector<HTMLElement>("[data-autofocus]");
  if (marked) return marked;
  const empty = [...body.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(TEXT)].find(
    (f) => !f.value && !f.readOnly,
  );
  return empty ?? body.querySelector<HTMLElement>(FIELD);
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/80 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  onInputCapture,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
}) {
  const guard = React.useContext(DiscardContext);
  const popup = React.useRef<HTMLDivElement>(null);
  // cada abertura começa sem alterações (o conteúdo desmonta ao fechar)
  React.useEffect(() => {
    guard?.setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        ref={popup}
        data-slot="dialog-content"
        // foco inicial no primeiro campo (cadastros); sem campo, o padrão (primeiro botão ou a própria janela)
        initialFocus={(type) => (type === "touch" ? true : (firstField(popup.current) ?? true))}
        onInputCapture={(event) => {
          guard?.setDirty(true);
          onInputCapture?.(event);
        }}
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-fit max-w-[calc(100%-2rem)] min-w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-xl bg-popover text-xs/relaxed text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none lg:max-w-[60vw] data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className,
        )}
        {...props}
      >
        {/*
          Só o conteúdo rola: o X fica no canto e o cabeçalho (DialogHeader, sticky) no topo. `relative` prende ao corpo
          os elementos absolutos sem posição própria (o input oculto das caixas do Base UI): sem isso, ao focá-los (clique
          no rótulo), o navegador rolava a janela inteira e cortava o conteúdo. `overflow-clip` na janela: ela nunca rola.
        */}
        <div data-slot="dialog-body" className="relative grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-4">
          {children}
        </div>
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={<Button variant="ghost" className="absolute top-2 right-2 z-20" size="icon-sm" />}
          >
            <IconX />
            <span className="sr-only">Fechar</span>
          </DialogPrimitive.Close>
        )}
        {guard && (
          <ConfirmDialog
            open={guard.asking}
            options={{
              title: "Descartar o que foi digitado?",
              description: "As alterações desta janela ainda não foram salvas.",
              confirmLabel: "Descartar",
              cancelLabel: "Continuar editando",
              destructive: true,
            }}
            onAnswer={guard.answer}
          />
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("sticky -top-4 z-10 -mt-4 flex flex-col gap-1 bg-popover pt-4 pr-8 pb-1", className)}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    >
      {children}
      {showCloseButton && <DialogPrimitive.Close render={<Button variant="outline" />}>Fechar</DialogPrimitive.Close>}
    </div>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("font-heading text-sm font-medium", className)}
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-xs/relaxed text-muted-foreground [contain:inline-size] *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
