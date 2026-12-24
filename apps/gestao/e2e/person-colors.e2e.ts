import { expect, test, type Page } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Barra com a cor da pessoa ao lado do nome (ramo ou função), igual na lista, no Controle de dados, nas Mensalidades e
// em Devedores. Familiar não tem cor: pode ser de jovens de vários ramos.
const mark = uniqueName("Cor");
const troop = `${mark} tropa`;
const name = (who: string) => `${mark} ${who}`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const idOf = (who: string) =>
  `(select id from public.associates where group_id = ${group} and name = ${literal(name(who))})`;

const YOUTH = { lobinho: "#FFFF99", escoteiro: "#8DE38D", senior: "#D89CB6", pioneiro: "#FF8B8B" };
const ADULTS = {
  escotista: "#8DE38D",
  eleito: "#4BA5FF",
  nomeado: "#99CCFF",
  fiscal: "#C6D9F0",
  honorifico: "#D9C2F7",
  colaborador: "#D8C3A0",
};
const KINDS: Record<keyof typeof ADULTS, string> = {
  escotista: "escotista",
  eleito: "dirigente",
  nomeado: "dirigente",
  fiscal: "comissao_fiscal",
  honorifico: "honorifico",
  colaborador: "colaborador",
};

test.beforeAll(() => {
  const associate = (who: string, branch: string) =>
    `insert into public.associates(group_id, name, branch, registration) values (${group}, ${literal(name(who))}, '${branch}', 'definitivo');`;
  psql(`
    insert into public.sections(group_id, branch, name) values (${group}, 'escoteiro', ${literal(troop)});
    ${Object.keys(YOUTH)
      .map((branch) => associate(branch, branch))
      .join("\n")}
    ${Object.keys(ADULTS)
      .map((who) => associate(who, "adulto"))
      .join("\n")}
    ${Object.entries(KINDS)
      .map(
        ([
          who,
          kind,
        ]) => `insert into public.associate_functions(group_id, associate_id, kind, elected, section_id, started_on)
      values (${group}, ${idOf(who)}, '${kind}', ${who === "eleito"},
        ${kind === "escotista" ? `(select id from public.sections where group_id = ${group} and name = ${literal(troop)})` : "null"}, current_date - 30);`,
      )
      .join("\n")}
    insert into public.relatives(group_id, name) values (${group}, ${literal(name("mãe"))});
    insert into public.relative_links(group_id, associate_id, relative_id, kinship)
      select ${group}, ${idOf("lobinho")}, id, 'mae' from public.relatives where group_id = ${group} and name = ${literal(name("mãe"))};
    insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id)
      select ${group}, ${idOf("senior")}, current_date, 1000, ${literal(name("dívida"))}, id from public.categories
      where group_id = ${group} and kind = 'receita' and parent_id is not null and active
        and not (id = any(public.fee_category_ids(${group}))) order by code limit 1;
  `);
});

test.afterAll(() => {
  const people = `(select id from public.associates where group_id = ${group} and name like ${literal(`${mark} %`)})`;
  psql(`
    delete from public.debts where associate_id in ${people};
    delete from public.relative_links where associate_id in ${people};
    delete from public.relatives where group_id = ${group} and name like ${literal(`${mark} %`)};
    delete from public.control_statuses where associate_id in ${people};
    delete from public.associate_functions where associate_id in ${people};
    delete from public.associate_moves where associate_id in ${people};
    delete from public.associate_movements where associate_id in ${people};
    delete from public.associates where id in ${people};
    delete from public.sections where group_id = ${group} and name = ${literal(troop)};
  `);
});

/** Cor da barra na célula (ou linha) com o nome, ou nulo sem barra. */
const barOf = (page: Page, who: string) =>
  page
    .locator("tbody :is(th, td), main li")
    .filter({ hasText: new RegExp(name(who), "i") })
    .first()
    .evaluate((cell) => {
      const style = getComputedStyle(cell);
      return style.backgroundImage === "none" ? null : style.getPropertyValue("--person-color").trim().toUpperCase();
    });

async function expectBars(page: Page, colors: Record<string, string>) {
  for (const [who, color] of Object.entries(colors)) expect(await barOf(page, who), who).toBe(color);
}

test("a mesma cor ao lado do nome em todas as telas; familiar sem cor", async ({ page }) => {
  await page.goto(`/associados?q=${encodeURIComponent(mark)}`);
  await expectBars(page, { ...YOUTH, ...ADULTS });
  await expect(page.getByRole("row", { name: new RegExp(name("eleito"), "i") })).toContainText("Diretor eleito");
  await expect(page.getByRole("row", { name: new RegExp(name("nomeado"), "i") })).toContainText("Diretor nomeado");

  await page.goto(`/associados/controle?publico=jovens&q=${encodeURIComponent(mark)}`);
  await expectBars(page, YOUTH);
  expect(await barOf(page, "mãe")).toBeNull();
  await page.goto(`/associados/controle?publico=adultos&q=${encodeURIComponent(mark)}`);
  await expectBars(page, ADULTS);

  // só quem conta na vida escoteira (honorífico e colaborador, só com período registrado)
  await page.goto(`/associados/vida-escoteira?q=${encodeURIComponent(mark)}`);
  const { escotista, eleito, nomeado, fiscal } = ADULTS;
  await expectBars(page, { ...YOUTH, escotista, eleito, nomeado, fiscal });

  await page.goto("/financeiro/mensalidades/controle");
  await page.getByRole("searchbox", { name: "Buscar associado" }).fill(mark);
  await expectBars(page, YOUTH);

  await page.goto("/financeiro/mensalidades/devedores");
  await expectBars(page, { senior: YOUTH.senior });
});
