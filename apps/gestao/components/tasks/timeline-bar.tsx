"use client";

import { useRef, useState } from "react";
import { IconExternalLink } from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { TimelineTrackingButton } from "@/components/tasks/timeline-tracking";
import { dayMonth, shortRange } from "@/lib/tasks/dates";
import type { TimelineItem } from "@/lib/tasks/timeline";

/**
 * Um evento na linha do tempo: a barra clara da preparação (quem prepara) com o bloco do evento sobreposto no fim, como
 * uma peça só. O nome não leva reticências: transborda para as semanas livres e, no hover ou no foco, aparece inteiro
 * sobre um fundo. Passar o mouse, focar ou tocar abre o cartão com os detalhes e os links.
 */
export function TimelineBar({
  item,
  fill,
  year,
  gridColumn,
  gridRow,
}: {
  item: TimelineItem;
  fill: string;
  year: number;
  /** Colunas da grade ocupadas: da preparação até onde vai o nome. */
  gridColumn: string;
  gridRow: number;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // posição dentro da peça (da preparação ao fim do evento), em fração das colunas ocupadas
  const span = item.end - item.from + 1;
  const pct = (cols: number) => `${(cols / span) * 100}%`;
  // não pintado (Datas especiais; outro órgão sem inscritos): só o texto na data, sem bloco nem barra
  const hasPrep = item.painted && item.prepLabel !== null && item.prepStartsOn !== null;
  // a parte clara que sobra à esquerda do nome do evento, para quem prepara
  const prepWidth = item.blockStart - item.from;
  const dates = shortRange(item.startsOn, item.endsOn, year);
  const eventHref = `/acoes/eventos?ano=${year}#evento-${item.eventId}`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        className={cn(
          "group/bar relative z-10 m-0.5 min-h-8 focus-within:z-30 hover:z-30",
          item.struck && "opacity-60",
        )}
        style={{ gridColumn, gridRow }}
      >
        {/* barra clara: da preparação ao fim do evento */}
        {hasPrep && (
          <div
            aria-hidden
            className={cn(
              "absolute inset-0 rounded-lg transition-shadow duration-150 group-focus-within/bar:shadow-md group-hover/bar:shadow-md",
              item.clippedStart && "rounded-l-none",
              item.clippedEnd && "rounded-r-none",
            )}
            style={{ background: `${fill}59` }}
          />
        )}
        {/* quem prepara, na parte clara que sobra à esquerda do bloco */}
        {hasPrep && prepWidth > 0 && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden px-2 text-[10px] font-medium whitespace-nowrap text-foreground/80"
            style={{ width: pct(prepWidth) }}
          >
            <span className={cn(item.struck && "line-through")}>{item.prepLabel}</span>
          </span>
        )}
        {/* bloco do evento: só nas semanas do evento */}
        {item.painted && (
          <div
            aria-hidden
            className={cn(
              "absolute rounded-md transition-[box-shadow,filter] duration-150 group-hover/bar:brightness-95",
              hasPrep
                ? "inset-y-[3px] right-[3px]"
                : "inset-y-0 right-0 group-focus-within/bar:shadow-md group-hover/bar:shadow-md",
              item.highlight && "ring-2 ring-foreground/70",
              item.clippedStart && !hasPrep && "rounded-l-none",
              item.clippedEnd && "rounded-r-none",
            )}
            style={{ left: pct(item.start - item.from), background: fill }}
          />
        )}
        {/* nome alinhado à direita, na data; se não cabe no bloco, avança para a esquerda por cima da preparação */}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 flex items-center justify-end px-2 whitespace-nowrap",
            item.painted ? "font-semibold" : "font-medium",
            item.struck && "line-through",
            hasPrep ? "right-[3px]" : "right-0",
          )}
          style={{ left: pct(item.blockStart - item.from) }}
        >
          {item.label}
          {item.mark && <sup className="ml-0.5 font-bold">{item.mark}</sup>}
        </span>
        <PopoverTrigger
          openOnHover
          delay={150}
          closeDelay={100}
          render={
            <button
              ref={trigger}
              type="button"
              className="absolute inset-0 cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={`${item.title}, ${dates}${item.prepLabel ? `, preparação: ${item.prepLabel}` : ""}`}
            />
          }
        />
      </div>
      <PopoverContent align="start" className="w-80 gap-2 text-xs">
        <div className="grid gap-0.5">
          <span className="text-sm font-semibold">{item.title}</span>
          <span className="text-muted-foreground">
            <span className="num">{dates}</span> · {item.organizer}
            {item.location ? ` · ${item.location}` : ""}
          </span>
        </div>
        {item.prepLabel && (
          <p className="m-0">
            Preparação: <strong>{item.prepLabel}</strong>
            {item.prepStartsOn && (
              <>
                {" "}
                desde <span className="num">{dayMonth(item.prepStartsOn)}</span>
              </>
            )}
          </p>
        )}
        {item.registrationUntil && (
          <p className="m-0">
            Inscrições até <span className="num font-semibold">{shortRange(item.registrationUntil, null, year)}</span>
          </p>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t pt-2">
          {item.prepTaskId && (
            <TimelineTrackingButton
              taskId={item.prepTaskId}
              returnFocus={() => trigger.current}
              onOpen={() => setOpen(false)}
              className="font-semibold text-primary hover:underline"
            >
              Acompanhar ação
            </TimelineTrackingButton>
          )}
          <Link href={eventHref} className="font-semibold text-primary hover:underline">
            Ver evento
          </Link>
          {item.link && (
            <a
              href={item.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              Inscrição <IconExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
