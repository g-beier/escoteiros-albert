import { expect, test, type Page } from "@playwright/test";
import { deleteUsers, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, uniqueName } from "./support/entries";
import { SEES_ASSOCIATES, SEES_FINANCE, SEES_INVENTORY, WRITES_INVENTORY, joinGroup, pageAs } from "./support/members";

// Inventário (032–045) no Gestão: o administrador E2E é gestor; um chefe registra, o movimento fica para revisar e o
// gestor revisa; o registro rápido fica para revisar mesmo do gestor; a
// consulta só vê. Nomes únicos; tudo apagado no fim direto no banco (movimentos, lotes, peças, materiais,
// famílias e divisões do teste).
test.describe.configure({ mode: "serial" });

const root = uniqueName("Almoxarifado");
const sub = uniqueName("Prateleira");
const family = uniqueName("Barracas");
const code = String(900 + Math.floor(Math.random() * 100));
const lotMaterial = uniqueName("Caneca");
const unitMaterial = uniqueName("Barraca iglu");
const incorrectMaterial = uniqueName("Lanterna");
const CHIEF = "e2e.chefe.inventario@example.org";
const VIEWER = "e2e.consulta.inventario@example.org";
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;

test.beforeAll(async () => {
  joinGroup(CHIEF, [...SEES_FINANCE, ...WRITES_INVENTORY, ...SEES_ASSOCIATES]);
  joinGroup(VIEWER, [...SEES_FINANCE, ...SEES_INVENTORY, ...SEES_ASSOCIATES]);
});

test.afterAll(async () => {
  const materials = `(select id from public.inventory_materials where group_id = ${group} and name in (${literal(lotMaterial)}, ${literal(unitMaterial)}, ${literal(incorrectMaterial)}))`;
  psql(`
    delete from public.inventory_movements where material_id in ${materials};
    delete from public.inventory_lots where material_id in ${materials};
    delete from public.inventory_units where material_id in ${materials};
    delete from public.inventory_counts where material_id in ${materials};
    delete from public.inventory_materials where id in ${materials};
    delete from public.inventory_families where group_id = ${group} and name = ${literal(family)};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(sub)};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(root)};
  `);
  await deleteUsers([CHIEF, VIEWER]);
});

const lotRow = (page: Page, path: string) =>
  page.getByRole("table", { name: "Lotes do material" }).getByRole("row").filter({ hasText: path });

