import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, uniqueName } from "./support/entries";
import { ensureInventoryMember, pageAs } from "./support/members";

// Ações (Programa de Grupo, 031–036): o Editor cria o plano do ano, cadastra um evento já com a ação dele (acompanhada
// mês a mês da preparação até o evento), marca o acompanhamento na página do mês (que leva a marca para o mês seguinte), vê a linha do tempo e o PDF; quem só
// consulta não cadastra nem marca. Também: ação por seção com a linha do grupo e ação por pessoa (nominal). O plano do
// ano dos testes é apagado antes e depois (leva eventos e ações).
test.describe.configure({ mode: "serial" });

const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const year = Number(today.slice(0, 4));
const month = today.slice(0, 7);
const nextMonth = (() => {
  const d = new Date(`${month}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 7);
})();
// evento no mês seguinte (dentro do ano: em dezembro, o teste usa o próprio mês)
const eventMonth = nextMonth.startsWith(String(year)) ? nextMonth : month;
const eventDate = `${eventMonth}-20`;
const VIEWER = "e2e.acoes.consulta@example.org";

const TROOP = uniqueName("Tropa ações");
const VOLUNTEER = uniqueName("Voluntário ações");
const NICK = `V${Date.now().toString(36).slice(-6)}`;

const dropPlan = () => psql(`delete from public.task_plans where group_id = ${group} and year = ${year};`);
test.beforeAll(dropPlan);
test.afterAll(dropPlan);
test.afterAll(() =>
  psql(`
    delete from public.associates where group_id = ${group} and name = ${literal(VOLUNTEER)};
    update public.sections set active = false where group_id = ${group} and name = ${literal(TROOP)};
  `),
);

test("Editor cria o plano, o evento com a ação dele e marca o mês", async ({ page }) => {
  await page.goto("/acoes");
  await expect(page).toHaveURL(/\/acoes\/mes\/\d{4}-\d{2}$/);
  await expect(page.locator("html")).toHaveAttribute("data-app", "acoes");

  await page.goto("/acoes/configuracoes/plano?novo=1");
  await page.getByLabel("Ano", { exact: true }).fill(String(year));
  await page.getByLabel("Acompanhar a partir de").fill(`${year}-01-01`);
  await page.getByRole("button", { name: "Criar o plano" }).click();
  await expect(page).toHaveURL(`/acoes/configuracoes/plano?ano=${year}`);
  await expect(page.getByRole("heading", { name: `Plano de ${year}` })).toBeVisible();

  await page.goto("/acoes/eventos");
  // "Novo" na tela de Eventos abre o cadastro único já em "Evento"
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await expect(dialog.getByRole("radio", { name: /^Evento/ })).toBeChecked();
  await dialog.getByLabel("Nome do evento").fill("E2E Acampamento de teste");
  await dialog.getByLabel("Nome curto").fill("E2E Acamp");
  await dialog.getByLabel("Data (ou início)").fill(eventDate);
  await dialog.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  await dialog.getByLabel("Origem").fill("059; calendário");
  await dialog.getByRole("button", { name: "Cadastrar evento" }).click();
  await expect(page.getByText("Evento cadastrado.")).toBeVisible();
  await expect(page.getByRole("cell", { name: /E2E Acampamento de teste/ }).first()).toBeVisible();

  // a ação do evento aparece na página do mês, com a data do evento e a origem
  await page.goto(`/acoes/mes/${month}`);
  const card = page.getByRole("article", { name: "E2E Acampamento de teste" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("DME");
  await expect(card).toContainText("(059) · (calendário)");
  // a célula do mês abre o editor: OK e a observação gravam na hora (sem toast; só erro avisa): confere recarregando
  await card
    .getByRole("button", { name: /: sem marca$/ })
    .last()
    .click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await card.getByRole("button", { name: /: OK$/ }).last().click();
  await page.getByLabel("Observação").fill("Local reservado");
  await page.getByRole("button", { name: "Salvar observação" }).click();
  await expect(async () => {
    await page.reload();
    await expect(card.getByRole("button", { name: /: OK, Local reservado$/ })).toHaveCount(1);
  }).toPass({ timeout: 20_000 });

  // no mês do evento (se for outro), o mês atual aparece como histórico com a marca
  if (eventMonth !== month) {
    await page.goto(`/acoes/mes/${eventMonth}`);
    const later = page.getByRole("article", { name: "E2E Acampamento de teste" });
    await expect(later.getByRole("button", { name: /: OK, Local reservado$/ })).toHaveCount(1);
  }
});

test("marca sem sinal vai para a fila; com a caixa mudada no servidor, pede para enviar por cima", async ({
  page,
  context,
}) => {
  const value = () =>
    psql(`
      select coalesce(c.value, '') from public.task_checks c join public.tasks t on t.id = c.task_id
      where t.group_id = ${group} and t.title = 'E2E Acampamento de teste' and c.period = '${month}-01';`);
  const queueButton = page.getByRole("button", { name: /na fila$/ });
  await page.goto(`/acoes/mes/${month}`);
  const card = page.getByRole("article", { name: "E2E Acampamento de teste" });
  await expect(card.getByRole("button", { name: /: OK, Local reservado$/ })).toHaveCount(1);

  // sem sinal: NÃO fica na fila (caixa tracejada) e vai sozinha quando a conexão volta
  await context.setOffline(true);
  await card.getByRole("button", { name: /: OK, Local reservado$/ }).click();
  await page.getByRole("button", { name: "NÃO", exact: true }).click();
  await expect(page.getByText("Sem sinal: marca guardada na fila.")).toBeVisible();
  await expect(card.getByRole("button", { name: /: NÃO, Local reservado \(na fila para enviar\)$/ })).toHaveCount(1);
  await expect(queueButton).toHaveText("1 na fila");
  expect(value()).toBe("ok");
  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  await expect(queueButton).toHaveCount(0);
  expect(value()).toBe("nao");
  // marca que veio da fila fica para um Editor revisar (050), mesmo gravada por Editor
  await expect(card.getByRole("button", { name: /: NÃO, Local reservado \(para revisar\)$/ })).toHaveCount(1);

  // conflito: outra pessoa mudou a caixa enquanto esta estava sem sinal
  await context.setOffline(true);
  await card.getByRole("button", { name: /: NÃO, Local reservado \(para revisar\)$/ }).click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(queueButton).toHaveText("1 na fila");
  psql(`
    update public.task_checks c set value = 'na' from public.tasks t
    where t.id = c.task_id and t.group_id = ${group} and t.title = 'E2E Acampamento de teste' and c.period = '${month}-01';`);
  await context.setOffline(false);
  await expect(page.getByText(/^Não enviado: Acompanhamento: E2E Acampamento de teste/)).toBeVisible();
  expect(value()).toBe("na");
  await queueButton.click();
  await expect(page.getByRole("list", { name: "Registros na fila" })).toContainText(
    "A caixa mudou desde que foi marcada sem sinal (agora: -----",
  );
  await page.getByRole("button", { name: "Enviar por cima" }).click();
  await expect(page.getByText(/^Enviado: Acompanhamento: E2E Acampamento de teste/)).toBeVisible();
  expect(value()).toBe("ok");
  await expect(queueButton).toHaveCount(0);
});

test("linha do tempo, lista e PDF do mês", async ({ page, request }) => {
  await page.goto(`/acoes/linha-do-tempo?ano=${year}`);
  await expect(page.getByRole("table", { name: "Calendário" })).toContainText("E2E Acamp");
  // seletor de ano à direita; o cartão do evento abre no hover, com quem prepara, "Acompanhar ação", e "Ver evento" leva à linha dele
  await expect(page.getByLabel("Ano", { exact: true })).toContainText(String(year));
  await page.getByRole("button", { name: /^E2E Acampamento de teste, / }).hover();
  await expect(page.getByText("Preparação:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Acompanhar ação", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Ver evento" }).click();
  await expect(page).toHaveURL(/\/acoes\/eventos\?ano=\d{4}#evento-/);
  await expect(page.locator("tr[data-focused=true]")).toContainText("E2E Acampamento de teste");
  await page.goto("/acoes/lista");
  await expect(page.getByRole("link", { name: "E2E Acampamento de teste" })).toBeVisible();
  const response = await request.get(`/acoes/relatorios/mes?mes=${month}`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
});

test("quem só consulta as Ações não cadastra nem marca", async ({ browser }) => {
  await ensureInventoryMember(VIEWER, "viewer");
  psql(
    `update public.memberships set tasks_role = 'viewer' where user_id = (select id from auth.users where email = ${literal(VIEWER)});`,
  );
  const page = await pageAs(browser, VIEWER);
  await page.goto(`/acoes/mes/${month}`);
  const card = page.getByRole("article", { name: "E2E Acampamento de teste" });
  await expect(card).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo", exact: true })).toHaveCount(0);
  // as células só mostram a marca, sem botão para marcar
  await expect(card.getByRole("button")).toHaveCount(0);
  await page.context().close();
});

test("ação por seção com a linha do grupo e ação por pessoa", async ({ page }) => {
  psql(`
    insert into public.sections(group_id, branch, name) values (${group}, 'escoteiro', ${literal(TROOP)});
    insert into public.associates(group_id, name, nickname, branch) values (${group}, ${literal(VOLUNTEER)}, ${literal(NICK)}, 'adulto');
  `);
  const due = `${month}-28`;

  // sem data fixa, uma vez com prazo "até", por seção + linha do grupo: uma linha por seção ativa (a nova entre elas) e a
  // do grupo; cada uma marca sozinha
  await page.goto(`/acoes/mes/${month}`);
  await page.getByRole("button", { name: "Novo", exact: true }).first().click();
  let dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await dialog.getByRole("radio", { name: /^Sem data fixa/ }).click();
  // o tipo só mostra o que vale para ele: sem campo de mês nem de meses na "uma vez"
  await expect(dialog.getByLabel("Mês", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Descrição da ação").fill("E2E Inventário por seção");
  await dialog.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  await chooseOption(page, "Acompanhar por", "Por seção", dialog);
  await dialog.getByRole("checkbox", { name: "Incluir uma linha para o grupo ou a Diretoria" }).check();
  await dialog.getByLabel("Prazo: até (opcional)").fill(due);
  await dialog.getByRole("button", { name: "Cadastrar sem data fixa" }).click();
  await expect(page.getByText("Ação cadastrada.").last()).toBeVisible();

  const bySection = page.getByRole("article", { name: "E2E Inventário por seção" });
  await expect(bySection.getByRole("button", { name: `${TROOP}: sem marca` })).toBeVisible();
  await expect(bySection.getByRole("button", { name: "Grupo: sem marca" })).toBeVisible();
  await bySection.getByRole("button", { name: `${TROOP}: sem marca` }).click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(async () => {
    await page.reload();
    await expect(bySection.getByRole("button", { name: `${TROOP}: sem marca` })).toHaveCount(0);
    await expect(bySection.getByRole("button", { name: "Grupo: sem marca" })).toBeVisible();
  }).toPass({ timeout: 20_000 });

  // ação do mês, por pessoa: vai para Datas; as linhas são as pessoas acompanhadas (pelo apelido), não os responsáveis
  await page.getByRole("button", { name: "Novo", exact: true }).first().click();
  dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await dialog.getByRole("radio", { name: /^Ação do mês/ }).click();
  await dialog.getByLabel("Descrição da ação").fill("E2E Inscrição no curso");
  await dialog.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  await chooseOption(page, "Acompanhar por", "Por pessoa", dialog);
  await dialog.getByLabel("Pessoas acompanhadas").fill(NICK);
  await page.getByRole("option", { name: new RegExp(`^${NICK}`) }).click();
  await dialog.getByLabel("Mês", { exact: true }).fill(month);
  await dialog.getByRole("button", { name: "Cadastrar ação do mês" }).click();
  await expect(page.getByText("Ação cadastrada.").last()).toBeVisible();

  const dates = page.getByRole("region", { name: /^Datas/ });
  const byPerson = dates.getByRole("article", { name: "E2E Inscrição no curso" });
  await expect(byPerson.getByRole("button", { name: `${NICK}: sem marca` })).toBeVisible();
  await expect(byPerson.getByRole("button", { name: /^DME: / })).toHaveCount(0);
});
