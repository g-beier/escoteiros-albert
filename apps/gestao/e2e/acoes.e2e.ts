import { expect, test } from "@playwright/test";
import { currentYear, today } from "./support/dates";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, uniqueName } from "./support/entries";
import { joinGroup, pageAs } from "./support/members";

// Ações (Programa de Grupo, 031–036): o Editor cria o plano do ano, cadastra um evento já com a ação dele (acompanhada
// mês a mês da preparação até o evento), marca o acompanhamento na página do mês (que leva a marca para o mês seguinte), vê a linha do tempo e o PDF; quem só
// consulta não cadastra nem marca. Também: ação por seção com a linha do grupo e ação por pessoa (nominal). O plano do
// ano dos testes é apagado antes e depois (leva eventos e ações).
test.describe.configure({ mode: "serial" });

const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const year = currentYear();
const month = today().slice(0, 7);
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

  // os meses do plano são um rascunho: altera-se mais de um e salva-se de uma vez
  // como numa planilha: Enter desce para o mês seguinte; Ctrl/⌘+Enter grava o rascunho
  await page.getByLabel(/^Observação de janeiro/i).fill("Reunião de pais");
  await page.getByLabel(/^Observação de janeiro/i).press("Enter");
  await expect(page.getByLabel(/^Observação de fevereiro/i)).toBeFocused();
  await page.keyboard.type("Volta às atividades");
  await expect(page.getByText("2 meses alterados, ainda não salvos.")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByText("2 meses salvos.").last()).toBeVisible();
  await expect(page.getByText("Nenhuma alteração.")).toBeVisible();
  await expect(page.getByLabel(/^Observação de fevereiro/i)).toHaveValue("Volta às atividades");

  await page.goto("/acoes/eventos");
  // "Novo" na tela de Eventos abre o cadastro único já em "Evento"
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await expect(dialog.getByRole("radio", { name: /^Evento/ })).toBeChecked();
  // abre com o foco no primeiro campo
  await expect(dialog.getByLabel("Nome do evento")).toBeFocused();
  await dialog.getByLabel("Nome do evento").fill("E2E Acampamento de teste");
  await dialog.getByLabel("Nome curto").fill("E2E Acamp");
  await dialog.getByLabel("Tema", { exact: true }).fill("Florestas em ação");
  // Esc depois de digitar pergunta antes de descartar; "Continuar editando" (o foco inicial) mantém tudo
  await page.keyboard.press("Escape");
  const discard = page.getByRole("alertdialog", { name: "Descartar o que foi digitado?" });
  await expect(discard.getByRole("button", { name: "Continuar editando" })).toBeFocused();
  await discard.getByRole("button", { name: "Continuar editando" }).click();
  await expect(discard).toHaveCount(0);
  await expect(dialog.getByLabel("Nome curto")).toHaveValue("E2E Acamp");
  await dialog.getByLabel("Data (ou início)").fill(eventDate);
  await dialog.getByLabel("Nome do acompanhamento").fill("E2E Acampamento de teste");
  await dialog.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  const origin = dialog.getByRole("combobox", { name: "Origem" });
  await origin.fill("059");
  await page.getByRole("option", { name: /^059/ }).click();
  await origin.fill("Calendário");
  await page.getByRole("option", { name: /Calendário/ }).click();
  await dialog.getByRole("button", { name: "Cadastrar evento" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("cell", { name: /E2E Acampamento de teste/ }).first()).toBeVisible();

  // a ação do evento aparece na página do mês, com a data do evento e a origem
  await page.goto(`/acoes/mes/${month}`);
  // por responsável (padrão): a ação é uma linha no grupo do DME, que leva o nome na faixa de cima
  const card = page
    .getByRole("region", { name: "Responsável: DME" })
    .getByRole("article", { name: "E2E Acampamento de teste" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("(059) · Calendário");
  // a célula do mês abre o editor: marca, data e observação gravam sozinhas (espera curta; sem toast, só erro avisa) e
  // o editor não fecha ao escolher a marca; Enter ou "Fechar" fecham gravando o que faltar. Confere recarregando
  await card
    .getByRole("button", { name: /: sem marca$/ })
    .last()
    .click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.getByLabel("Observação")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Salvo" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await card.getByRole("button", { name: /: OK$/ }).last().click();
  await page.getByLabel("Observação").fill("Local reservado");
  await page.getByLabel("Observação").press("Enter");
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

test("navegador que diz estar sem rede, com ela funcionando: a marca grava direto e a fila sai", async ({
  page,
  context,
}) => {
  const value = () =>
    psql(`
      select coalesce(c.value, '') from public.task_checks c join public.tasks t on t.id = c.task_id
      where t.group_id = ${group} and t.title = 'E2E Acampamento de teste' and c.period = '${month}-01';`);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => false }));
  await page.goto(`/acoes/mes/${month}`);
  const card = page.getByRole("article", { name: "E2E Acampamento de teste" });
  const mark = async (name: string) => {
    await card.getByRole("button", { name: /, Local reservado/ }).click();
    await page.getByRole("button", { name, exact: true }).click();
    await page.getByRole("button", { name: "Fechar", exact: true }).click();
    // o banco muda antes da tela: reabrir com a marca antiga na caixa faria o próximo clique desmarcar em vez de marcar
    await expect(card.getByRole("button", { name: new RegExp(`: ${name}, Local reservado`) })).toHaveCount(1);
  };
  const queueButton = page.getByRole("button", { name: /na fila$/ });
  await mark("NÃO");
  await expect.poll(value).toBe("nao");
  await expect(queueButton).toHaveCount(0);

  // uma queda de verdade ainda enfileira, e a fila sai mesmo com o navegador dizendo que não há rede
  await context.setOffline(true);
  await mark("OK");
  await expect(queueButton).toHaveText("1 na fila");
  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  await expect.poll(value).toBe("ok");
  // a caixa já mostra a marca do servidor, não mais a da fila
  await expect(card.getByRole("button", { name: /: OK, Local reservado( \(para revisar\))?$/ })).toHaveCount(1);
  // sem a revisão pendente que a fila deixa: o próximo teste parte de um OK comum
  await mark("NÃO");
  await expect.poll(value).toBe("nao");
  await mark("OK");
  await expect.poll(value).toBe("ok");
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
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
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
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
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
  // o endereço antigo continua valendo, com os filtros
  await page.goto(`/acoes/linha-do-tempo?ano=${year}`);
  await expect(page).toHaveURL(new RegExp(`/acoes/calendario\\?ano=${year}`));
  await expect(page.getByRole("region", { name: "Calendário" })).toContainText("E2E Acamp");
  // cor do bloco: sem escolha, a do responsável (DME, azul); escolhida no evento, a escolhida (areia)
  const blockColors = () =>
    page
      .getByRole("button", { name: /^E2E Acampamento de teste, / })
      .locator("..")
      .locator("[style*=background]")
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  await expect.poll(blockColors).toContain("rgb(153, 204, 255)");
  psql(`update public.task_events set color = 'areia' where title = 'E2E Acampamento de teste';`);
  await page.reload();
  await expect.poll(blockColors).toContain("rgb(216, 195, 160)");
  psql(`update public.task_events set color = null where title = 'E2E Acampamento de teste';`);
  await page.reload();
  // seletor de ano à direita; o cartão do evento abre no clique, com os responsáveis, "Acompanhar ação", e "Ver em Eventos" leva à linha dele
  await expect(page.getByLabel("Ano", { exact: true })).toContainText(String(year));
  await page.getByRole("button", { name: /^E2E Acampamento de teste, / }).click();
  await expect(page.locator("[data-slot=popover-content]").getByText(/^Responsáve(l|is)$/)).toBeVisible();
  await page.getByRole("button", { name: "Acompanhar ação", exact: true }).click();
  // a janela pede o cartão ao abrir: o mesmo cartão do Acompanhamento, com o menu ⋯ e a grade
  const dialog = page.getByRole("dialog");
  const trackingCard = dialog.getByRole("article", { name: "E2E Acampamento de teste" });
  await expect(trackingCard).toBeVisible();
  await expect(trackingCard.getByText("Florestas em ação", { exact: true })).toBeVisible();
  await expect(trackingCard.getByRole("button", { name: "Mais ações de E2E Acampamento de teste" })).toBeVisible();
  await expect(dialog.getByRole("table", { name: "Acompanhamento: E2E Acampamento de teste" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: /^E2E Acampamento de teste, / }).click();
  await page.getByRole("link", { name: "Ver em Eventos" }).click();
  await expect(page).toHaveURL(/\/acoes\/eventos\?ano=\d{4}#evento-/);
  const focusedRow = page.locator("tr[data-focused=true]");
  await expect(focusedRow).toContainText("E2E Acampamento de teste");
  // o destaque sai por "Limpar filtros" ou com Esc, e a URL perde o #evento
  const focusedUrl = page.url();
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(focusedRow).toHaveCount(0);
  await expect(page).toHaveURL(/\/acoes\/eventos\?ano=\d{4}$/);
  await page.goto("/acoes");
  await page.goto(focusedUrl);
  await expect(focusedRow).toContainText("E2E Acampamento de teste");
  await page.keyboard.press("Escape");
  await expect(focusedRow).toHaveCount(0);
  await page.goto("/acoes/lista");
  await expect(page.getByRole("button", { name: "E2E Acampamento de teste", exact: true })).toBeVisible();
  // vista Acompanhamento: o mesmo recorte em cartões com a grade do ano; o Tipo é filtro da barra
  await page.getByRole("navigation", { name: "Vista" }).getByRole("link", { name: "Acompanhamento" }).click();
  await expect(page.getByRole("table", { name: "Acompanhamento: E2E Acampamento de teste" })).toBeVisible();
  await chooseOption(page, "Tipo", "Contínua", page.getByRole("region", { name: "Filtros" }));
  await expect(page).toHaveURL(/aba=acompanhamento.*tipo=continua|tipo=continua.*aba=acompanhamento/);
  await expect(page.getByRole("table", { name: "Acompanhamento: E2E Acampamento de teste" })).toHaveCount(0);
  await page.goto(`/acoes/lista?ano=${year}&q=florestas+em+acao`);
  // clicar abre o acompanhamento na mesma tela; a página da ação fica no ⋯
  await page.getByRole("button", { name: "E2E Acampamento de teste", exact: true }).click();
  await expect(page.getByRole("dialog", { name: /E2E Acampamento de teste/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /^Mais ações de E2E Acampamento de teste/ })
    .filter({ visible: true })
    .click();
  await page.getByRole("menuitem", { name: "Abrir a ação" }).click();
  await expect(page.getByRole("link", { name: /E2E Acampamento de teste · Florestas em ação/ })).toBeVisible();
  const response = await request.get(`/acoes/relatorios/mes?mes=${month}`);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
});

test("o calendário mantém as linhas do cabeçalho durante a rolagem", async ({ page }) => {
  for (const width of [1440, 800]) {
    await page.setViewportSize({ width, height: 600 });
    await page.goto(`/acoes/calendario?ano=${year}`);
    const calendar = page.getByRole("region", { name: "Calendário" });
    // só rola depois que a página abriu na posição inicial (hoje ou a guardada), que trocaria a rolagem do teste
    await expect(page.locator("[data-calendar-grid]")).toHaveAttribute("style", /--calendar-seen/);
    const organizer = calendar.locator("[data-row-label]").first();
    // Dá altura à faixa do evento do cenário para exercitar a rolagem vertical.
    await organizer.evaluate((element) => {
      element.style.minHeight = "1200px";
    });
    const month = calendar.getByText("Mês", { exact: true });
    const saturdays = calendar.getByText("Sábado", { exact: true });
    const place = calendar.getByText("Local", { exact: true });
    const service = calendar.getByText("Seção de serviço", { exact: true });
    const scroller = page.locator(".shell");
    await scroller.evaluate((element) => element.scrollTo(400, 0));
    const appHeader = page.getByRole("banner");
    expect((await appHeader.boundingBox())!.x).toBeCloseTo(0);
    // Rola até passar do topo do calendário, seja qual for a altura do cabeçalho da página acima dele.
    const top = await scroller.evaluate(
      (element, table) => {
        const offset = table!.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop;
        element.scrollTop = Math.round(offset) + 200;
        return element.scrollTop;
      },
      await calendar.elementHandle(),
    );
    const [monthBox, saturdaysBox, placeBox, serviceBox, organizerBox, appBox] = await Promise.all(
      [month, saturdays, place, service, organizer, appHeader].map((locator) => locator.boundingBox()),
    );
    expect(monthBox!.y).toBeCloseTo(0);
    expect(saturdaysBox!.y).toBeCloseTo(monthBox!.height);
    expect(placeBox!.y).toBeCloseTo(saturdaysBox!.y + saturdaysBox!.height);
    expect(serviceBox!.y).toBeCloseTo(placeBox!.y + placeBox!.height);
    expect(monthBox!.x).toBeCloseTo(0);
    expect(organizerBox!.x).toBeCloseTo(0);
    expect(organizerBox!.y).toBeLessThan(serviceBox!.y);
    expect(appBox!.y + appBox!.height).toBeLessThan(0);
    const cookieName = `geas-calendar-scroll-${year}-ano`;
    await expect
      .poll(async () => (await page.context().cookies(page.url())).find((cookie) => cookie.name === cookieName)?.value)
      .toBe(`400:${top}`);
    await page.reload();
    await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).toBe(400);
    await page.goto(`/acoes/calendario?ano=${year}&periodo=1s`);
    // cada período tem a sua posição; na primeira visita abre em hoje ou, com hoje fora dele, no começo
    await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).not.toBe(400);
  }
});

test("o calendário tem um cartão só: abre no clique, troca, e fecha com o mesmo evento, a rolagem e Esc", async ({
  page,
}) => {
  const other = uniqueName("Vizinho");
  psql(`
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, registration_until)
    select e.group_id, e.plan_id, e.organizer_id, ${literal(other)}, greatest(e.starts_on, current_date), current_date
      from public.task_events e where e.group_id = ${group} and e.title = 'E2E Acampamento de teste';`);
  try {
    await page.goto(`/acoes/calendario?ano=${year}`);
    const first = page.getByRole("button", { name: /^E2E Acampamento de teste, / });
    const second = page.getByRole("button", { name: new RegExp(`^${other}, .*inscrições até`) });
    const cards = page.locator("[data-slot=popover-content]");
    await first.hover();
    await page.waitForTimeout(400);
    await expect(cards).toHaveCount(0);
    await first.click();
    await expect(cards).toContainText("E2E Acampamento de teste");
    await second.click();
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText(other);
    // sem preparação, o prazo de inscrição fica só no cartão
    await expect(cards.getByText("Encerram hoje")).toBeVisible();
    await cards.getByRole("button", { name: "Fechar" }).click();
    await expect(cards).toHaveCount(0);
    await second.click();
    await expect(cards).toHaveCount(1);
    await second.click();
    await expect(cards).toHaveCount(0);
    await second.click();
    await expect(cards).toHaveCount(1);
    await page.locator(".shell").evaluate((element) => element.scrollBy(-200, 0));
    await expect(cards).toHaveCount(0);
    await second.focus();
    await page.keyboard.press("Enter");
    await expect(cards).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(cards).toHaveCount(0);
    await expect(second).toBeFocused();
    // editar pelo cartão abre o mesmo diálogo de Eventos
    await first.click();
    await cards.getByRole("button", { name: "Editar", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Editar evento" });
    await expect(dialog.getByRole("textbox", { name: "Nome do evento" })).toHaveValue("E2E Acampamento de teste");
    // no celular, lista por mês no lugar da grade
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/acoes/calendario?ano=${year}`);
    await expect(page.getByRole("region", { name: "Calendário" })).toBeHidden();
    await page.getByRole("button", { name: new RegExp(`^${other}, `) }).click();
    await expect(cards).toContainText(other);
  } finally {
    psql(`delete from public.task_events where group_id = ${group} and title = ${literal(other)};`);
  }
});

test("Ações do mês no Calendário: cor de quem responde e riscada só depois de feita", async ({ page }) => {
  // título longo, como os da planilha: a célula não passa da divisa do mês
  const title = `${uniqueName("Ação do mês")} com levantamento de vagas, funções e disponibilidade necessária por seção e área de gestão, com marcos de composição das equipes`;
  const area = uniqueName("Área");
  psql(`
    insert into public.task_areas(group_id, name, short, color) values (${group}, ${literal(area)}, 'E2E Verde', 'verde');
    with t as (
      insert into public.tasks(group_id, plan_id, kind, cadence, title, due_kind, due_on)
      select group_id, id, 'mes', 'unica', ${literal(title)}, 'mes', (date '${month}-01' + interval '1 month - 1 day')::date
        from public.task_plans where group_id = ${group} and year = ${year}
      returning id, group_id)
    insert into public.task_responsibles(task_id, group_id, area_id)
      select t.id, t.group_id, a.id from t join public.task_areas a on a.group_id = t.group_id and a.name = ${literal(area)};
  `);
  try {
    await page.goto(`/acoes/calendario?ano=${year}`);
    const calendar = page.getByRole("region", { name: "Calendário" });
    const cell = (state: string) =>
      calendar.getByRole("button", { name: new RegExp(`^Acompanhar ação: ${title}, ${state}, responsável: `) });
    await expect(cell("a fazer")).toHaveCSS("background-color", "rgb(141, 227, 141)");
    const [cellBox, monthBox] = await Promise.all([
      cell("a fazer").boundingBox(),
      calendar.locator("[data-month-notes]").filter({ hasText: title }).boundingBox(),
    ]);
    expect(cellBox!.x + cellBox!.width).toBeLessThanOrEqual(monthBox!.x + monthBox!.width);
    await cell("a fazer").click();
    const dialog = page.getByRole("dialog");
    // o mesmo cartão do Acompanhamento, com Data e Origem em colunas
    await expect(dialog.getByText("Origem", { exact: true }).first()).toBeVisible();
    await dialog
      .getByRole("button", { name: /: sem marca$/ })
      .last()
      .click();
    await page.getByRole("button", { name: "OK", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Salvo" })).toBeVisible();
    await page.getByRole("button", { name: "Fechar", exact: true }).last().click();
    await page.goto(`/acoes/calendario?ano=${year}`);
    await expect(cell("feita")).toBeVisible();
    await expect(calendar.getByText(/^1 de \d+ feitas?/)).toBeVisible();
    // a cor escolhida na ação vale no lugar da do responsável (feita: desbotada)
    const before = await cell("feita").evaluate((element) => getComputedStyle(element).backgroundColor);
    await cell("feita").click();
    await dialog.getByRole("button", { name: /^Mais ações de / }).click();
    await page.getByRole("menuitem", { name: "Editar…" }).click();
    const edit = page.getByRole("dialog", { name: "Editar ação" });
    await edit.getByRole("button", { name: "Mais opções" }).click();
    await expect(edit.getByRole("radio", { name: "Do responsável" })).toBeChecked();
    await edit.getByRole("radio", { name: "Lilás" }).check({ force: true });
    await edit.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(edit).toHaveCount(0);
    expect(psql(`select color from public.tasks where group_id = ${group} and title = ${literal(title)};`)).toContain(
      "lilas",
    );
    await page.goto(`/acoes/calendario?ano=${year}`);
    await expect(cell("feita")).not.toHaveCSS("background-color", before);
  } finally {
    psql(`
      delete from public.tasks where group_id = ${group} and title = ${literal(title)};
      delete from public.task_areas where group_id = ${group} and name = ${literal(area)};
    `);
  }
});

test("Editor marca o supersábado, o local e a seção de serviço pelo menu do sábado", async ({ page }) => {
  const SERVICE = uniqueName("Alcateia serviço");
  psql(`insert into public.sections(group_id, branch, name) values (${group}, 'lobinho', ${literal(SERVICE)});`);
  try {
    // primeiro sábado do mês do evento (dentro do plano, que começa em janeiro)
    const first = new Date(`${eventMonth}-01T12:00:00Z`);
    first.setUTCDate(1 + ((6 - first.getUTCDay() + 7) % 7));
    const saturday = first.toISOString().slice(0, 10);
    const planMonth = (column: string) =>
      psql(`select coalesce(${column}::text, '') from public.task_plan_months m join public.task_plans p on p.id = m.plan_id
            where p.group_id = ${group} and p.year = ${year} and m.month = '${eventMonth}-01';`);
    await page.goto(`/acoes/calendario?ano=${year}`);
    const cell = page.locator(`[data-plan-day="${saturday}"]`);
    await cell.click({ button: "right" });
    await page.getByRole("menuitemcheckbox", { name: "Supersábado" }).click();
    await expect(page.getByText("Supersábado marcado.")).toBeVisible();
    expect(planMonth("m.super_saturday")).toBe(saturday);
    await expect(cell).toHaveAttribute("title", /Supersábado/);

    // o clique na faixa da seção de serviço abre só a escolha da seção
    await page.locator(`[data-plan-month="${eventMonth}-01"]`).first().click();
    await page.getByRole("menuitemradio", { name: SERVICE }).click();
    await expect(page.getByText("Seção de serviço salva.")).toBeVisible();
    expect(planMonth("m.service_section_id")).not.toBe("");
    // trocar a seção mantém o supersábado do mês
    expect(planMonth("m.super_saturday")).toBe(saturday);
    await expect(page.getByRole("region", { name: "Calendário" })).toContainText(SERVICE);

    // o clique no local abre só a escolha do local
    const place = page.locator(`[data-plan-place="${saturday}"]`);
    await place.click();
    await page.getByRole("menuitemradio", { name: "Extrassede" }).click();
    await expect(place).toContainText("Extrassede");
    await place.click();
    await page.getByRole("menuitemradio", { name: "Nenhum", exact: true }).click();
    await expect(place).not.toContainText("Extrassede");

    // clique comum no sábado: o mesmo menu do clique direito
    await cell.click();
    await expect(page.getByRole("menuitemcheckbox", { name: "Supersábado" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("menuitemcheckbox", { name: "Supersábado" }).click();
    await expect(page.getByText("Supersábado desmarcado.")).toBeVisible();
    expect(planMonth("m.super_saturday")).toBe("");
    expect(planMonth("m.service_section_id")).not.toBe("");
  } finally {
    psql(`
      update public.task_plan_months m set service_section_id = null, super_saturday = null from public.task_plans p
      where p.id = m.plan_id and p.group_id = ${group} and p.year = ${year} and m.month = '${eventMonth}-01';
      update public.sections set active = false where group_id = ${group} and name = ${literal(SERVICE)};`);
  }
});

test("Ocultar preparação vale na próxima visita e o feriado marcado no evento pinta o sábado", async ({ page }) => {
  const holiday = uniqueName("Feriado");
  // segunda-feira logo depois do primeiro sábado do mês do evento
  psql(`
    insert into public.task_organizers(group_id, name, external, commemorative)
    values (${group}, ${literal(holiday)}, true, true);
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on)
    select ${group}, p.id, o.id, ${literal(holiday)},
      (date '${eventMonth}-01' + ((6 - extract(dow from date '${eventMonth}-01')::int + 7) % 7) + 2)
    from public.task_plans p, public.task_organizers o
    where p.group_id = ${group} and p.year = ${year} and o.group_id = ${group} and o.name = ${literal(holiday)};`);
  try {
    await page.goto(`/acoes/calendario?ano=${year}`);
    const bands = page.locator("[data-event-band]");
    await expect(bands.first()).toBeAttached();
    await page.getByRole("button", { name: "Ocultar preparação" }).click();
    await expect(bands).toHaveCount(0);
    await page.goto(`/acoes/calendario?ano=${year}`);
    await expect(bands).toHaveCount(0);

    await page.getByRole("button", { name: new RegExp(`^${holiday}, `) }).click();
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("checkbox", { name: "Feriado" }).check();
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator(`[data-plan-day][title*="Feriado próximo: ${holiday}"]`)).toHaveCount(1);
  } finally {
    psql(`
      delete from public.task_events where group_id = ${group} and title = ${literal(holiday)};
      delete from public.task_organizers where group_id = ${group} and name = ${literal(holiday)};`);
  }
});

test("filtra eventos por texto, órgão e datas", async ({ page }) => {
  await page.goto(`/acoes/eventos?ano=${year}`);
  const event = page.getByRole("row", { name: /E2E Acampamento de teste/ });
  const organizer = (await event.getByRole("cell").nth(4).innerText()).trim(); // Data, Evento, Local, Responsável, Órgão
  const filters = page.getByRole("region", { name: "Filtros" });
  // "Novo" fica nas ações do cabeçalho, como nas outras telas; a linha de filtros cabe no celular
  const newButton = page.locator(".geas-page-header__actions").getByRole("button", { name: "Novo", exact: true });
  await expect(newButton).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await filters.evaluate((form) => form.scrollWidth)).toBeLessThanOrEqual(
    await filters.evaluate((form) => form.clientWidth),
  );
  await expect(newButton).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await filters.getByLabel("Buscar evento").fill("é2e acamp");
  const organizerFilter = filters.getByRole("combobox", { name: "Órgãos", exact: true });
  await organizerFilter.click();
  const options = page.getByRole("listbox").getByRole("option");
  await options.getByText(organizer, { exact: true }).click();
  await options.filter({ hasNotText: organizer }).first().click();
  await page.keyboard.press("Escape");
  await expect(organizerFilter).toContainText("2 órgãos");
  await filters.getByLabel("De", { exact: true }).fill(eventDate);
  await filters.getByLabel("Até", { exact: true }).fill(eventDate);
  // aplica na hora, sem botão "Filtrar"
  await expect(page).toHaveURL(/ate=\d{4}-\d{2}-\d{2}/);
  expect(new URL(page.url()).searchParams.getAll("orgao")).toHaveLength(2);
  await expect(event).toBeVisible();
  await page.reload();
  await expect(filters.getByLabel("Buscar evento")).toHaveValue("é2e acamp");
  await expect(organizerFilter).toContainText("2 órgãos");
  await filters.getByLabel("De", { exact: true }).fill(`${eventMonth}-21`);
  await filters.getByLabel("Até", { exact: true }).fill("");
  await expect(page).not.toHaveURL(/ate=/);
  await expect(page.getByText("Nenhum evento com esses filtros.")).toBeVisible();
  await filters.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(event).toBeVisible();
  await expect(filters.getByLabel("Buscar evento")).toHaveValue("");
  await expect(organizerFilter).toContainText("Todos os órgãos");

  // "a definir": o local do evento e o responsável da ação que o acompanha aparecem na lista, cada um na sua célula
  psql(`
    update public.task_events set pending_fields = array['local'] where title = 'E2E Acampamento de teste';
    update public.tasks set pending_fields = array['responsavel'] where title = 'E2E Acampamento de teste';
  `);
  await page.reload();
  await expect(event.getByRole("cell").nth(2)).toContainText("a definir");
  await expect(event.getByRole("cell").nth(3)).toContainText("a definir");
  await filters.getByRole("link", { name: /a definir/ }).click();
  await expect(page).toHaveURL(/definir=1/);
  await expect(event).toBeVisible();
  psql(`
    update public.task_events set pending_fields = '{}' where title = 'E2E Acampamento de teste';
    update public.tasks set pending_fields = '{}' where title = 'E2E Acampamento de teste';
  `);
});

test("quem só consulta as Ações não cadastra nem marca", async ({ browser }) => {
  joinGroup(VIEWER, ["acoes:ver"]);
  const page = await pageAs(browser, VIEWER);
  await page.goto(`/acoes/mes/${month}`);
  const card = page.getByRole("article", { name: "E2E Acampamento de teste" });
  await expect(card).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo", exact: true })).toHaveCount(0);
  // as células só mostram a marca, sem botão para marcar; o ⋯ só leva à página da ação
  await expect(card.getByRole("button")).toHaveCount(1);
  await card.getByRole("button", { name: /^Mais ações/ }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Abrir a ação", "Comentários…"]);
  // o Calendário não oferece o menu do sábado (supersábado, seção de serviço)
  await page.goto(`/acoes/calendario?ano=${year}`);
  await expect(page.getByRole("region", { name: "Calendário" })).toBeVisible();
  await expect(page.locator("[data-plan-day], [data-plan-place], [data-plan-month]")).toHaveCount(0);
  await page.context().close();
});

test("sem data fixa uma vez: aparece nos meses marcados e segue enquanto não é feita", async ({ page }) => {
  await page.goto(`/acoes/mes/${year}-01?ano=${year}`);
  await page.getByRole("button", { name: "Novo", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await dialog.getByRole("radio", { name: /^Sem data fixa/ }).click();
  await dialog.getByLabel("Descrição da ação").fill("E2E Síntese do Fórum de Jovens");
  await dialog.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  await chooseOption(page, "Acompanhar por", "Grupo (uma linha)", dialog);
  // os meses fazem o papel do prazo: vêm todos marcados; fica com janeiro e março
  await expect(dialog.getByLabel(/^Prazo/)).toHaveCount(0);
  const months = dialog.getByRole("group", { name: "Meses em que deve ser feita" });
  for (const box of await months.getByRole("checkbox").all()) await box.uncheck();
  await months.getByRole("checkbox", { name: /^jan$/i }).check();
  await months.getByRole("checkbox", { name: /^mar$/i }).check();
  await dialog.getByRole("button", { name: "Cadastrar sem data fixa" }).click();
  await expect(page.getByText("Ação cadastrada.").last()).toBeVisible();
  const card = page.getByRole("article", { name: "E2E Síntese do Fórum de Jovens" });
  await expect(card).toBeVisible();
  // fevereiro não é marcado, mas a ação segue enquanto não for feita
  await page.goto(`/acoes/mes/${year}-02?ano=${year}`);
  await expect(card).toBeVisible();
  await page.goto(`/acoes/mes/${year}-03?ano=${year}`);
  await expect(card).toBeVisible();
  // caixa única de acompanhamento único: na linha do título, sem rótulo de meses (a Data diz quando)
  const tracking = card.getByRole("group", { name: "Acompanhamento: E2E Síntese do Fórum de Jovens" });
  const mark = tracking.getByRole("button", { name: /sem marca/ });
  await expect(mark).toHaveCount(1);
  await mark.click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  // feita: some dos meses depois do mês em que foi marcada (hoje); janeiro continua mostrando
  await expect(async () => {
    await page.reload();
    await expect(card.getByRole("button", { name: /sem marca/ })).toHaveCount(0);
  }).toPass({ timeout: 20_000 });
  await page.goto(`/acoes/mes/${year}-01?ano=${year}`);
  await expect(card).toBeVisible();
});

test("ação por seção com a linha do grupo e ação por pessoa", async ({ page }) => {
  psql(`
    insert into public.sections(group_id, branch, name) values (${group}, 'escoteiro', ${literal(TROOP)});
    insert into public.associates(group_id, name, nickname, branch) values (${group}, ${literal(VOLUNTEER)}, ${literal(NICK.toUpperCase())}, 'adulto');
  `);
  // sem data fixa, uma vez (todos os meses), por seção + linha do grupo: uma linha por seção ativa (a nova entre elas) e a
  // do grupo; cada uma marca sozinha
  await page.goto(`/acoes/mes/${month}`);
  await page.getByRole("button", { name: "Novo", exact: true }).first().click();
  let dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await dialog.getByRole("radio", { name: /^Sem data fixa/ }).click();
  // sem mês nem prazo: os meses marcados (todos, por padrão) fazem esse papel
  await expect(dialog.getByLabel("Mês", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Descrição da ação").fill("E2E Inventário por seção");
  await dialog.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  await chooseOption(page, "Acompanhar por", "Por seção", dialog);
  await dialog.getByRole("checkbox", { name: "Incluir uma linha para o grupo ou a Diretoria" }).check();
  await dialog.getByRole("button", { name: "Cadastrar sem data fixa" }).click();
  await expect(page.getByText("Ação cadastrada.").last()).toBeVisible();

  const bySection = page.getByRole("article", { name: "E2E Inventário por seção" });
  await expect(bySection.getByRole("button", { name: `${TROOP}: sem marca` })).toBeVisible();
  await expect(bySection.getByRole("button", { name: "Grupo: sem marca" })).toBeVisible();
  await bySection.getByRole("button", { name: `${TROOP}: sem marca` }).click();
  await page.getByRole("button", { name: "OK", exact: true }).click();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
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
  // a busca acha pelo apelido; a lista mostra só o nome completo (o apelido fica no chip)
  await dialog.getByLabel("Pessoas acompanhadas").fill(NICK);
  await page.getByRole("option", { name: VOLUNTEER.toLocaleUpperCase("pt-BR"), exact: true }).click();
  await expect(dialog.getByText(NICK, { exact: true })).toBeVisible();
  await dialog.getByLabel("Mês", { exact: true }).fill(month);
  await dialog.getByRole("button", { name: "Cadastrar ação do mês" }).click();
  await expect(page.getByText("Ação cadastrada.").last()).toBeVisible();

  const dates = page.getByRole("region", { name: "Responsável: DME" });
  const byPerson = dates.getByRole("article", { name: "E2E Inscrição no curso" });
  await expect(byPerson.getByRole("button", { name: `${NICK}: sem marca`, exact: true })).toBeVisible();
  await expect(byPerson.getByRole("rowheader", { name: NICK, exact: true })).toHaveCSS("text-transform", "none");
  await expect(byPerson.getByRole("button", { name: /^DME: / })).toHaveCount(0);

  // excluir direto do Acompanhamento, pelo menu ⋯ do cartão (com confirmação), sem sair da página
  await byPerson.getByRole("button", { name: "Mais ações de E2E Inscrição no curso" }).click();
  await page.getByRole("menuitem", { name: "Excluir ação…" }).click();
  // confirmação do app: o foco começa em Cancelar (Enter não apaga sem querer)
  const confirm = page.getByRole("alertdialog");
  await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await confirm.getByRole("button", { name: "Excluir ação" }).click();
  await expect(page.getByText("Ação excluída.").last()).toBeVisible();
  await expect(dates.getByRole("article", { name: "E2E Inscrição no curso" })).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/acoes/mes/${month}$`));
});

test("excluir evento permite desvincular uma ação e excluir outra", async ({ page }) => {
  await page.goto(`/acoes/eventos?ano=${year}`);
  const event = page.getByRole("row", { name: /E2E Acampamento de teste/ });
  const menu = event.getByRole("button", { name: "Mais ações de E2E Acampamento de teste" });
  await menu.click();
  await page.getByRole("menuitem", { name: "Criar ação vinculada…" }).click();
  const create = page.getByRole("dialog", { name: "Criar ação vinculada" });
  await expect(create.getByRole("combobox", { name: "Evento ligado" })).toContainText("E2E Acamp");
  await create.getByLabel("Descrição da ação").fill("E2E Síntese do acampamento");
  await create.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  await chooseOption(page, "Acompanhar por", "Grupo (uma linha)", create);
  await create.getByRole("button", { name: "Cadastrar sem data fixa" }).click();
  await expect(create).toHaveCount(0);
  await expect(page.getByText("Ação cadastrada.").last()).toBeVisible();

  await event.getByText("E2E Acampamento de teste", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Ver ações", exact: true }).click();
  // as duas ações do evento na mesma janela, a do acompanhamento primeiro
  const panel = page.getByRole("dialog", { name: "Ações de E2E Acampamento de teste" });
  await expect(panel.getByRole("article")).toHaveCount(2);
  await expect(panel.getByRole("article").first()).toHaveAccessibleName("E2E Acampamento de teste");
  await expect(panel.getByRole("article", { name: "E2E Síntese do acampamento" })).toBeVisible();
  await panel.getByRole("button", { name: "Fechar", exact: true }).click();
  const taskId = (title: string) =>
    psql(`select t.id from public.tasks t join public.task_events e on e.id = t.event_id
      where e.group_id = ${group} and e.title = 'E2E Acampamento de teste' and t.title = ${literal(title)};`).trim();
  const prep = `/acoes/${taskId("E2E Acampamento de teste")}`;
  const linked = taskId("E2E Síntese do acampamento");

  // no Calendário, o cartão do evento diz a vinculada e a janela mostra as duas
  await page.goto(`/acoes/calendario?ano=${year}`);
  await page.getByRole("button", { name: /^E2E Acampamento de teste, / }).click();
  await expect(page.locator("[data-slot=popover-content]").getByText("E2E Síntese do acampamento")).toBeVisible();
  await page.getByRole("button", { name: "Acompanhar 2 ações" }).click();
  await expect(panel.getByRole("article")).toHaveCount(2);
  await page.goto(`/acoes/eventos?ano=${year}`);

  await menu.click();
  await page.getByRole("menuitem", { name: "Excluir evento…" }).click();
  const confirm = page.getByRole("dialog", { name: /Excluir o evento/ });
  await expect(confirm.getByText("E2E Síntese do acampamento", { exact: true })).toBeVisible();
  await expect(confirm.getByText("E2E Acampamento de teste", { exact: true })).toBeVisible();
  const keep = confirm.getByRole("group", { name: "Destino de E2E Acampamento de teste" });
  await expect(keep.getByRole("button", { name: "Desvincular", exact: true })).toHaveAttribute("aria-pressed", "true");
  const remove = confirm.getByRole("group", { name: "Destino de E2E Síntese do acampamento" });
  await remove.getByRole("button", { name: "Excluir também", exact: true }).click();
  await expect(remove.getByRole("button", { name: "Excluir também", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await confirm.getByRole("button", { name: "Excluir evento", exact: true }).click();
  // a janela esconde a tabela dos leitores de tela: sem esperar ela fechar, a linha "some" antes de o servidor apagar
  await expect(confirm).toHaveCount(0);
  await expect(event).toHaveCount(0);
  expect(psql(`select count(*) from public.tasks where id = ${literal(linked)};`).trim()).toBe("0");
  await page.goto(prep);
  await expect(page.getByRole("heading", { level: 1, name: "E2E Acampamento de teste", exact: true })).toBeVisible();
  const card = page.getByRole("article", { name: "E2E Acampamento de teste" });
  await card.getByRole("button", { name: "Mais ações de E2E Acampamento de teste" }).click();
  await page.getByRole("menuitem", { name: "Editar…", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Editar ação" });
  await expect(edit.getByLabel("Fim do acompanhamento")).toHaveValue(eventDate);
  await edit.getByLabel("Descrição da ação").fill("E2E Preparação preservada");
  await edit.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E Preparação preservada", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Mais ações de E2E Preparação preservada" }).click();
  await page.getByRole("menuitem", { name: "Excluir ação…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir ação", exact: true }).click();
  await expect(page).toHaveURL(/\/acoes\/lista$/);
});

test("excluir a ação de preparação conserva o evento com o acompanhamento desmarcado", async ({ page }) => {
  await page.goto(`/acoes/eventos?ano=${year}`);
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Novo cadastro" });
  await create.getByLabel("Nome do evento").fill("E2E Evento preservado");
  await create.getByLabel("Nome do acompanhamento").fill("Preparação do evento preservado");
  await create.getByLabel("Data (ou início)").fill(eventDate);
  await create.getByRole("combobox", { name: "Responsáveis" }).fill("DME");
  await page.getByRole("option", { name: /^DME/ }).click();
  await create.getByRole("button", { name: "Cadastrar evento" }).click();
  await expect(create).toHaveCount(0);
  const event = page.getByRole("row", { name: /E2E Evento preservado/ });
  const menu = event.getByRole("button", { name: "Mais ações de E2E Evento preservado" });
  await menu.click();
  await page.getByRole("menuitem", { name: "Ver ações", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Mais ações de / })
    .click();
  await page.getByRole("menuitem", { name: "Abrir a ação" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Preparação do evento preservado" })).toBeVisible();
  await page.getByRole("button", { name: "Excluir ação", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir ação", exact: true }).click();
  await expect(page).toHaveURL(/\/acoes\/lista$/);
  await page.goto(`/acoes/eventos?ano=${year}`);
  await expect(event).toBeVisible();
  await menu.click();
  await expect(page.getByRole("menuitem", { name: "Iniciar acompanhamento…" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Editar evento…" }).click();
  const edit = page.getByRole("dialog", { name: "Editar evento" });
  await expect(edit.getByRole("checkbox", { name: "Acompanhar a preparação mês a mês" })).not.toBeChecked();
  await expect(edit.getByLabel("Data (ou início)")).toHaveValue(eventDate);
});
