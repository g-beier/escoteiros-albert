"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { drag } from "d3-drag";
import { select } from "d3-selection";
import "d3-transition";
import { zoom, zoomIdentity, zoomTransform } from "d3-zoom";
import { IconFocusCentered, IconMinus, IconPencil, IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { Toggle } from "@geas/ui/components/toggle";
import { NO_COLOR } from "@geas/ui/lib/fill-colors";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { branchLabels } from "@/lib/associates/model";
import { matchesQuery } from "@/lib/associates/list";
import {
  inPlan,
  issueLabels,
  lacksAdvisor,
  levelTag,
  LINE_CHOICES,
  LINE_LABELS,
  lineKey,
  lineLabel,
  needName,
  refTag,
  situationLabel,
  type TrainingAdult,
  type TrainingCourse,
  type TrainingLine,
} from "@/lib/associates/training";
import { LINE_COLOR_LEGEND, linesColor, MIXED_COLOR, needsColor, refColor } from "@/lib/associates/training-colors";
import {
  advisorNetwork,
  arrangeNetwork,
  graphRadius,
  networkCores,
  peopleByLevel,
  type GraphNode,
  type GraphPerson,
} from "@/lib/associates/training-graph";
import { AdultDialog } from "./adult-dialog";
import { IssueBadges } from "./training-text";

/** Abaixo do `md` o grafo ocupa a tela inteira. */
const NARROW = "(max-width: 767.98px)";
const subscribeNarrow = (onChange: () => void) => {
  const media = window.matchMedia(NARROW);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const LABEL_SIZE = 13.5;
/** Passar o mouse por cima não acende ninguém; parar, sim. */
const HOVER_DELAY = 150;

type Controls = {
  zoomBy: (factor: number) => void;
  fit: () => void;
  center: (id: string, visibleHeight: number) => void;
};

/** Pessoa escolhida, na URL (`adulto`). No celular, abrir a ficha entra no histórico: o "voltar" a fecha antes do grafo. */
function useSelected(narrow: boolean) {
  const selected = useSearchParams().get("adulto");
  const pushed = useRef(false);
  useEffect(() => {
    if (!selected) pushed.current = false;
  }, [selected]);
  const choose = useCallback(
    (id: string | null) => {
      const next = new URLSearchParams(window.location.search);
      const current = next.get("adulto");
      if (current === id) return;
      if (!id && pushed.current) return window.history.back();
      if (id) next.set("adulto", id);
      else next.delete("adulto");
      const url = `${window.location.pathname}${next.size ? `?${next}` : ""}`;
      if (id && !current && narrow) {
        pushed.current = true;
        window.history.pushState(null, "", url);
      } else window.history.replaceState(null, "", url);
    },
    [narrow],
  );
  return [selected, choose] as const;
}

/**
 * Rede de APFs: cada bolinha é um adulto, na cor do plano, maior quanto mais assessora; a seta vai do APF para o
 * assessorando. Os filtros da tela (`matches`) destacam em vez de esconder.
 */
export function AdvisorGraph({
  adults,
  matches,
  courses,
  today,
  canEdit,
}: {
  adults: TrainingAdult[];
  /** Ids que atendem aos filtros; null sem filtro. */
  matches: string[] | null;
  courses: TrainingCourse[];
  today: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches);
  const network = useMemo(() => advisorNetwork(adults), [adults]);
  const people = useMemo(() => new Map(network.people.map((p) => [p.id, p])), [network]);
  const [selectedId, choose] = useSelected(narrow);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hoverTimer.current), []);
  // entrar e sair usam o mesmo atraso: ir de uma pessoa a outra troca o destaque sem apagar no caminho
  const hover = (id: string | null) => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHovered(id), HOVER_DELAY);
  };
  const lineFilter = useSearchParams().get("linha");
  const [query, setQuery] = useState("");
  const [summary, setSummary] = useState(false);
  const [editing, setEditing] = useState<TrainingAdult | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls>(null);

  // só refaz o desenho quando muda quem assessora quem, não a cada plano salvo
  const shape = JSON.stringify([network.people.map((p) => [p.id, p.label]), network.links]);
  const latest = useRef(network);
  useEffect(() => {
    latest.current = network;
  }, [network]);

  useEffect(() => {
    const svg = select(svgRef.current!);
    const view = svg.select<SVGGElement>("g[data-view]");
    const { nodes, edges, simulation } = arrangeNetwork(latest.current, !narrow);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const people = view.selectAll<SVGGElement, GraphNode>("g[data-id]").datum(function () {
      return byId.get(this.dataset.id!)!;
    });
    const lines = view.selectAll<SVGPathElement, unknown>("path[data-link]").data(edges);
    const place = () => {
      lines.attr("d", ({ source: a, target: b }) => {
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const length = Math.hypot(dx, dy) || 1;
        // o ponto do meio leva a seta: na ponta, o nome da pessoa a cobriria
        return `M${a.x + (dx / length) * a.r} ${a.y + (dy / length) * a.r}L${a.x + dx * 0.58} ${a.y + dy * 0.58}L${b.x - (dx / length) * b.r} ${b.y - (dy / length) * b.r}`;
      });
      people.attr("transform", (n) => `translate(${n.x} ${n.y})`);
    };
    place();
    simulation.on("tick", place);

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const eased = () => svg.transition().duration(still ? 0 : 220);
    let touched = false;
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 4])
      // a rolagem sozinha continua sendo a da página
      .filter((event: MouseEvent) => (event.type === "wheel" ? event.ctrlKey || event.metaKey : !event.button))
      .on("zoom", (event) => {
        if (event.sourceEvent) touched = true;
        const { k } = event.transform;
        view.attr("transform", event.transform.toString());
        // o nome tem o mesmo tamanho em qualquer zoom
        people
          .select("text[data-name]")
          .attr("font-size", LABEL_SIZE / k)
          .attr("y", (n) => n.r + (LABEL_SIZE + 1.5) / k);
      });
    svg.call(behavior).on("dblclick.zoom", null);
    const size = () => svgRef.current!.getBoundingClientRect();
    const whole = () => {
      const { width, height } = size();
      const [xs, ys] = [nodes.map((n) => n.x), nodes.map((n) => n.y)];
      const [left, right] = [Math.min(...xs) - 46, Math.max(...xs) + 46];
      const [top, bottom] = [Math.min(...ys) - 34, Math.max(...ys) + 62];
      const scale = Math.min(width / (right - left), height / (bottom - top), 1.7);
      return zoomIdentity
        .translate(width / 2, height / 2)
        .scale(scale)
        .translate(-(left + right) / 2, -(top + bottom) / 2);
    };
    const resize = new ResizeObserver(() => {
      if (!touched && nodes.length) svg.call(behavior.transform, whole());
    });
    resize.observe(svgRef.current!);
    controls.current = {
      zoomBy: (factor) => {
        touched = true;
        eased().call(behavior.scaleBy, factor);
      },
      fit: () => {
        touched = false;
        eased().call(behavior.transform, whole());
      },
      center: (id, visibleHeight) => {
        const node = byId.get(id);
        if (!node) return;
        touched = true;
        const scale = Math.max(zoomTransform(svgRef.current!).k, 0.95);
        const target = zoomIdentity
          .translate(size().width / 2, visibleHeight / 2)
          .scale(scale)
          .translate(-node.x, -node.y);
        eased().call(behavior.transform, target);
      },
    };
    people.call(
      drag<SVGGElement, GraphNode>()
        .on("start", (event) => {
          touched = true;
          if (!event.active) simulation.alphaTarget(0.25).restart();
          event.subject.fx = event.subject.x;
          event.subject.fy = event.subject.y;
        })
        .on("drag", (event) => {
          event.subject.fx = event.x;
          event.subject.fy = event.y;
        })
        .on("end", (event) => {
          if (!event.active) simulation.alphaTarget(0);
          event.subject.fx = event.subject.fy = null;
        }),
    );
    return () => {
      simulation.stop();
      resize.disconnect();
      svg.interrupt().on(".zoom", null);
      people.on(".drag", null);
      controls.current = null;
    };
  }, [shape, narrow]);

  // tela cheia: leva a pessoa escolhida para o meio do que a ficha deixa à vista
  useEffect(() => {
    if (!narrow || !selectedId || !sheetRef.current) return;
    const top = svgRef.current!.getBoundingClientRect().top;
    controls.current?.center(selectedId, sheetRef.current.getBoundingClientRect().top - top);
  }, [narrow, selectedId, shape]);

  // tela cheia: a página atrás não rola
  useEffect(() => {
    if (!narrow) return;
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, [narrow]);

  const selected = (selectedId && people.get(selectedId)) || null;
  const active = (hovered && people.get(hovered)) || selected;
  const searched = narrow && query.trim();
  const lit = useMemo(() => {
    if (searched)
      return new Set(
        network.people
          .filter((p) => matchesQuery(`${p.adult.name} ${p.adult.nickname ?? ""}`, searched))
          .map((p) => p.id),
      );
    if (active) return new Set([active.id, active.advisor?.id, ...active.advisees.map((a) => a.id)]);
    return matches && new Set(matches);
  }, [searched, active, matches, network]);
  const linked = searched ? null : active?.id;

  const used = new Set(network.people.flatMap((p) => p.adult.lines.map(lineKey)));
  const line = LINE_CHOICES.find((ref) => lineKey(ref) === lineFilter);
  const levels = line
    ? peopleByLevel(
        network.people.filter((p) => !matches || matches.includes(p.id)),
        lineKey(line),
      )
    : [];
  const levelCount = levels.reduce((sum, level) => sum + level.people.length, 0);
  const without = network.people.filter((p) => lacksAdvisor(p.issues));
  const warned = network.people.filter((p) => p.issues.some((issue) => issue !== "sem_apf"));
  const circle = useMemo(() => networkCores(network).some((core) => core.length > 1), [network]);
  const status = searched
    ? lit?.size
      ? `${lit.size} ${lit.size === 1 ? "encontrado" : "encontrados"}`
      : "Nenhum adulto encontrado"
    : line
      ? `${line.branch ? branchLabels[line.branch] : LINE_LABELS[line.line]}: ${levelCount}`
      : `${without.length} sem APF, ${warned.length} com aviso`;
  const pick = (id: string | null) => {
    setSummary(false);
    clearTimeout(hoverTimer.current);
    setHovered(null);
    choose(id);
  };
  const toggle = (id: string) => pick(selectedId === id ? null : id);
  const closeSheet = () => (selected ? pick(null) : setSummary(false));
  // pela formação, não pela cor: quem tem mais de uma linha aparece em cada uma
  const chooseLine = (key: string | null) => {
    const next = new URLSearchParams(window.location.search);
    next.delete("adulto");
    if (key) next.set("linha", key);
    else next.delete("linha");
    setSummary(false);
    router.replace(`${window.location.pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  const toList = () => {
    const next = new URLSearchParams(window.location.search);
    next.delete("adulto");
    router.replace(`/associados/formacao/adultos${next.size ? `?${next}` : ""}`);
  };

  return (
    <div
      className="flex flex-col max-md:fixed max-md:inset-0 max-md:z-50 max-md:bg-card"
      onKeyDown={(event) => event.key === "Escape" && !editing && closeSheet()}
    >
      <div className="flex gap-2 p-3 md:hidden">
        <Input
          type="search"
          aria-label="Buscar adulto"
          placeholder="Buscar adulto"
          className="h-11 flex-1"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button variant="secondary" className="size-11" aria-label="Voltar a Adultos" onClick={toList}>
          <IconX />
        </Button>
      </div>
      <div className="flex items-center gap-3 border-b px-3 py-2 max-md:contents">
        <div
          role="group"
          aria-label="Destacar por linha ou ramo"
          className="flex flex-1 flex-wrap gap-1 max-md:flex-none max-md:flex-nowrap max-md:overflow-x-auto max-md:border-b max-md:px-3 max-md:pb-2"
        >
          {LINE_CHOICES.filter((ref) => used.has(lineKey(ref))).map((ref) => (
            <Toggle
              key={lineKey(ref)}
              pressed={ref === line}
              onPressedChange={(on) => chooseLine(on ? lineKey(ref) : null)}
              aria-label={lineLabel(ref)}
              title={lineLabel(ref)}
              className="shrink-0 gap-1.5 max-md:h-10"
            >
              <Dot color={refColor(ref)} /> {refTag(ref)}
            </Toggle>
          ))}
        </div>
        <div className="flex items-center gap-1 max-md:order-3 max-md:border-t max-md:px-3 max-md:pt-2 max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {(searched || line || without.length + warned.length > 0) && (
            <Button
              variant="outline"
              className="mr-auto h-11 md:hidden"
              aria-expanded={summary}
              onClick={() => setSummary(true)}
            >
              {status}
            </Button>
          )}
          <span className="flex gap-1 max-md:ml-auto">
            <ControlButton label="Afastar" onClick={() => controls.current?.zoomBy(0.77)}>
              <IconMinus />
            </ControlButton>
            <ControlButton label="Aproximar" onClick={() => controls.current?.zoomBy(1.3)}>
              <IconPlus />
            </ControlButton>
            <ControlButton label="Ajustar à tela" onClick={() => controls.current?.fit()}>
              <IconFocusCentered />
            </ControlButton>
          </span>
        </div>
      </div>

      <div className="max-md:order-2 max-md:flex max-md:min-h-0 max-md:flex-1 lg:grid lg:h-[max(30rem,calc(100dvh-19.5rem))] lg:grid-cols-[minmax(0,1fr)_21rem]">
        <svg
          ref={svgRef}
          role="group"
          aria-label="Rede de APFs"
          className="block h-[60vh] max-h-160 min-h-108 w-full cursor-grab touch-none bg-muted/40 active:cursor-grabbing max-md:h-auto max-md:max-h-none max-md:min-h-0 lg:h-full lg:max-h-none"
          onClick={(event) => {
            if (!(event.target as Element).closest("[data-id]")) pick(null);
          }}
        >
          <defs>
            <marker
              id="advisor-arrow"
              viewBox="0 0 8 8"
              refX="4"
              refY="4"
              markerUnits="userSpaceOnUse"
              markerWidth="9"
              markerHeight="9"
              orient="auto"
            >
              <path d="M0 0L8 4L0 8z" className="fill-muted-foreground" />
            </marker>
          </defs>
          <g data-view>
            {network.links.map(({ source, target }) => {
              const on = linked === source || linked === target;
              return (
                <path
                  key={target}
                  data-link
                  markerMid="url(#advisor-arrow)"
                  className={cn(
                    "fill-none transition-opacity",
                    on ? "stroke-foreground stroke-2" : "stroke-input",
                    lit && !on && "opacity-15",
                  )}
                />
              );
            })}
            {network.people.map((person) => (
              <Person
                key={person.id}
                person={person}
                level={line && person.adult.lines.find((l) => lineKey(l) === lineKey(line))}
                faded={lit !== null && !lit.has(person.id)}
                selected={person.id === selectedId}
                onToggle={() => toggle(person.id)}
                onHover={hover}
              />
            ))}
          </g>
        </svg>

        <div
          ref={sheetRef}
          aria-live="polite"
          className={cn(
            "border-t px-4 py-4 text-sm max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:max-h-[52%] max-md:overflow-y-auto max-md:overscroll-contain max-md:rounded-t-2xl max-md:bg-card max-md:pb-[max(1rem,env(safe-area-inset-bottom))] max-md:shadow-2xl lg:overflow-y-auto lg:border-t-0 lg:border-l",
            !selected && !summary && "max-md:hidden",
          )}
        >
          {selected ? (
            <PersonPlan
              key={selected.id}
              person={selected}
              people={people}
              onPick={pick}
              onEdit={canEdit && inPlan(selected.adult) ? () => setEditing(selected.adult) : undefined}
              onClose={closeSheet}
            />
          ) : (
            <div className="grid gap-4 md:max-lg:grid-cols-2">
              <div className="flex items-start gap-2 md:max-lg:col-span-2">
                <p className="m-0 flex-1 text-muted-foreground">
                  {searched
                    ? status
                    : matches?.length === 0
                      ? "Nenhum adulto com estes filtros. Mude ou limpe os filtros para ver os demais."
                      : line
                        ? `${lineLabel(line)}: ${levelCount === 1 ? "1 adulto" : `${levelCount} adultos`}`
                        : "Escolha uma pessoa para ver o plano dela."}
                </p>
                <CloseButton className="md:hidden" onClick={closeSheet} />
              </div>
              {searched ? (
                <Chips people={network.people.filter((p) => lit?.has(p.id))} onPick={pick} />
              ) : line ? (
                levels.map((level) => (
                  <Block key={level.situation} title={`${level.situation} (${level.people.length})`}>
                    <Chips people={level.people} onPick={pick} />
                  </Block>
                ))
              ) : (
                <>
                  <Block title={`Sem APF (${without.length})`}>
                    {without.length ? <Chips people={without} onPick={pick} /> : "Ninguém"}
                  </Block>
                  <Block title={`Avisos por pessoa (${warned.length})`}>
                    {warned.length ? (
                      <ul className="m-0 grid list-none gap-1.5 p-0">
                        {warned.map((person) => (
                          <li key={person.id} className="flex flex-wrap items-center gap-2">
                            <Chip person={person} onPick={pick} />
                            <IssueBadges issues={person.issues.filter((issue) => issue !== "sem_apf")} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "Ninguém"
                    )}
                  </Block>
                  <Block title="Legenda">
                    <ul className="m-0 grid list-none gap-1 p-0">
                      <li>Seta: vai do APF para o assessorando.</li>
                      <li>Tamanho: quanto maior a bolinha, mais assessorandos.</li>
                      {circle && <li>Centro: quem se assessora em círculo (triangulação).</li>}
                      <li>Cor: a do ramo ou da linha, como nos botões acima do grafo.</li>
                      {LINE_COLOR_LEGEND.filter(({ color }) => !color || color === MIXED_COLOR).map((item) => (
                        <li key={item.label} className="flex items-center gap-2">
                          <Dot color={item.color} /> {item.label}
                        </li>
                      ))}
                      <li className="flex items-center gap-2">
                        <svg aria-hidden viewBox="-8 -8 16 16" className="size-3.5 shrink-0">
                          <WarningMark />
                        </svg>
                        Sem APF ou com aviso
                      </li>
                    </ul>
                  </Block>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {editing && (
        <AdultDialog
          key={editing.id}
          adult={editing}
          adults={adults}
          courses={courses}
          today={today}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </div>
  );
}

const Dot = ({ color }: { color: string | null }) => (
  <span
    aria-hidden
    className="size-3.5 shrink-0 rounded-full border border-foreground/40"
    style={{ backgroundColor: color ?? NO_COLOR }}
  />
);

function ControlButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="outline" size="icon" className="max-md:size-11" aria-label={label} title={label} onClick={onClick}>
      {children}
    </Button>
  );
}

const CloseButton = ({ onClick, className }: { onClick: () => void; className?: string }) => (
  <Button variant="ghost" size="icon" className={cn("touch-target", className)} aria-label="Fechar" onClick={onClick}>
    <IconX />
  </Button>
);

const WarningMark = () => (
  <>
    <circle r="7.5" className="fill-brand-yellow stroke-caution" />
    <text y="4.3" fontSize="12" textAnchor="middle" className="fill-caution font-bold">
      !
    </text>
  </>
);

/** A posição e o tamanho do nome são da simulação e do zoom, fora do React. */
function Person({
  person,
  level,
  faded,
  selected,
  onToggle,
  onHover,
}: {
  person: GraphPerson;
  /** Situação na linha/ramo escolhido, sob o nome. */
  level?: TrainingLine;
  faded: boolean;
  selected: boolean;
  onToggle: () => void;
  onHover: (id: string | null) => void;
}) {
  const radius = graphRadius(person.advisees.length);
  const color = linesColor(person.adult.lines);
  const count = person.advisees.length;
  return (
    <g
      data-id={person.id}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={[
        upperCaseName(person.adult.name),
        LINE_COLOR_LEGEND.find((item) => item.color === color)?.label,
        count === 1 ? "1 assessorando" : `${count} assessorandos`,
        ...person.issues.map((issue) => issueLabels[issue]),
      ]
        .filter(Boolean)
        .join(", ")}
      className={cn("group/person cursor-pointer transition-opacity outline-none", faded && "opacity-15")}
      onClick={onToggle}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onToggle();
      }}
      onPointerEnter={(event) => event.pointerType === "mouse" && !event.buttons && onHover(person.id)}
      onPointerLeave={(event) => !event.buttons && onHover(null)}
    >
      <circle r={Math.max(22, radius)} className="fill-transparent" />
      <circle
        r={radius}
        style={{ fill: color ?? NO_COLOR }}
        className={cn(
          "group-focus-visible/person:stroke-foreground group-focus-visible/person:stroke-3",
          selected ? "stroke-foreground stroke-3" : "stroke-foreground/50 stroke-1",
        )}
      />
      <text
        data-name
        textAnchor="middle"
        paintOrder="stroke"
        strokeWidth="0.28em"
        strokeLinejoin="round"
        className="fill-foreground stroke-card font-medium"
      >
        {person.label}
        {level && (
          <tspan x="0" dy="1.15em" className="font-normal">
            {levelTag(level)}
          </tspan>
        )}
      </text>
      {person.issues.length > 0 && (
        <g transform={`translate(${radius * 0.75 + 2} ${-radius * 0.75 - 2})`} aria-hidden>
          <WarningMark />
        </g>
      )}
    </g>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <div>
    <h3 className="mt-0 mb-1.5 text-xs font-normal text-muted-foreground">{title}</h3>
    {children}
  </div>
);

const Chip = ({ person, onPick }: { person: GraphPerson; onPick: (id: string) => void }) => (
  <Button
    variant="outline"
    className="rounded-full max-md:h-9"
    title={upperCaseName(person.adult.name)}
    onClick={() => onPick(person.id)}
  >
    <Dot color={linesColor(person.adult.lines)} /> {person.label}
  </Button>
);
const Chips = ({ people, onPick }: { people: GraphPerson[]; onPick: (id: string) => void }) => (
  <div className="flex flex-wrap gap-1.5">
    {people.map((person) => (
      <Chip key={person.id} person={person} onPick={onPick} />
    ))}
  </div>
);

/** O plano da pessoa: situação por linha/ramo, necessidades, APF e assessorandos (que levam à pessoa no grafo). */
function PersonPlan({
  person,
  people,
  onPick,
  onEdit,
  onClose,
}: {
  person: GraphPerson;
  people: ReadonlyMap<string, GraphPerson>;
  onPick: (id: string) => void;
  onEdit?: () => void;
  onClose: () => void;
}) {
  const { adult, issues } = person;
  const advisor = person.advisor && people.get(person.advisor.id);
  const advisees = person.advisees.flatMap((a) => people.get(a.id) ?? []);
  return (
    <>
      <div className="mb-2 flex items-start gap-1.5">
        <h2 className="m-0 min-w-0 flex-1 text-base font-semibold">
          <Link href={`/associados/${adult.id}`} className="hover:underline" data-copy draggable={false}>
            {upperCaseName(adult.name)}
          </Link>
        </h2>
        {onEdit && (
          <Button variant="outline" className="touch-target" aria-label="Editar plano" onClick={onEdit}>
            <IconPencil data-icon="inline-start" /> Editar
          </Button>
        )}
        <CloseButton onClick={onClose} />
      </div>
      {issues.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          <IssueBadges issues={issues} />
        </div>
      )}
      <div className="grid gap-x-7 gap-y-4 md:max-lg:grid-cols-2">
        <Block title="Situação formativa">
          {adult.lines.length ? (
            <ul className="m-0 list-none divide-y p-0">
              {adult.lines.map((line) => (
                <li key={lineKey(line)} className="flex items-center gap-2 py-1">
                  <Dot color={refColor(line)} />
                  <span className="flex-1">{lineLabel(line)}</span>
                  <span className="text-right font-semibold">{situationLabel(line)}</span>
                </li>
              ))}
            </ul>
          ) : (
            "Sem registro"
          )}
        </Block>
        <Block title="Necessidades">
          {adult.needs.length ? (
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {adult.needs.map((need) => (
                <li
                  key={need.id}
                  className={cn(
                    "rounded-md border border-foreground/20 px-2 py-0.5",
                    need.done ? "text-muted-foreground" : "font-medium",
                  )}
                  style={{ backgroundColor: needsColor([need]) ?? undefined }}
                >
                  {need.done ? (
                    <s>
                      <span className="sr-only">Realizado: </span>
                      {needName(need)}
                    </s>
                  ) : (
                    needName(need)
                  )}
                </li>
              ))}
            </ul>
          ) : (
            "Nenhuma"
          )}
        </Block>
        <Block title="Assessor Pessoal de Formação (APF)">
          {advisor ? <Chip person={advisor} onPick={onPick} /> : "Nenhum"}
        </Block>
        <Block title={advisees.length ? `Assessorandos (${advisees.length})` : "Assessorandos"}>
          {advisees.length ? <Chips people={advisees} onPick={onPick} /> : "Nenhum"}
        </Block>
        {adult.notes && (
          <div className="md:max-lg:col-span-2">
            <Block title="Observações">{adult.notes}</Block>
          </div>
        )}
      </div>
    </>
  );
}
