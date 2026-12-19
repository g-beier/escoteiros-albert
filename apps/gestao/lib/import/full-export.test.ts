import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONTROL_STATUS_CHOICES } from "@/lib/import/contract";
import { COVERAGE, GROUP_SCOPE, schemaTables } from "@/lib/import/coverage";
import {
  attendanceConfigCsv,
  controlCell,
  controlsCsv,
  feeConfigCsv,
  lifeCsv,
  movementsCsv,
} from "@/lib/import/export";
import { planBatch } from "@/lib/import/plan";
import { readImportFile } from "@/lib/import/read";
import {
  EMPTY_ATTENDANCE,
  EMPTY_STATE,
  type ImportState,
  type StatePerson,
  type StateStatus,
} from "@/lib/import/state";
import { parseControlCell } from "@/lib/import/values";

// "Exportar tudo" leva tudo: lista de cobertura em dia com o schema e os arquivos que completaram a ida e volta
// (movimentacoes, frequencia-config, registro em mensalidades-config, origem dos períodos, controle completo).

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const person = (n: number, over: Partial<StatePerson> = {}): StatePerson => ({
  id: id(n),
  name: `Pessoa ${n}`,
  nickname: null,
  birth: null,
  branch: "lobinho",
  sectionId: null,
  patrolId: null,
  registration: "definitivo",
  joined: null,
  promise: null,
  active: true,
  left: null,
  notes: null,
  ...over,
});

const plan = (name: string, text: string, state: ImportState) =>
  planBatch([readImportFile(name, text).file!], state, { filhotes: false, today: "2026-12-10" }).files[0]!;

describe("lista de cobertura (lib/import/coverage.ts)", () => {
  const schema = fs.readFileSync(path.join(__dirname, "..", "..", "db", "init", "schema.sql"), "utf8");
  const tables = schemaTables(schema);

  it("classifica toda tabela do schema, e só elas", () => {
    expect(tables.length).toBeGreaterThan(50);
    expect(tables.filter((table) => !COVERAGE[table])).toEqual([]);
    expect(Object.keys(COVERAGE).filter((table) => !tables.includes(table))).toEqual([]);
  });

  it("acha o grupo das tabelas sem group_id pela tabela mãe", () => {
    for (const [table, scope] of Object.entries(GROUP_SCOPE)) {
      expect(tables).toContain(table);
      expect(tables).toContain(scope.parent);
    }
  });
});

