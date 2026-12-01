import { describe, expect, it } from "vitest";
import { isConnectionError } from "./offline-queue";

describe("isConnectionError", () => {
  it("falha de rede (TypeError do fetch) ou aparelho sem sinal vai para a fila", () => {
    expect(isConnectionError(new TypeError("Failed to fetch"), true)).toBe(true);
    expect(isConnectionError(new TypeError("Load failed"), true)).toBe(true);
    expect(isConnectionError(new Error("qualquer"), false)).toBe(true);
  });

  it("resposta do servidor não vai: erro comum e redirect/notFound do Next (com digest)", () => {
    expect(isConnectionError(new Error("Estoque insuficiente."), true)).toBe(false);
    expect(
      isConnectionError(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/rapido" }), false),
    ).toBe(false);
  });
});
