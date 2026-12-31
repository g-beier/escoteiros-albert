import type { ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";

/**
 * Pé de um formulário de tela inteira, igual em todos os cadastros: à direita, a saída (contorno) e a ação principal por
 * último, as duas em `size="lg"`; à esquerda (`start`), a exclusão ou a situação ("3 mudanças"). `sticky`: preso ao pé
 * da tela, para formulários longos; `mobile` prende só no celular. A margem negativa cobre o espaço interno do cartão
 * que envolve o formulário (`className` ajusta quando ele não é de 16px). Diálogos usam `DialogFooter`, e assistentes,
 * `WizardFooter`.
 */
export function FormFooter({
  children,
  start,
  sticky = false,
  className,
}: {
  children: ReactNode;
  start?: ReactNode;
  sticky?: boolean | "mobile";
  className?: string;
}) {
  return (
    <div
      data-slot="form-footer"
      className={cn(
        "flex flex-wrap items-center justify-between gap-2",
        sticky &&
          "sticky bottom-0 z-10 -mx-4 -mb-4 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        sticky === "mobile" && "sm:static sm:m-0 sm:border-0 sm:bg-transparent sm:p-0",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">{start}</div>
      <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>
    </div>
  );
}
