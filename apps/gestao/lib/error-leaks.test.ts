import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { firstIssue } from "@/lib/zod-messages";

// O texto de uma exceção (inglês, nome de tabela, de módulo) nunca vai para a tela: use `errorText` ou `actionError`.
const ALLOWED = [
  "components/finance/export/export-menu.tsx", // DownloadError: texto nosso
  "app/(gestao)/auth/google/route.ts", // só no log
  "app/(financeiro)/financeiro/exportar/contabil/route.ts", // ExportTooLargeError: texto nosso
  "app/(financeiro)/financeiro/exportar/fluxo/route.ts",
  "app/(inventario)/inventario/materiais/actions.ts", // DataError
  "components/finance/import/import-review.tsx", // linha recusada do arquivo OFX
];

describe("mensagens de erro", () => {
  it("nenhuma tela ou rota mostra o texto de uma exceção", () => {
    const found = execFileSync(
      "grep",
      [
        "-rlE",
        String.raw`\b(error|err|e|failure|reason) as Error\)\.message|\b(error|err|e|failure|reason)\??\.message\b`,
        "app",
        "components",
      ],
      { cwd: resolve(__dirname, ".."), encoding: "utf8" },
    );
    expect(
      found
        .trim()
        .split("\n")
        .filter((file) => !ALLOWED.includes(file)),
    ).toEqual([]);
  });

  it("o zod não responde em inglês", () => {
    const failure = (schema: z.ZodType, value: unknown) =>
      firstIssue(schema.safeParse(value).error!, "Dados inválidos.");
    expect(failure(z.uuid(), "x")).toBe("Dados inválidos.");
    expect(failure(z.string(), 3)).toBe("Dados inválidos.");
    expect(failure(z.string().max(3), "abcd")).toBe("Use no máximo 3 caracteres.");
    expect(failure(z.string().min(1), "")).toBe("Preencha este campo.");
    expect(failure(z.uuid({ message: "Escolha a conta." }), "x")).toBe("Escolha a conta.");
  });
});
