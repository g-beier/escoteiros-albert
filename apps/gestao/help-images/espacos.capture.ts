import { shoot, test } from "./support";

const SOURCES = ["components/bookings/", "app/(gestao)/espacos/"];

test("reservar-um-espaco: horário livre, formulário e pedido", async ({ signIn }) => {
  const page = await signIn("chefe");
  await page.goto("/espacos?dia=2027-04-17");
  const slot = (space: string, time: string) =>
    page.getByRole("button", { name: `Reservar ${space} às ${time}`, exact: true });
  const form = page.getByRole("dialog");
  const date = page.locator("h2").getByRole("button");

  await slot("Pracinha", "15:00").hover();
  await shoot(page, "geral/espacos-horario", {
    around: [date, slot("Pracinha", "17:00")],
    marks: [
      { at: date, side: "right" },
      { at: slot("Pracinha", "15:00"), side: "end" },
    ],
    sources: SOURCES,
  });

  await slot("Pracinha", "15:00").click();
  await shoot(page, "geral/espacos-formulario", { around: [form], sources: SOURCES });
  await page.keyboard.press("Escape");

  await slot("Sala dos confirmandos", "16:30").click();
  await shoot(page, "geral/espacos-pedido", {
    around: [form, page.getByRole("button", { name: /Abrir reserva: .*Sala dos confirmandos/ })],
    marks: [
      { at: form.getByRole("link", { name: "Abrir formulário do pedido" }) },
      { at: form.getByRole("checkbox", { name: /^Já preenchi o formulário/ }) },
    ],
    sources: SOURCES,
  });
});
