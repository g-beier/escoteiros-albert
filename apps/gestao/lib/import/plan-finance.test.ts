import { describe, expect, it } from "vitest";
import { findCategory, planBatch } from "@/lib/import/plan";
import { readImportFile } from "@/lib/import/read";
import { EMPTY_STATE, type ImportState, type StateCategory } from "@/lib/import/state";

const categories: StateCategory[] = [
  { id: "c1", code: "1", name: "Receitas", kind: "receita", active: true },
  { id: "c11", code: "1.1", name: "Mensalidades", kind: "receita", active: true },
  { id: "c262", code: "2.6.2", name: "Ingredientes", kind: "despesa", active: true },
  { id: "c252", code: "2.5.2", name: "Ingredientes", kind: "despesa", active: true },
  { id: "c264", code: "2.6.4", name: "Descartáveis", kind: "despesa", active: true },
  { id: "c9", code: "2.9", name: "Antiga", kind: "despesa", active: false },
];
const state: ImportState = {
  ...EMPTY_STATE,
  people: [
    {
      id: "p1",
      name: "Ana Souza",
      nickname: null,
      birth: "2015-05-14",
      branch: "lobinho",
      sectionId: null,
      patrolId: null,
      registration: "definitivo",
      joined: null,
      promise: null,
      active: true,
      left: null,
      notes: null,
    },
  ],
  finance: {
    categories,
    accounts: [
      { id: "a1", name: "Mercado Pago", active: true },
      { id: "a2", name: "Velha", active: false },
    ],
    paymentMethods: [
      { id: "m1", name: "PIX", active: true },
      { id: "m2", name: "Dinheiro", active: true },
    ],
    entries: [
      {
        id: "e1000000-0000-0000-0000-000000000000",
        date: "2026-03-10",
        account: "Mercado Pago",
        name: "Mensalidade",
        total: 3000,
      },
    ],
  },
};

const HEADER =
  "id;lançamento;data;histórico;conta;forma de pagamento;documento;pasta;valor;rubrica;descrição;associado;observação";
const plan = (lines: string[], current = state) =>
  planBatch([readImportFile("lancamentos.csv", [HEADER, ...lines].join("\n")).file!], current, {
    filhotes: false,
    today: "2026-11-25",
  });

describe("findCategory", () => {
  it("acha pelo código (com ponto e nome) e avisa se o nome difere", () => {
    expect(findCategory(categories, "1.1").category?.id).toBe("c11");
    expect(findCategory(categories, "1.1. Mensalidades")).toEqual({ category: categories[1] });
    expect(findCategory(categories, "1.1 Mensalidade de março").warning).toContain('no app o nome é "Mensalidades"');
    expect(findCategory(categories, "3.1 Caixinhas").error).toBe("rubrica 3.1 não existe no app");
  });
  it("pelo nome só quando é único", () => {
    expect(findCategory(categories, "descartaveis").category?.id).toBe("c264");
    expect(findCategory(categories, "Ingredientes").error).toContain("use o código");
  });
});

