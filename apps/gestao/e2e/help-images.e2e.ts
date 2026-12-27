import { expect, test } from "@playwright/test";

// Imagens dos guias: aparecem no artigo, ampliam na própria página e só saem para quem está logado.
test("imagem do guia: aparece, amplia e exige login", async ({ page, playwright, baseURL }) => {
  await page.goto("/ajuda/geral/reservar-um-espaco");
  const image = page.getByRole("article").getByRole("img", { name: /^Formulário Nova reserva/ });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await image.click();
  const zoom = page.getByRole("dialog", { name: "Imagem ampliada" });
  await expect(zoom.getByRole("img", { name: /^Formulário Nova reserva/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(zoom).toBeHidden();

  const src = (await image.getAttribute("src"))!;
  const visitor = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  expect((await visitor.get(src)).status()).toBe(401);
  await visitor.dispose();
  expect((await page.request.get("/ajuda/imagens/geral/nao-existe.webp")).status()).toBe(404);
});
