import { describe, expect, it } from "vitest";
import type { Permission } from "@/lib/permissions";
import {
  associatesHref,
  associatesSections,
  canExportAssociates,
  canImportAssociates,
  canLeaveMany,
  canOpenAssociates,
  canOpenLeaving,
  canReadAssociatesHistory,
  canSeeRecords,
  hasRecord,
  permittedSettings,
} from "./access";
import { permittedReports } from "./reports";

const viewer = (...held: Permission[]) => ({ can: (permission: Permission) => held.includes(permission) });
const sections = (...held: Permission[]) => associatesSections(viewer(...held)).map((s) => s.section);

describe("acesso ao Associados", () => {
  it("sem permissão, o módulo não abre", () => {
    expect(canOpenAssociates(viewer("acoes:ver"))).toBe(false);
    expect(associatesHref(viewer("acoes:ver"))).toBeNull();
  });

  it("só com a lista: nem ficha, nem vida escoteira, nem relatórios", () => {
    expect(sections("associados:ver-lista")).toEqual(["lista"]);
    expect(canSeeRecords(viewer("associados:ver-lista"))).toBe(false);
    expect(permittedReports(viewer("associados:ver-lista"))).toEqual([]);
  });

  it("só a própria seção: a lista com o nome dela e a vida escoteira", () => {
    expect(associatesSections(viewer("associados:ver-minha-secao"))).toEqual([
      { section: "lista", label: "Minha seção", href: "/associados" },
      { section: "vida-escoteira", label: "Vida escoteira", href: "/associados/vida-escoteira" },
    ]);
  });

  it("abre na primeira tela permitida", () => {
    expect(associatesHref(viewer("formacao:ver"))).toBe("/associados/formacao");
    expect(associatesHref(viewer("site:publicar-contagem"))).toBe("/associados/configuracoes/site");
  });

  it("Configurações só com as abas permitidas", () => {
    expect(permittedSettings(viewer("associados:ver-lista", "controle:ver"))).toEqual([]);
    expect(permittedSettings(viewer("associados:configurar"))).toEqual(["secoes"]);
    expect(permittedSettings(viewer("controle:configurar", "associados:excluir"))).toEqual(["itens", "excluidos"]);
  });

  it("histórico, exportar e importar pedem o conjunto inteiro", () => {
    const reads: Permission[] = ["associados:ver-fichas", "controle:ver", "frequencia:ver", "formacao:ver"];
    expect(canReadAssociatesHistory(viewer("associados:revisar-cadastro", "associados:ver-fichas"))).toBe(false);
    expect(canReadAssociatesHistory(viewer("associados:revisar-cadastro", ...reads))).toBe(false);
    expect(canReadAssociatesHistory(viewer("historico:ver", "associados:revisar-cadastro", ...reads))).toBe(true);
    expect(canExportAssociates(viewer("associados:ver-fichas"))).toBe(false);
    expect(canExportAssociates(viewer(...reads))).toBe(true);
    expect(canImportAssociates(viewer("associados:revisar-cadastro"))).toBe(false);
  });

  it("desligamento: quem movimenta, ou quem só remove os acessos", () => {
    expect(canOpenLeaving(viewer("associados:movimentar"))).toBe(true);
    expect(canOpenLeaving(viewer("associados:ver-fichas", "controle:editar"))).toBe(true);
    expect(canOpenLeaving(viewer("associados:ver-fichas"))).toBe(false);
    expect(canLeaveMany(viewer("associados:movimentar"))).toBe(false);
  });

  it("a linha sem ficha vem com a revisão em branco", () => {
    expect(hasRecord({ review_status: "revisado" })).toBe(true);
    expect(hasRecord({ review_status: null })).toBe(false);
  });
});
