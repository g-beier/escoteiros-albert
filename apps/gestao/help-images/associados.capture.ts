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
