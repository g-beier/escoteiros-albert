import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ADJUSTABLE_PERMISSIONS,
  PERMISSIONS,
  missingFromRole,
  togglePermission,
  type PermissionDefinition,
} from "./permissions";
import { PERMISSION_GROUPS } from "./permission-labels";

const schema = fs.readFileSync(path.join(__dirname, "../db/init/schema.sql"), "utf8");
const catalog = Object.entries<PermissionDefinition>(PERMISSIONS);

describe("permissões", () => {
  it("têm todas um texto na tela, uma vez", () => {
    const shown = PERMISSION_GROUPS.flatMap(({ items }) => Object.keys(items));
    expect([...shown].sort()).toEqual(Object.keys(PERMISSIONS).sort());
    expect(new Set(shown).size).toBe(shown.length);
  });

  it("têm o mesmo catálogo no banco, na mesma ordem", () => {
    const insert = /insert into public\.permissions\(code, position, requires\) values\n([\s\S]*?);/.exec(schema)![1];
    const inDatabase = [...insert.matchAll(/\('([^']+)', \d+, '\{([^}]*)\}'\)/g)].map(([, code, requires]) => [
      code,
      requires ? requires.split(",") : [],
    ]);
    expect(inDatabase).toEqual(catalog.map(([code, { requires }]) => [code, [...(requires ?? [])]]));
  });

  it("só exigem permissões que existem", () => {
    for (const [code, { requires = [] }] of catalog)
      for (const needed of requires) expect(PERMISSIONS, `${code} exige ${needed}`).toHaveProperty([needed]);
  });

  it("ajustáveis são as mesmas no banco", () => {
    const body = /function public\.adjustable_permissions\(\)[\s\S]*?array\[([^\]]*)\]/.exec(schema)![1];
    expect([...body.matchAll(/'([^']+)'/g)].map(([, code]) => code)).toEqual([...ADJUSTABLE_PERMISSIONS]);
  });

  it("marcar traz a exigida; desmarcar leva a que depende", () => {
    expect([...togglePermission(new Set(), "dados:importar", true)].sort()).toEqual([
      "dados:exportar",
      "dados:importar",
    ]);
    expect([...togglePermission(new Set(["dados:exportar", "dados:importar"]), "dados:exportar", false)]).toEqual([]);
  });

  it("aponta a exigida que só o papel no módulo dá", () => {
    expect(missingFromRole(new Set(), "controle:editar")).toBe("controle:ver");
    expect(missingFromRole(new Set(["controle:ver"]), "controle:editar")).toBeNull();
    expect(missingFromRole(new Set(), "dados:importar")).toBeNull();
  });

  // um código errado numa função SQL negaria tudo em silêncio
  it("são as únicas que o banco confere", () => {
    const used = [...schema.matchAll(/has_permission\([^()]*, '([^']+)'\)/g)].map(([, code]) => code);
    expect(used.length).toBeGreaterThan(0);
    for (const code of used) expect(PERMISSIONS).toHaveProperty([code]);
  });
});
