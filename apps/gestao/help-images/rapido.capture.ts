import { expect } from "@playwright/test";
import { shoot, test } from "./support";

const QUICK = ["app/(gestao)/rapido/", "components/shell/offline-queue.tsx"];

test("registrar-pelo-celular: menu e fila", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rapido");
  await shoot(page, "geral/rapido-menu", {
    around: [page.getByRole("banner"), page.getByRole("link", { name: /^Frequência dos jovens/ })],
    padding: 0,
    marks: [
      { at: page.getByRole("banner").getByRole("link", { name: "Registro rápido" }), side: "left" },
      { at: page.getByRole("searchbox"), side: "end" },
    ],
    sources: QUICK,
  });
  await page.goto("/rapido/frequencia");
  await page.getByRole("checkbox", { name: "HELENA DUARTE" }).click();
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Salvar" }).click();
  const queue = page.getByRole("button", { name: /na fila/ });
  await expect(queue).toBeVisible();
  await queue.click();
  await shoot(page, "geral/rapido-fila", {
    around: [page.getByRole("banner"), page.getByRole("dialog")],
    padding: 0,
    sources: QUICK,
  });
  await page.context().setOffline(false);
});
