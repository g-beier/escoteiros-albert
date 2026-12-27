import type { Page } from "@playwright/test";
import { shoot, test } from "./support";

const DIALOG = [
  "components/tasks/event-dialog.tsx",
  "components/tasks/task-dialog.tsx",
  "components/tasks/kind-choice.tsx",
];

async function openNew(page: Page, path: string) {
  await page.setViewportSize({ width: 900, height: 1500 });
  await page.goto(path);
  await page.getByRole("button", { name: "Novo", exact: true }).first().click();
  return page.getByRole("dialog", { name: "Novo cadastro" });
}

test("cadastrar-um-evento: formulário", async ({ signIn }) => {
  const page = await signIn("editora");
  const dialog = await openNew(page, "/acoes/eventos");
  await dialog.getByLabel("Nome do evento").fill("Acantonamento da Alcateia");
  await dialog.getByLabel("Data (ou início)").fill("2027-08-21");
  await dialog.getByLabel("Fim (se mais de um dia)").fill("2027-08-22");
  await dialog.getByRole("checkbox", { name: "Data a definir" }).click();
  await shoot(page, "acoes/evento-formulario", {
    around: [dialog],
    marks: [
      { at: dialog.getByRole("checkbox", { name: "Data a definir" }), side: "left" },
      { at: dialog.getByRole("button", { name: "Data alternativa" }), side: "right" },
      { at: dialog.getByText("Acompanhar a preparação mês a mês"), side: "right" },
    ],
    padding: 0,
    sources: DIALOG,
  });
});

test("cadastrar-uma-acao: ação contínua", async ({ signIn }) => {
  const page = await signIn("editora");
  const dialog = await openNew(page, "/acoes/mes");
  await dialog.getByRole("radio", { name: /^Contínua/ }).click();
  await dialog.getByLabel("Descrição da ação").fill("Conferir a caixa de primeiros socorros");
  await shoot(page, "acoes/acao-formulario", {
    around: [dialog],
    marks: [
      { at: dialog.getByText("Contínua", { exact: true }), side: "right" },
      { at: dialog.getByText("Meses da obrigação"), side: "right" },
      { at: dialog.getByText("Acompanhar por", { exact: true }), side: "right" },
    ],
    padding: 0,
    sources: DIALOG,
  });
});

test("revisar-e-confirmar-acoes: as duas listas", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 860, height: 900 });
  await page.goto("/acoes/revisar");
  const review = page.getByRole("region", { name: "Para revisar" });
  await review.getByRole("checkbox", { name: /^Renovar o seguro/ }).click();
  await shoot(page, "acoes/revisar-listas", {
    around: [page.getByRole("region", { name: "A confirmar" }), review],
    marks: [
      { at: page.getByRole("button", { name: "Realizado" }), side: "left" },
      { at: page.getByRole("button", { name: "Aceitar" }), side: "left" },
      { at: page.getByRole("link", { name: "Corrigir" }), side: "left" },
    ],
    sources: ["components/tasks/review-list.tsx", "app/(acoes)/acoes/revisar/"],
  });
});

test("preparar-o-plano-do-ano: meses do plano", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 900, height: 1500 });
  await page.goto("/acoes/configuracoes/plano");
  const row = (month: string) => page.getByRole("row", { name: new RegExp(`^${month}`, "i") });
  await shoot(page, "acoes/plano-meses", {
    around: [page.getByRole("heading", { name: "Meses do plano" }), row("junho")],
    sources: ["components/tasks/settings/", "app/(acoes)/acoes/configuracoes/plano/"],
  });
});
