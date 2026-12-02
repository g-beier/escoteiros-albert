import path from "node:path";
import { expect, test } from "@playwright/test";
import { cleanupE2eGroup, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Recibos de doação (046, 048): assinatura do presidente em Configurações › Recibos, aviso de doação sem recibo
// (rubrica de doação), emissão na página do lançamento, PDF, cancelamento, dispensa por CNPJ (doação de empresa) e a
// lista /financeiro/recibos. Regras de numeração e permissão: db/tests/donation_receipts.test.sql.
test.describe.configure({ mode: "serial" });

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const entryName = uniqueName("Doação");
let entryId = "";
let startedAt = "";

test.beforeAll(() => {
  startedAt = psql("select now()::text;");
  const gid = literal(psql(`select ${group};`));
  const userId = psql(`select id from auth.users where email = ${literal(E2E_ADMIN_EMAIL)};`);
  const [pix, category, account] = psql(`
    select (select id from public.payment_methods where group_id = ${gid} and name = 'PIX') || '|' ||
      (select id from public.categories where group_id = ${gid} and kind = 'receita' and donation and active
        order by code limit 1) || '|' ||
      (select id from public.accounts where group_id = ${gid} and name = ${literal(E2E_ACCOUNTS[0])});`).split("|");
  entryId = psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', ${literal(userId)}, 'role', 'authenticated')::text, true) \\g /dev/null
    set local role authenticated;
    select public.create_ledger_entry(${gid}, '2026-11-28', ${literal(entryName)}, ${literal(pix)}, null, false, 15000,
      jsonb_build_array(jsonb_build_object('category_id', ${literal(category)}, 'amount_cents', 15000, 'description', 'doação')),
      ${literal(account)});
    commit;`);
});

test.afterAll(() => {
  cleanupE2eGroup();
  // só as versões de assinatura deste teste (as anteriores ficam)
  psql(`delete from public.donation_signatures s where s.group_id = ${group} and s.created_at >= ${literal(startedAt)}
    and not exists (select 1 from public.donation_receipts r where r.signature_id = s.id);`);
});

test("recibo de doação: assinatura, emissão, PDF e cancelamento", async ({ page }) => {
  await test.step("assinatura do presidente em Configurações › Recibos", async () => {
    await page.goto("/financeiro/configuracoes/recibos");
    await page.getByLabel("Nome do presidente").fill("Presidente Fictício");
    await page.getByLabel("CPF do presidente").fill("111.444.777-35");
    await page
      .locator('input[name="signature"]')
      .setInputFiles(path.join(process.cwd(), "public/images/report/rosto.png"));
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Assinatura dos recibos salva.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Assinatura atual do presidente" })).toBeVisible();
  });

  await test.step("emite na página do lançamento", async () => {
    await page.goto(`/financeiro/lancamentos/${entryId}`);
    const section = page.getByRole("region", { name: "Recibos de doação" });
    await expect(section.getByRole("status")).toContainText("Doação sem recibo");
    await section.getByRole("button", { name: "Emitir recibo" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Valor")).toHaveValue("150,00");
    await dialog.getByLabel("Nome completo do doador").fill("Doadora Fictícia");
    await dialog.getByLabel("CPF ou CNPJ do doador").fill("529.982.247-24");
    await dialog.getByRole("button", { name: "Emitir recibo" }).click();
    await expect(dialog.getByText("Doador: CPF ou CNPJ inválido.")).toBeVisible();
    await dialog.getByLabel("CPF ou CNPJ do doador").fill("529.982.247-25");
    await dialog.getByRole("button", { name: "Emitir recibo" }).click();
    await expect(page.getByText("Recibo emitido.")).toBeVisible();
    await expect(section.getByRole("row").filter({ hasText: "Doadora Fictícia" })).toContainText("Válido");
    await expect(section.getByRole("status")).toHaveCount(0);
    // coberto o total, não há mais o que emitir
    await expect(section.getByRole("button", { name: "Emitir recibo" })).toHaveCount(0);
  });

  await test.step("PDF", async () => {
    const link = page.getByRole("link", { name: /^Abrir o recibo .* em PDF$/ });
    const response = await page.request.get((await link.getAttribute("href"))!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/pdf");
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  await test.step("cancela com motivo", async () => {
    const section = page.getByRole("region", { name: "Recibos de doação" });
    await section.getByRole("button", { name: /^Cancelar o recibo/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("teste automatizado");
    await dialog.getByRole("button", { name: "Cancelar recibo" }).click();
    await expect(page.getByText("Recibo cancelado.")).toBeVisible();
    await expect(section.getByRole("row").filter({ hasText: "Doadora Fictícia" })).toContainText("Cancelado");
    await expect(section.getByRole("button", { name: "Emitir recibo" })).toBeVisible();
    await expect(section.getByRole("status")).toContainText("Doação sem recibo");
  });

  await test.step("doação de empresa: dispensa com CNPJ", async () => {
    await page.goto("/financeiro/recibos");
    await expect(page.getByRole("region", { name: "Doações sem recibo" })).toContainText(entryName);
    await page.goto(`/financeiro/lancamentos/${entryId}`);
    const section = page.getByRole("region", { name: "Recibos de doação" });
    await section.getByRole("button", { name: "Doação de empresa…" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome da empresa").fill("Empresa Fictícia Ltda");
    await dialog.getByLabel("CNPJ").fill("11222333000181");
    await expect(dialog.getByLabel("CNPJ")).toHaveValue("11.222.333/0001-81");
    await dialog.getByRole("button", { name: "Dispensar recibo" }).click();
    await expect(page.getByText("Recibo dispensado: doação de empresa.")).toBeVisible();
    await expect(section).toContainText("Empresa Fictícia Ltda");
    await expect(section.getByRole("status")).toHaveCount(0);
    await expect(section.getByRole("button", { name: "Emitir recibo" })).toHaveCount(0);
  });

  await test.step("lista de recibos do ano", async () => {
    await page.goto("/financeiro/recibos?ano=2026");
    await expect(page.getByRole("row").filter({ hasText: "Doadora Fictícia" }).first()).toContainText(entryName);
    await expect(page.getByRole("region", { name: "Doações sem recibo" }).getByText(entryName)).toHaveCount(0);
  });
});
