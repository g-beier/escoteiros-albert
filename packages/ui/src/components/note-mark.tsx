import { IconMessage } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";

/**
 * Sinal de observação numa célula de grade (que precisa ser `relative`): balão no canto inferior direito; o superior é do
 * `ReviewDot`. Só desenho: quem usa põe a observação no nome acessível ou no `title` da célula.
 */
export function NoteMark({ className }: { className?: string }) {
  return (
    <IconMessage
      data-slot="note-mark"
      aria-hidden
      className={cn("pointer-events-none absolute right-0.5 bottom-0.5 size-3 text-foreground/70", className)}
    />
  );
}
