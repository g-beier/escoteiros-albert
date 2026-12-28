import { describe, expect, it } from "vitest";
import type { Permission } from "@/lib/permissions";
import {
  canImportInventory,
  canOpenVariants,
  canUndoMovement,
  permittedSettings,
  stockPermissions,
  type InventoryViewer,
} from "./access";

const viewer = (...held: Permission[]): InventoryViewer => ({ can: (permission) => held.includes(permission) });

describe("acesso ao Inventário", () => {
  it("Configurações só com as abas permitidas", () => {
    expect(permittedSettings(viewer("inventario:ver", "inventario:movimentar"))).toEqual([]);
    expect(permittedSettings(viewer("inventario:ver", "inventario:configurar"))).toEqual(["divisoes", "familias"]);
  });

  it("o Histórico pede historico:ver e revisar ou configurar", () => {
    expect(permittedSettings(viewer("inventario:ver", "historico:ver"))).toEqual([]);
    expect(permittedSettings(viewer("inventario:ver", "inventario:revisar-movimentacoes"))).toEqual([]);
    expect(permittedSettings(viewer("inventario:ver", "inventario:revisar-movimentacoes", "historico:ver"))).toEqual([
      "historico",
    ]);
  });

  it("a Lojinha abre para quem ordena as variações ou define preços", () => {
    expect(canOpenVariants(stockPermissions(viewer("inventario:movimentar", "inventario:editar-materiais")))).toBe(
      false,
    );
    expect(canOpenVariants(stockPermissions(viewer("inventario:configurar")))).toBe(true);
    expect(canOpenVariants(stockPermissions(viewer("lojinha:definir-precos")))).toBe(true);
  });

  it("desfazer e importar pedem o conjunto inteiro", () => {
    expect(canUndoMovement(viewer("inventario:revisar-movimentacoes"))).toBe(false);
    expect(canUndoMovement(viewer("inventario:revisar-movimentacoes", "inventario:movimentar"))).toBe(true);
    const all: Permission[] = [
      "inventario:editar-materiais",
      "inventario:revisar-movimentacoes",
      "inventario:configurar",
      "lojinha:definir-precos",
    ];
    for (const missing of all) expect(canImportInventory(viewer(...all.filter((p) => p !== missing)))).toBe(false);
    expect(canImportInventory(viewer(...all))).toBe(true);
  });
});
