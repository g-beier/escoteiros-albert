import { expect, test } from "@playwright/test";
import { cleanupE2eGroup, literal, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_GROUP_NAME } from "./support/env";
import { createEntry, uniqueName } from "./support/entries";

// API pública do site (/publico/*) e Configurações › Site: sem login nada além do publicado; publicar e tirar do site.
const name = uniqueName("Publicação");
const group = `(select id from public.groups where name = ${literal(E2E_GROUP_NAME)} order by created_at limit 1)`;
const reset = () => psql(`delete from public.site_publication where group_id = ${group};`);

test.beforeAll(async ({ browser }) => {
  reset();
  const page = await browser.newPage();
  await createEntry(page, {
    name,
    direction: "saida",
    date: "2004-03-15",
    total: "40,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "descrição reservada",
  });
  await page.close();
});
test.afterAll(() => {
  reset();
  cleanupE2eGroup();
});

test("contas: publica até um mês, o visitante lê só as somas, e sai do site", async ({ page, playwright, baseURL }) => {
  // visitante: sem cookie nenhum
  const visitor = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const read = () => visitor.get("/publico/transparencia", { maxRedirects: 0 });

  await page.goto("/financeiro/configuracoes/site");
  await page.getByRole("combobox", { name: "Publicar contas até" }).click();
  await page.getByRole("option", { name: "março de 2004" }).click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Contas publicadas.")).toBeVisible();

  const response = await read();
  expect(response.status()).toBe(200);
  expect(response.headers()["access-control-allow-origin"]).toBe("*");
  expect(response.headers()["cache-control"]).toBe("public, max-age=300");
  expect(response.headers()["set-cookie"]).toBeUndefined();
  const text = await response.text();
  expect(text).not.toContain(name);
  expect(text).not.toContain("descrição reservada");
  const report = JSON.parse(text).reports.find((r: { year: number }) => r.year === 2004);
  expect(report).toMatchObject({ version: 1, periodEnd: "2004-03-31" });
  expect(report.rows.find((r: { name: string }) => r.name === "Telefone").months[2]).toBe(4000);

  await page.getByRole("combobox", { name: "Publicar contas até" }).click();
  await page.getByRole("option", { name: "Não publicar" }).click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Contas fora do site.")).toBeVisible();
  expect(await (await read()).json()).toEqual({ reports: [] });
  await visitor.dispose();
});

test("contagem: liga e desliga", async ({ page, request }) => {
  await page.goto("/associados/configuracoes/site");
  const box = page.getByRole("checkbox", { name: "Mostrar a contagem de associados no site" });
  await box.check();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Contagem publicada.")).toBeVisible();
  const { associates } = await (await request.get("/publico/associados")).json();
  expect(Object.keys(associates).sort()).toEqual(["adults", "countedOn", "youth"]);

  await box.uncheck();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Contagem fora do site.")).toBeVisible();
  expect(await (await request.get("/publico/associados")).json()).toEqual({ associates: null });
});
