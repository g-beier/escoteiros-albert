import { shoot, test } from "./support";

test("entrar-no-gestao: Início", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 1000 });
  await page.goto("/");
  const attention = page.getByRole("region", { name: "Precisa de atenção" });
  await shoot(page, "geral/inicio", {
    around: [page.getByRole("search"), page.getByRole("button", { name: "Novo" }), attention],
    sources: ["app/(gestao)/page.tsx", "components/shell/home-list.tsx", "components/shell/global-search.tsx"],
  });
});

test("responder-previsao-de-presenca: grade de respostas", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 820, height: 900 });
  await page.goto("/presenca");
  const grid = page.getByRole("grid");
  const cell = grid.getByRole("gridcell", { name: /^Marina, .*Mutirão da sede/ });
  await cell.click();
  await shoot(page, "geral/presenca-respostas", {
    around: [page.getByRole("group", { name: /vai participar\?$/ }), grid],
    marks: [
      { at: cell, side: "start" },
      { at: page.getByRole("button", { name: /^Observação/ }), side: "right" },
    ],
    sources: ["components/associates/attendance/forecast-screen.tsx", "app/(gestao)/presenca/"],
  });
});

test("importar-e-exportar-dados: conferência do arquivo", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 1000 });
  await page.goto("/importar");
  await page.getByLabel("Arquivos CSV").setInputFiles({
    name: "pessoas.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "nome;nascimento;ramo\r\nLia Antunes;09/05/2016;lobinho\r\nMiguel Torres;21/11/2013;escoteiro\r\nNina Sales;03/02/2015;\r\n",
    ),
  });
  const file = page.locator("section").filter({ has: page.getByRole("heading", { name: /^pessoas\.csv/ }) });
  const send = page.getByRole("button", { name: /^Importar \d/ });
  await send.waitFor();
  await shoot(page, "geral/importar-conferencia", {
    around: [file, send],
    sources: ["components/shell/import-batch.tsx", "app/(gestao)/importar/"],
  });
});
