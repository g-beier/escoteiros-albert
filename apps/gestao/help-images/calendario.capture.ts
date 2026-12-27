import { expect } from "@playwright/test";
import { shoot, test } from "./support";

const SOURCES = [
  "components/tasks/timeline.tsx",
  "components/tasks/timeline-",
  "app/(acoes)/acoes/calendario/",
  "lib/tasks/timeline.ts",
];

test("ler-o-calendario: desenhos, cartão e ações do mês", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.goto("/acoes/calendario");
  const grid = page.getByRole("region", { name: "Calendário" });
  const event = (name: RegExp) => grid.getByRole("button", { name });
  const saturday = (day: string) => grid.locator(`[data-plan-day="${day}"]`);
  const camp = event(/Acampamento de Outono/);

  // a grade abre em hoje, com a semana anterior à vista
  await shoot(page, "acoes/calendario-desenhos", {
    around: [grid.getByText("Mês", { exact: true }).first(), saturday("2027-05-01"), event(/Reunião distrital/)],
    marks: [
      { at: camp.locator("[data-event-name]"), side: "end" },
      { at: camp.locator("[data-event-band]"), side: "right" },
      { at: event(/Festa da família/).locator("[data-event-name]"), side: "end" },
      { at: saturday("2027-04-17"), side: "start" },
      { at: saturday("2027-05-01"), side: "start" },
      { at: grid.locator('[data-plan-place="2027-04-24"]'), side: "start" },
    ],
    padding: 6,
    sources: SOURCES,
  });

  // abril inteiro na tela, encostado no nome da linha
  const april = grid.locator("[data-month-notes]").filter({ hasText: "Conferir as fichas médicas" });
  const label = grid.getByText("Ações do mês", { exact: true });
  await page.getByRole("button", { name: /abril/i }).and(page.locator(":not([data-calendar-grid] *)")).click();
  await expect(april.getByText("Conferir as fichas médicas")).toBeInViewport({ ratio: 1 });
  await shoot(page, "acoes/calendario-acoes-do-mes", {
    around: [label, april],
    padding: 6,
    sources: SOURCES,
  });

  // por último: ao fechar o cartão, o foco volta ao evento e rola a grade
  await camp.locator("[data-event-name]").click();
  const card = page.getByRole("dialog");
  await shoot(page, "acoes/calendario-cartao", { around: [card], sources: SOURCES });
});
