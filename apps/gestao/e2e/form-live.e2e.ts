import { expect, test } from "@playwright/test";

// Validação enquanto a pessoa preenche (ActionForm): nada é gravado aqui, o diálogo só é aberto e corrigido.
test("evento: erros aparecem ao preencher, no campo certo, e somem ao corrigir", async ({ page }) => {
  await page.goto("/acoes/eventos");
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  const short = dialog.getByLabel("Nome curto");
  const title = dialog.getByLabel("Nome do evento");

  await test.step("passar por um obrigatório sem mexer não acusa", async () => {
    await title.focus();
    await page.keyboard.press("Tab");
    await page.waitForTimeout(1_000);
    await expect(dialog.locator("[data-issue]")).toHaveCount(0);
  });

  await test.step("limite: contador só perto dele, texto inteiro e erro que some ao corrigir", async () => {
    await short.fill("Acampamento");
    await expect(dialog.locator("[data-counter]")).toHaveCount(0);
    await short.fill("Acampamento de Grupo");
    await expect(dialog.locator("[data-counter]")).toHaveText("20/24");
    await expect(short).not.toHaveAttribute("aria-invalid", "true");
    await short.fill("Acampamento de Grupo 2027!!!");
    await expect(short).toHaveValue("Acampamento de Grupo 2027!!!");
    await expect(short).toHaveAttribute("aria-invalid", "true");
    await expect(dialog.getByText("4 caracteres a mais: o limite é 24.")).toBeVisible();
    await short.fill("AGG");
    await expect(short).not.toHaveAttribute("aria-invalid", "true");
    await expect(dialog.locator("[data-issue]")).toHaveCount(0);
  });

  await test.step("fim antes do início acusa sem salvar", async () => {
    await dialog.getByLabel("Data (ou início)").fill("2027-04-10");
    await dialog.getByLabel("Fim (se mais de um dia)").fill("2027-04-09");
    await expect(dialog.getByText("O fim não pode ser antes do início.")).toBeVisible();
    await dialog.getByLabel("Fim (se mais de um dia)").fill("2027-04-11");
    await expect(dialog.locator("[data-issue]")).toHaveCount(0);
  });

  await test.step("salvar mostra todos os que faltam e leva ao primeiro", async () => {
    await dialog.getByRole("button", { name: "Data alternativa", exact: true }).click();
    await dialog.getByRole("button", { name: "Cadastrar evento" }).click();
    await expect(title).toBeFocused();
    await expect(dialog.locator("[data-issue]")).toHaveText([
      "Dê um nome ao evento.",
      "Informe a data ou remova a linha.",
      "Dê um nome ao acompanhamento.",
      "Escolha um responsável ou marque “a definir”.",
    ]);
    const responsible = dialog.getByRole("combobox", { name: "Responsáveis" });
    await expect(responsible).toHaveAttribute("aria-invalid", "true");
    await dialog.getByRole("checkbox", { name: "Responsáveis a definir" }).click();
    await expect(responsible).not.toHaveAttribute("aria-invalid", "true");
    await dialog.getByRole("button", { name: "Remover data alternativa 1" }).click();
    await expect(dialog.locator("[data-issue]")).toHaveCount(2);
  });

  await test.step("nome comprido sem nome curto sugere, sem impedir", async () => {
    await short.fill("");
    await title.fill("Acampamento Geral de Grupo 2027");
    await expect(dialog.getByText("O nome do evento tem 31 caracteres.")).toBeVisible();
    await expect(short).not.toHaveAttribute("aria-invalid", "true");
  });
});
