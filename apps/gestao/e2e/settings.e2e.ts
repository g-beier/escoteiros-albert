import { expect, test } from "@playwright/test";
import { psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, uniqueName } from "./support/entries";

// Configurações: cadastros que as outras telas leem (contas, formas de pagamento). Associados: e2e/associates.e2e.ts.
// Tudo com nomes únicos, removido no fim direto no banco (nada disso tem lançamento).
const account = uniqueName("Conta");
const method = uniqueName("Forma");
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;

test.afterAll(() => {
  psql(`
    delete from public.payment_methods where group_id = ${group} and name like ${literal(`${method}%`)};
    delete from public.accounts where group_id = ${group} and name like ${literal(`${account}%`)};
  `);
});

test("contas: cadastrar, editar, inativar e excluir", async ({ page }) => {
  await page.goto("/financeiro/configuracoes");
  await expect(page).toHaveURL(/\/financeiro\/configuracoes\/contas$/);
  await page.getByRole("button", { name: "Nova conta" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill(account);
  await chooseOption(page, "Tipo", "Poupança", dialog);
  await dialog.getByLabel("Banco (opcional)").fill("Banco E2E");
  await dialog.getByLabel("Saldo inicial", { exact: true }).fill("1.234,56");
  await dialog.getByLabel("Data de início").fill("2026-01-01");
  await dialog.getByRole("button", { name: "Cadastrar conta" }).click();
  await expect(page.getByText(`Conta “${account}” cadastrada.`)).toBeVisible();

  const row = page.getByRole("row").filter({ hasText: account });
  await expect(row).toContainText("Poupança");
  await expect(row).toContainText("R$ 1.234,56");
  await expect(row).toContainText("Ativa");

  await row.getByRole("button", { name: `Editar ${account}` }).click();
  await page.getByRole("dialog").getByLabel("Saldo inicial", { exact: true }).fill("100,00");
  await page.getByRole("dialog").getByRole("button", { name: "Salvar conta" }).click();
  await expect(page.getByText(`Conta “${account}” salva.`)).toBeVisible();
  await expect(row).toContainText("R$ 100,00");

  // inativar e excluir ficam no ⋯ (também no clique direito); sem lançamentos, a conta pode ser excluída
  await row.getByRole("button", { name: `Mais ações de ${account}` }).click();
  await page.getByRole("menuitem", { name: "Inativar" }).click();
  await expect(page.getByText("Conta inativada.")).toBeVisible();
  await expect(row).toContainText("Inativa");

  await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Excluir…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir conta" }).click();
  await expect(page.getByText("Conta excluída.")).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("formas de pagamento: cadastrar, conta padrão, renomear, inativar e excluir", async ({ page }) => {
  await page.goto("/financeiro/configuracoes/formas");
  await page.getByRole("button", { name: "Nova forma de pagamento" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill(method);
  await chooseOption(page, "Conta padrão (opcional)", "Conta E2E", dialog);
  await dialog.getByRole("button", { name: "Cadastrar forma de pagamento" }).click();
  await expect(page.getByText(`“${method}” cadastrada.`)).toBeVisible();

  const row = page.getByRole("row").filter({ hasText: method });
  await expect(row).toContainText("Conta E2E");

  const renamed = `${method} renomeada`;
  await row.getByRole("button", { name: `Editar ${method}` }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill(renamed);
  await dialog.getByRole("button", { name: "Salvar forma de pagamento" }).click();
  await expect(page.getByText(`“${renamed}” salva.`)).toBeVisible();

  const renamedRow = page.getByRole("row").filter({ hasText: renamed });
  await renamedRow.getByRole("button", { name: `Mais ações de ${renamed}` }).click();
  await page.getByRole("menuitem", { name: "Inativar" }).click();
  await expect(page.getByText("Forma de pagamento inativada.")).toBeVisible();
  await expect(renamedRow).toContainText("Inativa");

  await renamedRow.getByRole("button", { name: `Mais ações de ${renamed}` }).click();
  await page.getByRole("menuitem", { name: "Excluir…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir forma de pagamento" }).click();
  await expect(page.getByText("Forma de pagamento excluída.")).toBeVisible();
  await expect(renamedRow).toHaveCount(0);
});
