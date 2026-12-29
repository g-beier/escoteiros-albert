import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, entryRow, search, uniqueName, openSplit } from "./support/entries";

// Lojinha (019, 021): o lote fica à venda; lançamento numa rubrica marcada "venda de itens" lista os lotes vendidos,
// salvar dá baixa no lote e excluir devolve. Divisão, materiais, lotes e rubrica criados direto no banco (nomes únicos)
// e apagados no fim.
test.describe.configure({ mode: "serial" });

const place = uniqueName("Lojinha");
const scarf = uniqueName("Lenço");
const category = uniqueName("Venda de lenços");
const entry = uniqueName("Venda na reunião");
const buyer = uniqueName("Comprador");
const displayedName = buyer.toLocaleUpperCase("pt-BR");
const creditSale = uniqueName("Lenço fiado");
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const badge = `${scarf} distintivo`;
const material = `(select id from public.inventory_materials where group_id = ${group} and name = ${literal(scarf)})`;
const ours = `(select id from public.inventory_materials where group_id = ${group} and name in (${literal(scarf)}, ${literal(badge)}))`;
const badgeId = `(select id from public.inventory_materials where group_id = ${group} and name = ${literal(badge)})`;
const stock = () => Number(psql(`select sum(quantity) from public.inventory_lots where material_id = ${material};`));

test.beforeAll(() => {
  psql(`
    insert into public.inventory_locations(group_id, name, position) values (${group}, ${literal(place)}, 9999);
    insert into public.inventory_materials(group_id, name, tracking) values (${group}, ${literal(scarf)}, 'lot'), (${group}, ${literal(badge)}, 'lot');
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition, for_sale, sale_price_cents)
    select ${group}, ${material}, l.id, 5, 'bom', true, 2500 from public.inventory_locations l where l.group_id = ${group} and l.name = ${literal(place)};
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition)
    select ${group}, ${badgeId}, l.id, 3, 'bom' from public.inventory_locations l where l.group_id = ${group} and l.name = ${literal(place)};
    insert into public.categories(group_id, name, parent_id, kind, position)
    select ${group}, ${literal(category)}, c.id, 'receita', 2 from public.categories c where c.group_id = ${group} and c.code = '1';
    select public.renumber_categories(${group});
    insert into public.associates(group_id, name, branch) values (${group}, ${literal(buyer)}, 'escoteiro');
  `);
});

