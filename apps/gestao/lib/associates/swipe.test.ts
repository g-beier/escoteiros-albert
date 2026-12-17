import { describe, expect, it } from "vitest";
import { swipeOffset, swipeRelease, swipeThresholds, swipeZone } from "./swipe";

describe("arrastar na chamada rápida", () => {
  const width = 390; // celular: curto ~70 px, longo ~175 px

  it("limites proporcionais à linha, com mínimo em telas estreitas", () => {
    expect(swipeThresholds(width)).toEqual({ short: 70.2, long: 175.5 });
    expect(swipeThresholds(200)).toEqual({ short: 56, long: 140 });
  });

  it("direita = presença (curto OK, longo –); esquerda = falta (curto F, longo FJ)", () => {
    expect(swipeZone(40, width)).toBeNull();
    expect(swipeZone(-40, width)).toBeNull();
    expect(swipeZone(80, width)).toBe("ok");
    expect(swipeZone(200, width)).toBe("na");
    expect(swipeZone(-80, width)).toBe("f");
    expect(swipeZone(-200, width)).toBe("fj");
  });

  it("piparote rápido no sentido do arrasto conta como o curto; devagar ou de volta, não", () => {
    expect(swipeRelease(30, 0.8, width)).toBe("ok");
    expect(swipeRelease(-30, -0.8, width)).toBe("f");
    expect(swipeRelease(30, 0.2, width)).toBeNull();
    expect(swipeRelease(30, -0.8, width)).toBeNull();
    expect(swipeRelease(10, 2, width)).toBeNull();
    // passou do longo: vale a distância, não a velocidade
    expect(swipeRelease(-200, -2, width)).toBe("fj");
  });

  it("acompanha o dedo e resiste depois de 60% da largura", () => {
    expect(swipeOffset(100, width)).toBe(100);
    expect(swipeOffset(-234, width)).toBe(-234);
    expect(swipeOffset(334, width)).toBeCloseTo(264);
    expect(swipeOffset(-334, width)).toBeCloseTo(-264);
  });
});
