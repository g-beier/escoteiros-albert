import { describe, expect, it } from "vitest";
import { forecastCsv, saleItemsCsv, trainingCoursesCsv, trainingCsv, trainingNeedsCsv } from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { readImportFile } from "@/lib/import/read";
import { EMPTY_STATE, type ImportState, type StatePerson } from "@/lib/import/state";

// formacao*.csv, frequencia-previsao.csv e lojinha-vendas.csv: exportar e reimportar dá tudo "igual"; o que muda.

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const adult = (n: number, name: string): StatePerson => ({
  id: id(n),
  name,
  nickname: null,
  birth: null,
  branch: "adulto",
  sectionId: null,
  patrolId: null,
  registration: "definitivo",
  joined: null,
  promise: null,
  active: true,
  left: null,
  notes: null,
});
const course = { id: id(90), title: "Curso Intermediário", startsOn: "2027-05-08", price: 18000 };
const state: ImportState = {
  ...EMPTY_STATE,
  people: [adult(1, "Carla Dias"), adult(2, "Bruno Lima"), adult(3, "Duda Reis")],
  training: {
    profiles: [{ associateId: id(1), advisorId: id(2), notes: "Prefere EAD" }],
    lines: [
      { associateId: id(1), line: "escotista", branch: "lobinho", completed: 1, course: 2 },
      { associateId: id(1), line: "dirigente", branch: null, completed: 0, course: 0 },
    ],
    needs: [
      {
        id: id(50),
        associateId: id(1),
        line: "escotista",
        branch: "lobinho",
        level: 2,
        title: null,
        month: "2027-05-01",
        done: false,
        doneOn: null,
        events: [{ id: course.id, title: course.title, reviewed: true }],
      },
      {
        id: id(51),
        associateId: id(1),
        line: null,
        branch: null,
        level: null,
        title: "Primeiros socorros",
        month: null,
        done: true,
        doneOn: "2026-08-14",
        events: [],
      },
    ],
    courses: [course],
    participations: [
      { eventId: course.id, associateId: id(1), status: "nao_realizado", reason: "Doente", funded: true },
      { eventId: course.id, associateId: id(3), status: "inscrito", reason: null, funded: false },
    ],
  },
  forecast: {
    sessions: [
      { id: id(70), day: "2027-03-20", label: "CDE", eventId: null, event: null },
      { id: id(71), day: null, label: "INDABA", eventId: id(91), event: "Indaba" },
    ],
    responses: [
      { sessionId: id(70), associateId: id(1), mark: "sim", note: "Chego às 15h", stale: false },
      { sessionId: id(70), associateId: id(2), mark: "na", note: null, stale: true },
    ],
  },
  finance: {
    ...EMPTY_STATE.finance,
    entries: [{ id: id(80), date: "2026-04-01", account: "Caixa", name: "Venda", total: 5000 }],
    sales: [
      {
        entryId: id(80),
        debtId: null,
        split: 1,
        material: "Camiseta",
        location: "Sede › Lojinha",
        variant: "M",
        condition: "novo",
        expires: null,
        unitValue: 3500,
        quantity: 1,
        price: 5000,
      },
    ],
  },
};
const plan = (name: string, text: string, from: ImportState = state) =>
  planBatch([readImportFile(name, text).file!], from, { filhotes: false, today: "2026-12-29" }).files[0]!;
const errors = (name: string, text: string, from?: ImportState) =>
  plan(name, text, from).rows.flatMap((row) => row.errors);

