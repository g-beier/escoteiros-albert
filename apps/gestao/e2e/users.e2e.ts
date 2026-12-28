import { expect, test } from "@playwright/test";
import { deleteUsers, findUser, literal, psql } from "./support/db";
import { chooseOption } from "./support/entries";
import { pageAs } from "./support/members";

// Pessoas e modelos de permissões do grupo E2E: criar um modelo, cadastrar com ele, ajustar, ver quem pode, mudar e excluir
// o modelo e remover a pessoa. E-mail e modelo únicos, apagados no fim mesmo se o teste falhar no meio.
const stamp = Date.now().toString(36);
const invited = `e2e.convite.${stamp}@example.org`;
const preset = `E2E Recepção ${stamp}`;
test.afterAll(async () => {
  await deleteUsers([invited]);
  psql(`delete from public.permission_presets where name like ${literal(`${preset}%`)};`);
});

test("criar um modelo, cadastrar com ele, ajustar e remover", async ({ page, browser }) => {
  const row = page.getByRole("row").filter({ hasText: invited });
  const item = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: preset }) });
  const box = (name: string) => page.getByRole("checkbox", { name, exact: true });

  await test.step("criar o modelo: marcar traz a exigida", async () => {
    await page.goto("/usuarios");
    await page.getByRole("link", { name: "Modelos" }).click();
    await page.getByRole("link", { name: "Novo modelo" }).click();
    const save = page.getByRole("button", { name: "Salvar modelo" });
    await expect(save).toBeDisabled();
    await page.getByLabel("Nome", { exact: true }).fill(preset);
    await page.getByLabel("Descrição (opcional)").fill("Recebe as famílias");
    await box("Importar dados").click();
    await expect(box("Exportar dados")).toBeChecked();
    await box("Ver a lista").click();
    await save.click();
    await expect(page.getByText(`Modelo ${preset} salvo.`)).toBeVisible();
    await expect(page).toHaveURL(/\/usuarios\/modelos$/);
    await expect(item).toContainText("Recebe as famílias");
    await expect(item).toContainText("Associados: só vê · Gestão: 2 de 6");
  });

  await test.step("cadastrar com o modelo", async () => {
    await page.goto("/usuarios");
    await page.getByLabel("E-mail da conta Google").fill(invited);
    await chooseOption(page, "Modelo de permissões", preset);
    await page.getByRole("button", { name: "Cadastrar" }).click();
    await expect(page.getByText(`${invited} cadastrado.`)).toBeVisible();
    await expect(row).toContainText("Ainda não entrou");
    await expect(row).toContainText(preset);
  });

  await test.step("quem pode: só aparece quem tem a permissão", async () => {
    await page.goto("/usuarios?pode=dados:importar");
    await expect(row).toBeVisible();
    await page.goto("/usuarios?pode=acoes:ver");
    await expect(page.getByRole("row").filter({ hasText: "(você)" })).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  await test.step("encerrar as sessões da pessoa", async () => {
    const { id } = findUser(invited)!;
    psql(
      `insert into auth.sessions(id, user_id, expires_at) values (md5(${literal(invited)}) || md5('e2e'), '${id}', now() + interval '1 day');`,
    );
    await page.goto(`/usuarios/${id}`);
    await page.getByRole("button", { name: "Encerrar sessões" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Encerrar sessões" }).click();
    await expect(page.getByText(`Sessões de ${invited} encerradas.`)).toBeVisible();
    expect(psql(`select count(*) from auth.sessions where user_id = '${id}';`)).toBe("0");
  });

  await test.step("ajustar: tirar exportar leva importar, e o banco obedece", async () => {
    await page.goto("/usuarios");
    await row.getByRole("link", { name: `Permissões de ${invited}` }).click();
    await expect(page).toHaveURL(/\/usuarios\/[0-9a-f-]{36}$/);
    await expect(box("Importar dados")).toBeChecked();
    await box("Exportar dados").click();
    await expect(box("Importar dados")).not.toBeChecked();
    await expect(page.getByText("Vai perder ao salvar.")).toHaveCount(2);
    await page.getByRole("button", { name: "Salvar permissões" }).click();
    await expect(page.getByText("Permissões salvas.")).toBeVisible();
    await page.reload();
    await expect(box("Exportar dados")).not.toBeChecked();
    await expect(box("Ver a lista")).toBeChecked();

    const theirs = await pageAs(browser, invited);
    expect((await theirs.goto("/importar"))?.status()).toBe(404);
    expect((await theirs.request.get("/importar/exportar")).status()).toBe(403);
    for (const path of [page.url(), "/usuarios", "/usuarios/modelos", "/usuarios/modelos/novo"])
      expect((await theirs.goto(path))?.status(), path).toBe(404);
    await theirs.context().close();
  });

  await test.step("preencher com o modelo devolve a lista dele", async () => {
    await chooseOption(page, "Preencher com um modelo", preset);
    await expect(box("Importar dados")).toBeChecked();
    await expect(page.getByText("Vai ganhar ao salvar.")).toHaveCount(2);
    await expect(page.getByText("2 mudanças")).toBeVisible();
    await page.getByRole("button", { name: "Salvar permissões" }).click();
    await expect(page.getByText("Permissões salvas.")).toBeVisible();
  });

  await test.step("mudar e excluir o modelo não muda a pessoa", async () => {
    await page.goto("/usuarios/modelos");
    await item.getByRole("link", { name: preset }).click();
    await expect(page.getByLabel("Nome", { exact: true })).toHaveValue(preset);
    await box("Importar dados").click();
    await page.getByRole("button", { name: "Salvar modelo" }).click();
    await expect(item).toContainText("Gestão: 1 de 6");
    await item.getByRole("button", { name: `Excluir o modelo ${preset}` }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Excluir modelo" }).click();
    await expect(item).toHaveCount(0);
    await page.goto("/usuarios");
    await expect(row).toContainText("Gestão: 2 de 6");
    await expect(row).not.toContainText(preset);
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

test("ninguém remove a si nem tira de si a permissão de ajustar", async ({ page }) => {
  await page.goto("/usuarios");
  const own = page.getByRole("row").filter({ hasText: "(você)" });
  await expect(own).toHaveCount(1);
  await expect(own.getByRole("button", { name: /^Remover acesso/ })).toHaveCount(0);
  await own.getByRole("link", { name: /^Permissões de/ }).click();
  const manage = page.getByRole("checkbox", { name: "Ajustar permissões" });
  await expect(manage).toBeDisabled();
  await chooseOption(page, "Preencher com um modelo", "Comissão Fiscal");
  await expect(manage).toBeChecked();
});
