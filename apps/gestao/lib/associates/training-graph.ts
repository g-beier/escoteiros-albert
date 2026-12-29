// Grafo dos APFs: quem assessora quem, com as posições de partida e as forças do desenho. Quem se assessora em círculo
// (triangulação) nasce no centro e os ramos saem em leque, para as linhas começarem sem se cruzar.
import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationNodeDatum,
} from "d3-force";
import { shortPersonName } from "@geas/ui/lib/text";
import {
  ADVISEES_REFERENCE,
  advisorIssues,
  inPlan,
  lineKey,
  situationLabel,
  type AdvisorIssue,
  type TrainingAdult,
} from "./training";

export type GraphPerson = {
  id: string;
  adult: TrainingAdult;
  /** Nome curto; com iniciais do sobrenome quando se repete. */
  label: string;
  advisor: TrainingAdult | null;
  advisees: TrainingAdult[];
  issues: AdvisorIssue[];
};
export type GraphLink = { source: string; target: string };
export type AdvisorNetwork = { people: GraphPerson[]; links: GraphLink[] };

/** Nome curto de cada um; os repetidos ganham a inicial do último sobrenome e, se ainda empatam, o nome completo. */
function shortLabels(adults: TrainingAdult[]): Map<string, string> {
  const steps = [
    (a: TrainingAdult) => shortPersonName(a.name, a.nickname),
    (a: TrainingAdult) => {
      const words = a.name.trim().split(/\s+/);
      const last = words.length > 1 ? ` ${words.at(-1)!.charAt(0).toLocaleUpperCase("pt-BR")}.` : "";
      return shortPersonName(a.name, a.nickname) + last;
    },
    (a: TrainingAdult) =>
      a.name
        .trim()
        .split(/\s+/)
        .map((word) => shortPersonName(word))
        .join(" "),
  ];
  const labels = new Map<string, string>();
  let open = adults;
  steps.forEach((step, index) => {
    const count = new Map<string, number>();
    for (const adult of open) count.set(step(adult), (count.get(step(adult)) ?? 0) + 1);
    const last = index === steps.length - 1;
    for (const adult of open) if (last || count.get(step(adult)) === 1) labels.set(adult.id, step(adult));
    open = open.filter((adult) => !labels.has(adult.id));
  });
  return labels;
}