test("gestor: divisões, família, material por quantidade com lote, transferência e baixa", async ({ page }) => {
  await page.goto("/inventario/configuracoes");
  await expect(page).toHaveURL(/\/inventario\/configuracoes\/divisoes$/);
  await expect(page.locator("html")).toHaveAttribute("data-app", "inventario");

  await page.getByRole("button", { name: "Nova divisão" }).click();
  await page.getByRole("dialog").getByLabel("Nome").fill(root);
  await page.getByRole("dialog").getByRole("button", { name: "Cadastrar divisão" }).click();
  await expect(page.getByText("Divisão cadastrada.")).toBeVisible();
  await page.getByRole("button", { name: `Mais ações de ${root}` }).click();
  await page.getByRole("menuitem", { name: "Nova subdivisão…" }).click();
  await page.getByRole("dialog").getByLabel("Nome").fill(sub);
  await page.getByRole("dialog").getByRole("button", { name: "Cadastrar divisão" }).click();
  await expect(page.getByRole("link", { name: sub })).toBeVisible();

  await page.getByRole("link", { name: "Famílias" }).first().click();
  await page.getByRole("button", { name: "Nova família" }).click();
  await page.getByRole("dialog").getByLabel("Nome").fill(family);
  await page.getByRole("dialog").getByLabel("Código").fill(code);
  await page.getByRole("dialog").getByRole("button", { name: "Cadastrar família" }).click();
  await expect(page.getByText("Família cadastrada.")).toBeVisible();

  // material por quantidade cadastrado já com a primeira entrada: lote de 10 a R$ 1.234,56 na divisão de cima
  await page.goto("/inventario/materiais/novo");
  await page.getByLabel("Nome").fill(lotMaterial);
  await page.getByRole("radio", { name: /^Por quantidade/ }).click();
  await page.getByLabel("Estoque mínimo").fill("8");
  await page.getByRole("checkbox", { name: "Registrar a primeira entrada agora" }).click();
  await chooseOption(page, "Divisão", root);
  await page.getByLabel("Quantidade", { exact: true }).fill("10");
  await page.getByLabel("Valor estimado (unidade)").fill("1.234,56");
  await page.getByRole("button", { name: "Cadastrar material" }).click();
  await expect(page).toHaveURL(/\/inventario\/materiais\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: lotMaterial })).toBeVisible();
  await expect(page).toHaveTitle(`${lotMaterial} · GEAS Inventário`);
  await expect(lotRow(page, root)).toContainText("R$ 1.234,56");
  await page.getByRole("button", { name: `Editar lote em ${root}` }).click();
  await expect(page.getByRole("dialog", { name: "Editar dados de entrada" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // transferir 4 para a subdivisão: dois lotes (6 e 4)
  await page.getByRole("button", { name: `Mais ações do lote em ${root}` }).click();
  await page.getByRole("menuitem", { name: "Transferir" }).click();
  const transfer = page.getByRole("dialog");
  await chooseOption(page, "Para a divisão", `${root} › ${sub}`, transfer);
  await transfer.getByLabel("Quantidade").fill("4");
  await transfer.getByRole("button", { name: "Transferir" }).click();
  await expect(page.getByText("Lote transferido.")).toBeVisible();
  await expect(lotRow(page, `${root} › ${sub}`).getByRole("cell").nth(1)).toHaveText("4");
  await expect(lotRow(page, root).first().getByRole("cell").nth(1)).toHaveText("6");

  // condição e ajuste do lote da subdivisão: Movimentações mostram de → para
  await page.getByRole("button", { name: `Mais ações do lote em ${root} › ${sub}` }).click();
  await page.getByRole("menuitem", { name: "Mudar condição" }).click();
  const change = page.getByRole("dialog");
  await chooseOption(page, "Nova condição", "Em manutenção", change);
  await change.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: `Mais ações do lote em ${root} › ${sub}` }).click();
  await page.getByRole("menuitem", { name: "Corrigir contagem…" }).click();
  const adjust = page.getByRole("dialog");
  await adjust.getByLabel("Quantidade contada").fill("5");
  await expect(adjust.getByRole("note")).toHaveCount(0); // contagem maior: é correção, sem sugerir baixa
  await adjust.getByLabel("Por que o registro estava errado?").fill("recontado");
  await adjust.getByRole("button", { name: "Corrigir" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto(`/inventario/movimentacoes`);
  const moves = page
    .getByRole("table", { name: "Movimentações do inventário" })
    .getByRole("row")
    .filter({ hasText: lotMaterial });
  await expect(moves.filter({ hasText: "Condição" })).toContainText("Bom→paraEm manutenção");
  const adjusted = moves.filter({ hasText: "Ajuste" });
  await expect(adjusted).toContainText("4 → 5");
  await expect(adjusted).toContainText("+1");
  await expect(adjusted).toContainText(`${root} › ${sub}`);
  await page.goBack();

  // corrigir para menos sugere a baixa da diferença; a baixa leva o lote todo: sai da lista e o total (6) fica
  // abaixo do mínimo (8)
  await page.getByRole("button", { name: `Mais ações do lote em ${root} › ${sub}` }).click();
  await page.getByRole("menuitem", { name: "Corrigir contagem…" }).click();
  const fix = page.getByRole("dialog");
  await fix.getByLabel("Quantidade contada").fill("0");
  await expect(fix.getByRole("note")).toContainText("Faltam 5");
  await fix.getByRole("button", { name: "Registrar 5 como baixa" }).click();
  const writeOff = page.getByRole("dialog");
  await expect(writeOff.getByLabel(/^Quantidade/)).toHaveValue("5");
  await chooseOption(page, "Motivo", "Consumo", writeOff);
  await writeOff.getByRole("button", { name: "Dar baixa" }).click();
  await expect(page.getByText("Baixa registrada.")).toBeVisible();
  await expect(lotRow(page, sub)).toHaveCount(0);
  const history = page.getByRole("table", { name: "Histórico de movimentações do material" });
  await expect(history).toContainText("Transferência");
  await expect(history).toContainText("Consumo");
  await expect(page.getByLabel("Abaixo do mínimo")).toBeVisible();

  // lista por local: sem divisão escolhida, todas as divisões; o filtro "Divisão" da barra escolhe uma
  await page.goto("/inventario/materiais");
  const filters = page.getByRole("region", { name: "Filtros" });
  await expect(filters.getByLabel("Divisão", { exact: true })).toHaveText(/Todas/);
  await expect(page.getByRole("heading", { name: "Todas as divisões" })).toBeVisible();
  await chooseOption(page, "Divisão", root, filters);
  await expect(page).toHaveURL(/divisao=[0-9a-f-]{36}/);
  await expect(page.getByRole("link", { name: lotMaterial })).toBeVisible();
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}`);
  const line = page.getByRole("row").filter({ has: page.getByRole("link", { name: lotMaterial }) });
  await expect(line).toContainText("6");
  await page.goto("/inventario/movimentacoes?tipo=transferencia");
  // transferência: origem em cima, "→ destino" embaixo (sem espaço no texto)
  await expect(page.getByRole("table", { name: "Movimentações do inventário" })).toContainText(
    new RegExp(`${root}\\s*→\\s*${root} › ${sub}`),
  );
  await page.goto("/inventario/movimentacoes?tipo=baixa");
  await expect(page.getByRole("table", { name: "Movimentações do inventário" })).toContainText(lotMaterial);
});

test("gestor: material por peça com etiqueta da família", async ({ page }) => {
  await page.goto("/inventario/materiais/novo");
  await page.getByLabel("Nome").fill(unitMaterial);
  await chooseOption(page, "Família", new RegExp(`^${family}`));
  await page.getByRole("radio", { name: /^Por peça/ }).click();
  await page.getByRole("button", { name: "Cadastrar material" }).click();
  await expect(page.getByRole("heading", { name: unitMaterial })).toBeVisible();

  await page.getByRole("button", { name: "Adicionar peça" }).click();
  const add = page.getByRole("dialog");
  await chooseOption(page, "Divisão", `${root} › ${sub}`, add);
  await expect(add).toContainText(`Próxima livre: GEAS-${code}-0001`);
  await add.getByLabel("Etiqueta").fill(`GEAS-${code}-0001`);
  await add.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByText("Peça adicionada.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Peças do material" })).toContainText(`GEAS-${code}-0001`);
  await page.getByRole("button", { name: `Editar peça: GEAS-${code}-0001` }).click();
  await expect(page.getByRole("dialog", { name: `Editar GEAS-${code}-0001` })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("lista: filtros por estado e valor, ordem e colunas; o detalhe volta com tudo", async ({ page }) => {
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}`);
  const line = page.getByRole("row").filter({ has: page.getByRole("link", { name: lotMaterial }) });
  await expect(line).toContainText("Bom");
  await expect(line).toContainText("R$ 1.234,56");

  // menu da coluna Estado: só "Ruim" esconde o material (lote bom); com "Bom" também, volta
  const columnMenu = (name: string) =>
    page.getByRole("columnheader", { name: new RegExp(`^${name}`) }).getByRole("button");
  await columnMenu("Estado").click();
  await page.getByRole("dialog").getByRole("button", { name: "Limpar", exact: true }).click();
  await page.getByRole("checkbox", { name: "Ruim" }).click();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/estado=ruim/);
  await expect(page.getByText("Nenhum material com estes filtros.")).toBeVisible();
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}&estado=bom,ruim`);
  await expect(line).toBeVisible();

  // menu da Quantidade: o material está abaixo do mínimo (6 de 8)
  await columnMenu("Quantidade").click();
  await page.getByRole("dialog").getByRole("button", { name: "Limpar", exact: true }).click();
  await page.getByRole("checkbox", { name: "No mínimo ou acima" }).click();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/minimo=ok/);
  await expect(page.getByText("Nenhum material com estes filtros.")).toBeVisible();
  await columnMenu("Quantidade").click();
  await page.getByRole("checkbox", { name: "Abaixo do mínimo" }).click();
  await page.getByRole("checkbox", { name: "No mínimo ou acima" }).click();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/minimo=abaixo/);
  await expect(line).toBeVisible();

  // menu da Validade: o lote não tem validade
  await columnMenu("Validade").click();
  await page.getByRole("checkbox", { name: "Sem validade" }).click();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/validade=vencido%2Cvalido/);
  await expect(page.getByText("Nenhum material com estes filtros.")).toBeVisible();
  await columnMenu("Validade").click();
  await page.getByRole("button", { name: "Remover filtro" }).click();
  await expect(line).toBeVisible();

  // menu do Valor unitário: faixa acima do valor do lote some; abaixo aparece
  await columnMenu("Valor unitário").click();
  await page.getByLabel("De", { exact: true }).fill("2.000");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.getByText("Nenhum material com estes filtros.")).toBeVisible();
  await columnMenu("Valor unitário").click();
  await expect(page.getByLabel("De", { exact: true })).toHaveValue("2.000,00");
  await page.getByLabel("De", { exact: true }).fill("1.000");
  await page.getByLabel("De", { exact: true }).press("Enter");
  await expect(page).toHaveURL(/unitario_de=1\.000/);
  await expect(line).toBeVisible();

  // ordem pelo menu da Quantidade; colunas sem filtro ordenam com um clique
  await columnMenu("Quantidade").click();
  await page.getByRole("button", { name: "Do maior ao menor", exact: true }).click();
  await expect(page.getByRole("columnheader", { name: /^Quantidade/ })).toHaveAttribute("aria-sort", "descending");
  await expect(page).toHaveURL(/ordem=quantidade&dir=desc/);
  const total = page.getByRole("columnheader", { name: /^Valor total/ });
  await total.getByRole("link").click();
  await expect(total).toHaveAttribute("aria-sort", "ascending");
  await columnMenu("Quantidade").click();
  await page.getByRole("button", { name: "Do maior ao menor", exact: true }).click();
  await expect(page).toHaveURL(/ordem=quantidade&dir=desc/);
  const listUrl = page.url();

  // detalhe e edição voltam para a lista com busca, filtros e ordem
  await line.getByRole("link", { name: lotMaterial }).click();
  const sheet = page.getByRole("dialog", { name: lotMaterial, exact: true });
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(listUrl);
  await expect(sheet.getByText("Histórico de movimentações do material")).toHaveCount(0);
  await sheet.getByRole("link", { name: "Ver histórico" }).click();
  await expect(page.getByRole("table", { name: "Histórico de movimentações do material" })).toBeVisible();
  await page.getByRole("link", { name: "Editar material" }).click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("heading", { name: lotMaterial })).toBeVisible();
  await page.getByRole("navigation", { name: "Caminho" }).getByRole("link", { name: "Materiais" }).click();
  await expect(page).toHaveURL(listUrl);
  await expect(page.getByRole("columnheader", { name: /^Valor unitário.*filtrada/ })).toBeVisible();

  const open = line.getByRole("link", { name: lotMaterial });
  const editor = page.getByRole("dialog", { name: `Editar ${lotMaterial}` });
  await open.click();
  await sheet.getByRole("button", { name: "Editar cadastro" }).click();
  await expect(editor).toBeVisible();
  await expect(page).toHaveURL(listUrl);
  await editor.getByLabel("Descrição").fill("Alteração descartada");
  await editor.getByRole("button", { name: "Cancelar" }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Editar cadastro" }).click();
  await expect(editor.getByLabel("Descrição")).toHaveValue("");
  await editor.getByLabel("Descrição").fill("Conferido no inventário");
  await editor.getByRole("button", { name: "Salvar material" }).click();
  await expect(sheet).toContainText("Conferido no inventário");
  await expect(page).toHaveURL(listUrl);
  await sheet.getByRole("button", { name: "Fechar" }).click();
  await expect(open).toBeFocused();

  // colunas: ocultar "Valor total" vale depois de recarregar
  await page.getByRole("button", { name: "Colunas" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Valor total" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("columnheader", { name: /^Valor total/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("columnheader", { name: /^Valor total/ })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: /^Valor unitário/ })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await open.scrollIntoViewIfNeeded();
  await expect(open).toBeInViewport({ ratio: 1 });
  await open.click();
  await expect(sheet).toBeVisible();
  // No celular a ficha é uma folha que sobe de baixo: largura toda, presa à borda de baixo (depois da animação), com a
  // altura do conteúdo até 92% da tela.
  await expect
    .poll(async () => {
      const box = await sheet.boundingBox();
      return box ? Math.round(box.y + box.height) : 0;
    })
    .toBe(844);
  await expect.poll(async () => (await sheet.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(375);
  await expect.poll(async () => (await sheet.boundingBox())?.height ?? 0).toBeLessThanOrEqual(Math.ceil(844 * 0.92));
  await expect(sheet.getByRole("button", { name: "Editar cadastro" })).toBeInViewport({ ratio: 1 });
  await expect(sheet.getByRole("link", { name: "Ver histórico" })).toBeInViewport({ ratio: 1 });
  await sheet.getByRole("button", { name: "Fechar" }).click();
  await expect(open).toBeInViewport({ ratio: 1 });
});

test("busca ampliada: acha pela família e pela etiqueta, sem diferenciar caixa", async ({ page }) => {
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(family.toUpperCase())}`);
  await expect(page.getByRole("link", { name: unitMaterial })).toBeVisible();
  await expect(page.getByRole("link", { name: lotMaterial })).toHaveCount(0);
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(`geas-${code}-0001`)}`);
  await expect(page.getByRole("link", { name: unitMaterial })).toBeVisible();
});

test("chefe registra, fica para revisar, e o gestor revisa", async ({ browser, page }) => {
  const chief = await pageAs(browser, CHIEF);
  await chief.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}`);
  await chief.getByRole("link", { name: lotMaterial }).click();
  await expect(chief.getByText("O que você registrar vale na hora e fica para outra pessoa revisar")).toBeVisible();
  await chief.getByRole("button", { name: "Adicionar lote" }).click();
  const add = chief.getByRole("dialog", { name: "Adicionar lote" });
  await chooseOption(chief, "Divisão", root, add);
  await add.getByLabel("Quantidade").fill("2");
  await add.getByRole("button", { name: "Adicionar" }).click();
  await expect(chief.getByText(/^(Lote adicionado|Somado ao lote igual que já existia)\.$/)).toBeVisible();
  await chief.getByRole("link", { name: "Ver histórico" }).click();
  const history = chief.getByRole("table", { name: "Histórico de movimentações do material" });
  const mine = history.getByRole("row").nth(1); // mais novo primeiro
  await expect(mine).toContainText("Para revisar");
  await mine.getByRole("button", { name: "Detalhes da revisão" }).click();
  await expect(chief.getByRole("dialog")).toContainText("por você");
  await chief.keyboard.press("Escape");

  // o chefe não configura: a tela de divisões não abre
  expect((await chief.goto("/inventario/configuracoes/divisoes"))?.status()).toBe(404);
  await chief.context().close();

  // o gestor vê o aviso em Materiais (entrada do Inventário) e revisa
  await page.goto("/inventario");
  await page.getByRole("link", { name: /^\d+ para revisar$/ }).click();
  await expect(page).toHaveURL(/\/inventario\/movimentacoes\?revisao=para_revisar$/);
  const list = page.getByRole("table", { name: "Movimentações do inventário" });
  const row = list.getByRole("row").filter({ hasText: lotMaterial });
  await expect(row).toHaveCount(1);
  await row.getByRole("checkbox").click();
  await page.getByLabel("Nota da revisão (opcional)").fill("conferido com o chefe");
  await page.getByRole("button", { name: "Aceitar (1)" }).click();
  await expect(page.getByText("Movimentação revisada.")).toBeVisible();
  await expect(list.getByRole("row").filter({ hasText: lotMaterial })).toHaveCount(0);
  await page.goto(`/inventario/movimentacoes?revisao=revisado`);
  const reviewed = page
    .getByRole("table", { name: "Movimentações do inventário" })
    .getByRole("row")
    .filter({ hasText: lotMaterial })
    .first();
  await reviewed.getByRole("button", { name: "Ver a nota da revisão" }).click();
  await expect(page.getByRole("dialog")).toContainText("conferido com o chefe");
});

