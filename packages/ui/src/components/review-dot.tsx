import type { ComponentProps } from "react";
import { cn } from "@geas/ui/lib/utils";

const PLACES = {
  corner: "pointer-events-none absolute top-1 right-1 size-1.5",
  text: "inline-block size-1.5",
  row: "inline-block size-2",
};

/**
 * Pontinho de "para revisar", sempre na cor do selo "Revisar". `corner` (padrão) = célula de grade, que precisa ser
 * `relative`: canto superior direito, a 4 px das margens. `row` = maior, ao lado do texto numa linha de lista. `text` = do
 * tamanho do da célula, para legendas e menus. Só desenho: quem usa diz "para revisar" no nome acessível.
 */
export function ReviewDot({
  place = "corner",
  className,
  ...props
}: { place?: keyof typeof PLACES } & ComponentProps<"span">) {
  return (
    <span
      data-slot="review-dot"
      aria-hidden
      className={cn("shrink-0 rounded-full bg-caution", PLACES[place], className)}
      {...props}
    />
  );
}