/** Os adultos do plano e os APFs deles (mesmo já fora do plano), com os avisos de cada um. */
export function advisorNetwork(all: TrainingAdult[]): AdvisorNetwork {
  const byId = new Map(all.map((a) => [a.id, a]));
  const planned = all.filter(inPlan);
  const ids = new Set(planned.map((a) => a.id));
  for (const { advisorId } of planned) if (advisorId && byId.has(advisorId)) ids.add(advisorId);
  const shown = all.filter((a) => ids.has(a.id)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const labels = shortLabels(shown);
  const people = shown.map((adult): GraphPerson => {
    const advisees = shown.filter((a) => a.advisorId === adult.id && inPlan(a));
    const issues = inPlan(adult) ? advisorIssues(adult, byId) : [];
    return {
      id: adult.id,
      adult,
      label: labels.get(adult.id)!,
      advisor: (adult.advisorId && byId.get(adult.advisorId)) || null,
      advisees,
      issues: advisees.length > ADVISEES_REFERENCE ? [...issues, "apf_sobrecarga"] : issues,
    };
  });
  const links = shown.flatMap(({ id, advisorId }) =>
    advisorId && ids.has(advisorId) ? [{ source: advisorId, target: id }] : [],
  );
  return { people, links };
}

/** Quem tem a linha/ramo, junto por situação, da mais alta para a mais baixa. */
export function peopleByLevel(people: GraphPerson[], key: string): { situation: string; people: GraphPerson[] }[] {
  const ranked = people.flatMap((person) => {
    const line = person.adult.lines.find((l) => lineKey(l) === key);
    return line ? [{ person, situation: situationLabel(line), rank: line.completed * 10 + line.course }] : [];
  });
  ranked.sort((a, b) => b.rank - a.rank);
  const groups = new Map<string, GraphPerson[]>();
  for (const { person, situation } of ranked) groups.set(situation, [...(groups.get(situation) ?? []), person]);
  return [...groups].map(([situation, list]) => ({ situation, people: list }));
}

/** O centro de cada rede: o círculo de quem se assessora, na ordem das setas, ou quem está no topo. */
export function networkCores({ people }: AdvisorNetwork): string[][] {
  const byId = new Map(people.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const cores: string[][] = [];
  for (const person of people) {
    const path: GraphPerson[] = [];
    let next: GraphPerson | undefined = person;
    while (next && !path.includes(next)) {
      path.push(next);
      next = byId.get(next.advisor?.id ?? "");
    }
    const core = next ? path.slice(path.indexOf(next)) : path.slice(-1);
    if (core.some((p) => seen.has(p.id))) continue;
    core.forEach((p) => seen.add(p.id));
    // o caminho sobe de assessorando para APF; as setas descem
    if (core.length > 1 || core[0]!.advisees.length) cores.push(core.map((p) => p.id).reverse());
  }
  return cores;
}

// Desenho -------------------------------------------------------------------------------------------------------------

/** Forças escolhidas pelo grupo em 29/12/2026, no mockup com controles. */
const FORCES = { repulsion: 1000, distance: 90, link: 0.7, center: 3, gap: 30, growth: 3 };
/** Bolinha maior para quem assessora mais. */
export const graphRadius = (advisees: number) => 9 + FORCES.growth * Math.sqrt(advisees);
const RINGS = [60, 190, 290, 360];

export type GraphNode = SimulationNodeDatum & { id: string; x: number; y: number; r: number; advisees: number };
type Edge = { source: GraphNode; target: GraphNode };

/** Leque a partir do centro: cada ramo recebe um ângulo proporcional ao número de pontas. */
function fan(core: string[], childrenOf: (id: string) => string[]): Map<string, [number, number]> {
  const position = new Map<string, [number, number]>();
  const inCore = new Set(core);
  const children = (id: string) => childrenOf(id).filter((child) => !inCore.has(child));
  const weight = (id: string): number =>
    Math.max(
      1,
      children(id).reduce((sum, child) => sum + weight(child), 0),
    );
  const place = (id: string, depth: number, from: number, to: number) => {
    const radius = core.length === 1 && depth === 0 ? 0 : RINGS[Math.min(depth, RINGS.length - 1)]!;
    const angle = (from + to) / 2;
    position.set(id, [Math.cos(angle) * radius, Math.sin(angle) * radius]);
    split(children(id), depth + 1, from, to);
  };
  const split = (ids: string[], depth: number, from: number, to: number) => {
    const total = ids.reduce((sum, id) => sum + weight(id), 0);
    let start = from;
    for (const id of ids) {
      const end = start + ((to - from) * weight(id)) / total;
      place(id, depth, start, end);
      start = end;
    }
  };
  const total = core.reduce((sum, id) => sum + weight(id), 0);
  const start = -Math.PI / 2 - (Math.PI * weight(core[0]!)) / total;
  split(core, 0, start, start + 2 * Math.PI);
  return position;
}

/**
 * O grafo já acomodado (as mesmas pessoas dão sempre o mesmo desenho) e a simulação parada, para arrastar.
 * `wide`: tela larga, desenho deitado; no celular, em pé.
 */
export function arrangeNetwork(
  network: AdvisorNetwork,
  wide: boolean,
): { nodes: GraphNode[]; edges: Edge[]; simulation: Simulation<GraphNode, Edge> } {
  const cores = networkCores(network);
  const advisees = new Map(network.people.map((p) => [p.id, p.advisees.map((a) => a.id)]));
  const start = new Map<string, [number, number]>();
  cores.forEach((core, index) => {
    const offset = index - (cores.length - 1) / 2;
    for (const [id, [x, y]] of fan(core, (id) => advisees.get(id) ?? []))
      start.set(id, wide ? [x + offset * 430, y * 0.75] : [x * 0.8, y * 1.1 + offset * 340]);
  });
  let loose = 0;
  const nodes = network.people.map(({ id }): GraphNode => {
    // sem APF nem assessorandos: soltos, dos lados ou embaixo
    const [x, y] = start.get(id) ?? [(loose++ % 2 ? 1 : -1) * (wide ? 420 : 110), wide ? 0 : 330];
    const count = advisees.get(id)!.length;
    return { id, x, y, advisees: count, r: graphRadius(count) };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = network.links.map((l): Edge => ({ source: byId.get(l.source)!, target: byId.get(l.target)! }));
  const simulation = forceSimulation(nodes)
    .stop()
    .force(
      "link",
      forceLink<GraphNode, Edge>(edges)
        .distance(({ target }) => FORCES.distance * (target.advisees > 2 ? 1.28 : 1))
        .strength(FORCES.link),
    )
    .force("repulsion", forceManyBody().strength(-FORCES.repulsion).distanceMax(420))
    .force("x", forceX<GraphNode>().strength((wide ? 0.05 : 0.13) * FORCES.center))
    .force("y", forceY<GraphNode>().strength((wide ? 0.12 : 0.05) * FORCES.center))
    .force(
      "gap",
      forceCollide<GraphNode>((n) => n.r + FORCES.gap + (wide ? 0 : 6)),
    )
    .tick(400);
  return { nodes, edges, simulation };
}