describe("lancamentos.csv", () => {
  it("mapeia todos os rateios da mesma rubrica para a rubrica escolhida no catálogo", () => {
    const csv = [
      HEADER,
      ";feira;12/03/2026;Feira;Caixa;Dinheiro;;;40,00;Compras da Feira;Legumes;;",
      ";feira;12/03/2026;Feira;Caixa;Dinheiro;;;12,50;compras da feira;Copos;;",
    ].join("\n");
    const file = readImportFile("lancamentos.csv", csv).file!;
    const options = { filhotes: false, today: "2026-11-25" };
    const remap = (id: string) =>
      planBatch([file], state, {
        ...options,
        categoryChoices: { "compras da feira": id },
      }).files[0]!;
    expect(remap("c262").payload[0]).toMatchObject({
      total_cents: -5250,
      splits: [
        { category_id: "c262", amount_cents: -4000 },
        { category_id: "c262", amount_cents: -1250 },
      ],
    });
    expect(remap("inexistente").rows[0]?.errors.join(" ")).toContain("não existe no app");
    expect(remap("c9").rows[0]?.errors.join(" ")).toContain("está inativa");
  });

  it("sinal pela rubrica, rateios juntos por `lançamento`, conta e forma novas", () => {
    const result = plan([
      ";;10/03/2026;Mensalidade;Mercado Pago;PIX;;não;30,00;1.1;;Ana Souza;",
      ";feira;12/03/2026;Feira;Caixa;Dinheiro;NF 1;sim;40,00;2.6.2;Legumes;;",
      ";feira;12/03/2026;Feira;Caixa;Dinheiro;NF 2;não;12,50;2.6.4;Copos;;",
      ";;13/03/2026;Doação;Cora;Maquininha;;;100,00;1;;Fulano de Tal;",
    ]);
    expect(result.errors).toEqual([]);
    const file = result.files[0]!;
    expect(file.rows.map((row) => row.action)).toEqual(["igual", "nova", "nova"]);
    expect(file.creations).toEqual(['Nova conta "Caixa"', 'Nova conta "Cora"', 'Nova forma de pagamento "Maquininha"']);
    expect(file.payload[0]).toMatchObject({
      date: "2026-03-12",
      name: "Feira",
      account: "Caixa",
      payment_method: "Dinheiro",
      total_cents: -5250,
      splits: [
        { category_id: "c262", amount_cents: -4000, description: "Legumes", document: "NF 1", document_filed: true },
        { category_id: "c264", amount_cents: -1250, description: "Copos", document: "NF 2", document_filed: false },
      ],
    });
    expect(file.rows[2]!.warnings).toEqual(['associado "Fulano de Tal" não encontrado: o nome vai para a observação']);
    expect(file.payload[1]).toMatchObject({
      total_cents: 10000,
      notes: "Associado na planilha: Fulano de Tal",
      splits: [{ amount_cents: 10000, description: "Doação" }],
    });
  });

  it("lançamentos iguais no mesmo dia contam um a um; o id identifica", () => {
    const twice = ";;10/03/2026;Mensalidade;Mercado Pago;PIX;;;30,00;1.1;;Ana Souza;";
    expect(plan([twice, twice]).files[0]!.rows.map((row) => row.action)).toEqual(["igual", "nova"]);
    expect(
      plan(["e1000000-0000-0000-0000-000000000000;;10/03/2026;Xis;;;;;30,00;1.1;;;"]).files[0]!.rows[0]!.action,
    ).toBe("igual");
  });

  it("erros: rubrica inexistente, inativa ou ambígua, conta inativa, linhas do mesmo lançamento divergentes, faltando conta", () => {
    const rows = plan([
      ";;10/03/2026;Xis;Mercado Pago;PIX;;;5,00;3.1 Caixinhas;;;",
      ";;10/03/2026;Xis;Mercado Pago;PIX;;;5,00;2.9;;;",
      ";;10/03/2026;Xis;Mercado Pago;PIX;;;5,00;Ingredientes;;;",
      ";;10/03/2026;Xis;Velha;PIX;;;5,00;1.1;;;",
      ";g;10/03/2026;Xis;Mercado Pago;PIX;;;5,00;1.1;;;",
      ";g;11/03/2026;Xis;Mercado Pago;PIX;;;5,00;1.1;;;",
      ";;10/03/2026;Xis;;PIX;;;5,00;1.1;;;",
    ]).files[0]!.rows;
    expect(rows.map((row) => row.errors[0])).toEqual([
      "rubrica 3.1 não existe no app",
      "rubrica 2.9 Antiga está inativa",
      expect.stringContaining("use o código"),
      "a conta Velha está inativa",
      "linha 7: data diferente da linha 6 (o lançamento é um só)",
      "conta é obrigatória para criar o lançamento",
    ]);
  });
});

