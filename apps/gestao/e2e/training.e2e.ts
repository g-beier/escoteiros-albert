import { expect, test, type Page } from "@playwright/test";
import { currentYear } from "./support/dates";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { SEES_ASSOCIATES, SEES_FINANCE, joinGroup, pageAs } from "./support/members";

// Plano de formação (Doc 19), num plano das Ações antigo só deste teste: o curso nasce como evento do órgão Cursos nas
// Ações, recebe duas pessoas, aparece na Formação, passa por inscrito e realizado (a situação formativa só muda à mão),
// o não realizado pede o motivo; uma necessidade com dois cursos pede a escolha e depois avisa da inscrição; o cartão do
// mês das Ações mostra as mesmas linhas; o investimento soma o custeio, a Consulta não edita e o PDF abre.
test.describe.configure({ mode: "serial" });

const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const year = currentYear() - 4;
const COURSE = "E2E Curso Intermediário";
const OPTIONS = ["E2E Curso Opção A", "E2E Curso Opção B"] as const;
const [ADVISOR, FIRST, SECOND] = ["E2E Formação Assessora", "E2E Formação Primeira", "E2E Formação Segundo"];
const NICKNAME = "Zefinha";
const VIEWER = "e2e.formacao@example.org";
const PEOPLE = "name like 'E2E Formação %'";

function clean() {
  psql(`
    delete from public.training_participations where group_id = ${group} and associate_id in (select id from public.associates where ${PEOPLE});
    delete from public.task_plans where group_id = ${group} and year = ${year};
    delete from public.associates where group_id = ${group} and ${PEOPLE};`);
}
test.beforeAll(() => {
  clean();
  joinGroup(VIEWER, [...SEES_FINANCE, ...SEES_ASSOCIATES]);
  psql(`
    insert into public.task_plans(group_id, year, title, starts_on) values (${group}, ${year}, 'E2E plano da formação', '${year}-01-01');
    insert into public.associates(group_id, name, branch) select ${group}, n, 'adulto' from unnest(array[${[ADVISOR, FIRST, SECOND].map(literal).join(", ")}]) n;
    update public.associates set nickname = ${literal(NICKNAME)} where group_id = ${group} and name = ${literal(ADVISOR)};
    insert into public.training_profiles(associate_id, group_id) select id, group_id from public.associates where group_id = ${group} and ${PEOPLE};`);
});
test.afterAll(clean);

async function pick(page: Page, field: string, text: string) {
  const input = page.getByRole("dialog").getByRole("combobox", { name: field, exact: true });
  await input.click();
  await input.pressSequentially(text);
  await page
    .getByRole("option", { name: new RegExp(text, "i") })
    .first()
    .click();
}
const upper = (name: string) => name.toLocaleUpperCase("pt-BR");

