import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Parâmetros da URL: a lista de origem é lembrada na aba (sem `?voltar=`), avisos não ficam na URL e trocar o ano
// mantém os filtros. Associado criado direto no banco (nome único) e apagado no fim.
const person = uniqueName("Lembrada");
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
let id = "";
const debtor = uniqueName("Devedora");

test.beforeAll(() => {
  id = psql(
    `insert into public.associates(group_id, name, branch) values (${group}, ${literal(person)}, 'adulto') returning id;`,
  );
  // jovem definitivo sem pagamento: mantém "Só com atrasos" habilitado
  psql(
    `insert into public.associates(group_id, name, branch, registration) values (${group}, ${literal(debtor)}, 'escoteiro', 'definitivo');`,
  );
});

test.afterAll(() => {
  psql(`delete from public.associates where id = ${literal(id)} or name = ${literal(debtor)};`);
});

test("o perfil volta para a lista de Associados com os filtros", async ({ page }) => {
  await page.goto(`/associados?situacao=todos&q=${encodeURIComponent(person)}&ordem=nome-desc`);
  const list = page.url();
  await page.getByRole("link", { name: person }).first().click();
  await expect(page).toHaveURL(new RegExp(`/associados/${id}$`));
  await page.goto(`/associados/${id}/editar`);
  const crumbs = page.getByRole("navigation", { name: /caminho|navegação estrutural|breadcrumb/i });
  await crumbs.getByRole("link", { name: "Associados", exact: true }).click();
  await expect(page).toHaveURL((url) => url.search !== "" && decodeURIComponent(url.search).includes("nome-desc"));
  expect(new URL(page.url()).searchParams.get("q")).toBe(new URL(list).searchParams.get("q"));
});

test("avisos saem da URL e não voltam ao recarregar", async ({ page }) => {
  for (const [path, clean, text] of [
    ["/associados?ramo=adulto&excluido=1", /\/associados\?ramo=adulto$/, "Cadastro excluído"],
    ["/rapido?feito=lancamento", /\/rapido$/, "Fica para revisar."],
    ["/?avisos=grupo&sem-acesso=financeiro", /\/\?avisos=grupo$/, "Você não tem acesso"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByText(text)).toBeVisible();
    await expect(page).toHaveURL(clean);
    await page.reload();
    await expect(page.getByRole("heading").first()).toBeAttached();
    await expect(page.getByText(text)).toHaveCount(0);
  }
});

test("Mensalidades: Só com atrasos fica na URL e resiste à troca de ano e à recarga", async ({ page }) => {
  await page.goto("/financeiro/mensalidades/controle?ano=2020&atrasados=1");
  const overdue = page.getByRole("button", { name: /Só com atrasos/ });
  await page.getByRole("combobox", { name: "Ano" }).click();
  await page.getByRole("option").filter({ hasNotText: "2020" }).first().click();
  await expect(page).toHaveURL(/\/controle\?atrasados=1$/);
  await expect(overdue).toHaveAttribute("aria-pressed", "true");
  await overdue.click();
  await expect(page).toHaveURL(/\/controle$/);
  await overdue.click();
  await expect(page).toHaveURL(/atrasados=1$/);
  await page.reload();
  await expect(overdue).toHaveAttribute("aria-pressed", "true");
});

test("/acoes/mes repassa o agrupamento por tipo", async ({ page }) => {
  await page.goto("/acoes/mes?agrupar=tipo");
  await expect(page).toHaveURL(/\/acoes\/mes\/\d{4}-\d{2}\?agrupar=tipo$/);
});
