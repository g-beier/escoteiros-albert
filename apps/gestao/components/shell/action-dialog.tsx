"use client";

import { createContext, useActionState, useContext, type ReactNode } from "react";
import { Button } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { cn } from "@geas/ui/lib/utils";
import { RequiredNote } from "@geas/ui/components/label";
import type { Validate } from "@geas/ui/lib/live-validation";
import { toast } from "sonner";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { ActionForm } from "@geas/ui/components/action-form";

/**
 * Chamado depois de cada gravação bem-sucedida de um ActionDialog abaixo dele (não ao cancelar). Usado por quem mostra
 * dados carregados no cliente e precisa recarregá-los (a ficha do material na lista).
 */
export const ActionSuccessContext = createContext<(() => void) | null>(null);

export type FormAction = (previous: ActionResult, formData: FormData) => Promise<ActionResult>;

/**
 * Diálogo com formulário de uma Server Action: mostra o resultado como toast e fecha quando dá certo.
 * O toast sai daqui (e não de useActionToast) porque o diálogo desmonta ao fechar, antes do efeito rodar.
 * Os campos ocultos (`hidden`) levam os ids; `children` são os campos visíveis (grade de 2 colunas). `footerStart`: botões
 * à esquerda do rodapé (ex.: Encerrar, Apagar), do tipo `button`.
 */
export function ActionDialog({
  open,
  onOpenChange,
  title,
  description,
  action,
  submitLabel,
  hidden,
  children,
  destructive,
  footerStart,
  submitDisabled,
  validate,
  marksRequired,
  wide,
  dismissLabel = "Cancelar",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  action: FormAction;
  submitLabel: string;
  hidden: Record<string, string>;
  children: ReactNode;
  destructive?: boolean;
  footerStart?: ReactNode;
  /** Desabilita o envio (ex.: falta escolher algo obrigatório que não é campo do formulário). */
  submitDisabled?: boolean;
  /** Regras entre campos, conferidas ao digitar (ActionForm). */
  validate?: Validate;
  /** Os obrigatórios levam asterisco (formulário com muitos opcionais): mostra a legenda. */
  marksRequired?: boolean;
  /** Formulário longo em duas colunas: janela larga e rodapé sempre à vista, também no celular. */
  wide?: boolean;
  /** Quando a própria ação é cancelar algo, o botão que fecha diz "Voltar". */
  dismissLabel?: string;
}) {
  const succeeded = useContext(ActionSuccessContext);
  const [state, formAction, pending] = useActionState(async (previous: ActionResult, formData: FormData) => {
    const result = await action(previous, formData);
    // Erro de um campo aparece nele (ActionForm); os demais, em toast.
    if (result.error && !result.field) toast.error(result.error);
    else if (result.success) {
      toast.success(result.success);
      onOpenChange(false);
      succeeded?.();
    }
    return result;
  }, {});
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={wide ? "w-[min(64rem,calc(100%-2rem))] lg:max-w-none" : "w-[min(36rem,calc(100%-2rem))]"}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionForm action={formAction} result={state} validate={validate} className="grid gap-3">
          {marksRequired && <RequiredNote />}
          {Object.entries(hidden).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <div className="grid items-start gap-3 sm:grid-cols-2">{children}</div>
          <DialogFooter
            className={cn(
              footerStart && "sm:justify-between",
              wide && "sticky -bottom-4 z-10 -mx-4 -mb-4 border-t bg-popover px-4 py-3",
            )}
          >
            {footerStart && <div className="flex flex-col-reverse gap-2 sm:flex-row">{footerStart}</div>}
            <div className={cn("flex gap-2", wide ? "max-sm:*:flex-1" : "flex-col-reverse sm:flex-row")}>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {dismissLabel}
              </Button>
              <Button
                type="submit"
                variant={destructive ? "destructive-solid" : "default"}
                disabled={pending || submitDisabled}
              >
                {pending ? "Salvando…" : submitLabel}
              </Button>
            </div>
          </DialogFooter>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
