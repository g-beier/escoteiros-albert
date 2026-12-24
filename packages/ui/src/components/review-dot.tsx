import type { ComponentProps } from "react";
import { cn } from "@geas/ui/lib/utils";

/**
 * Pontinho de "para revisar", igual em todas as grades: canto superior direito da célula (que precisa ser `relative`), a
 * 4 px das margens, na cor do selo "Revisar". `inline` = no fluxo do texto, para legendas e menus. Só desenho: quem usa
 * diz "para revisar" no nome acessível da célula.
 */
export function ReviewDot({ inline, className, ...props }: { inline?: boolean } & ComponentProps<"span">) {
  return (
    <span
      data-slot="review-dot"
      aria-hidden
      className={cn(
        "size-1.5 shrink-0 rounded-full bg-caution",
        inline ? "inline-block" : "pointer-events-none absolute top-1 right-1",
        className,
      )}
      {...props}
    />
  );
}
