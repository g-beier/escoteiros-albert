import { expect, test } from "@playwright/test";
import { deleteUsers, findUser } from "./support/db";
import { chooseOption } from "./support/entries";
import { pageAs } from "./support/members";

// Gestão de usuários do grupo E2E: cadastrar, mudar papel e remover. O cadastrado tem e-mail único
// (e2e.convite.*) e é apagado de auth.users no fim, mesmo se o teste falhar no meio.
const invited = `e2e.convite.${Date.now().toString(36)}@example.org`;
test.afterAll(() => deleteUsers([invited]));

test("cadastrar, mudar papel e remover um usuário", async ({ page, browser }) => {
  const row = page.getByRole("row").filter({ hasText: invited });

  await test.step("cadastrar como Editor no Financeiro", async () => {
    await page.goto("/usuarios");
    await expect(page.getByRole("heading", { name: "Usuários" })).toBeVisible();
    await page.getByLabel("E-mail da conta Google").fill(invited);
    await chooseOption(page, "Papel no Financeiro", "Editor");
    await page.getByRole("button", { name: "Cadastrar" }).click();
    await expect(page.getByText(`${invited} cadastrado.`)).toBeVisible();
    await expect(row).toContainText("Ainda não entrou");
    await expect(row.getByRole("combobox", { name: `Papel no Financeiro de ${invited}` })).toContainText("Editor");
  });

  await test.step("mudar para Consulta no Financeiro, Colaborador no Inventário e Editor no Associados", async () => {
    await chooseOption(page, `Papel no Financeiro de ${invited}`, "Consulta", row);
    await chooseOption(page, `Papel no Inventário de ${invited}`, "Colaborador", row);
    await chooseOption(page, `Papel no Associados de ${invited}`, "Editor", row);
    await row.getByRole("button", { name: `Salvar acesso de ${invited}` }).click();
    await expect(page.getByText(`Acesso de ${invited} salvo.`)).toBeVisible();
    await expect(async () => {
      await page.reload();
      await expect(row.getByRole("combobox", { name: `Papel no Financeiro de ${invited}` })).toContainText("Consulta", {
        timeout: 2_000,
      });
      await expect(row.getByRole("combobox", { name: `Papel no Inventário de ${invited}` })).toContainText(
        "Colaborador",
        { timeout: 2_000 },
      );
      await expect(row.getByRole("combobox", { name: `Papel no Associados de ${invited}` })).toContainText("Editor", {
        timeout: 2_000,
      });
    }).toPass();
  });

  await test.step("ajustar permissões: tirar exportar leva importar, e mudar o papel não devolve", async () => {
    await row.getByRole("link", { name: `Permissões de ${invited}` }).click();
    await expect(page).toHaveURL(/\/usuarios\/[0-9a-f-]{36}$/);
    const box = (name: string) => page.getByRole("checkbox", { name });
    await expect(box("Importar dados")).toBeChecked();
    await box("Exportar dados").click();
    await expect(box("Importar dados")).not.toBeChecked();
    await page.getByRole("button", { name: "Salvar permissões" }).click();
    await expect(page.getByText("Permissões salvas.")).toBeVisible();
    await page.reload();
    await expect(box("Exportar dados")).not.toBeChecked();
    await expect(box("Marcar o Controle de dados")).toBeChecked();

    const theirs = await pageAs(browser, invited);
    expect((await theirs.goto("/importar"))?.status()).toBe(404);
    expect((await theirs.request.get("/importar/exportar")).status()).toBe(403);
    expect((await theirs.goto(page.url()))?.status()).toBe(404);
    await theirs.context().close();
    await page.goto("/usuarios");
  });

  await test.step("remover o acesso", async () => {
    await row.getByRole("button", { name: `Remover acesso de ${invited}` }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText(invited);
    await confirm.getByRole("button", { name: "Remover acesso" }).click();
    await expect(row).toHaveCount(0);
    // sem outro grupo, o cadastro fica bloqueado (o vínculo com o grupo some)
    await expect.poll(() => findUser(invited)?.banned).toBe(true);
  });
});

test("não oferece remover nem rebaixar a si mesmo", async ({ page }) => {
  await page.goto("/usuarios");
  const own = page.getByRole("row").filter({ hasText: "(você)" });
  await expect(own).toHaveCount(1);
  await expect(own.getByRole("button", { name: /^Remover acesso/ })).toHaveCount(0);
  await own.getByRole("link", { name: /^Permissões de/ }).click();
  await expect(page.getByRole("checkbox", { name: "Ajustar permissões" })).toBeDisabled();
});
