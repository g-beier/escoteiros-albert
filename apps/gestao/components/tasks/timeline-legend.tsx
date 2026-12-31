import type { ReactNode } from "react";
import { Link } from "@geas/ui/components/link";
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { cn } from "@geas/ui/lib/utils";

/** A cor do evento clareada: a faixa da preparação e as datas alternativas. */
export const fadedFill = (fill: string) => `color-mix(in srgb, ${fill} 36%, var(--card))`;

/** Dias de um evento; a definir, em vermelho numa etiqueta branca (o vermelho direto sobre as cores não se lê). */
export function EventDays({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <b className={cn("num font-bold", pending && "rounded-sm bg-card px-1.5 py-px text-destructive")}>{children}</b>
  );
}

const SWATCH = "h-3.5 w-6 rounded-sm";
const ITEM = "flex items-center gap-1.5";

/** Legenda do Calendário, com os mesmos desenhos da grade. */
export function TimelineLegend({ preparation, className }: { preparation: boolean; className?: string }) {
  return (
    <ul
      aria-label="Legenda"
      className={cn(
        "m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1.5 p-0 text-xs text-muted-foreground",
        className,
      )}
    >
      <li className={ITEM}>
        <span aria-hidden className={SWATCH} style={{ background: FILL_COLOR_HEX.azul }} />
        Evento
      </li>
      {preparation && (
        <li className={ITEM}>
          <span aria-hidden className={SWATCH} style={{ background: fadedFill(FILL_COLOR_HEX.azul) }} />
          Preparação
        </li>
      )}
      <li className={ITEM}>
        <span aria-hidden className="rounded-sm px-1 py-0.5" style={{ background: FILL_COLOR_HEX.azul }}>
          <EventDays pending>13</EventDays>
        </span>
        Data a definir
      </li>
      <li className={ITEM}>
        <span aria-hidden className="rounded-sm px-1 py-0.5 line-through" style={{ background: FILL_COLOR_HEX.cinza }}>
          13
        </span>
        Cancelado
      </li>
      <li className={ITEM}>
        <span aria-hidden className="flex overflow-hidden rounded-sm">
          <span className="h-3.5 w-3.5 bg-holiday" />
          <span className="h-3.5 w-3.5 bg-holiday-bridge" />
        </span>
        Feriado próximo
      </li>
      <li className={ITEM}>
        <b aria-hidden className="num text-foreground">
          20*
        </b>
        Supersábado
      </li>
      <li>
        <Link href="/ajuda/acoes/ler-o-calendario" className="font-semibold text-primary hover:underline">
          Como ler o Calendário
        </Link>
      </li>
    </ul>
  );
}
