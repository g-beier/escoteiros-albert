import { expect } from "@playwright/test";
import { shoot, test } from "./support";

const CONTROL = ["components/associates/control-matrix.tsx", "components/associates/control-status-dialog.tsx"];
const ATTENDANCE = ["components/associates/attendance/", "app/(associados)/associados/frequencia/"];
const TRAINING = ["components/associates/training/", "app/(associados)/associados/formacao/"];
const LIFE = ["components/associates/life/", "app/(associados)/associados/vida-escoteira/"];

test("acompanhar-o-controle-de-dados: grade e célula aberta", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  // Comunicação recolhida: a grade cabe na tela
  await page.goto("/associados/controle?ocultar=comunicacao");
  const cell = page.getByRole("button", { name: /^Editar Ficha médica impressa, BENTO CARVALHO/ });
  await shoot(page, "associados/controle-grade", {
    around: [page.getByRole("region", { name: "Filtros" }), page.getByRole("row", { name: /FELIPE BASTOS/ })],
    marks: [
      { at: page.getByRole("link", { name: /pendência/ }), side: "right" },
      { at: page.getByRole("link", { name: "Métodos Educativos" }), side: "left" },
      { at: cell, side: "left" },
    ],
    sources: CONTROL,
  });
  await cell.click();
  const dialog = page.getByRole("dialog");
  await shoot(page, "associados/controle-celula", { around: [dialog], padding: 0, sources: CONTROL });
});

test("lancar-a-frequencia: chamada no celular e grades", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/associados/frequencia/jovens");
  await shoot(page, "associados/frequencia-jovens", {
    around: [
      page.getByText("GAEL PIRES").first(),
      page.getByText("Total no ano", { exact: true }),
      page.getByText(/Setas navegam/),
    ],
    sources: ATTENDANCE,
  });
  await page.goto("/associados/frequencia/adultos");
  await shoot(page, "associados/frequencia-adultos", {
    around: [
      page.getByText("Diretoria", { exact: true }).last(),
      page.getByText(/atividades realizadas/),
      page.getByText("MUTIRÃO").last(),
      page.getByText("10", { exact: true }).last(),
      page.getByText("Presentes", { exact: true }),
    ],
    sources: ATTENDANCE,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rapido/frequencia");
  await page.getByRole("checkbox", { name: "HELENA DUARTE" }).click();
  await shoot(page, "associados/frequencia-celular", {
    around: [page.getByRole("tablist", { name: "Seção" }), page.getByRole("button", { name: "Sem atividade" })],
    marks: [
      { at: page.getByRole("tab", { name: "Tropa Sênior" }), side: "right" },
      { at: page.getByRole("checkbox", { name: "Todos presentes" }), side: "left" },
      { at: page.getByRole("checkbox", { name: "HELENA DUARTE" }), side: "left" },
    ],
    sources: ["components/associates/attendance/", "app/(gestao)/rapido/frequencia/"],
  });
});

test("plano-de-formacao: trilha e previsão", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/associados/formacao/previsao");
  await shoot(page, "associados/formacao-previsao", {
    around: [page.getByText("O que fazer", { exact: true }), page.getByRole("row", { name: /RAFAEL NUNES/ })],
    marks: [
      {
        at: page
          .getByRole("row", { name: /Curso Intermediário/ })
          .getByRole("checkbox")
          .first(),
        side: "left",
      },
      {
        at: page
          .getByRole("row", { name: /Curso Intermediário/ })
          .getByRole("checkbox")
          .last(),
        side: "left",
      },
    ],
    sources: TRAINING,
  });
  await page.goto("/associados/formacao/adultos");
  await page.getByRole("button", { name: /Editar o plano de MARINA/ }).click();
  const track = page.getByRole("radiogroup", { name: "Escotista · Escoteiro" });
  await shoot(page, "associados/formacao-trilha", {
    around: [
      page.getByRole("dialog").getByText("Situação formativa", { exact: true }),
      page.getByRole("button", { name: "Remover Escotista · Escoteiro" }),
      track,
    ],
    sources: TRAINING,
  });
});

