import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { PRESENCE_DROP, PRESENCE_RECENT, type SectionPresence as Presence } from "@/lib/associates/attendance-alerts";

const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const points = (change: number) => `${Math.abs(change)} ${Math.abs(change) === 1 ? "ponto" : "pontos"}`;

/**
 * Frequência por seção no Início: as seções em duas colunas quando há largura, cada uma com uma barra por sábado com
 * chamada (as escuras são os mais novos, que dão o percentual), um traço entre os meses, quanto mudou e o último
 * sábado. Sem `href`, só o texto. Seção com poucos jovens mostra a contagem, sem percentual nem variação.
 */
export function SectionPresence({ sections, href }: { sections: Presence[]; href?: string }) {
  return (
    <div className="@container flex flex-1 flex-col overflow-hidden">
      {/* -mt-px: a borda de cima da primeira linha de cada coluna fica sob a do cabeçalho */}
      <ul
        className={cn(
          "m-0 -mt-px grid flex-1 list-none content-start p-0",
          sections.length > 1 ? "@2xl:grid-cols-2" : "max-w-xl",
        )}
      >
        {sections.map((presence) => {
          const className = "flex h-full items-center gap-x-3 px-4 py-2.5 text-sm sm:gap-x-4";
          return (
            <li key={presence.section.id} className="@container min-w-0 border-t @2xl:odd:not-last:border-r">
              {href ? (
                <Link href={href} className={cn(className, "hover:bg-muted focus-visible:bg-muted")}>
                  <Row presence={presence} />
                </Link>
              ) : (
                <div className={className}>
                  <Row presence={presence} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Sem largura para os 16 sábados, somem os mais antigos (`position` = 1 é o mais novo). */
function barVisibility(position: number) {
  if (position > 12) return "@max-md:hidden";
  if (position > 8) return cn("@max-sm:hidden", position === 12 && "@max-md:ml-0 @max-md:border-l-0");
  return position === 8 ? "@max-sm:ml-0 @max-sm:border-l-0" : undefined;
}

function Row({ presence: { section, days, percent, tally, change } }: { presence: Presence }) {
  const recentFrom = days.length - PRESENCE_RECENT;
  const last = days[days.length - 1];
  const dropping = change !== null && change <= -PRESENCE_DROP;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block">{section.name}</span>
        <span className={cn("block text-xs text-muted-foreground", dropping && "font-semibold text-caution")}>
          {tally
            ? "presenças (poucos jovens)"
            : change === null
              ? "sem sábados anteriores para comparar"
              : change === 0
                ? "igual aos anteriores"
                : `${change > 0 ? "subiu" : "caiu"} ${points(change)}`}
        </span>
      </span>
      <span aria-hidden className="flex h-9 shrink-0 items-stretch justify-end border-b">
        {days.map((day, index) => (
          <span
            key={day.day}
            className={cn(
              "group/bar relative flex w-2.5 items-end justify-center",
              // o traço suave abre cada mês
              index > 0 && day.day.slice(0, 7) !== days[index - 1].day.slice(0, 7) && "ml-1 w-3.5 border-l pl-1",
              barVisibility(days.length - index),
            )}
          >
            <span
              className={cn("w-2 rounded-t-sm bg-chart-1", index < recentFrom && "opacity-40")}
              // falta geral ainda deixa um traço: houve chamada
              style={{ height: `${Math.max(4, day.percent)}%` }}
            />
            <span className="pointer-events-none invisible absolute top-1/2 right-full z-10 mr-1 -translate-y-1/2 rounded-md bg-popover px-2 py-1 num text-xs whitespace-nowrap text-popover-foreground shadow-md ring-1 ring-foreground/10 group-hover/bar:visible">
              {dayMonth(day.day)}: {day.percent}% ({day.present} de {day.counted})
            </span>
          </span>
        ))}
      </span>
      <span className="sr-only">
        Por sábado: {days.map((day) => `${dayMonth(day.day)}, ${day.percent}%`).join("; ")}. Nos mais novos:
      </span>
      <span
        className={cn(
          "min-w-20 shrink-0 text-right num font-semibold whitespace-nowrap",
          tally ? "text-base" : "text-xl",
        )}
      >
        {tally ? `${tally.present} de ${tally.counted}` : `${percent}%`}
        {/* a média dos quatro sábados esconderia uma queda só no último */}
        <span className="block text-xs font-normal text-muted-foreground">
          último: {tally ? `${last.present} de ${last.counted}` : `${last.percent}%`}
        </span>
      </span>
    </>
  );
}
