import { expect, test, type Page } from "@playwright/test";
import { cleanupE2eGroup, literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, uniqueName } from "./support/entries";

// Fila do registro rápido sem sinal (lib/offline-queue.ts): sem conexão, o lançamento e a retirada ficam guardados no
// aparelho e vão sozinhos quando a conexão volta, sem gravar duas vezes; o que o servidor recusa fica na fila até a
// pessoa descartar. Roda no `next dev` (fila no navegador) e numa build de produção (com o service worker, a página
// "Sem conexão" lista a fila): `E2E_PORT=<porta de next start>`. Material criado direto no banco e apagado no fim.
test.describe.configure({ mode: "serial" });

const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const place = uniqueName("Armário fila");
const materialName = uniqueName("Vela fila");
const material = `(select id from public.inventory_materials where group_id = ${group} and name = ${literal(materialName)})`;
const newMaterial = uniqueName("Lona fila");
const person = uniqueName("Associado fila");
const created = `(select id from public.inventory_materials where group_id = ${group} and name = ${literal(newMaterial)})`;
const people = `(select id from public.associates where group_id = ${group} and name = ${literal(person)})`;
const entryCount = (name: string) =>
  Number(psql(`select count(*) from public.ledger_entries where group_id = ${group} and name = ${literal(name)};`));

test.beforeAll(() => {
  psql(`
    insert into public.inventory_locations(group_id, name, position) values (${group}, ${literal(place)}, 9999);
    insert into public.inventory_materials(group_id, name, tracking, consumable) values (${group}, ${literal(materialName)}, 'lot', true);
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition)
    select m.group_id, m.id, l.id, 3, 'bom' from public.inventory_materials m
    join public.inventory_locations l on l.group_id = m.group_id and l.name = ${literal(place)}
    where m.id = ${material};
  `);
});

test.afterAll(() => {
  psql(`
    delete from public.client_submissions where group_id = ${group}
      and result_id in (select id::text from public.inventory_materials where id in (${material}, ${created})
                        union select id::text from ${people} p);
    delete from public.inventory_movements where material_id in (${material}, ${created});
    delete from public.inventory_lots where material_id in (${material}, ${created});
    delete from public.inventory_materials where id in (${material}, ${created});
    delete from public.associate_movements where associate_id in ${people};
    delete from public.associates where id in ${people};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(place)};
  `);
  cleanupE2eGroup();
});

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

const queueButton = (page: Page) => page.getByRole("button", { name: /na fila$/ });

async function fillEntry(page: Page, name: string) {
  await page.goto("/rapido/lancamento");
  await page.getByRole("radio", { name: /Despesa/ }).click();
  await page.getByLabel("Valor", { exact: true }).fill("7,50");
  await page.getByLabel("Nome do lançamento").fill(name);
  await chooseOption(page, "Forma de pagamento", "PIX");
}

test("lançamento sem sinal: vai para a fila e é enviado uma vez quando a conexão volta", async ({ page, context }) => {
  const name = uniqueName("Fila");
  await fillEntry(page, name);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByText("Sem sinal: lançamento guardado na fila.")).toBeVisible();
  // o formulário volta limpo para o próximo registro
  await expect(page.getByLabel("Nome do lançamento")).toHaveValue("");
  await expect(queueButton(page)).toHaveText("1 na fila");
  await queueButton(page).click();
  const queued = page.getByRole("list", { name: "Registros na fila" }).getByRole("listitem");
  await expect(queued).toContainText(`Despesa`);
  await expect(queued).toContainText(name);
  await expect(queued).toContainText("Esperando conexão");
  await page.keyboard.press("Escape");
  expect(entryCount(name)).toBe(0);

  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  await expect(queueButton(page)).toHaveCount(0);
  expect(entryCount(name)).toBe(1);
});

