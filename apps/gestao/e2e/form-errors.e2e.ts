import { expect, test, type Locator } from "@playwright/test";
import { chooseOption, uniqueName } from "./support/entries";

// Erro de validação no próprio campo, igual em todo formulário: o campo fica inválido (aria-invalid, borda vermelha),
// a mensagem aparece logo abaixo (aria-describedby) e o que já foi digitado continua lá. Um caso de cada tipo de
// formulário: ActionForm com campo próprio (registro rápido de material), ActionForm marcado pelo nome (itens de
// controle) e formulários controlados que chamam a action por conta própria (lançamento rápido e lançamento).

/** O campo está marcado como inválido e a mensagem dele (ligada por aria-describedby) diz `message`. */
async function expectFieldError(control: Locator, message: string) {
  await expect(control).toHaveAttribute("aria-invalid", "true");
  const describedBy = (await control.getAttribute("aria-describedby")) ?? "";
  const ids = describedBy.split(/\s+/).filter(Boolean);
  const texts = await Promise.all(ids.map((id) => control.page().locator(`[id="${id}"]`).textContent()));
  expect(texts.join(" ")).toContain(message);
}

test("registro rápido de material: divisão sem escolha marca o campo e mantém o nome", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = uniqueName("Material sem divisão");
  await page.goto("/rapido/inventario/novo");
  await page.getByLabel("Nome do material").fill(name);
  await page.getByRole("button", { name: "Registrar" }).click();

  await expectFieldError(page.getByRole("combobox", { name: "Divisão" }), "Escolha a divisão.");
  await expect(page.getByLabel("Nome do material")).toHaveValue(name);
  await expect(page.getByRole("combobox", { name: "Divisão" })).toBeFocused();
});

test("lançamento rápido: forma de pagamento sem escolha marca o campo e mantém o histórico", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const name = uniqueName("Rápido sem forma");
  await page.goto("/rapido/lancamento");
  await page.getByLabel("Valor").fill("1250");
  await page.getByLabel("Nome do lançamento").fill(name);
  await page.getByRole("button", { name: "Registrar" }).click();

  const payment = page.getByRole("combobox", { name: "Forma de pagamento" });
  await expectFieldError(payment, "Escolha a forma de pagamento.");
  await expect(page.getByLabel("Nome do lançamento")).toHaveValue(name);
  await expect(page.getByLabel("Valor")).toHaveValue("1.250,00");

  // escolher a forma tira a marca
  await chooseOption(page, "Forma de pagamento", "PIX");
  await expect(payment).not.toHaveAttribute("aria-invalid", "true");
});

test("lançamento: conta sem escolha marca o campo no formulário e mantém o preenchido", async ({ page }) => {
  const name = uniqueName("Lançamento sem conta");
  await page.goto("/financeiro/lancamentos/novo");
  await page.getByRole("radio", { name: "Saída (despesa)" }).click();
  await page.getByLabel("Nome do lançamento").fill(name);
  await page.getByLabel(/^Valor total/).fill("1000");
  await chooseOption(page, "Forma de pagamento", "PIX");
  // a forma pode preencher a conta padrão: volta para vazio não dá, então só segue se a conta ficou vazia
  const account = page.getByRole("combobox", { name: "Conta" });
  test.skip((await account.textContent())?.includes("Escolha a conta") !== true, "forma de pagamento com conta padrão");
  const split = page.getByRole("group", { name: "Rubrica 1" });
  await split.getByLabel("Descrição").fill("teste de erro");
  await split.getByLabel(/^Valor/).fill("1000");
  await page.getByRole("button", { name: "Salvar lançamento" }).click();

  await expectFieldError(account, "Escolha a conta.");
  await expect(page.getByLabel("Nome do lançamento")).toHaveValue(name);
  await expect(split.getByLabel("Descrição")).toHaveValue("teste de erro");
});

test("item de controle: sem público marca o grupo e mantém o nome", async ({ page }) => {
  const item = uniqueName("Item sem público");
  await page.goto("/associados/configuracoes/itens");
  await page.getByRole("button", { name: "Novo item" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Nome").fill(item);
  await chooseOption(page, "Diretoria", "Comunicação", form);
  await chooseOption(page, "Tipo", "Canal", form);
  await form.getByRole("button", { name: "Criar item" }).click();

  await expectFieldError(form.getByRole("checkbox", { name: "Jovem" }), "Marque a quem o item se aplica.");
  await expect(form.getByLabel("Nome")).toHaveValue(item);
  await expect(page.getByText(`Item “${item}” criado.`)).toHaveCount(0);
});