test.afterAll(() => {
  // Venda que ficou de um teste interrompido: excluir pela função devolve o estoque e apaga os itens.
  const gid = psql(`select ${group};`);
  psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
      from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
    set local role authenticated;
    -- Excluir os recebimentos antes dos lançamentos que geraram as dívidas.
    select public.delete_ledger_entry(e.id) from public.ledger_entries e
    where e.group_id = ${literal(gid)} and exists (
      select 1 from public.entry_splits s join public.debts d on d.id = s.debt_id
      where s.entry_id = e.id and d.description like ${literal(`${creditSale}%`)}
    );
    select public.delete_ledger_entry(e.id) from public.ledger_entries e where e.group_id = ${literal(gid)} and e.name in (${literal(entry)}, ${literal(creditSale)});
    select public.delete_debt(d.id) from public.debts d where d.group_id = ${literal(gid)} and d.description like ${literal(`${creditSale}%`)};
    commit;`);
  psql(`
    delete from public.entry_sale_draws where material_id = ${material};
    delete from public.inventory_movements where material_id in ${ours};
    delete from public.inventory_lots where material_id in ${ours};
    delete from public.inventory_materials where id in ${ours};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(place)};
    delete from public.categories where group_id = ${group} and name = ${literal(category)};
    select public.renumber_categories(${group});
    delete from public.associates where group_id = ${group} and name = ${literal(buyer)};
  `);
});

test("venda com itens dá baixa no inventário e a exclusão devolve", async ({ page }) => {
  await test.step("marca a rubrica como venda de itens e salva", async () => {
    await page.goto("/financeiro/configuracoes/rubricas");
    await page
      .getByRole("row")
      .filter({ has: page.locator(`input[value=${JSON.stringify(category)}]`) })
      .getByRole("button", { name: /^Venda$/i })
      .click();
    await page
      .getByRole("region", { name: "Alterações não salvas" })
      .getByRole("button", { name: "Salvar alterações" })
      .click();
    await expect(page.getByText("Rubricas salvas.")).toBeVisible();
    expect(
      psql(`select sells_items from public.categories where group_id = ${group} and name = ${literal(category)};`),
    ).toBe("t");
  });

  await test.step("lança a venda com o item; o valor da rubrica vem dos itens", async () => {
    await page.goto("/financeiro/lancamentos/novo");
    await page.getByRole("radio", { name: "Entrada (receita)" }).click();
    await page.getByLabel("Nome do lançamento").fill(entry);
    await page.getByLabel(/^Valor total/).fill("50,00");
    await chooseOption(page, "Forma de pagamento", "PIX");
    await chooseOption(page, "Conta", E2E_ACCOUNTS[0]);
    const split = page.getByRole("group", { name: "Rubrica 1" });
    await split.getByRole("combobox", { name: "Rubrica" }).fill(category);
    await page.getByRole("option", { name: category }).first().click();
    await split.getByLabel("Descrição").fill("lenços da tropa");

    const items = page.getByRole("group", { name: "Itens vendidos da rubrica 1" });
    await items.getByRole("button", { name: "Adicionar item" }).click();
    await items.getByRole("combobox", { name: "Item" }).fill(scarf);
    await page.getByRole("option", { name: new RegExp(`^${scarf} — ${place} · .* · 5 em estoque$`) }).click();
    await expect(items.getByLabel("Preço unitário", { exact: true })).toHaveValue("25,00");
    await items.getByLabel("Quantidade").fill("2");
    await expect(split.getByLabel(/^Valor/)).toHaveValue("50,00");
    await expect(page.getByText("✓ Valores conferem")).toBeVisible();
    await page.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(page.getByText("Lançamento salvo.")).toBeVisible();
  });

  await test.step("o estoque baixou, com o motivo venda", async () => {
    expect(stock()).toBe(3);
    expect(
      psql(
        `select count(*) from public.inventory_movements where material_id = ${material} and kind = 'baixa' and write_off_reason = 'venda' and channel = 'financeiro';`,
      ),
    ).toBe("1");
  });

  await test.step("detalhe do material: Lojinha e link para o lançamento no histórico", async () => {
    await page.goto(`/inventario/materiais/${psql(`select ${material};`)}`);
    await expect(page.getByText("1 lote à venda")).toBeVisible();
    await expect(page.getByText("À venda · R$ 25,00").filter({ visible: true })).toBeVisible();
    await page.getByRole("link", { name: "ver lançamento" }).first().click();
    await expect(page).toHaveURL(/\/financeiro\/lancamentos\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: entry })).toBeVisible();
  });

  await test.step("excluir o lançamento devolve o item ao lote", async () => {
    await page.goto("/financeiro/lancamentos/movimentacoes");
    await search(page, entry);
    await entryRow(page, entry).getByRole("link", { name: entry, exact: true }).click();
    await expect(
      page.getByRole("group", { name: "Itens vendidos da rubrica 1" }).getByRole("combobox", { name: "Item" }),
    ).toHaveValue(new RegExp(scarf));
    await page.getByRole("button", { name: "Excluir lançamento" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
    await expect(page.getByText("Lançamento excluído.")).toBeVisible();
    expect(stock()).toBe(5);
  });
});

test("venda paga em parte e venda toda fiada viram dívida da conta; Receber quita", async ({ page }) => {
  const fiado = `${creditSale} fiado`;
  const saleSplit = async (description: string, quantity: string) => {
    await page.goto("/financeiro/lancamentos/novo");
    await page.getByRole("radio", { name: "Entrada (receita)" }).click();
    const split = page.getByRole("group", { name: "Rubrica 1" });
    await split.getByRole("combobox", { name: "Rubrica" }).fill(category);
    await page.getByRole("option", { name: category }).first().click();
    await split.getByLabel("Descrição").fill(description);
    await split.getByRole("combobox", { name: "Associado (opcional)" }).fill(buyer);
    await page.getByRole("option", { name: buyer }).click();
    const items = page.getByRole("group", { name: "Itens vendidos da rubrica 1" });
    await items.getByRole("button", { name: "Adicionar item" }).click();
    await items.getByRole("combobox", { name: "Item" }).fill(scarf);
    await page.getByRole("option", { name: new RegExp(`^${scarf} — `) }).click();
    await items.getByLabel("Quantidade").fill(quantity);
    return split;
  };

  await test.step("2 lenços (R$ 50) pagos com R$ 10: o resto vira linha de dívida", async () => {
    const split = await saleSplit(creditSale, "2");
    await page.getByLabel("Nome do lançamento").fill(creditSale);
    await page.getByLabel(/^Valor total/).fill("10,00");
    await chooseOption(page, "Forma de pagamento", "PIX");
    await chooseOption(page, "Conta", E2E_ACCOUNTS[0]);
    await page
      .getByRole("button", { name: new RegExp(`^Criar dívida com a diferença \\(R\\$\\s40,00\\) de ${displayedName}`) })
      .click();
    await openSplit(page, /Dívida, fora do caixa/);
    await expect(page.getByRole("group", { name: "Dívida 1" }).getByLabel("Valor", { exact: true })).toHaveValue(
      "40,00",
    );
    await openSplit(page, /^(?!.*Dívida)/);
    await expect(split.getByLabel(/^Valor/)).toHaveValue("10,00");
    await expect(page.getByText("✓ Valores conferem")).toBeVisible();
    await page.getByRole("button", { name: "Salvar lançamento" }).click();
    await expect(page.getByText("Lançamento salvo; as linhas de dívida foram para Devedores.")).toBeVisible();
    expect(stock()).toBe(3);
    expect(
      psql(`select (amount_cents, origin)::text from public.debts where description = ${literal(creditSale)};`),
    ).toBe("(4000,venda)");
  });

  await test.step("1 lenço todo fiado: nada no caixa, só a dívida", async () => {
    await saleSplit(fiado, "1");
    await page
      .getByRole("button", { name: new RegExp(`^Criar dívida com a diferença \\(R\\$\\s25,00\\) de ${displayedName}`) })
      .click();
    await expect(page.getByLabel("Nome do lançamento")).toHaveCount(0);
    await page.getByRole("button", { name: "Lançar dívida" }).click();
    await expect(page.getByText("Dívida lançada em Devedores (nada entrou no caixa).")).toBeVisible();
    expect(stock()).toBe(2);
    expect(psql(`select (amount_cents, origin)::text from public.debts where description = ${literal(fiado)};`)).toBe(
      "(2500,venda)",
    );
  });

  await test.step("em Devedores, a conta tem as duas linhas; Receber quita tudo", async () => {
    await page.goto("/financeiro/mensalidades/devedores");
    const account = page.getByRole("button", { name: new RegExp(`^${displayedName}`) });
    await expect(page.getByRole("row").filter({ has: account })).toContainText("faltam R$ 65,00");
    await account.click();
    await expect(page.getByText(new RegExp(`Venda: 1× ${scarf}`))).toBeVisible();
    await page.getByRole("button", { name: `Ações de ${displayedName}` }).click();
    await page.getByRole("menuitem", { name: "Receber…" }).click();
    await expect(page.getByRole("heading", { name: "Receber dívida" })).toBeVisible();
    await expect(page.getByLabel("Nome do lançamento")).toHaveValue(displayedName);
    await expect(page.getByLabel(/^Valor total/)).toHaveValue("65,00");
    await chooseOption(page, "Forma de pagamento", "PIX");
    await chooseOption(page, "Conta", E2E_ACCOUNTS[0]);
    await page.getByRole("button", { name: "Receber", exact: true }).click();
    await expect(page.getByText("Recebimento lançado na conta (Devedores).")).toBeVisible();
    expect(
      psql(
        `select sum(s.amount_cents) from public.entry_splits s join public.debts d on d.id = s.debt_id where d.description like ${literal(`${creditSale}%`)};`,
      ),
    ).toBe("6500");
    expect(stock()).toBe(2);
  });
});

test("venda com rateio sem associado: itens = recebido + dívida adicionada à mão", async ({ page }) => {
  await page.goto("/financeiro/lancamentos/novo");
  await page.getByRole("radio", { name: "Entrada (receita)" }).click();
  await page.getByLabel("Nome do lançamento").fill(creditSale);
  await page.getByLabel(/^Valor total/).fill("5,00");
  await chooseOption(page, "Forma de pagamento", "PIX");
  await chooseOption(page, "Conta", E2E_ACCOUNTS[0]);
  const split = page.getByRole("group", { name: "Rubrica 1", exact: true });
  await split.getByRole("combobox", { name: "Rubrica" }).fill(category);
  await page.getByRole("option", { name: category }).first().click();
  await split.getByLabel("Descrição").fill(`${creditSale} balcão`);
  const items = page.getByRole("group", { name: "Itens vendidos da rubrica 1" });
  await items.getByRole("button", { name: "Adicionar item" }).click();
  await items.getByRole("combobox", { name: "Item" }).fill(scarf);
  await page.getByRole("option", { name: new RegExp(`^${scarf} — `) }).click();
  await expect(split.getByLabel(/^Valor/)).toHaveValue("25,00");

  await page.getByRole("button", { name: "Adicionar dívida" }).click();
  const line = page.getByRole("group", { name: "Dívida 1" });
  await line.getByRole("combobox", { name: "Associado" }).fill(buyer);
  await page.getByRole("option", { name: buyer }).click();
  await line.getByLabel("Valor", { exact: true }).fill("20,00");
  await openSplit(page, /balcão(?!.*Dívida)/);
  // o rateio da Lojinha acompanha: itens R$ 25 − dívida R$ 20 = R$ 5 recebidos
  await expect(split.getByLabel(/^Valor/)).toHaveValue("5,00");
  await expect(split).toContainText("Itens da rubrica R$ 25,00 = recebido R$ 5,00 + a pagar R$ 20,00");
  await expect(page.getByText("✓ Valores conferem")).toBeVisible();
  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByText("Lançamento salvo; as linhas de dívida foram para Devedores.")).toBeVisible();
  expect(
    psql(`select (d.amount_cents, d.origin)::text from public.debts d join public.ledger_entries e on e.id = d.origin_entry_id
    where d.description = ${literal(`${creditSale} balcão`)} and d.associate_id = (select id from public.associates where name = ${literal(buyer)});`),
  ).toBe("(2000,venda)");
});

test("lotes à venda em lote, ícone na linha e filtro Só à venda", async ({ page }) => {
  const sale = page.getByRole("button", { name: "Só à venda" });
  const bar = page.getByRole("region", { name: "Ações com os materiais selecionados" });
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(scarf)}`);
  await expect(page.getByTitle(/^À venda na Lojinha/)).toHaveCount(1);

  await test.step("as duas linhas em lote: só o lote do distintivo muda, sem preço", async () => {
    await page.getByRole("checkbox", { name: new RegExp(`^Selecionar ${scarf} em `) }).check();
    await page.getByRole("checkbox", { name: new RegExp(`^Selecionar ${badge} em `) }).check();
    await bar.getByRole("button", { name: "Lojinha…" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Lojinha atualizada: 1 lote.")).toBeVisible();
    await expect(page.getByTitle(/^À venda na Lojinha/)).toHaveCount(2);
    expect(
      psql(`select (for_sale, sale_price_cents)::text from public.inventory_lots where material_id = ${badgeId};`),
    ).toBe("(t,)");
  });

  await test.step("Só à venda e tirar da venda em lote", async () => {
    await sale.click();
    await expect(page).toHaveURL(/venda=1/);
    await expect(page.getByRole("link", { name: badge, exact: true })).toBeVisible();
    await page.getByRole("checkbox", { name: "Selecionar todas as linhas da lista" }).check();
    await bar.getByRole("button", { name: "Lojinha…" }).click();
    await page.getByRole("dialog").getByLabel("À venda na Lojinha").click();
    await page.getByRole("option", { name: /^Não/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Lojinha atualizada: 2 lotes.")).toBeVisible();
    await expect(page.getByText("Nenhum material com estes filtros.")).toBeVisible();
  });
});

test("separa parte de um lote para a Lojinha, com preço", async ({ page }) => {
  await page.goto(`/inventario/materiais/${psql(`select ${badgeId};`)}`);
  await page.getByRole("button", { name: new RegExp(`^Mais ações do lote em .*${place}$`) }).click();
  await page.getByRole("menuitem", { name: "Pôr à venda na Lojinha…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "À venda na Lojinha" }).click();
  await dialog.getByLabel("Preço de venda (unidade)").fill("10,00");
  await dialog.getByLabel("Quantidade").fill("1");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Lote à venda na Lojinha.")).toBeVisible();
  expect(
    psql(
      `select string_agg((quantity, for_sale, sale_price_cents)::text, ' ' order by quantity) from public.inventory_lots where material_id = ${badgeId} and quantity > 0;`,
    ),
  ).toBe("(1,t,1000) (2,f,)");
  await expect(page.getByText("À venda · R$ 10,00").filter({ visible: true })).toBeVisible();
});
