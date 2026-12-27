import { shoot, test } from "./support";

const SOURCES = [
  "components/tasks/task-card.tsx",
  "components/tasks/check-grid.tsx",
  "components/tasks/month-board.tsx",
];

test("registrar-o-acompanhamento: célula aberta e pendências", async ({ signIn }) => {
  const page = await signIn("editora");
  // tela estreita: a imagem cabe na coluna do artigo sem encolher o texto
  await page.setViewportSize({ width: 860, height: 1200 });
  await page.goto("/acoes/mes/2027-04");
  const da = page.getByRole("region", { name: "Responsável: DA" });
  await shoot(page, "acoes/acompanhamento-pendencias", { around: [da], sources: SOURCES });

  const card = page.getByRole("article", { name: "Acampamento de Outono" });
  await card
    .getByRole("button", { name: /: sem marca$/ })
    .first()
    .click();
  const editor = page.getByRole("dialog");
  await shoot(page, "acoes/acompanhamento-celula", {
    around: [card, editor],
    marks: [
      { at: editor.getByRole("group", { name: "Marca" }) },
      { at: editor.getByLabel("Feita em") },
      { at: editor.getByRole("button", { name: "Fechar" }), side: "left" },
    ],
    sources: SOURCES,
  });
});