describe("exportar e reimportar o Financeiro inteiro", () => {
  const P1 = "00000000-0000-4000-8000-0000000000a1";
  const DEBT_FEE = "00000000-0000-4000-8000-0000000000d1";
  const DEBT_LINE = "00000000-0000-4000-8000-0000000000d2";
  const ENTRY = "00000000-0000-4000-8000-0000000000e1";
  const PAY = "00000000-0000-4000-8000-0000000000e2";
  const cited = { person_id: P1, person: "Ana Souza", birth_date: "2015-05-14" };
  const entryBase = {
    entry_date: "2026-04-15",
    account: "Conta Nova",
    payment_method: "Forma Nova",
    document: null,
    document_filed: false,
    category_code: "1.2",
    category_name: "Lojinha",
    associate: "Ana Souza",
    associate_id: P1,
    notes: null,
    debt_id: null,
    pays_debt: null,
    fee_months: null,
    is_debt: false,
  };

  async function files() {
    const ex = await import("@/lib/import/export");
    return {
      "rubricas.csv": ex.categoriesCsv([
        { code: "1.1", name: "Mensalidades", ledger_code: null, sells_items: false, donation: false, active: true },
        { code: "1.2", name: "Lojinha", ledger_code: null, sells_items: false, donation: false, active: false },
      ]),
      "contas.csv": ex.accountsCsv([
        {
          name: "Conta Nova",
          kind: "poupanca",
          bank: "Banco",
          branch: null,
          number: null,
          opening_balance_cents: -1500,
          opening_date: "2026-01-01",
          ledger_code: null,
          active: false,
        },
      ]),
      "formas-pagamento.csv": ex.paymentMethodsCsv([
        { name: "Forma Nova", default_account: "Conta Nova", active: true },
      ]),
      "mensalidades-config.csv": ex.feeConfigCsv(
        {
          settings: { dueRule: "dia_fixo", dueDay: 10, categoryId: "c11" },
          years: [
            {
              year: 2026,
              monthly: 5000,
              annualDiscount: 10,
              annualDeadline: null,
              siblingDiscount: 12.5,
              siblingFrom: 2,
            },
          ],
          prices: [],
          exemptions: [],
          adultPayers: [],
          records: [],
        },
        "1.1",
      ),
      "mensalidades-associados.csv": ex.feePeopleCsv([
        { ...cited, year: 2026, price_cents: 4000, price_reason: "Combinado", exemption: null, adult_pays: false },
      ]),
      "mensalidades.csv": ex.feeRecordsCsv([
        { ...cited, year: 2026, month: 4, status: "nao_pago", note: "Depois" },
        { ...cited, year: 2026, month: 5, status: "pago", note: null },
      ]),
      "dividas.csv": ex.debtsCsv([
        {
          ...cited,
          id: DEBT_FEE,
          debt_date: "2026-04-01",
          category_code: "1.1",
          amount_cents: 4000,
          description: "Mensalidade abr./2026",
          fee_month: "2026-04-01",
          agreement: "Em 2 vezes",
        },
      ]),
      "lancamentos.csv": ex.entriesCsv([
        { ...entryBase, entry_id: ENTRY, name: "Venda", amount_cents: 1000, description: "Boné", split_count: 2 },
        {
          ...entryBase,
          entry_id: ENTRY,
          name: "Venda",
          amount_cents: 2000,
          description: "Boné fiado",
          split_count: 2,
          is_debt: true,
          debt_id: DEBT_LINE,
        },
        {
          ...entryBase,
          entry_id: PAY,
          entry_date: "2026-04-20",
          name: "Pagamentos",
          amount_cents: 4000,
          category_code: "1.1",
          category_name: "Mensalidades",
          description: "Abril",
          split_count: 3,
          pays_debt: DEBT_FEE,
        },
        {
          ...entryBase,
          entry_id: PAY,
          entry_date: "2026-04-20",
          name: "Pagamentos",
          amount_cents: 2000,
          description: "Boné pago",
          split_count: 3,
          pays_debt: DEBT_LINE,
        },
        {
          ...entryBase,
          entry_id: PAY,
          entry_date: "2026-04-20",
          name: "Pagamentos",
          amount_cents: 4000,
          category_code: "1.1",
          category_name: "Mensalidades",
          description: "Maio",
          split_count: 3,
          fee_months: ["2026-05-01"],
        },
      ]),
    };
  }

  const fresh: ImportState = {
    ...state,
    people: [{ ...state.people[0]!, id: P1 }],
    finance: {
      categories: [
        { id: "c1", code: "1", name: "Receitas", kind: "receita", active: true },
        { id: "c11", code: "1.1", name: "Mensalidades", kind: "receita", active: true, parentId: "c1", position: 0 },
      ],
      accounts: [],
      paymentMethods: [],
      entries: [],
    },
  };

  it("num banco novo: cria tudo, com os ids e as referências entre arquivos", async () => {
    const all = await files();
    const result = planBatch(
      Object.entries(all).map(([name, text]) => readImportFile(name, text).file!),
      fresh,
      { filhotes: false, today: "2026-11-25" },
    );
    expect(result.errors).toEqual([]);
    for (const file of result.files)
      expect(file.rows.map((row) => [file.name, row.line, row.errors])).toEqual(
        file.rows.map((row) => [file.name, row.line, []]),
      );
    const byName = Object.fromEntries(result.files.map((file) => [file.name, file]));
    expect(byName["rubricas.csv"]!.payload).toEqual([
      expect.objectContaining({ key: "n:1.2", parent: "c1", position: 1, name: "Lojinha", active: false }),
    ]);
    expect(byName["contas.csv"]!.payload[0]).toMatchObject({ kind: "poupanca", openingBalance: -1500, active: false });
    expect(byName["dividas.csv"]!.payload[0]).toMatchObject({
      presetId: DEBT_FEE,
      feeMonth: "2026-04-01",
      agreement: "Em 2 vezes",
    });
    const entries = byName["lancamentos.csv"]!.payload;
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ presetId: ENTRY, total_cents: 1000, account: "Conta Nova" });
    expect(entries[0]!.splits).toEqual([
      expect.objectContaining({ category_code: "1.2", amount_cents: 1000, personId: P1 }),
      expect.objectContaining({ kind: "divida", amount_cents: 2000, presetDebtId: DEBT_LINE }),
    ]);
    expect(entries[1]!.splits).toEqual([
      expect.objectContaining({ category_id: "c11", debt_id: DEBT_FEE }),
      expect.objectContaining({ category_code: "1.2", debt_id: DEBT_LINE }),
      expect.objectContaining({ fees: ["2026-05-01"] }),
    ]);
  });

  it("dívida e mês que o arquivo não traz são erro", async () => {
    const all = await files();
    const result = planBatch(
      [readImportFile("lancamentos.csv", all["lancamentos.csv"]).file!],
      {
        ...fresh,
        finance: {
          ...fresh.finance,
          categories: [
            ...fresh.finance.categories,
            { id: "c12", code: "1.2", name: "Lojinha", kind: "receita", active: true },
          ],
          accounts: [{ id: "a", name: "Conta Nova", active: true }],
          paymentMethods: [{ id: "m", name: "Forma Nova", active: true }],
        },
      },
      { filhotes: false, today: "2026-11-25" },
    );
    expect(result.files[0]!.rows[1]!.errors).toEqual([expect.stringContaining(`dívida ${DEBT_FEE} não existe`)]);
  });
});
