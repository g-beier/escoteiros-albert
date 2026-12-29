import { describe, expect, it } from "vitest";
import type { TrainingAdult } from "./training";
import { advisorNetwork, arrangeNetwork, networkCores, peopleByLevel } from "./training-graph";

const adult = (id: string, advisorId: string | null = null, over: Partial<TrainingAdult> = {}): TrainingAdult => ({
  id,
  name: `Pessoa${id} Fictícia`,
  nickname: null,
  active: true,
  acting: true,
  registered: true,
  advisorId,
  notes: null,
  version: "",
  lines: [{ line: "dirigente", branch: null, completed: 3, course: 0 }],
  needs: [],
  ...over,
});
/** "a<b" = a tem b como APF; "a" = sem APF. */
const group = (text: string) => text.split(" ").map((item) => adult(...(item.split("<") as [string, string?])));

const CIRCLE = group(
  "a<b b<c c<a a1<a a2<a a3<a a4<a b1<b b2<b b3<b c1<c c2<c c3<c c4<c d1<a1 d2<a1 d3<a2 d4<a2 d5<b1 d6<b3 d7<c1 d8<c2 d9<c2 f1<d3 z1 z2",
);
const TREE = group("a b<a c<a e<a b1<b b2<b c1<c c2<c e1<e e2<e z1");
const TWO = group("a<b b<a a1<a a2<a b1<b b2<b a3<a1 c<k k<g g<c c1<c k1<k g1<g g2<g");

describe("rede de APFs", () => {
  it("liga APF e assessorando, com os avisos de cada um", () => {
    const { people, links } = advisorNetwork(group("a b<a c<a d<a e<a f<a"));
    expect(links).toHaveLength(5);
    expect(people.find((p) => p.id === "a")).toMatchObject({ issues: ["sem_apf", "apf_sobrecarga"], advisor: null });
    expect(people.find((p) => p.id === "a")!.advisees).toHaveLength(5);
    expect(people.find((p) => p.id === "b")).toMatchObject({ issues: [] });
  });
  it("fora do plano só entra quem ainda é APF de alguém", () => {
    const { people } = advisorNetwork([
      adult("a", null, { active: false }),
      adult("x", null, { active: false }),
      adult("b", "a"),
    ]);
    expect(people.map((p) => [p.id, p.issues])).toEqual([
      ["a", []],
      ["b", ["apf_desligado"]],
    ]);
  });
  it("nomes curtos repetidos se distinguem", () => {
    const names = ["ANA PRADO", "ANA LIMA", "ANA MARIA LOPES", "BETO SÁ"];
    const { people } = advisorNetwork(names.map((name, i) => adult(String(i), null, { name })));
    expect(people.map((p) => p.label).sort()).toEqual(["Ana Lima", "Ana Maria Lopes", "Ana P.", "Beto"]);
  });
  it("uma linha reúne quem a tem, mesmo com outras, do nível mais alto ao mais baixo", () => {
    const line = (completed: number, course = 0) => ({ line: "dirigente" as const, branch: null, completed, course });
    const other = { line: "escotista" as const, branch: "lobinho" as const, completed: 3, course: 0 };
    const { people } = advisorNetwork([
      adult("a", null, { lines: [line(1)] }),
      adult("b", null, { lines: [other, line(3)] }),
      adult("c", null, { lines: [other] }),
      adult("d", null, { lines: [line(1, 2)] }),
      adult("e", null, { lines: [line(3)] }),
    ]);
    expect(peopleByLevel(people, "dirigente").map((g) => [g.situation, g.people.map((p) => p.id)])).toEqual([
      ["nível AVA", ["b", "e"]],
      ["nível PRE - curso INT", ["d"]],
      ["nível PRE", ["a"]],
    ]);
  });
  it("o centro é o círculo, na ordem das setas, ou quem está no topo; solto não é rede", () => {
    const cores = (all: TrainingAdult[]) => networkCores(advisorNetwork(all));
    expect(cores(CIRCLE)).toEqual([["c", "b", "a"]]);
    expect(cores(TREE)).toEqual([["a"]]);
    expect(cores(TWO).map((core) => core.length)).toEqual([2, 3]);
    expect(cores(group("z1 z2"))).toEqual([]);
  });
});

describe("desenho", () => {
  type Point = { x: number; y: number };
  const side = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  it.each([
    ["círculo", CIRCLE],
    ["topo", TREE],
    ["duas redes", TWO],
  ])("%s: sem linhas cruzadas nem pessoas sobrepostas, deitado e em pé", (_, all) => {
    for (const wide of [true, false]) {
      const { nodes, edges } = arrangeNetwork(advisorNetwork(all), wide);
      const crossings = edges.flatMap((e, i) =>
        edges
          .slice(i + 1)
          .filter(
            (f) =>
              new Set([e.source, e.target, f.source, f.target]).size === 4 &&
              side(e.source, e.target, f.source) !== side(e.source, e.target, f.target) &&
              side(f.source, f.target, e.source) !== side(f.source, f.target, e.target),
          ),
      );
      expect(crossings).toEqual([]);
      nodes.forEach((a, i) =>
        nodes.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r + 12)),
      );
    }
  });
  it("as mesmas pessoas dão sempre o mesmo desenho", () => {
    const points = () => arrangeNetwork(advisorNetwork(CIRCLE), true).nodes.map(({ x, y }) => [x, y]);
    expect(points()).toEqual(points());
  });
  it("ninguém no plano", () => expect(arrangeNetwork({ people: [], links: [] }, true).nodes).toEqual([]));
});