describe("ida e volta", () => {
  it.each([
    ["formacao.csv", trainingCsv(state), 2],
    ["formacao-necessidades.csv", trainingNeedsCsv(state), 2],
    ["formacao-cursos.csv", trainingCoursesCsv(state), 2],
    ["frequencia-previsao.csv", forecastCsv(state), 3],
    ["lojinha-vendas.csv", saleItemsCsv(state.finance), 1],
  ])("%s volta igual", (name, text, lines) => {
    const file = plan(name, text);
    expect(file.warnings).toEqual([]);
    expect(file.rows.map((row) => [row.action, row.errors])).toEqual(Array(lines).fill(["igual", []]));
    expect(file.payload).toEqual([]);
  });

  it("num banco sem formação, leva tudo", () => {
    const empty = { ...state, training: { ...state.training!, profiles: [], lines: [], needs: [] } };
    expect(plan("formacao.csv", trainingCsv(state), empty).payload).toEqual([
      {
        line: 2,
        personId: id(1),
        advisor: { personId: id(2) },
        notes: "Prefere EAD",
        lines: [
          { line: "escotista", branch: "lobinho", completed: 1, course: 2 },
          { line: "dirigente", branch: null, completed: 0, course: 0 },
        ],
      },
    ]);
    const needs = plan("formacao-necessidades.csv", trainingNeedsCsv(state), empty).payload[0]!.needs;
    expect(needs).toEqual([
      expect.objectContaining({
        id: id(50),
        level: 2,
        month: "2027-05-01",
        events: [course.id],
        reviewed: [course.id],
      }),
      expect.objectContaining({ id: id(51), title: "Primeiros socorros", done: true, done_on: "2026-08-14" }),
    ]);
  });
});

describe("formação", () => {
  it("substitui as linhas da pessoa e diz o que sai", () => {
    const file = plan("formacao.csv", "pessoa;linha;ramo;nível concluído\nCarla Dias;escotista;lobinho;2\n");
    expect(file.rows[0]!.changes.map((change) => change.field)).toEqual(["nível", "sai"]);
    expect(file.payload[0]).toMatchObject({ lines: [{ line: "escotista", completed: 2, course: 0 }] });
    expect(file.payload[0]).not.toHaveProperty("notes");
  });

  it("recusa a pessoa inteira quando uma linha dela tem erro", () => {
    const file = plan(
      "formacao.csv",
      "pessoa;linha;ramo;nível concluído\nCarla Dias;escotista;lobinho;2\nCarla Dias;gestor de programa;;3\n",
    );
    expect(file.payload).toEqual([]);
    expect(file.rows.map((row) => row.action)).toEqual(["erro", "erro"]);
    expect(file.rows[1]!.errors.join()).toContain("até o nível 2");
  });

  it("confere necessidade, curso e situação", () => {
    expect(errors("formacao-necessidades.csv", "pessoa;linha;nível\nCarla Dias;dirigente;1\n").join()).toContain(
      "Preliminar é um só",
    );
    expect(errors("formacao-necessidades.csv", "pessoa;nível;título\nCarla Dias;1;Outra\n").join()).toContain("só um");
    expect(
      errors("formacao-cursos.csv", `evento id;pessoa;situação\n${course.id};Bruno Lima;não realizado\n`).join(),
    ).toContain("motivo");
  });

  it("sem poder ler a formação, avisa em vez de sobrescrever", () => {
    expect(errors("formacao.csv", trainingCsv(state), { ...state, training: undefined })).toHaveLength(2);
  });
});

describe("previsão e vendas", () => {
  it("liga o lançamento ao evento uma vez e grava a resposta", () => {
    const file = plan(
      "frequencia-previsao.csv",
      `data;lançamento;evento id;pessoa;resposta\n20/03/2027;CDE;${id(92)};Duda Reis;não\n20/03/2027;CDE;${id(92)};Carla Dias;sim\n`,
    );
    expect(file.rows.map((row) => row.changes.map((change) => change.field))).toEqual([["evento", "resposta"], []]);
    expect(file.payload).toEqual([
      expect.objectContaining({ date: "2027-03-20", eventId: id(92), personId: id(3), mark: "nao" }),
    ]);
  });

  it("não aceita resposta sem data nem evento", () => {
    expect(errors("frequencia-previsao.csv", "data;pessoa;resposta\n;Carla Dias;sim\n").join()).toContain(
      "informe a data",
    );
  });

  it("não mexe em venda que já tem itens e recusa lançamento desconhecido", () => {
    const text = saleItemsCsv(state.finance);
    const changed = plan("lojinha-vendas.csv", text.replace("50,00", "60,00"));
    expect(changed.payload).toEqual([]);
    expect(changed.rows[0]!.warnings).toEqual(["a venda já tem itens no app: não muda"]);
    expect(errors("lojinha-vendas.csv", text.replace(id(80), id(81))).join()).toContain("lançamento não encontrado");
  });
});