test("resposta perdida no caminho: o reenvio da fila não grava de novo", async ({ page, context }) => {
  const name = uniqueName("Fila perdida");
  await fillEntry(page, name);
  // a Server Action chega ao servidor e grava, mas a resposta não volta ao aparelho
  let lose = true;
  await page.route("**/rapido/lancamento", async (route) => {
    if (route.request().method() !== "POST" || !lose) return route.continue();
    lose = false;
    await route.fetch();
    await route.abort("internetdisconnected");
  });
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByText("Sem sinal: lançamento guardado na fila.")).toBeVisible();
  await expect(queueButton(page)).toHaveText("1 na fila");
  expect(entryCount(name)).toBe(1);

  // o sinal "volta": a fila reenvia com a mesma chave e o servidor devolve o lançamento já gravado
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  await expect(queueButton(page)).toHaveCount(0);
  expect(entryCount(name)).toBe(1);
});

test("retirada sem sinal: a que cabe no estoque entra; a recusada fica na fila até descartar", async ({
  page,
  context,
}) => {
  const id = psql(`select ${material};`);
  await page.goto(`/rapido/inventario/${id}?acao=retirar`);
  await expect(page.getByLabel("Quantidade retirada (de 3)")).toBeVisible();
  await context.setOffline(true);
  // duas retiradas de 3 com 3 em estoque: a primeira entra, a segunda o servidor recusa
  for (const count of [1, 2]) {
    await page.getByLabel(/Quantidade retirada/).fill("3");
    await page.getByRole("button", { name: "Registrar" }).click();
    await expect(page.getByText("Sem sinal: retirada guardada na fila.").first()).toBeVisible();
    await expect(queueButton(page)).toHaveText(`${count} na fila`);
  }

  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  await expect(page.getByText(`Não enviado: Retirada: 3 × ${materialName}. Veja a fila.`)).toBeVisible();
  await expect(queueButton(page)).toHaveText("1 na fila");
  expect(
    Number(psql(`select coalesce(sum(quantity), 0) from public.inventory_lots where material_id = ${material};`)),
  ).toBe(0);

  await queueButton(page).click();
  const refused = page.getByRole("list", { name: "Registros na fila" }).getByRole("listitem");
  await expect(refused).toContainText("Não enviado:");
  // "Tentar de novo" envia só este registro e diz o resultado
  await refused.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText(/^Não enviado de novo: /)).toBeVisible();
  await expect(refused.getByRole("button", { name: "Tentar de novo" })).toBeEnabled();
  await refused.getByRole("button", { name: "Descartar" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByText("Registro descartado.")).toBeVisible();
  await expect(queueButton(page)).toHaveCount(0);
});

test("material novo e associado novo sem sinal: vão para a fila e são cadastrados quando a conexão volta", async ({
  page,
  context,
}) => {
  await page.goto("/rapido/inventario/novo");
  await page.getByLabel("Nome do material").fill(newMaterial);
  await chooseOption(page, "Divisão", place);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByText("Sem sinal: material guardado na fila.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  expect(psql(`select count(*) from public.inventory_materials where id in ${created};`)).toBe("1");

  await page.goto("/rapido/associado");
  await page.getByLabel("Nome").fill(person);
  await chooseOption(page, "Ramo, seção e equipe", "Adulto");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Cadastrar associado" }).click();
  await expect(page.getByText("Sem sinal: cadastro guardado na fila.")).toBeVisible();
  await expect(queueButton(page)).toHaveText("1 na fila");
  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  expect(psql(`select count(*) from ${people} p;`)).toBe("1");
});

/**
 * O service worker só é registrado na build de produção, ou no dev com NEXT_PUBLIC_PWA=on (components/shell/
 * service-worker.tsx); o do dev (`modo=dev`) não guarda telas. Devolve "producao", "dev" ou null.
 */
async function worker(page: Page) {
  return page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return null;
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000)),
    ]);
    if (!registration) return null;
    return registration.active?.scriptURL.includes("modo=dev") ? "dev" : "producao";
  });
}

