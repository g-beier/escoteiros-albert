import { describe, expect, it } from "vitest";
import type { Permission } from "@/lib/permissions";
import {
  canCreateDebts,
  canExportFinance,
  canOpenFinance,
  canReceiveDebts,
  financeHref,
  financeSections,
  permittedSettings,
} from "./access";

const viewer = (...held: Permission[]) => ({ can: (permission: Permission) => held.includes(permission) });
const sections = (...held: Permission[]) => financeSections(viewer(...held)).map((s) => s.section);

describe("acesso ao Financeiro", () => {
  it("sem permissão, o módulo não abre", () => {
    expect(canOpenFinance(viewer("acoes:ver"))).toBe(false);
    expect(financeHref(viewer("acoes:ver"))).toBeNull();
  });

  it("só com o resumo: Resumo e Realizado, sem lançamentos nem pessoas", () => {
    expect(sections("financeiro:ver-resumo")).toEqual(["resumo", "lancamentos"]);
    expect(financeSections(viewer("financeiro:ver-resumo"))[1]).toMatchObject({
      label: "Realizado",
      href: "/financeiro/lancamentos/realizado",
    });
  });

  it("abre na primeira tela permitida", () => {
    expect(financeHref(viewer("mensalidades:ver"))).toBe("/financeiro/mensalidades/controle");
    expect(financeHref(viewer("dividas:ver"))).toBe("/financeiro/mensalidades/devedores");
    expect(financeHref(viewer("site:publicar-contas"))).toBe("/financeiro/configuracoes/site");
  });

  it("Configurações só com as abas permitidas", () => {
    expect(permittedSettings(viewer("financeiro:ver-resumo", "financeiro:ver-lancamentos"))).toEqual([]);
    expect(permittedSettings(viewer("financeiro:configurar"))).toEqual(["contas", "rubricas", "formas"]);
    expect(permittedSettings(viewer("mensalidades:configurar"))).toEqual(["mensalidades"]);
  });

  it("o Histórico pede historico:ver e ver alguma parte do módulo", () => {
    expect(permittedSettings(viewer("financeiro:ver-lancamentos", "financeiro:configurar"))).not.toContain("historico");
    expect(permittedSettings(viewer("historico:ver"))).toEqual([]);
    for (const seen of ["financeiro:ver-lancamentos", "mensalidades:ver", "dividas:ver"] as const)
      expect(permittedSettings(viewer("historico:ver", seen))).toEqual(["historico"]);
  });

  it("dívidas: lançar sem ver os nomes não anota nem recebe", () => {
    expect(canCreateDebts(viewer("financeiro:lancar"))).toBe(false);
    expect(canReceiveDebts(viewer("dividas:editar", "dividas:ver-nomes"))).toBe(false);
    expect(canCreateDebts(viewer("financeiro:lancar", "dividas:ver-nomes"))).toBe(true);
  });

  it("baixar os dados pede ver quem paga e quem deve", () => {
    expect(canExportFinance(viewer("financeiro:ver-lancamentos", "mensalidades:ver"))).toBe(false);
  });
});