describe("célula do controle: ida e volta", () => {
  const status = (over: Partial<StateStatus>): StateStatus => ({
    associateId: id(1),
    relativeId: null,
    itemId: "i1",
    status: "ok",
    statusDate: null,
    validUntil: null,
    year: null,
    note: null,
    ...over,
  });
  const cases: [string, Partial<StateStatus>][] = [
    ["situacao", { status: "ok", validUntil: "2027-06-30" }],
    ["situacao", { status: "ok", statusDate: "2026-03-01", validUntil: "2027-03-01" }],
    ["situacao", { status: "pendente", statusDate: "2026-12-06" }],
    ["situacao", { status: "a_remover", statusDate: "2026-12-06", note: "saiu" }],
    ["ano", { status: "ok", year: 2026 }],
    ["ano", { status: "ok", year: 2026, statusDate: "2026-12-06" }],
    ["data", { status: "ok", validUntil: "2027-01-31" }],
    ["data", { status: "ok", validUntil: "2027-01-31", statusDate: "2026-01-31" }],
    ["data", { status: "desatualizado" }],
    ["data_registro", { status: "ok", statusDate: "2026-02-01" }],
    ["data_etapa", { status: "pendente", statusDate: "2026-03-10" }],
    ["data_etapa", { status: "ok", statusDate: "2026-03-10" }],
  ];
  it.each(cases)("%s %j volta igual", (valueKind, over) => {
    const original = status(over);
    const parsed = parseControlCell(controlCell(original, valueKind), valueKind, CONTROL_STATUS_CHOICES);
    expect(parsed.error).toBeUndefined();
    const value = parsed.value!;
    expect(value.status ?? "ok").toBe(original.status);
    expect(value.statusDate ?? null).toBe(original.statusDate);
    expect(value.validUntil ?? null).toBe(original.validUntil);
    expect(value.year ?? null).toBe(original.year);
    expect(value.note ?? null).toBe(original.note);
  });

  it("lê a forma completa e o vazio", () => {
    expect(parseControlCell("OK em 01/02/2026 até 01/02/2027", "situacao", CONTROL_STATUS_CHOICES).value).toEqual({
      status: "ok",
      statusDate: "2026-02-01",
      validUntil: "2027-02-01",
    });
    expect(parseControlCell("ok 2025 em 05/01/2026", "ano", CONTROL_STATUS_CHOICES).value).toEqual({
      status: "ok",
      year: 2025,
      statusDate: "2026-01-05",
    });
    expect(parseControlCell("vazio", "data", CONTROL_STATUS_CHOICES).value).toEqual({ clear: true });
    expect(parseControlCell("talvez em 01/02/2026", "situacao", CONTROL_STATUS_CHOICES).error).toBeDefined();
  });

  it("exporta quem saiu e marca vazio onde o cadastro criaria a situação inicial", () => {
    const state: ImportState = {
      ...EMPTY_STATE,
      people: [person(1, { branch: "adulto", active: false, name: "Ana Dias" })],
      items: [
        {
          id: "i1",
          name: "Ficha",
          directorate: "administrativa",
          kind: "documento",
          valueKind: "situacao",
          validityMonths: null,
          removeOnLeave: true,
          removalHint: null,
          removalUrl: null,
          audiences: { adulto: "pendente" },
          position: 1,
          active: true,
        },
      ] as ImportState["items"],
    };
    const text = controlsCsv(state);
    expect(text).toContain("Ana Dias");
    expect(text).toContain(";vazio");
    const file = plan("controle.csv", text, state);
    // pessoa do app sem situação: nada a apagar
    expect(file.payload).toEqual([]);
  });
});

describe("movimentacoes.csv", () => {
  const state: ImportState = {
    ...EMPTY_STATE,
    people: [person(1, { name: "Bruno Lima", active: false })],
    movements: [
      { associateId: id(1), date: "2022-03-05", kind: "entrada", reason: null },
      { associateId: id(1), date: "2025-12-20", kind: "saida", reason: "Mudou de cidade" },
    ],
  };

  it("exporta e reimporta igual", () => {
    const file = plan("movimentacoes.csv", movementsCsv(state), state);
    expect(file.rows.map((row) => row.action)).toEqual(["igual", "igual"]);
    expect(file.payload).toEqual([]);
  });

  it("substitui as da pessoa e confere a alternância", () => {
    const text = movementsCsv(state).trimEnd() + `\n${id(1)};Bruno Lima;;07/02/2026;entrada;Voltou\n`;
    const file = plan("movimentacoes.csv", text, state);
    expect(file.payload).toEqual([
      expect.objectContaining({
        personId: id(1),
        movements: [
          { date: "2022-03-05", kind: "entrada", reason: null },
          { date: "2025-12-20", kind: "saida", reason: "Mudou de cidade" },
          { date: "2026-02-07", kind: "entrada", reason: "Voltou" },
        ],
      }),
    ]);
    const bad = plan(
      "movimentacoes.csv",
      "pessoa id;pessoa;data;tipo\n" + `${id(1)};Bruno Lima;05/03/2022;saída\n`,
      state,
    );
    expect(bad.rows[0]!.errors).toContain("a primeira linha da pessoa é uma entrada");
  });
});