test("consultar-trajetoria-escoteira: faixas e linha do tempo", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.goto("/associados/vida-escoteira");
  await shoot(page, "associados/vida-faixas", {
    around: [
      page.getByText("Linhas do tempo", { exact: true }),
      page.getByText(/^\d+ pessoas$/),
      page.getByRole("link", { name: "ELISA FONTES" }),
    ],
    sources: LIFE,
  });
  await page.getByRole("link", { name: "JOANA TELES" }).click();
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(page.getByRole("region", { name: "Resumo da atividade" })).toBeVisible();
  await shoot(page, "associados/vida-pessoa", {
    around: [
      page.getByText("Promessa", { exact: true }).first(),
      page.getByRole("region", { name: "Resumo da atividade" }),
      page.getByText(/^Fim: Lobinho/),
    ],
    sources: LIFE,
  });
});

test("como-corrigir-ramo-secao-ou-equipe: seleção de vários", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 900, height: 700 });
  await page.goto("/associados?ramo=escoteiro");
  for (const name of ["ALICE MOREIRA", "BENTO CARVALHO", "CLARA SIQUEIRA"])
    await page.getByRole("checkbox", { name: `Selecionar ${name}` }).click();
  const change = page.getByRole("button", { name: "Alterar seção ou equipe" });
  await shoot(page, "associados/selecao-varios", {
    around: [page.getByRole("table"), change, page.getByText("Desligar", { exact: true })],
    marks: [
      { at: page.getByRole("checkbox", { name: "Selecionar CLARA SIQUEIRA" }), side: "right" },
      { at: change, side: "left" },
    ],
    sources: ["components/associates/bulk-edit.tsx", "app/(associados)/associados/page.tsx"],
  });
});

test("completar-historico-escoteiro: incluir período", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/associados/vida-escoteira");
  await page.getByRole("link", { name: "DAVI LACERDA" }).click();
  await page.getByRole("button", { name: "Incluir período" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Incluir período" });
  await dialog.getByLabel("Início").fill("2019-03-01");
  await dialog.getByLabel("Fim (opcional)").fill("2022-03-01");
  await shoot(page, "associados/vida-periodo", {
    around: [dialog],
    padding: 0,
    sources: ["components/associates/life/life-editors.tsx"],
  });
});

test("registrar-entrega-de-estrela: data da entrega", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto("/associados/vida-escoteira");
  await page.getByRole("button", { name: "Ações de DAVI LACERDA" }).click();
  await page.getByRole("menuitem", { name: "Registrar entrega…" }).click();
  await shoot(page, "associados/estrela-entrega", {
    around: [page.getByRole("dialog")],
    padding: 0,
    sources: ["components/associates/life/life-notices.tsx"],
  });
});

test("como-desligar-um-associado: data e motivo", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 860, height: 900 });
  await page.goto("/associados");
  await page.getByRole("link", { name: "GAEL PIRES" }).first().click();
  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Desligar" }).click();
  await page.getByRole("button", { name: "Mudou de cidade" }).click();
  const steps = page.getByRole("navigation", { name: "Passos do desligamento" });
  const access = page.getByText(/^Ao desligar, \d+ acesso/);
  await shoot(page, "associados/desligar-data", {
    around: [steps, page.getByRole("button", { name: "Continuar" })],
    marks: [
      { at: page.getByRole("button", { name: "Foi para outro grupo" }), side: "right" },
      { at: access, side: "end" },
    ],
    sources: ["components/associates/leave-wizard.tsx"],
  });
});

test("como-remover-os-acessos-de-quem-saiu: lista de acessos", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 860, height: 1000 });
  await page.goto("/associados/desligamento?pendentes=1");
  const drive = page.getByRole("region", { name: "Google Drive" });
  await shoot(page, "associados/remover-acessos", {
    around: [
      page.getByRole("heading", { name: "Remover acessos", level: 2 }),
      page.getByRole("region", { name: "Login no Paxtu" }),
      drive,
    ],
    marks: [
      { at: drive.getByRole("link", { name: /^Abrir/ }), side: "left" },
      { at: drive.getByRole("button", { name: /^Marcar removido/ }), side: "left" },
    ],
    sources: ["components/associates/leave-wizard.tsx"],
  });
});