/** Espera o worker pré-carregar as telas do registro rápido, o mês das Ações e as marcas (hora e mês atual). */
async function waitForCachedScreens(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const name = (await caches.keys()).find((key) => key.endsWith("-paginas"));
          if (!name) return [];
          const paths = (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname);
          return paths.map((path) => (/^\/acoes\/mes\/\d{4}-\d{2}$/.test(path) ? "/acoes/mes/<mês>" : path)).sort();
        }),
      { timeout: 30_000 },
    )
    .toEqual(
      [
        "/__geas-aquecido",
        "/__geas-mes-atual",
        "/acoes/mes/<mês>",
        "/rapido",
        "/rapido/associado",
        "/rapido/frequencia",
        "/rapido/inventario/novo",
        "/rapido/lancamento",
      ].sort(),
    );
}

test("build de produção: as telas do registro rápido abrem sem sinal e saem do aparelho no login", async ({
  page,
  context,
}) => {
  await page.goto("/rapido");
  test.skip((await worker(page)) !== "producao", "telas guardadas só na build de produção: rode contra next start");
  await page.reload();
  await waitForCachedScreens(page);

  await context.setOffline(true);
  for (const [path, title] of [
    ["/rapido/lancamento", "Lançamento financeiro"],
    ["/rapido/inventario/novo", "Material novo"],
    ["/rapido/associado", "Associado novo"],
    ["/rapido/frequencia", "Frequência"],
    ["/rapido?origem=app", "Registro rápido"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  }
  // o acompanhamento das Ações: /acoes/mes (link do /rapido) vai para o mês guardado
  await page.goto("/acoes/mes");
  await expect(page).toHaveURL(/\/acoes\/mes\/\d{4}-\d{2}$/);
  await expect(page.getByRole("heading", { name: /^Acompanhamento/, level: 1 })).toBeVisible();
  await page.goto("/rapido?origem=app");
  // sem sinal, a busca espera a conexão; os links do menu abrem as telas guardadas
  await expect(page.getByText("Sem sinal: a busca volta com a conexão.")).toBeVisible();
  await page.getByRole("link", { name: /Lançamento financeiro/ }).click();
  await expect(page.getByRole("heading", { name: "Lançamento financeiro", level: 1 })).toBeVisible();
  // e o lançamento registrado ali vai para a fila
  const name = uniqueName("Fila cache");
  await page.getByRole("radio", { name: /Despesa/ }).click();
  await page.getByLabel("Valor", { exact: true }).fill("3,00");
  await page.getByLabel("Nome do lançamento").fill(name);
  await chooseOption(page, "Forma de pagamento", "PIX");
  await page.getByRole("button", { name: "Registrar" }).click();
  await expect(page.getByText("Sem sinal: lançamento guardado na fila.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("1 registro da fila enviado.")).toBeVisible();
  expect(entryCount(name)).toBe(1);

  // abrir o login (sair da conta, sessão vencida) apaga as telas guardadas
  await page.goto("/login");
  await context.setOffline(true);
  await page.goto("/rapido/lancamento");
  await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
  await page.goto("/acoes/mes");
  await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
  await context.setOffline(false);
});

test("build de produção: sem sinal, abrir uma página mostra “Sem conexão” com a fila", async ({ page, context }) => {
  await page.goto("/rapido");
  test.skip(!(await worker(page)), "sem service worker (next dev): rode contra next start");
  await page.reload(); // a página passa a ser controlada pelo service worker
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("geas-fila", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("envios", { keyPath: "key" });
        open.onsuccess = () => {
          const tx = open.result.transaction("envios", "readwrite");
          tx.objectStore("envios").put({
            key: crypto.randomUUID(),
            userId: "outra-pessoa",
            kind: "lancamento",
            label: "Despesa de teste da página offline",
            createdAt: Date.now(),
            payload: {},
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await context.setOffline(true);
  await page.goto("/inventario/materiais");
  await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
  await expect(page.getByText("Despesa de teste da página offline")).toBeVisible();
  // "Tentar de novo" confere a conexão e diz o resultado; com a conexão de volta, abre a tela sozinho
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(page.getByText("Ainda sem conexão. Tente de novo em instantes.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Sem conexão" })).toHaveCount(0);
  await page.evaluate(() => indexedDB.deleteDatabase("geas-fila"));
});