test("gestor corrige uma entrada e recusa outra, sem sair das movimentações", async ({ page, browser }) => {
  const chief = await pageAs(browser, CHIEF);
  for (const quantity of ["7", "4"]) {
    await chief.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}`);
    await chief.getByRole("link", { name: lotMaterial }).first().click();
    await chief.getByRole("button", { name: "Adicionar lote" }).click();
    const add = chief.getByRole("dialog", { name: "Adicionar lote" });
    await chooseOption(chief, "Divisão", root, add);
    await add.getByLabel("Quantidade").fill(quantity);
    await add.getByRole("button", { name: "Adicionar" }).click();
    await expect(chief.getByText(/^(Lote adicionado|Somado ao lote igual que já existia)\.$/)).toBeVisible();
    await expect(add).toHaveCount(0);
  }
  await chief.context().close();
  const total = () =>
    Number(
      psql(
        `select sum(quantity) from public.inventory_lots l join public.inventory_materials m on m.id = l.material_id where m.name = ${literal(lotMaterial)};`,
      ),
    );
  const before = total();

  await page.goto("/inventario/movimentacoes");
  const row = (text: string | RegExp) =>
    page
      .getByRole("table", { name: "Movimentações do inventário" })
      .getByRole("row")
      .filter({ hasText: lotMaterial })
      .filter({ hasText: "Entrada" })
      .filter({ has: page.getByRole("cell", { name: text, exact: true }) })
      .first();
  await row("7")
    .getByRole("button", { name: /^Corrigir/ })
    .click();
  const correct = page.getByRole("dialog");
  await expect(correct).toContainText(`Registrado: 7 un. em ${root}`);
  await expect(correct.getByRole("button", { name: "Corrigir" })).toBeDisabled();
  await correct.getByLabel("Quantas entraram").fill("5");
  await expect(correct.getByRole("status")).toContainText(/O lote passa de \d+ para \d+\./);
  await correct.getByLabel("O que estava errado?").fill("eram cinco");
  await correct.getByRole("button", { name: "Corrigir" }).click();
  await expect(page.getByText("Movimentação corrigida.")).toBeVisible();
  await expect(row("7")).toContainText("Corrigida");
  expect(total()).toBe(before - 2);

  await row("4")
    .getByRole("button", { name: /^Recusar/ })
    .click();
  const refuse = page.getByRole("dialog");
  await refuse.getByLabel("Por que está recusando?").fill("não chegou");
  await refuse.getByRole("button", { name: "Recusar" }).click();
  await expect(page.getByText("Movimentação recusada.")).toBeVisible();
  await expect(row("4")).toContainText("Recusada");
  expect(total()).toBe(before - 6);
  await row("4").getByRole("button", { name: "Ver a nota da revisão" }).click();
  await expect(page.getByRole("dialog")).toContainText("não chegou");
});

test("registro rápido (celular): fica para revisar mesmo do gestor", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rapido");
  await page.getByLabel("Buscar material").fill(lotMaterial);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("link", { name: new RegExp(`^${lotMaterial}`) }).click();
  await page.getByRole("link", { name: /Retirar \/ consumir/ }).click();
  await page.getByRole("radio").first().click();
  await expect(page.getByLabel(/Quantidade retirada/)).toHaveValue("1");
  await chooseOption(page, "Motivo", "Perda");
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByRole("status")).toContainText("Retirada registrada. Fica para revisar.");

  await page.goto("/inventario/movimentacoes?revisao=para_revisar");
  const row = page
    .getByRole("list", { name: "Movimentações do inventário" })
    .getByRole("listitem")
    .filter({ hasText: lotMaterial });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Baixa");
  await row.getByRole("button", { name: "Detalhes da revisão" }).click();
  await expect(page.getByRole("dialog")).toContainText("Registro rápido");
});

test("ficha: inclui e retira na divisão da linha sem navegar", async ({ page }) => {
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}`);
  const listUrl = page.url();
  await page.getByRole("link", { name: lotMaterial, exact: true }).first().click();
  const sheet = page.getByRole("dialog", { name: lotMaterial, exact: true });
  await expect(sheet.getByRole("combobox", { name: "Divisão" })).toContainText(root);
  await sheet.getByRole("button", { name: "Adicionar lote" }).click();
  const add = page.getByRole("dialog", { name: "Adicionar lote" });
  await expect(add.getByRole("combobox", { name: "Divisão" })).toContainText(root);
  await add.getByLabel("Quantidade", { exact: true }).fill("3");
  await add.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByText(/^(Lote adicionado|Somado ao lote igual que já existia)\.$/)).toBeVisible();
  await expect(add).toHaveCount(0);

  await sheet
    .getByRole("button", { name: /^(Dar baixa|Consumir) do lote em/ })
    .first()
    .click();
  const out = page.getByRole("dialog", { name: /^(Dar baixa|Consumir):/ });
  await expect(out.getByLabel(/^Quantidade/)).toHaveValue("1");
  await chooseOption(page, "Motivo", "Perda", out);
  await out.getByRole("button", { name: /^(Dar baixa|Consumir)$/ }).click();
  await expect(page.getByText("Baixa registrada.")).toBeVisible();
  await expect(page).toHaveURL(listUrl);
});

