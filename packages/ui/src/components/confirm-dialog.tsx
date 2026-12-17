"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Button } from "@geas/ui/components/button";
import { cn } from "@geas/ui/lib/utils";

export type ConfirmOptions = {
  title: string;
  description?: React.ReactNode;
  /** Texto do botão que confirma ("Excluir", "Descartar"). */
  confirmLabel: string;
  /** Texto do botão que desiste (padrão "Cancelar"). */
  cancelLabel?: string;
  /** Ação que apaga ou perde algo: botão vermelho e foco inicial em Cancelar (Enter não apaga sem querer). */
  destructive?: boolean;
};

/**
 * Confirmação no lugar do `confirm()` do navegador: mesma identidade do app, foco inicial em Cancelar quando apaga algo,
 * Enter no botão focado, Esc desiste. Controlada; `ConfirmHost` + `confirmAction` dão a versão que se chama de qualquer
 * lugar.
 */
export function ConfirmDialog({
  open,
  options,
  onAnswer,
}: {
  open: boolean;
  options: ConfirmOptions | null;
  onAnswer: (confirmed: boolean) => void;
}) {
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const confirmRef = React.useRef<HTMLButtonElement>(null);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onAnswer(false)}>
      <DialogPrimitive.Portal>
        {/* forceRender: dentro de outra janela (o "Descartar?" de um cadastro) o Base UI não desenharia o fundo, e a
            pergunta ficava branca sobre a janela branca, sem separação */}
        <DialogPrimitive.Backdrop
          forceRender
          className="fixed inset-0 isolate z-50 bg-black/60 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        />
        <DialogPrimitive.Popup
          role="alertdialog"
          initialFocus={options?.destructive ? cancelRef : confirmRef}
          className="fixed top-1/2 left-1/2 z-50 grid w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 gap-3 rounded-xl bg-popover p-4 text-xs/relaxed text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0"
        >
          {options && (
            <>
              <DialogPrimitive.Title className="m-0 font-heading text-sm font-semibold">
                {options.title}
              </DialogPrimitive.Title>
              {options.description && (
                <DialogPrimitive.Description className="m-0 text-muted-foreground">
                  {options.description}
                </DialogPrimitive.Description>
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button ref={cancelRef} type="button" variant="outline" onClick={() => onAnswer(false)}>
                  {options.cancelLabel ?? "Cancelar"}
                </Button>
                <Button
                  ref={confirmRef}
                  type="button"
                  variant={options.destructive ? "destructive" : "default"}
                  // a última palavra antes de perder algo: vermelho cheio, não o tom suave das ações de linha
                  className={cn(
                    options.destructive &&
                      "bg-destructive font-semibold text-destructive-foreground hover:bg-destructive/90",
                  )}
                  onClick={() => onAnswer(true)}
                >
                  {options.confirmLabel}
                </Button>
              </div>
            </>
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

type Pending = { options: ConfirmOptions; resolve: (confirmed: boolean) => void };
let show: ((pending: Pending) => void) | null = null;

/**
 * Pede confirmação e responde `true`/`false`. Precisa de um `ConfirmHost` montado (o layout raiz monta um); sem ele,
 * cai no `confirm()` do navegador.
 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  if (!show) return Promise.resolve(window.confirm(options.title));
  return new Promise((resolve) => show?.({ options, resolve }));
}

/** Uma vez por página (no layout raiz): atende `confirmAction`. */
export function ConfirmHost() {
  const [pending, setPending] = React.useState<Pending | null>(null);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    show = (next) => {
      setPending((current) => {
        current?.resolve(false);
        return next;
      });
      setOpen(true);
    };
    return () => {
      show = null;
    };
  }, []);
  return (
    <ConfirmDialog
      open={open}
      options={pending?.options ?? null}
      onAnswer={(confirmed) => {
        pending?.resolve(confirmed);
        setOpen(false);
        // o texto fica até a animação de saída; a próxima pergunta troca
      }}
    />
  );
}

/**
 * `onSubmit` de um formulário que só envia depois de confirmar: segura o envio, pergunta e, com "sim", chama a ação
 * (a de `useActionState`) com os campos e o botão que enviou.
 */
export function confirmSubmit(
  event: React.FormEvent<HTMLFormElement>,
  options: ConfirmOptions,
  action: (data: FormData) => void,
) {
  event.preventDefault();
  const submitter = (event.nativeEvent as SubmitEvent).submitter;
  const data = new FormData(
    event.currentTarget,
    submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement ? submitter : null,
  );
  void confirmAction(options).then((confirmed) => {
    if (confirmed) React.startTransition(() => action(data));
  });
}
