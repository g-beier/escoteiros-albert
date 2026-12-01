"use client";

import { IconExternalLink } from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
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
  // posição dentro da peça, em fração das colunas ocupadas
  const reach = Math.max(item.end, item.labelEnd);
  const span = reach - item.from + 1;
  const pct = (cols: number) => `${(cols / span) * 100}%`;
  const hasPrep = item.from < item.start;
  const dates = shortRange(item.startsOn, item.endsOn, year);
  return (
    <Popover>
      <div
        className="group/bar relative z-10 m-0.5 min-h-7 focus-within:z-30 hover:z-30"
        style={{ gridColumn, gridRow }}
      >
        {/* barra clara: da preparação ao fim do evento */}
        <div
          aria-hidden
          className={cn(
            "absolute inset-y-0 left-0 rounded-lg transition-shadow duration-150 group-focus-within/bar:shadow-md group-hover/bar:shadow-md",
            item.clippedStart && "rounded-l-none",
            item.clippedEnd && "rounded-r-none",
          )}
          style={{ width: pct(item.end - item.from + 1), background: hasPrep ? `${fill}59` : "transparent" }}
        />
        {/* bloco do evento, sobreposto no fim da barra */}
        <div
          aria-hidden
          className={cn(
            "absolute inset-y-[3px] rounded-md transition-[filter] duration-150 group-hover/bar:brightness-95",
            item.highlight && "ring-2 ring-foreground/70",
            item.clippedStart && !hasPrep && "rounded-l-none",
            item.clippedEnd && "rounded-r-none",
          )}
          style={{
            left: pct(item.start - item.from),
            width: `calc(${pct(item.end - item.start + 1)} - ${hasPrep ? 3 : 0}px)`,
            background: fill,
          }}
        />
        {hasPrep && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden px-1 text-[10px] font-medium whitespace-nowrap text-foreground/80 group-focus-within/bar:overflow-visible group-hover/bar:overflow-visible"
            style={{ width: pct(item.start - item.from) }}
          >
            <span className="rounded-sm px-0.5 transition-colors duration-150 group-focus-within/bar:bg-background/90 group-hover/bar:bg-background/90">
              {item.prepLabel}
            </span>
          </span>
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 flex items-center whitespace-nowrap"
          style={{ left: pct(item.start - item.from) }}
        >
          <span className="rounded-sm px-1.5 font-semibold transition-colors duration-150 group-focus-within/bar:bg-background/90 group-hover/bar:bg-background/90 group-hover/bar:shadow-sm">
            {item.label}
          </span>
        </span>
        <PopoverTrigger
          openOnHover
          delay={150}
          closeDelay={100}
          render={
            <button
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
            <Link href={`/acoes/${item.prepTaskId}`} className="font-semibold text-primary hover:underline">
              Ver preparação
            </Link>
          )}
          <Link href={`/acoes/eventos?ano=${year}`} className="font-semibold text-primary hover:underline">
            Ver eventos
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
