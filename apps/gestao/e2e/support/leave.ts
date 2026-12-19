import { expect, type Page } from "@playwright/test";

/**
 * Passa pelos passos do assistente de desligamento até a confirmação: Financeiro (quando aparece: "Ciente") e o
 * botão `confirm`. Começa no passo "Data e motivo".
 */
export async function confirmLeave(page: Page, confirm: RegExp = /^Desligar$/) {
  await page.getByRole("button", { name: "Continuar" }).click();
  const confirmHeading = page.getByRole("heading", { name: "Confirmar o desligamento" });
  const financeHeading = page.getByRole("heading", { name: "Pendências no Financeiro" });
  await expect(confirmHeading.or(financeHeading)).toBeVisible();
  if (await financeHeading.isVisible()) {
    await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
    await page.getByRole("checkbox", { name: /^Ciente/ }).check();
    await page.getByRole("button", { name: "Continuar" }).click();
  }
  await expect(confirmHeading).toBeVisible();
  await page.getByRole("button", { name: confirm }).click();
  await expect(page.getByText(/^Desligamento registrado em/)).toBeVisible();
}

/**
 * Desliga pelo assistente (/associados/desligamento), a partir do perfil: data de hoje, motivo opcional e confirma.
 * Para no passo "Remover acessos".
 */
export async function leaveFromProfile(page: Page, reason?: string) {
  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Desligar" }).click();
  await expect(page).toHaveURL(/\/associados\/desligamento\?id=/);
  if (reason) await page.getByLabel("Motivo (opcional)").fill(reason);
  await confirmLeave(page);
  await expect(page.getByRole("heading", { name: "Remover acessos" })).toBeVisible();
}
