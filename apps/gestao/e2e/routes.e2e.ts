import { expect, test } from "@playwright/test";

// Rotas do Gestão (docs/consolidacao-gestao.md): módulo no 1º segmento, endereços antigos redirecionam e URL
// sem rota mostra o 404 global (vários layouts raiz).

test("endereços antigos do financeiro redirecionam com a query", async ({ page }) => {
  await page.goto("/lancamentos/movimentacoes?q=antigo");
  await expect(page).toHaveURL(/\/financeiro\/lancamentos\/movimentacoes\?q=antigo$/);
  await page.goto("/configuracoes/contas");
  await expect(page).toHaveURL(/\/financeiro\/configuracoes\/contas$/);
  await page.goto("/mensalidades");
  await expect(page).toHaveURL(/\/financeiro\/mensalidades\/controle$/);
});

test("raiz de cada módulo (Financeiro: resumo; Inventário: materiais) e cada layout marca o módulo", async ({
  page,
}) => {
  await page.goto("/financeiro");
  await expect(page.getByRole("heading", { name: /^Resumo de \d{4}$/ })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Resumo" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.locator("html")).toHaveAttribute("data-app", "financeiro");
  await page.goto("/inventario");
  await expect(page).toHaveURL(/\/inventario\/materiais$/);
  await expect(page.getByRole("heading", { name: "Materiais" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-app", "inventario");
  await page.goto("/associados");
  await expect(page.getByRole("heading", { name: "Associados", level: 1 })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-app", "associados");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-app", "gestao");
});

test("URL sem rota mostra o 404 global", async ({ page }) => {
  const response = await page.goto("/nao-existe");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await page.getByRole("link", { name: "Ir para o Início" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
});

test("registro inexistente num módulo mostra o não encontrado do módulo, com o cabeçalho", async ({ page }) => {
  const response = await page.goto("/inventario/materiais/00000000-0000-0000-0000-000000000000");
  expect(response?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("data-app", "inventario");
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar ao Inventário" }).click();
  await expect(page).toHaveURL((url) => url.pathname.startsWith("/inventario"));
});