test("o Editor registra APF, situação e necessidades de um adulto", async ({ page }) => {
  await page.goto("/associados/formacao");
  await expect(page).toHaveURL(/\/associados\/formacao\/adultos/);
  await page.getByRole("button", { name: `Editar o plano de ${upper(FIRST)}` }).click();
  const dialog = page.getByRole("dialog");
  // acha pelo apelido, que aparece ao lado do nome
  await pick(page, "Assessor Pessoal de Formação (APF)", NICKNAME);
  await expect(dialog.getByRole("combobox", { name: "Assessor Pessoal de Formação (APF)" })).toHaveValue(
    upper(ADVISOR),
  );
  await dialog.getByRole("button", { name: "Linha/ramo", exact: true }).click();
  await page.getByRole("menuitem", { name: "Escotista · Lobinho" }).click();
  // a trilha: um clique diz até onde a pessoa chegou; as setas andam pelas paradas
  const track = dialog.getByRole("radiogroup", { name: "Escotista · Lobinho" });
  await track.getByRole("radio", { name: "curso Preliminar" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(track.getByRole("radio", { name: "nível Preliminar" })).toBeChecked();
  await dialog.getByRole("button", { name: "Necessidade", exact: true }).click();
  const need = dialog.getByRole("combobox", { name: "Necessidade 1" });
  await need.click();
  await need.pressSequentially(COURSE);
  await page.getByRole("option", { name: new RegExp(COURSE) }).click();
  // nível em duas partes: a linha/ramo já vem da situação; o ECF não pede linha
  await dialog.getByRole("button", { name: "Necessidade", exact: true }).click();
  await pick(page, "Necessidade 2", "Intermediário");
  await expect(dialog.getByRole("combobox", { name: "Linha/ramo da necessidade 2" })).toContainText(
    "Escotista · Lobinho",
  );
  await dialog.getByRole("button", { name: "Necessidade", exact: true }).click();
  await pick(page, "Necessidade 3", "ECF");
  await expect(dialog.getByRole("combobox", { name: "Linha/ramo da necessidade 3" })).toHaveCount(0);
  // o Preliminar é um só, sem linha/ramo
  await dialog.getByRole("button", { name: "Necessidade", exact: true }).click();
  await pick(page, "Necessidade 4", "Preliminar");
  await expect(dialog.getByRole("combobox", { name: "Linha/ramo da necessidade 4" })).toHaveCount(0);
  // a ordem é a escolhida: pela alça, arrastando ou com as setas, e continua ao reabrir
  await dialog.getByRole("button", { name: "Mover necessidade 4", exact: true }).press("ArrowUp");
  await expect(dialog.getByRole("combobox", { name: "Necessidade 3", exact: true })).toHaveValue("Preliminar");
  await dialog
    .getByRole("button", { name: "Mover necessidade 3", exact: true })
    .dragTo(dialog.getByRole("combobox", { name: "Necessidade 1", exact: true }), { targetPosition: { x: 20, y: 2 } });
  await expect(dialog.getByRole("combobox", { name: "Necessidade 1", exact: true })).toHaveValue("Preliminar");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toHaveCount(0);

  const row = page.getByRole("row", { name: new RegExp(FIRST, "i") });
  await expect(row).toContainText("nível PRE");
  await expect(row).toContainText(COURSE);
  await expect(row).toContainText("INT LOB");
  await expect(row.getByRole("cell", { name: "PRE", exact: true })).toBeVisible();
  await expect(row).toContainText("ECF");
  // a assessora ainda não tem o Preliminar
  await expect(row).toContainText("APF sem o Preliminar");
  await page.getByRole("button", { name: `Editar o plano de ${upper(FIRST)}` }).click();
  for (const [index, value] of ["Preliminar", COURSE, "Intermediário", "ECF"].entries())
    await expect(dialog.getByRole("combobox", { name: `Necessidade ${index + 1}`, exact: true })).toHaveValue(value);
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  // a busca da tela acha os assessorandos pelo apelido do APF
  await page.goto(`/associados/formacao/adultos?q=${NICKNAME}`);
  await expect(page.getByRole("row", { name: new RegExp(FIRST, "i") })).toBeVisible();
});

test("a rede de APFs mostra quem assessora quem, e no celular ocupa a tela", async ({ page }) => {
  await page.goto("/associados/formacao/adultos");
  await page.getByRole("navigation", { name: "Formação" }).getByRole("link", { name: "Rede de APFs" }).click();
  await expect(page).toHaveURL(/formacao\/rede/);
  const graph = page.getByRole("group", { name: "Rede de APFs" });
  const node = (name: string) => graph.getByRole("button", { name: new RegExp(`^${upper(name)},`) });
  await expect(node(ADVISOR)).toHaveAccessibleName(/1 assessorando/);

  // pela formação: quem não tem a linha apaga, e a lista diz o nível
  await page.getByRole("button", { name: "Escotista · Lobinho" }).click();
  await expect(page).toHaveURL(/linha=escotista/);
  await expect(node(FIRST)).toContainText("PRE");
  await expect(node(FIRST)).not.toHaveClass(/opacity-15/);
  await expect(node(ADVISOR)).toHaveClass(/opacity-15/);
  await expect(page.getByText(/^nível PRE \(\d+\)$/)).toBeVisible();
  await page.getByRole("button", { name: "Escotista · Lobinho" }).click();
  await expect(page).not.toHaveURL(/linha=/);

  await node(FIRST).click();
  await expect(page).toHaveURL(/adulto=/);
  await expect(page.getByRole("heading", { name: upper(FIRST) })).toBeVisible();
  // o APF leva à pessoa dele, que tem a primeira como assessoranda
  await page.getByRole("button", { name: NICKNAME, exact: true }).click();
  await expect(page.getByRole("heading", { name: upper(ADVISOR) })).toBeVisible();
  await expect(node(ADVISOR)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Editar plano" }).click();
  await expect(page.getByRole("dialog", { name: upper(ADVISOR) })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await expect(page).not.toHaveURL(/adulto=/);

  await page.setViewportSize({ width: 390, height: 780 });
  await page.getByRole("button", { name: "Voltar a Adultos" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  // no celular as abas são um menu
  await page.getByRole("button", { name: "Formação: Adultos" }).click();
  await page.getByRole("menuitem", { name: "Rede de APFs" }).click();
  await page.getByRole("button", { name: /^\d+ sem APF, \d+ com aviso$/ }).click();
  await expect(page.getByText(/^Sem APF \(\d+\)$/)).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Buscar adulto", exact: true });
  await search.fill("ninguém com este nome");
  await expect(page.getByRole("button", { name: "Nenhum adulto encontrado" })).toBeVisible();
  await search.fill(NICKNAME);
  await page.getByRole("button", { name: "1 encontrado", exact: true }).click();
  await expect(page.getByRole("button", { name: NICKNAME, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await node(ADVISOR).click();
  await expect(page.getByRole("heading", { name: upper(ADVISOR) })).toBeVisible();
  // o "voltar" fecha a ficha antes do grafo
  await page.goBack();
  await expect(page.getByRole("heading", { name: upper(ADVISOR) })).toBeHidden();
  await expect(graph).toBeVisible();
  await page.goBack();
  await expect(graph).toBeHidden();
});

test("o curso criado nas Ações aparece na Formação com as pessoas", async ({ page }) => {
  await page.goto(`/acoes/eventos?ano=${year}`);
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await dialog.getByLabel("Nome do evento").fill(COURSE);
  await dialog.getByLabel("Data (ou início)").fill(`${year}-04-10`);
  // o órgão diz que é um curso: nada mais a preencher; sem ninguém, a Formação o lista à parte
  await dialog.getByRole("combobox", { name: "Órgão" }).click();
  await page.getByRole("option", { name: /^Cursos/ }).click();
  await dialog.getByRole("button", { name: "Cadastrar evento" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto(`/associados/formacao/previsao?ano=${year}`);
  const alone = page.getByRole("region", { name: "Cursos sem ninguém previsto" });
  await expect(alone).toContainText(COURSE);

  await alone.getByRole("link", { name: COURSE }).click();
  // a troca de módulo recarrega a página: repete até o menu responder
  const start = page.getByRole("menuitem", { name: "Iniciar acompanhamento…" });
  await expect(async () => {
    await page.getByRole("button", { name: `Mais ações de ${COURSE}` }).click();
    await expect(start).toBeVisible({ timeout: 1500 });
  }).toPass();
  await start.click();
  const edit = page.getByRole("dialog");
  await edit.getByLabel("Nome do acompanhamento").fill(COURSE);
  await pick(page, "Responsáveis", ADVISOR);
  await pick(page, "Quem vai se inscrever", FIRST);
  await pick(page, "Quem vai se inscrever", SECOND);
  await edit.getByRole("button", { name: "Salvar" }).click();
  await expect(edit).toHaveCount(0);

  await page.goto(`/associados/formacao/previsao?ano=${year}&agrupar=curso`);
  await expect(page.getByRole("rowheader", { name: new RegExp(COURSE) })).toBeVisible();
  for (const name of [FIRST, SECOND]) await expect(box(page, "Inscrito", name)).not.toBeChecked();
});

const box = (page: Page, label: "Inscrito" | "Realizado", name: string, what = COURSE) =>
  page.getByRole("checkbox", { name: new RegExp(`^${label}: ${upper(name)}: ${what}`) });

test("inscrito, realizado e a formação atualizada à mão; não realizado com motivo", async ({ page }) => {
  await page.goto(`/associados/formacao/previsao?ano=${year}`);
  await expect(async () => {
    await box(page, "Inscrito", FIRST).click();
    await expect(box(page, "Inscrito", FIRST)).toBeChecked({ timeout: 1500 });
  }).toPass();
  await expect(box(page, "Realizado", FIRST)).toBeEnabled();
  await box(page, "Realizado", FIRST).click();
  await expect(box(page, "Realizado", FIRST)).toBeChecked();

  // nada mudou sozinho: o atalho abre a ficha do plano, sem sugestão marcada
  await page.getByRole("button", { name: "Atualizar formação…" }).click();
  const dialog = page.getByRole("dialog", { name: upper(FIRST) });
  const track = dialog.getByRole("radiogroup", { name: "Escotista · Lobinho" });
  await expect(track.getByRole("radio", { name: "nível Preliminar" })).toBeChecked();
  await track.getByRole("radio", { name: "curso Intermediário" }).click();
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: `Mais ações: ${upper(SECOND)}, ${COURSE}` }).click();
  await page.getByRole("menuitem", { name: "Não realizado…" }).click();
  const reason = page.getByRole("dialog", { name: "Não realizado" });
  await reason.getByRole("button", { name: "Salvar" }).click();
  await expect(reason.getByText("Informe por que não foi realizado.")).toBeVisible();
  await reason.getByLabel("Por que não aconteceu").fill("Curso cheio");
  await reason.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(SECOND, "i") })).toContainText("Curso cheio");

  await page.goto("/associados/formacao/adultos");
  const row = page.getByRole("row", { name: new RegExp(FIRST, "i") });
  await expect(row).toContainText("nível PRE - curso INT");
  await expect(row.locator("s")).toHaveCount(0);
});

test("necessidade: escolher entre dois cursos, conferir a inscrição e ver no mês das Ações", async ({ page }) => {
  // dois cursos futuros só do teste, no mesmo plano
  psql(`
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, location, registration_until)
    select p.group_id, p.id, o.id, x.t, x.d, x.l, x.u from public.task_plans p
      join public.task_organizers o on o.group_id = p.group_id and o.courses,
      (values (${literal(OPTIONS[0])}, current_date + 60, 'Sede Fictícia', current_date + 30),
              (${literal(OPTIONS[1])}, current_date + 90, null, null)) x(t, d, l, u)
    where p.group_id = ${group} and p.year = ${year};`);
  await page.goto(`/associados/formacao/previsao?agrupar=pessoa&q=${encodeURIComponent(FIRST)}`);
  // o curso já consta: sem curso ligado, a necessidade é a conclusão do nível
  const row = page.getByRole("row", { name: /Concluir o nível Intermediário Lobinho/ });
  await expect(row).toBeVisible();
  await expect(async () => {
    await row.getByRole("button", { name: /^Mais ações/ }).click();
    await page.getByRole("menuitem", { name: "Planejar…" }).click({ timeout: 1500 });
  }).toPass();
  // marcar mantém a lista aberta com o que foi buscado: os dois saem da mesma busca
  await pick(page, "Cursos que atendem", "E2E Curso Opção");
  await expect(page.getByRole("combobox", { name: "Cursos que atendem" })).toHaveValue("E2E Curso Opção");
  await page.getByRole("option", { name: new RegExp(OPTIONS[1]) }).click();
  for (const option of OPTIONS)
    await expect(page.getByRole("option", { name: new RegExp(option) })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("combobox", { name: "Cursos que atendem" })).toHaveValue("");
  await page.getByRole("combobox", { name: "Cursos que atendem" }).click();
  await expect(page.getByRole("option", { name: new RegExp(OPTIONS[0]) })).toBeVisible();
  // com a lista ainda aberta (o resto da janela fica oculto só para o leitor de tela), um clique salva
  await page.getByRole("button", { name: "Salvar", includeHidden: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const choose = page.getByRole("row", { name: /Escolher o curso Intermediário Lobinho/ });
  await expect(choose).toContainText("escolher até");
  await choose.getByRole("button", { name: /^Detalhes de/ }).click();
  await expect(page.getByText("Sede Fictícia")).toBeVisible();
  await expect(page.getByText("Prazo das inscrições não informado")).toBeVisible();
  await page.keyboard.press("Escape");
  await choose.getByRole("button", { name: /^Escolher curso/ }).click();
  await page.getByRole("button", { name: new RegExp(OPTIONS[0]) }).click();

  const chosen = page.getByRole("row", { name: new RegExp(OPTIONS[0]) });
  await expect(chosen).toContainText("Curso sem acompanhamento das inscrições");
  await chosen.getByRole("button", { name: /^Mais ações/ }).click();
  await page.getByRole("menuitem", { name: "Está certo assim" }).click();
  await expect(chosen).not.toContainText("sem acompanhamento");

  // o prazo é daqui a 30 dias: já aparece no mês de hoje, antes do mês do curso, para inscrever a tempo
  await expect(chosen).toContainText("inscrever até");
  await expect(chosen).toContainText("acompanhar desde");
  const thisMonth = psql("select to_char(current_date, 'YYYY-MM');").trim();
  await page.goto(`/acoes/mes/${thisMonth}`);
  await expect(page.getByRole("region", { name: "Plano de formação" })).toContainText(OPTIONS[0]);

  // as mesmas linhas no mês das Ações, com o que ficou em aberto de antes; marcar lá vale aqui
  const month = psql(
    `select to_char(starts_on, 'YYYY-MM') from public.task_events where title = ${literal(OPTIONS[0])};`,
  ).trim();
  await page.goto(`/acoes/mes/${month}`);
  const card = page.getByRole("region", { name: "Plano de formação" });
  await expect(card).toContainText(OPTIONS[0]);
  // sempre a última linha do grupo do DME
  const dme = page.getByRole("region", { name: "Responsável: DME", exact: true });
  await expect(dme.getByRole("heading", { level: 3 }).last()).toHaveText("Plano de formação");
  // a faixa do responsável fica no topo da tela, com respiro, enquanto o grupo rola
  await page.setViewportSize({ width: 1280, height: 140 });
  await page.mouse.move(600, 100);
  await page.mouse.wheel(0, 2000);
  await expect.poll(async () => (await dme.boundingBox())!.y).toBeLessThan(0);
  expect((await dme.locator("[data-sticky-bar]").boundingBox())!.y).toBeCloseTo(12, 0);
  // com altura para isso, o título do plano e o cabeçalho da tabela grudam logo abaixo da faixa
  await page.setViewportSize({ width: 1280, height: 500 });
  await dme.evaluate((element) => (element.parentElement!.style.marginBottom = "1000px"));
  await card.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().bottom - 150));
  expect((await card.locator("[data-training-title]").boundingBox())!.y).toBeCloseTo(48, 0);
  expect((await card.locator("thead").boundingBox())!.y).toBeCloseTo(92, 0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.reload();
  await expect(async () => {
    await box(page, "Inscrito", FIRST, OPTIONS[0]).click();
    await expect(box(page, "Inscrito", FIRST, OPTIONS[0])).toBeChecked({ timeout: 1500 });
  }).toPass();
  await expect(box(page, "Realizado", FIRST, OPTIONS[0])).toBeEnabled();

  // sem sinal: vai para a fila e é enviada quando a conexão volta
  await page.context().setOffline(true);
  await box(page, "Inscrito", FIRST, OPTIONS[0]).click();
  await expect(page.getByRole("button", { name: /1 na fila/ })).toBeVisible();
  await expect(box(page, "Inscrito", FIRST, OPTIONS[0])).not.toBeChecked();
  await page.context().setOffline(false);
  await expect(page.getByRole("button", { name: /na fila/ })).toHaveCount(0);
  expect(
    psql(
      `select k.status from public.training_participations k join public.task_events e on e.id = k.event_id where e.title = ${literal(OPTIONS[0])};`,
    ).trim(),
  ).toBe("previsto");
});

test("investimento soma quem o grupo custeia", async ({ page }) => {
  await page.goto(`/associados/formacao/investimento?ano=${year}`);
  await page.getByRole("button", { name: `Editar o valor de ${COURSE}` }).click();
  const dialog = page.getByRole("dialog", { name: "Valor do curso" });
  await dialog.getByLabel("Valor por pessoa").pressSequentially("21500");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("checkbox", { name: `Custear ${upper(FIRST)}` })
    .first()
    .click();
  await expect(page.getByRole("row", { name: /^Total/ })).toContainText("215,00");
});

test("a Consulta lê e não edita; o PDF abre", async ({ page, browser }) => {
  const viewer = await pageAs(browser, VIEWER);
  await viewer.goto(`/associados/formacao/previsao?ano=${year}`);
  await expect(viewer.getByRole("row", { name: new RegExp(FIRST, "i") })).toContainText(COURSE);
  await expect(box(viewer, "Realizado", FIRST)).toBeChecked();
  await expect(box(viewer, "Realizado", FIRST)).toBeDisabled();
  await expect(viewer.getByRole("button", { name: /^Escolher curso/ })).toHaveCount(0);
  await viewer.context().close();

  const pdf = await page.request.get(`/associados/relatorios/doc-19?ano=${year}`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
});