describe("frequencia-config.csv", () => {
  const state: ImportState = {
    ...EMPTY_STATE,
    attendance: {
      ...EMPTY_ATTENDANCE,
      periods: [{ year: 2026, starts: "2026-02-07", ends: "2026-12-12" }],
      highlight: 70,
    },
  };

  it("exporta e reimporta igual", () => {
    const text = attendanceConfigCsv(state);
    expect(text).toContain("07/02/2026");
    const file = plan("frequencia-config.csv", text, state);
    expect(file.rows.map((row) => row.action)).toEqual(["igual"]);
  });

  it("grava período e destaque; confere as datas do ano", () => {
    const file = plan(
      "frequencia-config.csv",
      "ano;primeiro sábado;último sábado;destaque adultos\n2027;06/02/2027;11/12/2027;80\n2028;05/02/2027;;\n",
      state,
    );
    expect(file.payload).toEqual([{ line: 2, year: 2027, starts: "2027-02-06", ends: "2027-12-11", highlight: 80 }]);
    expect(file.rows[1]!.errors).toEqual(["informe o primeiro e o último sábado"]);
  });
});

describe("mensalidades-config.csv: registro", () => {
  const state: ImportState = {
    ...EMPTY_STATE,
    finance: {
      categories: [
        { id: "c1", code: "1", name: "Receitas", kind: "receita", active: true },
        { id: "c12", code: "1.2", name: "Registro", kind: "receita", active: true },
        { id: "c2", code: "2", name: "Despesas", kind: "despesa", active: true },
        { id: "c21", code: "2.1", name: "Registro UEB", kind: "despesa", active: true },
      ],
      accounts: [],
      paymentMethods: [],
      entries: [],
      fees: {
        settings: null,
        registration: { amount: 9500, expenseCategoryId: "c21", incomeCategoryId: "c12" },
        years: [
          { year: 2026, monthly: 5000, annualDiscount: 0, annualDeadline: null, siblingDiscount: 0, siblingFrom: 2 },
        ],
        prices: [],
        exemptions: [],
        adultPayers: [],
        records: [],
      },
    },
  };

  it("exporta e reimporta igual", () => {
    const text = feeConfigCsv(state.finance.fees!, null, { expense: "2.1", income: "1.2" });
    expect(text).toContain("95,00");
    const file = plan("mensalidades-config.csv", text, state);
    expect(file.rows.map((row) => row.action)).toEqual(["igual"]);
  });

  it("muda o registro com as rubricas pelo código", () => {
    const file = plan(
      "mensalidades-config.csv",
      "ano;registro valor;registro rubrica despesa;registro rubrica receita\n2026;100,00;2.1;1.2\n",
      state,
    );
    expect(file.payload[0]).toMatchObject({ registration: { amount: 10000, expense_id: "c21", income_id: "c12" } });
    const wrong = plan("mensalidades-config.csv", "ano;registro rubrica despesa\n2026;1.2\n", state);
    expect(wrong.rows[0]!.errors.join()).toContain("não é de despesa");
  });
});

describe("vida-escoteira.csv: origem do período", () => {
  it("leva a origem e a compara só quando a coluna vem", () => {
    const state: ImportState = {
      ...EMPTY_STATE,
      people: [person(1, { name: "Bruno Lima" })],
      life: {
        periods: [
          {
            associateId: id(1),
            branch: "lobinho",
            started: "2020-02-01",
            ended: null,
            place: null,
            source: "automatico",
          },
        ],
        exclusions: [],
        events: [],
        stars: [],
        notes: {},
      },
    };
    const text = lifeCsv(state);
    expect(text).toContain("automático");
    expect(plan("vida-escoteira.csv", text, state).rows[0]!.action).toBe("igual");
    const changed = plan("vida-escoteira.csv", text.replace("automático", "manual"), state);
    expect(changed.payload[0]).toMatchObject({ periods: [expect.objectContaining({ source: "manual" })] });
    const without = plan(
      "vida-escoteira.csv",
      `pessoa id;pessoa;tipo;ramo;início\n${id(1)};Bruno Lima;período;lobinho;02/2020\n`,
      state,
    );
    expect(without.rows[0]!.action).toBe("igual");
  });
});