test("menu de contexto da linha: baixa e entrada na divisão, sem abrir a ficha", async ({ page }) => {
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}`);
  const listUrl = page.url();
  const line = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: lotMaterial, exact: true }) })
    .first();
  // Fora do link (que guarda o menu do navegador): a célula de quantidade.
  const cell = line.getByRole("cell").last();
  await cell.click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Abrir ficha" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Abrir página do material" })).toBeVisible();
  await page.getByRole("menuitem", { name: /^(Dar baixa|Consumir)…$/ }).click();
  const out = page.getByRole("dialog", { name: /^(Dar baixa|Consumir):/ });
  await expect(out).toBeVisible();
  await expect(page.getByRole("dialog", { name: lotMaterial, exact: true })).toHaveCount(0);
  await out.getByRole("button", { name: "Cancelar" }).click();
  await expect(out).toHaveCount(0);

  await cell.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Adicionar lote nesta divisão…" }).click();
  const add = page.getByRole("dialog", { name: "Adicionar lote" });
  await expect(add.getByRole("combobox", { name: "Divisão" })).toContainText(root);
  await add.getByRole("button", { name: "Cancelar" }).click();
  await expect(line.getByRole("link", { name: lotMaterial, exact: true })).toBeFocused();
  await expect(page).toHaveURL(listUrl);
});

test("consulta: só vê, sem cadastrar nem movimentar", async ({ browser }) => {
  const viewer = await pageAs(browser, VIEWER);
  await viewer.goto(`/inventario/materiais?q=${encodeURIComponent(lotMaterial)}`);
  await expect(viewer.getByRole("link", { name: lotMaterial })).toBeVisible();
  await expect(viewer.getByRole("link", { name: "Novo material" })).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: "Editar cadastro" })).toHaveCount(0);
  await viewer.getByRole("link", { name: lotMaterial }).click();
  await expect(viewer.getByRole("heading", { name: lotMaterial })).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Adicionar lote" })).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: /^Editar lote/ })).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: /ações do lote/i })).toHaveCount(0);
  await expect(viewer.getByRole("button", { name: /^Incluir ou remover/ })).toHaveCount(0);
  await viewer.keyboard.press("Escape");
  await viewer
    .getByRole("row")
    .filter({ hasText: lotMaterial })
    .first()
    .getByRole("cell")
    .last()
    .click({ button: "right" });
  await expect(viewer.getByRole("menuitem", { name: "Abrir ficha" })).toBeVisible();
  await expect(viewer.getByRole("menuitem", { name: /^(Dar baixa|Consumir)…$/ })).toHaveCount(0);
  await expect(viewer.getByRole("menuitem", { name: "Editar cadastro…" })).toHaveCount(0);
  await viewer.keyboard.press("Escape");
  await viewer.goto("/inventario/materiais/novo");
  await expect(viewer).toHaveURL(/\/inventario\/materiais$/);
  await viewer.goto("/rapido/inventario/novo");
  await expect(viewer).toHaveURL(/\/rapido$|\/$/);
  // volta ao Início, que tem a busca geral (para consultar), mas sem o Registro rápido
  await expect(viewer.getByRole("link", { name: "Registro rápido" })).toHaveCount(0);
  await viewer.context().close();
});

test("converte saldo de lotes em peças na ficha, mantendo material, divisões, valores e histórico", async ({
  page,
}) => {
  await page.goto("/inventario/materiais/novo");
  await page.getByLabel("Nome").fill(incorrectMaterial);
  await page.getByRole("radio", { name: /^Por quantidade/ }).click();
  await page.getByRole("checkbox", { name: "Registrar a primeira entrada agora" }).click();
  await chooseOption(page, "Divisão", root);
  await page.getByLabel("Quantidade", { exact: true }).fill("2");
  await page.getByLabel("Valor estimado (unidade)").fill("42,00");
  await page.getByRole("button", { name: "Cadastrar material" }).click();
  await expect(page.getByRole("heading", { name: incorrectMaterial })).toBeVisible();
  const materialId = new URL(page.url()).pathname.split("/").at(-1)!;

  await page.goto(`/inventario/materiais?q=${encodeURIComponent(incorrectMaterial)}`);
  const listUrl = page.url();
  await page.getByRole("link", { name: incorrectMaterial, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: incorrectMaterial, exact: true });
  await sheet.getByRole("button", { name: "Adicionar lote" }).click();
  const add = page.getByRole("dialog", { name: "Adicionar lote" });
  await chooseOption(page, "Divisão", `${root} › ${sub}`, add);
  await chooseOption(page, "Condição", "Regular", add);
  await add.getByLabel("Valor estimado (unidade)").fill("25,00");
  await add.getByRole("button", { name: "Adicionar" }).click();
  await expect(add).toHaveCount(0);

  await sheet.getByRole("button", { name: "Editar cadastro" }).click();
  const edit = page.getByRole("dialog", { name: `Editar ${incorrectMaterial}` });
  await edit.getByRole("button", { name: "Converter para controle por peça" }).click();
  const conversion = page.getByRole("dialog", { name: "Converter para controle por peça" });
  // A ficha atualiza o saldo depois da segunda entrada.
  await expect(conversion).toContainText("3 peças sem etiqueta");
  await expect(conversion).toContainText(`${root} › ${sub}`);
  await conversion.getByRole("button", { name: "Confirmar conversão" }).click();
  await expect(page.getByText("Material convertido. 3 peças criadas.")).toBeVisible();
  await expect(sheet).toContainText("Por peça");
  await expect(page).toHaveURL(listUrl);
  await chooseOption(page, "Divisão", "Todas as divisões", sheet);
  const units = sheet.getByRole("table", { name: "Peças do material" });
  await expect(units.getByRole("row")).toHaveCount(4);
  await expect(units.getByText("R$ 42,00")).toHaveCount(2);
  await expect(units.getByText("Regular", { exact: true })).toHaveCount(1);
  expect(psql(`select sum(quantity) from public.inventory_lots where material_id = ${literal(materialId)}`)).toBe("0");

  await sheet.getByRole("link", { name: "Ver histórico" }).click();
  await expect(page).toHaveURL((url) => url.pathname === `/inventario/materiais/${materialId}`);
  const history = page.getByRole("table", { name: "Histórico de movimentações do material" });
  await expect(history).toContainText("Controle convertido para peça");
  await expect(history.getByText("Entrada", { exact: true })).toHaveCount(2);
});
