import { expect, test, type Page } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { ensureInventoryMember, pageAs } from "./support/members";

// Plano de formação (Doc 19), num plano das Ações antigo só deste teste: o curso nasce como evento das Ações com duas
// pessoas, aparece na Formação, passa por inscrito e realizado (com a proposta de situação e necessidade), o não
// realizado pede o motivo, o investimento soma o custeio, a Consulta não edita e o PDF abre.
test.describe.configure({ mode: "serial" });

const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const year = new Date().getUTCFullYear() - 4;
const COURSE = "E2E Curso Intermediário";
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
  ensureInventoryMember(VIEWER, "none");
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
  // a busca da tela acha os assessorandos pelo apelido do APF
  await page.goto(`/associados/formacao/adultos?q=${NICKNAME}`);
  await expect(page.getByRole("row", { name: new RegExp(FIRST, "i") })).toBeVisible();
});

test("o curso criado nas Ações aparece na Formação com as pessoas", async ({ page }) => {
  await page.goto(`/acoes/eventos?ano=${year}`);
  await page.getByRole("button", { name: "Novo", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Novo cadastro" });
  await dialog.getByLabel("Nome do evento").fill(COURSE);
  await dialog.getByLabel("Data (ou início)").fill(`${year}-04-10`);
  await dialog.getByRole("button", { name: "Mais opções" }).click();
  await dialog.getByRole("combobox", { name: "Curso de formação de adultos" }).click();
  await page.getByRole("option", { name: "Intermediário", exact: true }).click();
  await dialog.getByRole("combobox", { name: "Linha/ramo do curso" }).click();
  await page.getByRole("option", { name: "Escotista · Lobinho" }).click();
  // escolher o tipo de curso liga o acompanhamento, que pede nome e responsável
  await dialog.getByLabel("Nome do acompanhamento").fill(COURSE);
  await pick(page, "Responsáveis", ADVISOR);
  await pick(page, "Quem vai se inscrever", FIRST);
  await pick(page, "Quem vai se inscrever", SECOND);
  await dialog.getByRole("button", { name: "Cadastrar evento" }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto(`/associados/formacao/previsao?ano=${year}&agrupar=curso`);
  await expect(page.getByRole("rowheader", { name: new RegExp(COURSE) })).toContainText("Intermediário");
  for (const name of [FIRST, SECOND])
    await expect(page.getByRole("combobox", { name: `Situação de ${upper(name)}` })).toContainText("Previsto");
});

async function setStatus(page: Page, name: string, status: string) {
  await page.getByRole("combobox", { name: `Situação de ${upper(name)}` }).click();
  await page.getByRole("option", { name: status, exact: true }).click();
}

test("inscrito, realizado com a proposta confirmada e não realizado com motivo", async ({ page }) => {
  await page.goto(`/associados/formacao/previsao?ano=${year}`);
  await setStatus(page, FIRST, "Inscrito");
  await expect(page.getByRole("combobox", { name: `Situação de ${upper(FIRST)}` })).toContainText("Inscrito");

  await setStatus(page, FIRST, "Realizado");
  const dialog = page.getByRole("dialog", { name: "Marcar como realizado" });
  await expect(
    dialog.getByRole("radiogroup", { name: "Escotista · Lobinho" }).getByRole("radio", { name: "curso Intermediário" }),
  ).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: COURSE })).toBeChecked();
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByText("Realização registrada.")).toBeVisible();

  await setStatus(page, SECOND, "Não realizado");
  const reason = page.getByRole("dialog", { name: "Não realizado" });
  await reason.getByRole("button", { name: "Salvar" }).click();
  await expect(reason.getByText("Informe por que não foi realizado.")).toBeVisible();
  await reason.getByLabel("Por que não aconteceu").fill("Curso cheio");
  await reason.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(SECOND, "i") })).toContainText("Curso cheio");

  await page.goto("/associados/formacao/adultos");
  const row = page.getByRole("row", { name: new RegExp(FIRST, "i") });
  await expect(row).toContainText("nível PRE - curso INT");
  await expect(row.locator("s").first()).toContainText(COURSE);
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
  await expect(viewer.getByRole("row", { name: new RegExp(FIRST, "i") })).toContainText("Realizado");
  await expect(viewer.getByRole("button", { name: "Nova ação" })).toHaveCount(0);
  await expect(viewer.getByRole("combobox", { name: /^Situação de/ })).toHaveCount(0);
  await viewer.context().close();

  const pdf = await page.request.get(`/associados/relatorios/doc-19?ano=${year}`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
});
