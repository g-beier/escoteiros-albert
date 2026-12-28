import { expect, it } from "vitest";
import { LOGIN_ERRORS, loginErrorText } from "./login-errors";

it("mostra só os textos do catálogo, nunca o da URL", () => {
  expect(loginErrorText("expirado")).toBe(LOGIN_ERRORS.expirado);
  for (const code of ["Ligue para 0800", "constructor"]) expect(loginErrorText(code)).toBe(LOGIN_ERRORS.indisponivel);
  expect(loginErrorText(undefined)).toBeNull();
});
