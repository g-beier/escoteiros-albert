import { z } from "zod";

/**
 * O zod responde em inglês e com nomes de tipo ("Invalid input: expected string…") onde o esquema não traz mensagem
 * própria. Aqui, só o tamanho do texto vira frase; o resto fica vazio, e quem mostra usa o texto dele (`firstIssue`).
 * Vale para o processo todo: importar antes de validar (lib/action.ts já importa).
 */
z.config({
  customError: (issue) => {
    if (issue.code === "too_big" && issue.origin === "string") return `Use no máximo ${issue.maximum} caracteres.`;
    if (issue.code === "too_small" && issue.origin === "string")
      return Number(issue.minimum) > 1 ? `Use pelo menos ${issue.minimum} caracteres.` : "Preencha este campo.";
    return "";
  },
});

/** Texto da primeira falha, ou `fallback` quando o esquema não tem frase para ela. */
export const firstIssue = (error: z.ZodError, fallback: string) => error.issues[0]?.message || fallback;
