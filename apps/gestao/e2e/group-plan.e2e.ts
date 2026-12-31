import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";
import { joinGroup, pageAs } from "./support/members";

// Plano de Grupo (Doc 02): criar com os indicadores escolhidos, diagnosticar, destacar a meta, aprovar, corrigir e ver o diff.
test("do plano novo às alterações depois da aprovação", async ({ page }) => {
  test.setTimeout(90_000);
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const year = 2091;
  const question = `${uniqueName("As seções cuidam do material comum")}?`;
  const dialog = page.getByRole("dialog");
  const saved = () => expect(dialog).toBeHidden();
  try {
    // indicador próprio, em Configurações
    await page.goto("/acoes/configuracoes/indicadores");
    await page.getByRole("button", { name: "Novo indicador" }).click();
    await dialog.getByLabel("Indicador", { exact: true }).fill(question);
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await saved();
    await expect(page.getByRole("row").filter({ hasText: question }).getByText("Do grupo")).toBeVisible();

    // criação: ano e indicadores juntos
    await page.goto("/acoes/plano-de-grupo/novo");
    await page.getByLabel("Ano do plano").fill(String(year));
    await page.getByRole("checkbox", { name: new RegExp(question.replace(/[?]/g, "\\?")) }).click();
    await page.getByRole("checkbox", { name: /^069-070-071 / }).click();
    await page.getByRole("button", { name: "Criar plano" }).click();
    await expect(page).toHaveURL(new RegExp(`plano-de-grupo\\?plano=${year}`));

    // o PDF abre pelo cabeçalho
    const href = await page.getByRole("link", { name: "Imprimir" }).getAttribute("href");
    const pdf = await page.request.get(href!);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");

    // diagnóstico
    await page.getByRole("button", { name: "Editar o diagnóstico do indicador 069-070-071" }).click();
    await dialog.getByRole("button", { name: "Em parte" }).click();
    await dialog.getByLabel(/^Situação atual/).fill("Falta acompanhamento.");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await saved();
    await expect(page.getByText("Falta acompanhamento.")).toBeVisible();

    // meta em dois indicadores, com destaque pelo botão
    await page.getByRole("button", { name: "Nova meta no indicador 069-070-071" }).click();
    const statement = dialog.getByLabel("Meta", { exact: true });
    await statement.fill("Ter 80% dos adultos com plano pessoal em dia");
    await statement.evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(4, 7));
    await dialog.getByRole("button", { name: "Destacar" }).click();
    await expect(statement).toHaveValue("Ter *80%* dos adultos com plano pessoal em dia");
    await dialog.getByRole("searchbox", { name: "Buscar indicador do plano" }).fill(question.slice(0, 40));
    await dialog.getByRole("checkbox", { name: question }).click();
    await expect(dialog.getByText("2 escolhidos")).toBeVisible();
    await expect(dialog.getByLabel("Prazo")).toHaveValue(String(year + 2));
    await dialog.getByRole("button", { name: "Salvar meta" }).click();
    await saved();
    await expect(page.locator("[data-mark=alvo]")).toHaveCount(2);

    // indicador, diagnóstico e meta se selecionam para copiar (o resto do app não); com seleção, o clique direito é do navegador
    const card = page.locator("#indicador-069");
    for (const text of [
      card.locator("h3 > span").last(),
      card.getByText("Falta acompanhamento."),
      card.getByText("dos adultos com plano pessoal em dia"),
    ]) {
      await text.click({ clickCount: 3 });
      const selected = await page.evaluate(() => getSelection()!.toString().trim());
      expect(selected).toContain((await text.innerText()).trim());
      await text.click({ button: "right" });
      await expect(page.getByRole("menu")).toHaveCount(0);
    }

    // aprovar e corrigir: a mudança fica sinalizada
    await page.getByRole("button", { name: "Mais ações do plano" }).click();
    await page.getByRole("menuitem", { name: "Aprovar o ano…" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Aprovar o ano" }).click();
    await expect(page.getByText("Aprovado", { exact: true })).toBeVisible();
    await page
      .getByRole("button", { name: /^Mais ações da meta/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Editar…" }).click();
    await statement.fill("Ter *90%* dos adultos com plano pessoal em dia");
    await dialog.getByLabel("Prazo").fill(String(year + 1));
    await dialog.getByRole("button", { name: "Salvar meta" }).click();
    await saved();
    await expect(page.getByText("Alterado", { exact: true })).toHaveCount(2);
    await page.getByRole("link", { name: "Alterações (1)" }).click();
    await expect(page.locator("del").filter({ hasText: "80%" })).toBeVisible();
    await expect(page.locator("ins").filter({ hasText: "90%" })).toBeVisible();
    await expect(page.locator("ins").filter({ hasText: String(year + 1) })).toBeVisible();

    // versão no caminho: a comparação recomeça dela
    await page.getByRole("button", { name: "Guardar versão" }).click();
    await dialog.getByLabel("Nome da versão").fill("Revisão de junho");
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await saved();
    await page.goto(`/acoes/plano-de-grupo/alteracoes?plano=${year}&desde=2`);
    await expect(page.getByText("Nenhuma alteração")).toBeVisible();
  } finally {
    psql(`delete from public.task_plans where group_id = ${group} and year = ${year};
      delete from public.group_indicators where group_id = ${group} and text = ${literal(question)};`);
  }
});

test("acompanhar a ação numa janela, sem sair do plano", async ({ page }) => {
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const year = 2092;
  const title = uniqueName("Rever o material das seções");
  const clean = `delete from public.task_plans where group_id = ${group} and year = ${year};`;
  psql(`${clean}
    with p as (
      insert into public.task_plans(group_id, year, title, starts_on)
        values (${group}, ${year}, 'E2E plano', '${year}-01-01') returning id, group_id)
    insert into public.group_plan_indicators(plan_id, group_id, code, area, text)
      select p.id, p.group_id, i.code, i.area, i.text from p join public.group_indicators i on i.group_id = p.group_id and i.code = '002';
    with t as (
      insert into public.tasks(group_id, plan_id, kind, cadence, title, due_kind, due_on)
      select group_id, id, 'mes', 'unica', ${literal(title)}, 'mes', '${year}-03-31'
        from public.task_plans where group_id = ${group} and year = ${year}
      returning id, group_id)
    insert into public.task_origins(task_id, group_id, indicator_code) select id, group_id, '002' from t;`);
  try {
    const url = `/acoes/plano-de-grupo?plano=${year}`;
    await page.goto(url);
    const actions = page.getByRole("region", { name: "Ações do indicador 002" });
    await actions.getByRole("button", { name: title }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("button", { name: /: sem marca$/ })
      .last()
      .click();
    await page.getByRole("button", { name: "OK", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Salvo" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    // a situação muda na lista, na mesma página
    await expect(actions.getByText("Feita", { exact: true })).toBeVisible();
    await expect(actions.getByText("1 de 1 feita")).toBeVisible();
    await expect(page).toHaveURL(url);
  } finally {
    psql(clean);
  }
});

test("a trava do ano: quem só cria perde o Novo na aprovação e tudo no encerramento", async ({ browser }) => {
  const creator = "e2e-cria-acoes@example.com";
  joinGroup(creator, ["acoes:ver", "acoes:marcar-minhas", "acoes:criar", "acoes:marcar-todas"]);
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const year = 2093;
  const title = uniqueName("Ação da trava");
  const clean = `delete from public.task_plans where group_id = ${group} and year = ${year};`;
  psql(`${clean}
    insert into public.task_plans(group_id, year, title, starts_on) values (${group}, ${year}, 'E2E plano', '${year}-01-01');
    insert into public.tasks(group_id, plan_id, kind, cadence, title, due_kind, due_on)
      select group_id, id, 'mes', 'unica', ${literal(title)}, 'mes', '${year}-03-31'
      from public.task_plans where group_id = ${group} and year = ${year};`);
  const status = (value: string) =>
    psql(`update public.task_plans set status = ${literal(value)} where group_id = ${group} and year = ${year};`);
  const page = await pageAs(browser, creator);
  const create = page.getByRole("button", { name: "Novo", exact: true });
  const mark = page.getByRole("button", { name: /: sem marca$/ });
  const url = `/acoes/lista?ano=${year}&aba=acompanhamento`;
  try {
    await page.goto(url);
    await expect(create).toBeVisible();
    await expect(mark.first()).toBeVisible();

    status("aprovado");
    await page.goto(url);
    await expect(page.getByText("fale com a coordenação das Ações")).toBeVisible();
    await expect(create).toHaveCount(0);
    await expect(mark.first()).toBeVisible();

    status("encerrado");
    await page.goto(url);
    await expect(page.getByText(`O ano de ${year} está encerrado`)).toBeVisible();
    await expect(page.getByText(title).first()).toBeVisible();
    await expect(mark).toHaveCount(0);
  } finally {
    psql(clean);
    await page.context().close();
  }
});

test("mudar o mês e cancelar uma ação do ano aprovado: aparece na lista e em Alterações", async ({ page }) => {
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const year = 2094;
  const title = uniqueName("Ação que muda de mês");
  const clean = `delete from public.task_plans where group_id = ${group} and year = ${year};`;
  psql(`${clean}
    with p as (
      insert into public.task_plans(group_id, year, title, starts_on)
        values (${group}, ${year}, 'E2E plano', '${year}-01-01') returning id, group_id)
    insert into public.group_plan_indicators(plan_id, group_id, code, area, text)
      select p.id, p.group_id, i.code, i.area, i.text from p join public.group_indicators i on i.group_id = p.group_id and i.code = '002';
    with t as (
      insert into public.tasks(group_id, plan_id, kind, cadence, title, due_kind, due_on, pending_fields)
      select group_id, id, 'mes', 'unica', ${literal(title)}, 'mes', '${year}-03-31', '{responsavel}'
        from public.task_plans where group_id = ${group} and year = ${year}
      returning id, group_id)
    insert into public.task_origins(task_id, group_id, indicator_code) select id, group_id, '002' from t;`);
  const dialog = page.getByRole("dialog", { name: title });
  const menu = async (item: string) => {
    await dialog
      .getByRole("button", { name: `Mais ações de ${title}` })
      .filter({ visible: true })
      .click();
    await page.getByRole("menuitem", { name: item }).click();
  };
  try {
    await page.goto(`/acoes/plano-de-grupo?plano=${year}`);
    const lacking = page.getByRole("button", { name: /^Sem (diagnóstico|metas|ações)/ });
    await expect(lacking).toHaveCount(3);
    await page.getByRole("button", { name: "Mais ações do plano" }).click();
    await page.getByRole("menuitem", { name: "Aprovar o ano…" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Aprovar o ano" }).click();
    await expect(page.getByText("Aprovado", { exact: true })).toBeVisible();
    // o que falta só se filtra em rascunho
    await expect(lacking).toHaveCount(0);

    // da lista, a ação abre na janela, com a origem
    await page.goto(`/acoes/lista?ano=${year}`);
    await page.getByRole("button", { name: title, exact: true }).click();
    await expect(
      dialog.getByRole("region", { name: "Indicadores do Plano de Grupo" }).getByText("Nenhuma meta."),
    ).toBeVisible();

    // mudar de mês é editar o prazo
    await menu("Editar…");
    const edit = page.getByRole("dialog", { name: /^Editar/ });
    await edit.getByRole("textbox", { name: "Mês" }).fill(`${year}-05`);
    await edit.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(edit).toBeHidden();

    await menu("Cancelar ação…");
    const cancel = page.getByRole("dialog", { name: "Cancelar ação" });
    await cancel.getByLabel(/^Observação/).fill("Sem quórum");
    await cancel.getByRole("button", { name: "Cancelar ação" }).click();
    await expect(dialog.getByText("Motivo: Sem quórum", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("row").filter({ hasText: title }).getByText("Cancelada")).toBeVisible();

    await page.goto(`/acoes/plano-de-grupo/alteracoes?plano=${year}`);
    await expect(page.locator("ins").filter({ hasText: "Cancelada: Sem quórum" })).toBeVisible();
    await expect(page.locator("ins").filter({ hasText: /maio/i }).first()).toBeVisible();

    await page.goto(`/acoes/lista?ano=${year}`);
    await page.getByRole("button", { name: title, exact: true }).click();
    await menu("Desfazer o cancelamento");
    await expect(dialog.getByText("Sem quórum")).toHaveCount(0);
  } finally {
    psql(clean);
  }
});

test("origem nova digitada numa ação vira sugestão na outra", async ({ page }) => {
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const year = 2095;
  const typed = uniqueName("Assembleia").slice(0, 40);
  const titles = [uniqueName("Ação com origem"), uniqueName("Outra ação")];
  const clean = `delete from public.task_plans where group_id = ${group} and year = ${year};`;
  psql(`${clean}
    insert into public.task_plans(group_id, year, title, starts_on) values (${group}, ${year}, 'E2E plano', '${year}-01-01');
    insert into public.tasks(group_id, plan_id, kind, cadence, title, due_kind, due_on, pending_fields)
      select group_id, id, 'mes', 'unica', t, 'mes', '${year}-03-31', '{responsavel}'
      from public.task_plans, unnest(array[${titles.map(literal).join(",")}]) t where group_id = ${group} and year = ${year};`);
  const dialog = page.getByRole("dialog");
  const field = dialog.getByRole("combobox", { name: "Origem" });
  const edit = async (title: string, option: string) => {
    await page
      .getByRole("button", { name: `Mais ações de ${title}` })
      .filter({ visible: true })
      .click();
    await page.getByRole("menuitem", { name: "Editar…" }).click();
    await field.fill(typed);
    await page.getByRole("option", { name: option, exact: true }).click();
    await dialog.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(dialog).toBeHidden();
  };
  try {
    await page.goto(`/acoes/lista?ano=${year}&aba=acompanhamento`);
    await edit(titles[0]!, `Usar “${typed}”`);
    await edit(titles[1]!, typed);
    await expect(page.getByText(typed, { exact: true }).filter({ visible: true })).toHaveCount(2);
  } finally {
    psql(clean);
  }
});
