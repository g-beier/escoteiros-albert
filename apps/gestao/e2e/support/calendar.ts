import { expect, type Page } from "@playwright/test";

/**
 * O Calendário já rolou até a posição inicial (hoje ou a guardada no cookie). Antes disso a grade ainda anda sozinha: o
 * clique mirado num sábado cai no que passou para debaixo do ponteiro, e a ação grava outro dia sem erro nenhum.
 */
export async function calendarReady(page: Page) {
  await expect(page.locator("[data-calendar-grid]")).toHaveAttribute("style", /--calendar-seen/);
}

/** Abre o Calendário das Ações e espera a rolagem inicial. `query` sem o "?" (ex.: `ano=2027&periodo=1s`). */
export async function openCalendar(page: Page, query = "") {
  await page.goto(`/acoes/calendario${query && `?${query}`}`);
  await calendarReady(page);
}
