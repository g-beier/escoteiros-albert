import { describe, expect, it } from "vitest";
import { adultAttendanceCsv, youthAttendanceCsv } from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { readImportFile } from "@/lib/import/read";
import { EMPTY_STATE, type ImportState, type StatePerson } from "@/lib/import/state";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const person = (n: number, over: Partial<StatePerson>): StatePerson => ({
  id: id(n),
  name: `Pessoa ${n}`,
  nickname: null,
  birth: null,
  branch: "lobinho",
  sectionId: id(90),
  patrolId: null,
  registration: "definitivo",
  joined: null,
  promise: null,
  active: true,
  left: null,
  notes: null,
  ...over,
});

const STATE: ImportState = {
  ...EMPTY_STATE,
  sections: [{ id: id(90), branch: "lobinho", name: "Alcateia Seeonee", active: true }] as ImportState["sections"],
  people: [
    person(1, { name: "Bruno Lima", birth: "2017-05-14" }),
    person(2, { name: "Lia Lima" }),
    person(3, { name: "Carla Dias", branch: "adulto", sectionId: null }),
  ],
  attendance: {
    youth: [
      { associateId: id(1), sectionId: id(90), day: "2026-03-07", mark: "ok" },
      { associateId: id(2), sectionId: id(90), day: "2026-03-07", mark: "f" },
    ],
    off: [{ sectionId: id(90), day: "2026-07-18" }],
    sessions: [
      { id: id(50), day: "2026-01-05", label: "Reunião diretoria", position: 0 },
      { id: id(51), day: "2026-01-17", label: null, position: 0 },
    ],
    adult: [{ sessionId: id(50), associateId: id(3), mark: "sim", note: "Fora da sede" }],
  },
};

const plan = (name: string, text: string, state = STATE) =>
  planBatch([readImportFile(name, text).file!], state, { filhotes: false, today: "2026-12-10" }).files[0]!;

describe("frequencia-jovens.csv", () => {
  it("compara com as marcas do app; sem pessoa e sem atividade = sábado da seção", () => {
    const file = plan(
      "frequencia-jovens.csv",
      [
        "pessoa;nascimento;seção;sábado;marca",
        "Bruno Lima;14/05/2017;Alcateia Seeonee;07/03/2026;OK",
        "Lia Lima;;Alcateia Seeonee;07/03/2026;FJ",
        "Lia Lima;;Alcateia Seeonee;14/03/2026;---",
        ";;Alcateia Seeonee;18/07/2026;sem atividade",
        ";;Alcateia Seeonee;25/07/2026;sem atividade",
      ].join("\n"),
    );
    expect(file.rows.map((row) => row.action)).toEqual(["igual", "atualiza", "nova", "igual", "nova"]);
    expect(file.rows[1]!.changes).toEqual([{ field: "marca", before: "F", after: "FJ" }]);
    expect(file.payload).toEqual([
      { line: 3, personId: id(2), sectionId: id(90), date: "2026-03-07", mark: "fj" },
      { line: 4, personId: id(2), sectionId: id(90), date: "2026-03-14", mark: "na" },
      { line: 6, sectionId: id(90), date: "2026-07-25", mark: "sem_atividade" },
    ]);
  });

  it("recusa dia que não é sábado, pessoa em sem atividade e linha repetida", () => {
    const file = plan(
      "frequencia-jovens.csv",
      [
        "pessoa;seção;sábado;marca",
        "Lia Lima;Alcateia Seeonee;08/03/2026;OK",
        "Lia Lima;Alcateia Seeonee;18/07/2026;sem atividade",
        "Lia Lima;Alcateia Seeonee;21/03/2026;OK",
        "Lia Lima;Alcateia Seeonee;21/03/2026;F",
        ";Alcateia Seeonee;21/03/2026;OK",
      ].join("\n"),
    );
    expect(file.rows.map((row) => row.errors)).toEqual([
      ["08/03/2026 não é sábado"],
      ["sem atividade vale para a seção inteira: deixe a pessoa vazia"],
      [],
      ["repete a linha 4"],
      ["informe a pessoa"],
    ]);
  });
});

describe("frequencia-adultos.csv", () => {
  it("lançamento = data + rótulo; cria o que falta uma vez; linha sem pessoa só cria o lançamento", () => {
    const file = plan(
      "frequencia-adultos.csv",
      [
        "data;lançamento;pessoa;marca",
        "05/01/2026;reunião DIRETORIA;Carla Dias;SIM",
        "05/01/2026;CDE;Carla Dias;NÃO",
        "05/01/2026;CDE;;",
        "17/01/2026;;;",
        "Lia Lima;;;",
      ].join("\n"),
    );
    expect(file.rows.map((row) => row.action)).toEqual(["igual", "nova", "igual", "igual", "erro"]);
    expect(file.creations).toEqual(["Novo lançamento 05/01/2026 CDE"]);
    expect(file.payload).toEqual([{ line: 3, date: "2026-01-05", label: "CDE", personId: id(3), mark: "nao" }]);
  });

  it("observação: compara, vazia não muda e só vale com marca", () => {
    const file = plan(
      "frequencia-adultos.csv",
      [
        "data;lançamento;pessoa;marca;observação",
        "05/01/2026;Reunião diretoria;Carla Dias;SIM;Apoio no distrito",
        "17/01/2026;;Carla Dias;;Em curso",
      ].join("\n"),
    );
    expect(file.rows[0]!.changes).toEqual([
      { field: "observação", before: "Fora da sede", after: "Apoio no distrito" },
    ]);
    expect(file.payload[0]).toMatchObject({ mark: "sim", note: "Apoio no distrito" });
    expect(file.rows[1]!.errors).toEqual(["a observação precisa da marca na mesma linha"]);
  });

  it("avisa quando a pessoa não é adulto", () => {
    const file = plan("frequencia-adultos.csv", "data;lançamento;pessoa;marca\n05/01/2026;CDE;Lia Lima;SIM");
    expect(file.rows[0]!.warnings).toEqual(["Lia Lima não é adulto: a marca não aparece na grade"]);
  });
});

describe("exportar e importar de volta", () => {
  it("dá tudo igual", () => {
    for (const [name, csv] of [
      ["frequencia-jovens.csv", youthAttendanceCsv(STATE)],
      ["frequencia-adultos.csv", adultAttendanceCsv(STATE)],
    ] as const) {
      const file = plan(name, csv);
      expect(file.rows.length).toBeGreaterThan(0);
      expect(file.rows.every((row) => row.action === "igual")).toBe(true);
    }
  });
});
