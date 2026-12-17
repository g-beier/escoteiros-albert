import { expect, test, type Locator, type Page } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";

// Chamada rápida dos jovens (/rapido/frequencia): no celular, arrastar o nome marca (direita OK, mais longe –;
// esquerda F, mais longe FJ) ao lado das caixas; na tela grande, os quatro botões por linha. Seção e jovens próprios,
// apagados no fim (as marcas vão junto, em cascata).
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const sectionName = `${E2E_PREFIX} Alcateia chamada ${stamp}`;
const kids = ["Ana", "Bia", "Caio", "Davi"].map((first) => `${E2E_PREFIX} ${first} chamada ${stamp}`);
const [ana, bia, caio, davi] = kids;
let sectionId = "";

const asAdmin = (sql: string) =>
  psql(`
  begin;
  select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
    from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
  set local role authenticated;
  ${sql}
  commit;`);

const marks = () =>
  Object.fromEntries(
    psql(
      `select a.name || '=' || m.mark from public.attendance_youth_marks m join public.associates a on a.id = m.associate_id
        where m.section_id = ${literal(sectionId)};`,
    )
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("=")),
  );

test.beforeAll(() => {
  const gid = psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );
  sectionId = asAdmin(`
    select public.create_section(${literal(gid)}, 'lobinho', ${literal(sectionName)}) as secao \\gset
    ${kids
      .map(
        (name) =>
          `select public.associates_create(${literal(gid)}, ${literal(name)}, 'lobinho', :'secao', null, (current_date - interval '8 years')::date, null, (current_date - interval '1 year')::date, null);`,
      )
      .join("\n")}
    select :'secao';`)
    .split("\n")
    .filter(Boolean)
    .at(-1)!;
});

test.afterAll(() => {
  psql(`
    delete from public.associates where name in (${kids.map(literal).join(", ")});
    delete from public.sections where name = ${literal(sectionName)};`);
});

const rowOf = (page: Page, name: string) =>
  page
    .getByRole("tabpanel")
    .getByRole("listitem")
    .filter({ hasText: new RegExp(name, "i") });

/** Arrasta a linha `dx` px na horizontal (positivo = direita), como um dedo. */
async function swipe(page: Page, row: Locator, dx: number) {
  const box = (await row.boundingBox())!;
  const x = dx > 0 ? box.x + 30 : box.x + box.width - 30;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 15 });
  await page.mouse.up();
}

test("celular: arrastar marca OK, –, FJ e quem fica sem marca leva F", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/rapido/frequencia?secao=${sectionId}`);
  await expect(page.getByRole("tab", { name: sectionName })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Arraste o nome")).toBeVisible();

  await swipe(page, rowOf(page, ana), 110);
  await expect(rowOf(page, ana).getByRole("checkbox")).toBeChecked();

  await swipe(page, rowOf(page, bia), 250);
  await expect(rowOf(page, bia)).toContainText("–");
  await expect(rowOf(page, bia).getByRole("checkbox")).not.toBeChecked();

  await swipe(page, rowOf(page, caio), -250);
  await expect(rowOf(page, caio)).toContainText("FJ");

  // arrasto curto demais não marca nem alterna a caixa
  await swipe(page, rowOf(page, davi), 30);
  await expect(rowOf(page, davi).getByRole("checkbox")).not.toBeChecked();

  await page.getByRole("button", { name: "Salvar · 1 presente, 1 falta, 1 FJ" }).click();
  await expect(page.getByText("Frequência salva: 1 presente, 1 falta, 1 FJ.")).toBeVisible();
  expect(marks()).toEqual({ [ana]: "ok", [bia]: "na", [caio]: "fj", [davi]: "f" });
});

test("tela grande: quatro botões por linha, sem caixas", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/rapido/frequencia?secao=${sectionId}`);
  await expect(page.getByText("Arraste o nome")).toBeHidden();
  await expect(rowOf(page, ana).getByRole("checkbox")).toBeHidden();

  // abre com o que está guardado
  const group = (name: string) => page.getByRole("group", { name: new RegExp(`Marca de ${name}`, "i") });
  await expect(group(ana).getByRole("button", { name: "Presente" })).toHaveAttribute("aria-pressed", "true");
  await expect(group(bia).getByRole("button", { name: "Não estava" })).toHaveAttribute("aria-pressed", "true");
  await expect(group(caio).getByRole("button", { name: "Falta justificada" })).toHaveAttribute("aria-pressed", "true");
  await expect(group(davi).getByRole("button", { name: "Falta", exact: true })).toHaveAttribute("aria-pressed", "true");

  await group(davi).getByRole("button", { name: "Presente" }).click();
  await group(ana).getByRole("button", { name: "Falta justificada" }).click();
  await page.getByRole("button", { name: /^Salvar ·/ }).click();
  await expect(page.getByText(/Frequência salva/)).toBeVisible();
  expect(marks()).toEqual({ [ana]: "fj", [bia]: "na", [caio]: "fj", [davi]: "ok" });
});
