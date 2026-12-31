import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";
import { joinGroup, pageAs } from "./support/members";

const ANA = "e2e.comenta.ana@example.org";
const BETO = "e2e.comenta.beto@example.org";
const YEAR = 2092;

// Conversa: quem só vê as Ações comenta com menção; a outra pessoa vê no sininho, abre, responde, e o aviso some.
test("comentar com menção e ver no sininho", async ({ browser }) => {
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const title = uniqueName("Festa da família");
  const loose = uniqueName("Palestra");
  joinGroup(ANA, ["acoes:ver"]);
  joinGroup(BETO, ["acoes:ver"]);
  const clean = `delete from public.tasks where group_id = ${group} and plan_id in
      (select id from public.task_plans where group_id = ${group} and year = ${YEAR});
    delete from public.task_plans where group_id = ${group} and year = ${YEAR};
    update public.memberships set associate_id = null where user_id in (select id from auth.users where email in (${literal(ANA)}, ${literal(BETO)}));
    delete from public.associates where group_id = ${group} and name in ('E2E Conversa Ana', 'E2E Conversa Beto');`;
  psql(`${clean}
    insert into public.associates(group_id, name, nickname, branch) values
      (${group}, 'E2E Conversa Ana', 'Anaconv', 'adulto'), (${group}, 'E2E Conversa Beto', 'Betoconv', 'adulto');
    update public.memberships m set associate_id = a.id from public.associates a, auth.users u
      where u.id = m.user_id and a.group_id = ${group} and m.group_id = ${group}
        and ((u.email = ${literal(ANA)} and a.name = 'E2E Conversa Ana') or (u.email = ${literal(BETO)} and a.name = 'E2E Conversa Beto'));
    insert into public.task_plans(group_id, year, title, starts_on, status)
      values (${group}, ${YEAR}, 'E2E plano', '${YEAR - 1}-11-01', 'aprovado');
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on)
      select ${group}, p.id, o.id, t.title, '${YEAR}-05-10' from public.task_plans p, public.task_organizers o,
        (values (${literal(title)}), (${literal(loose)})) t(title)
      where p.group_id = ${group} and p.year = ${YEAR} and o.group_id = ${group} and o.name = 'GEAS';
    insert into public.tasks(group_id, plan_id, kind, cadence, title, event_id, starts_on, pending_fields)
      select group_id, plan_id, 'evento', 'mensal', title, id, '${YEAR}-04-01', '{responsavel}'
      from public.task_events where group_id = ${group} and title = ${literal(title)};`);
  const [ana, beto] = await Promise.all([pageAs(browser, ANA), pageAs(browser, BETO)]);
  try {
    // pelo menu do evento: a janela abre com a conversa; @ sugere quem vê as Ações
    await ana.goto(`/acoes/eventos?ano=${YEAR}`);
    await ana.getByRole("button", { name: `Mais ações de ${title}` }).click();
    await ana.getByRole("menuitem", { name: "Comentários…" }).click();
    const talk = ana.getByRole("dialog").getByRole("region", { name: "Comentários" });
    const field = talk.getByLabel("Novo comentário");
    await field.pressSequentially("O salão está reservado, @beto");
    await expect(talk.getByRole("option", { name: /Betoconv/ })).toBeVisible();
    // Esc fecha só as sugestões; o rascunho sobrevive a fechar a janela
    await field.press("Escape");
    await expect(talk.getByRole("option")).toHaveCount(0);
    await expect(field).toHaveValue("O salão está reservado, @beto");
    await field.press("Backspace");
    await field.press("Enter");
    await expect(field).toHaveValue("O salão está reservado, @Betoconv ");
    await field.pressSequentially("?");
    await field.press("Escape");
    await expect(ana.getByRole("dialog")).toBeHidden();
    await ana.getByRole("button", { name: `Mais ações de ${title}` }).click();
    await ana.getByRole("menuitem", { name: "Comentários…" }).click();
    await expect(field).toHaveValue("O salão está reservado, @Betoconv ?");
    await field.press("ControlOrMeta+Enter");
    await expect(talk.getByText("@Betoconv")).toBeVisible();
    await expect(field).toHaveValue("");
    expect(
      psql(`select body ~ '@\\[[0-9a-f-]{36}\\]' and body !~ 'Beto' from public.task_comments c
        join public.task_events e on e.id = c.event_id where e.title = ${literal(title)};`).trim(),
    ).toBe("t");

    // o sininho de quem foi mencionado: conta, abre a ação na conversa e o aviso fica lido
    await beto.goto("/acoes/lista");
    await beto.getByRole("button", { name: "Avisos: 1 não lido" }).click();
    await beto.getByRole("link", { name: new RegExp(`Anaconv mencionou você em ${title}`) }).click();
    await expect(beto).toHaveURL(/\/acoes\/[0-9a-f-]{36}#comentario-/);
    const answer = beto.getByRole("region", { name: "Comentários" });
    await expect(answer.getByText("O salão está reservado")).toBeInViewport();
    await expect(beto.getByRole("button", { name: "Avisos", exact: true })).toBeVisible();
    await expect(answer.getByRole("button", { name: "Editar" })).toHaveCount(0);
    await answer.getByRole("button", { name: "Responder" }).click();
    await answer.getByLabel("Resposta").fill("Falta a chave");
    await answer.getByRole("button", { name: "Responder", exact: true }).last().click();
    await expect(answer.getByText("Falta a chave")).toBeVisible();
    await answer.getByRole("button", { name: "Editar" }).click();
    await answer.getByLabel("Editar comentário").fill("Falta só a chave");
    await answer.getByRole("button", { name: "Salvar" }).click();
    await expect(answer.getByText("editado")).toBeVisible();

    // apagar o que tem resposta deixa o lugar; a contagem na lista é a dos que ficaram
    await ana.goto(`/acoes/eventos?ano=${YEAR}`);
    await ana.getByRole("row").filter({ hasText: title }).getByRole("button", { name: "2 comentários" }).click();
    await talk.getByRole("button", { name: "Apagar" }).click();
    await ana.getByRole("button", { name: "Apagar comentário" }).click();
    await expect(talk.getByText("Comentário apagado")).toBeVisible();
    await expect(talk.getByText("Falta só a chave")).toBeVisible();

    // a marca também na lista de ações (a da ação que acompanha o evento é a do evento)
    await ana.goto(`/acoes/lista?ano=${YEAR}`);
    await expect(ana.getByRole("row").filter({ hasText: title }).getByTitle("1 comentário")).toBeVisible();

    // evento sem acompanhamento: o aviso abre a janela dele em Eventos
    await ana.goto(`/acoes/eventos?ano=${YEAR}`);
    await ana.getByRole("button", { name: `Mais ações de ${loose}` }).click();
    await ana.getByRole("menuitem", { name: "Comentários…" }).click();
    await field.fill("@Betoconv, quem fala?");
    await talk.getByRole("button", { name: "Comentar" }).click();
    await expect(talk.getByText("quem fala?")).toBeVisible();
    await beto.goto("/");
    await expect(beto.getByRole("button", { name: "Avisos: 1 não lido" })).toBeVisible();
    await beto.getByRole("button", { name: "Avisos: 1 não lido" }).click();
    await beto.getByRole("link", { name: new RegExp(loose) }).click();
    await expect(beto.getByRole("dialog", { name: loose }).getByText("quem fala?")).toBeVisible();
    await expect(beto).toHaveURL((url) => !url.searchParams.has("conversa"));
  } finally {
    await Promise.all([ana.context().close(), beto.context().close()]);
    psql(clean);
  }
});
