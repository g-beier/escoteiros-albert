import { E2E_ACCOUNTS } from "./support/env";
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

/** Os dois campos estão na mesma linha da tela. */
async function expectSameRow(a: Locator, b: Locator) {
  const middle = async (field: Locator) => {
    const box = (await field.boundingBox())!;
    return box.y + box.height / 2;
  };
  await expect.poll(async () => Math.abs((await middle(a)) - (await middle(b)))).toBeLessThan(2);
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
  // a mensagem não tira a Conta da linha da Forma de pagamento
  await expectSameRow(account, page.getByRole("combobox", { name: "Forma de pagamento" }));
  await expect(page.getByLabel("Nome do lançamento")).toHaveValue(name);
  await expect(split.getByLabel("Descrição")).toHaveValue("teste de erro");

  await account.click();
  await page.getByRole("option").filter({ hasNotText: "Escolha a conta" }).first().click();
  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  const category = split.getByRole("combobox", { name: "Rubrica" });
  await expect(category).toHaveAttribute("aria-invalid", "true");
  await expectSameRow(category, split.getByLabel("Descrição"));
  await expectSameRow(category, split.getByLabel(/^Valor/));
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

test("lançamento: salvar abre o rateio fechado que falta preencher", async ({ page }) => {
  await page.goto("/financeiro/lancamentos/novo");
  await page.getByRole("radio", { name: "Saída (despesa)" }).click();
  await page.getByLabel("Nome do lançamento").fill("Rateio incompleto");
  await page.getByLabel(/^Valor total/).fill("1000");
  await chooseOption(page, "Forma de pagamento", "PIX");
  await chooseOption(page, "Conta", E2E_ACCOUNTS[0]);
  await page.getByRole("button", { name: "Adicionar rubrica" }).click();
  const list = page.getByRole("list", { name: "Rateios do lançamento" }).getByRole("button");
  await list.first().click();
  const first = page.getByRole("group", { name: "Rubrica 1" });
  await first.getByRole("combobox", { name: "Rubrica" }).fill("Telefone");
  await page.getByRole("option", { name: "Telefone" }).first().click();
  await first.getByLabel("Descrição").fill("completo");
  await first.getByLabel(/^Valor/).fill("1000");
  await expect(list.nth(1)).toContainText("falta a rubrica");

  await page.getByRole("button", { name: "Salvar lançamento" }).click();
  await expect(page.getByRole("group", { name: "Rubrica 2" }).getByLabel("Descrição")).toBeFocused();
  await expect(page).toHaveURL(/\/lancamentos\/novo/);
});
