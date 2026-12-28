import { Badge } from "@geas/ui/components/badge";
import type { MovementListRow } from "@/lib/inventory/model";
import { reviewItem, reviewLabel } from "@/lib/inventory/review";
import { ReviewActions } from "./review";
import { ReviewDetails } from "./review-details";

/**
 * Coluna Revisão, em Movimentações e no histórico do material. Quem revisa vê as ações do que está por revisar; os outros,
 * o selo. O que já foi revisado é o estado comum: texto discreto.
 */
export function ReviewStatus({
  row,
  pathOf,
  userId,
  canReview,
  canAnswer,
  correctHref,
}: {
  row: MovementListRow;
  pathOf: Map<string, string>;
  userId: string;
  canReview: boolean;
  canAnswer: boolean;
  /** Onde se corrige o que não tem um campo só a acertar (edição, entrada de peça). */
  correctHref?: string;
}) {
  const pending = row.review_status === "para_revisar";
  return (
    <span className="flex items-center gap-1">
      {pending && canReview ? (
        <ReviewActions item={reviewItem(row, pathOf)} canAnswer={canAnswer} correctHref={correctHref} />
      ) : pending ? (
        <Badge variant="caution">{reviewLabel(row)}</Badge>
      ) : (
        <span className="text-xs text-muted-foreground">{reviewLabel(row)}</span>
      )}
      <ReviewDetails
        title={reviewLabel(row)}
        status={row.review_status}
        channel={row.channel}
        byYou={row.created_by === userId}
        reviewedByYou={row.reviewed_by === userId}
        reviewedAt={row.reviewed_at}
        notes={row.review_notes}
      />
    </span>
  );
}
