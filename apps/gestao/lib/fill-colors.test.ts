import { expect, it } from "vitest";
import { BRANCH_COLORS, ELECTED_COLOR, ROLE_COLORS } from "@/lib/associates/reports";
import { FILL_COLOR_HEX, PERSON_COLOR_HEX } from "@geas/ui/lib/fill-colors";

it("ramos e adultos usam os tons dos documentos do grupo, da mesma paleta das cores de seleção", () => {
  expect(BRANCH_COLORS).toEqual({
    filhote: FILL_COLOR_HEX.laranja,
    lobinho: "#FFFF99",
    escoteiro: "#8DE38D",
    senior: "#D89CB6",
    pioneiro: "#FF8B8B",
  });
  expect(ELECTED_COLOR).toBe("#4BA5FF");
  expect(ROLE_COLORS).toMatchObject({ dirigente: "#99CCFF", comissao_fiscal: "#C6D9F0", colaborador: "#D8C3A0" });
  const palette = new Set<string>([...Object.values(FILL_COLOR_HEX), ...Object.values(PERSON_COLOR_HEX)]);
  for (const hex of [...Object.values(BRANCH_COLORS), ...Object.values(ROLE_COLORS), ELECTED_COLOR])
    expect(palette).toContain(hex);
  // ramo e função nunca dividem a mesma cor
  const roles = new Set([...Object.values(ROLE_COLORS), ELECTED_COLOR]);
  expect(Object.values(BRANCH_COLORS).filter((hex) => roles.has(hex))).toEqual([]);
});
