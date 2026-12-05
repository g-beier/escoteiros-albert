"use client";

import { Fragment, useRef, useState } from "react";
import { IconExternalLink } from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { TimelineTrackingButton } from "@/components/tasks/timeline-tracking";
import { dayMonth, shortRange } from "@/lib/tasks/dates";
import { eventDatesLabel } from "@/lib/tasks/labels";
import { PART_MODE_LABELS, pendingLabel } from "@/lib/tasks/model";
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
  const dates = eventDatesLabel(item, year);
  // recuo à direita até o fim de um trecho (o bloco do evento ou uma data alternativa) dentro da peça
  const rightOf = (end: number) => `calc(${pct(item.end - end)} + ${hasPrep ? 3 : 0}px)`;
  const eventHref = `/acoes/eventos?ano=${year}#evento-${item.eventId}`;
  // a definir: só o campo em vermelho (data = os dias do nome e o contorno do bloco; responsável = quem prepara)
  const pendingDate = item.pending.includes("data");
  const pendingPrep = item.pending.includes("responsavel");
  const pendingTheme = item.pending.includes("tema");
  const pendingText = pendingLabel(item.pending);
  // onde o mouse abre o cartão: a peça inteira (pintado) ou cada texto (só texto)
  const [firstSegment, ...otherSegments] = item.painted
    ? [[item.from, item.end] as [number, number]]
    : item.segments.map(([a, b]): [number, number] => [Math.max(a, item.from), Math.min(b, item.end)]);
  const hitArea = ([a, b]: [number, number]) => ({ left: pct(a - item.from), right: pct(item.end - b) });
  const red = "font-semibold text-destructive";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        className={cn(
          "group/bar relative z-10 m-0.5 min-h-8 focus-within:z-30 hover:z-30",
          // só texto: os vãos entre os textos deixam o mouse passar para o que estiver embaixo
          !item.painted && "pointer-events-none",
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
            <span className={cn(item.struck && "line-through", pendingPrep && red)}>{item.prepLabel}</span>
          </span>
        )}
        {/* bloco do evento: só na coluna do início (o fim vai no nome) */}
        {item.painted && (
          <div
            aria-hidden
            className={cn(
              "absolute rounded-md transition-[box-shadow,filter] duration-150 group-hover/bar:brightness-95",
              hasPrep ? "inset-y-[3px]" : "inset-y-0 group-focus-within/bar:shadow-md group-hover/bar:shadow-md",
              pendingDate && "outline-2 outline-offset-[-1px] outline-destructive outline-dashed",
              item.clippedStart && !hasPrep && "rounded-l-none",
              item.clippedEnd && item.mainEnd === item.end && "rounded-r-none",
            )}
            style={{ left: pct(item.start - item.from), right: rightOf(item.mainEnd), background: fill }}
          />
        )}
        {/* partes depois da primeira (EAD / Presencial): só o texto na coluna do início dela, sobre a duração pintada */}
        {item.partSpans.map((part) => (
          <Fragment key={`p${part.start}`}>
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-y-0 flex items-center justify-end px-2 whitespace-nowrap",
                item.painted ? "font-semibold" : "font-medium",
                item.struck && "line-through",
              )}
              style={{ left: pct(part.textStart - item.from), right: rightOf(part.end) }}
            >
              <span>
                <span className={cn(pendingDate && "text-destructive")}>{part.days}</span>
                {part.label.slice(part.days.length)}
              </span>
            </span>
          </Fragment>
        ))}
        {/* datas alternativas: só o contorno tracejado, sem fundo, com os dias ("ou 23-24") */}
        {item.alternativeSpans.map((alt) => (
          <span
            key={`${alt.start}-${alt.end}`}
            aria-hidden
            className={cn(
              "pointer-events-none absolute flex items-center justify-end overflow-hidden rounded-md px-2 font-semibold whitespace-nowrap text-destructive",
              item.painted && "outline-2 outline-offset-[-1px] outline-destructive outline-dashed",
              item.struck && "line-through",
              hasPrep ? "inset-y-[3px]" : "inset-y-0",
            )}
            style={{ left: pct(alt.start - item.from), right: rightOf(alt.end) }}
          >
            {alt.days}
          </span>
        ))}
        {/* nome alinhado à direita, na data; se não cabe no bloco, avança para a esquerda por cima da preparação */}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-y-0 flex items-center justify-end px-2 whitespace-nowrap",
            item.painted ? "font-semibold" : "font-medium",
            item.struck && "line-through",
          )}
          style={{ left: pct(item.blockStart - item.from), right: rightOf(item.start) }}
        >
          {pendingDate && item.days ? (
            // um só span: num item flex, o espaço depois dos dias sumiria
            <span>
              <span className="text-destructive">{item.days}</span>
              {item.label.slice(item.days.length)}
            </span>
          ) : (
            item.label
          )}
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
              className="pointer-events-auto absolute inset-y-0 cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              style={hitArea(firstSegment)}
              aria-label={`${item.title}, ${dates}${item.theme ? `, tema: ${item.theme}` : ""}${item.prepLabel ? `, preparação: ${item.prepLabel}` : ""}${pendingText ? `, a definir: ${pendingText}` : ""}`}
            />
          }
        />
        {/* os outros textos de um evento só texto também abrem o cartão */}
        {otherSegments.map((segment) => (
          <button
            key={segment.join("-")}
            type="button"
            tabIndex={-1}
            aria-hidden
            className="pointer-events-auto absolute inset-y-0 cursor-pointer rounded-lg"
            style={hitArea(segment)}
            onMouseEnter={() => setOpen(true)}
            onClick={() => setOpen(true)}
          />
        ))}
      </div>
      <PopoverContent align="start" className="w-80 gap-2 text-xs">
        <div className="grid gap-0.5">
          <span className="text-sm font-semibold">{item.title}</span>
          <span className="text-muted-foreground">
            <span className={cn("num", pendingDate && red)}>{dates}</span> · {item.organizer}
            {item.location ? ` · ${item.location}` : ""}
          </span>
        </div>
        {item.parts.length > 0 && (
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {item.parts.map((part) => (
              <li key={`${part.mode}-${part.startsOn}`}>
                <strong>{PART_MODE_LABELS[part.mode]}</strong>{" "}
                <span className={cn("num", pendingDate && red)}>{shortRange(part.startsOn, part.endsOn, year)}</span>
                {part.location ? <span className="text-muted-foreground"> · {part.location}</span> : null}
              </li>
            ))}
          </ul>
        )}
        {(item.theme || pendingTheme) && (
          <p className="m-0">
            Tema: <strong className={cn(pendingTheme && "text-destructive")}>{item.theme ?? "a definir"}</strong>
          </p>
        )}
        {pendingText && <p className={cn("m-0", red)}>A definir: {pendingText}</p>}
        {item.prepLabel && (
          <p className="m-0">
            Preparação: <strong className={cn(pendingPrep && "text-destructive")}>{item.prepLabel}</strong>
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
