import { IconMessageCircle } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";
import { commentsLabel } from "@/lib/tasks/comments";

/** O botão ou link em volta da marca: a altura do ⋯, ao lado de quem ela fica. */
export const COMMENT_MARK_BUTTON =
  "touch-target inline-flex h-6 cursor-pointer items-center rounded-full px-1.5 text-muted-foreground no-underline outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Quantos comentários tem a conversa; nada quando não há nenhum. Fica sempre junto do ⋯, em lugar fixo, nunca depois do
 * nome: nomes quebram em várias linhas, e a marca parava cada vez num ponto.
 */
export function CommentMark({ count, className }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span className={cn("inline-flex items-center gap-0.5 num text-xs", className)} title={commentsLabel(count)}>
      <IconMessageCircle className="size-4" aria-hidden />
      <span aria-hidden>{count}</span>
      <span className="sr-only">{commentsLabel(count)}</span>
    </span>
  );
}
