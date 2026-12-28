import { IconBolt, IconCalendarQuestion } from "@tabler/icons-react";
import { AttentionLink } from "@geas/ui/components/attention-link";

/** Avisos "N a confirmar" e "N para revisar" das Ações (050), levando a /acoes/revisar do plano. */
export function ReviewNotices({ year, toConfirm, toReview }: { year: number; toConfirm: number; toReview: number }) {
  if (!toConfirm && !toReview) return null;
  return (
    <>
      {toConfirm > 0 && (
        <AttentionLink
          href={`/acoes/revisar?ano=${year}`}
          icon={<IconCalendarQuestion aria-hidden />}
          title="Datas que passaram: confirme se aconteceu"
        >
          {toConfirm} a confirmar
        </AttentionLink>
      )}
      {toReview > 0 && (
        <AttentionLink
          href={`/acoes/revisar?ano=${year}`}
          icon={<IconBolt aria-hidden />}
          title="Gravados por quem não revisa, pelo registro rápido ou fila sem sinal"
        >
          {toReview} para revisar
        </AttentionLink>
      )}
    </>
  );
}
