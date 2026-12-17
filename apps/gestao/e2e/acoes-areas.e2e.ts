import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

test("Salva a ordem dos membros da diretoria e dos escotistas da seção", async ({ page, browser }) => {
  const groupId = psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
    where u.email = ${literal(E2E_ADMIN_EMAIL)}`);
  const group = literal(groupId);
  const directorate = uniqueName("Diretoria");
  const troop = uniqueName("Tropa");
  const assistant = `ÁLVARO ${uniqueName("Assistente")}`.toLocaleUpperCase("pt-BR");
  const chief = uniqueName("Chefe").toLocaleUpperCase("pt-BR");
  // o apelido aparece no chip; a lista de ordem mostra o nome completo (dois adultos podem ter o mesmo apelido)
  const nickname = "Zeca";
  const adults = [assistant, chief].map(literal).join(", ");

  try {
    psql(`
      insert into public.sections(group_id, branch, name) values (${group}, 'escoteiro', ${literal(troop)});
      insert into public.associates(group_id, name, branch)
        select ${group}, name, 'adulto' from unnest(array[${adults}]) a(name);
      insert into public.associate_functions(group_id, associate_id, kind, section_id)
        select a.group_id, a.id, 'escotista', s.id from public.associates a
        join public.sections s on s.group_id = a.group_id and s.name = ${literal(troop)}
        where a.group_id = ${group} and a.name in (${adults});
      update public.associates set nickname = ${literal(nickname)}
        where group_id = ${group} and name = ${literal(chief)};
    `);

    await page.goto("/acoes/configuracoes/areas");
    const dialog = page.getByRole("dialog");
    const members = dialog.getByRole("list", { name: "Ordem dos membros" }).getByRole("listitem");
    const save = async () => {
      await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
      await expect(dialog).toBeHidden();
    };
    const edit = async (name: string) => {
      await page.getByRole("button", { name: `Editar ${name}`, exact: true }).click();
    };

    // área com lista escolhida (uma diretoria): os nomes vêm na ordem da escolha, sem lista de ordem
    await page.getByRole("button", { name: "Nova área" }).click();
    await dialog.getByLabel("Sigla").fill("E2E-Ordem");
    await dialog.getByLabel("Nome", { exact: true }).fill(directorate);
    const search = dialog.getByRole("combobox", { name: "Membros vinculados" });
    for (const name of [assistant, chief]) {
      await search.fill(name);
      await page.getByRole("option", { name, exact: true }).click();
    }
    await expect(dialog.getByText(nickname, { exact: true })).toBeVisible(); // o chip
    await expect(dialog.getByRole("list", { name: "Ordem dos membros" })).toHaveCount(0);
    // Esc fecha a lista e depois a janela (que pergunta se descarta); nunca apaga os escolhidos
    if ((await search.getAttribute("aria-expanded")) === "true") await search.press("Escape");
    await expect(search).toHaveAttribute("aria-expanded", "false");
    await search.press("Escape");
    const discard = page.getByRole("alertdialog", { name: "Descartar o que foi digitado?" });
    await expect(discard).toBeVisible();
    await discard.getByRole("button", { name: "Continuar editando" }).click();
    await expect(dialog.getByText(nickname, { exact: true })).toBeVisible();
    await save();

    // área automática (escotistas da seção): ordem arrastando, com o nome completo
    await edit(troop);
    await expect(members).toHaveText([assistant, chief]);
    await expect(members.filter({ hasText: nickname })).toHaveCount(0);
    const handle = dialog.getByRole("button", { name: `Mover ${chief}` });
    await handle.dragTo(members.filter({ hasText: assistant }), { targetPosition: { x: 30, y: 4 } });
    await expect(members).toHaveText([chief, assistant]);
    await handle.press("ArrowDown");
    await expect(members).toHaveText([assistant, chief]);
    await handle.press("ArrowUp");
    await expect(members).toHaveText([chief, assistant]);
    await save();

    const mobile = await browser.newContext({
      storageState: await page.context().storageState(),
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    try {
      const phone = await mobile.newPage();
      await phone.goto(new URL(page.url()).href);
      await phone.getByRole("button", { name: `Editar ${troop}`, exact: true }).click();
      const sectionDialog = phone.getByRole("dialog");
      const sectionMembers = sectionDialog.getByRole("list", { name: "Ordem dos membros" }).getByRole("listitem");
      await expect(sectionMembers).toHaveText([chief, assistant]);
      const grip = sectionDialog.getByRole("button", { name: `Mover ${assistant}` });
      await grip.scrollIntoViewIfNeeded();
      const from = (await grip.boundingBox())!;
      const to = (await sectionMembers.first().boundingBox())!;
      const cdp = await mobile.newCDPSession(phone);
      const x = from.x + from.width / 2;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y: from.y + from.height / 2 }],
      });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: to.y + 5 }] });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(sectionMembers).toHaveText([assistant, chief]);
      await sectionDialog.getByRole("button", { name: "Salvar", exact: true }).click();
      await expect(sectionDialog).toBeHidden();
    } finally {
      await mobile.close();
    }

    await page.reload();
    await edit(troop);
    await expect(members).toHaveText([assistant, chief]);
    await dialog.getByRole("button", { name: "Cancelar" }).click();

    psql(`update public.associate_functions f set ended_on = current_date
      from public.associates a where f.associate_id = a.id and a.group_id = ${group}
      and a.name = ${literal(chief)}`);
    await page.reload();
    await edit(troop);
    const automatic = dialog.getByRole("group", { name: "Membros automáticos" });
    await expect(automatic).toContainText(assistant);
    await expect(automatic).not.toContainText(chief);
  } finally {
    psql(`
      delete from public.task_areas where group_id = ${group} and name = ${literal(directorate)};
      delete from public.associates where group_id = ${group} and name in (${adults});
      delete from public.sections where group_id = ${group} and name = ${literal(troop)};
    `);
  }
});
