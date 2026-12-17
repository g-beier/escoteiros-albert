import { expect, type Page } from "@playwright/test";

/**
 * Desliga pelo assistente (/associados/desligamento), a partir do perfil: data de hoje, motivo opcional, "Ciente"
 * quando o passo do Financeiro pede, e confirma. Para no passo "Remover acessos".
 */
export async function leaveFromProfile(page: Page, reason?: string) {
  await page.getByRole("link", { name: "Desligar" }).click();
  await expect(page).toHaveURL(/\/associados\/desligamento\?id=/);
  if (reason) await page.getByLabel("Motivo (opcional)").fill(reason);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Pendências no Financeiro" })).toBeVisible();
  const aware = page.getByRole("checkbox", { name: /^Ciente/ });
  if (await aware.isVisible()) await aware.check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: /^Desligar/ }).click();
  await expect(page.getByText("Associado desligado.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Remover acessos" })).toBeVisible();
}
