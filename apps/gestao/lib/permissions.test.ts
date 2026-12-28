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
import { permissionLabel, PERMISSION_GROUPS } from "./permission-labels";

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

  it("estão todas na Ajuda, na seção do assunto, com o sinal de dados de pessoas e o que exigem", () => {
    const file = path.join(__dirname, "../content/ajuda/geral/o-que-cada-permissao-permite.md");
    const sections = fs.readFileSync(file, "utf8").split(/^## /m);
    for (const { title, items } of PERMISSION_GROUPS) {
      const section = sections.find((text) => text.startsWith(`${title}\n`)) ?? "";
      const rows = [...section.matchAll(/^\| \*\*(.+?)\*\*( \(P\))? *\|[^|]*\|(?:([^|]*)\|)?$/gm)].map(
        ([, label, personal, requires]) => [label, !!personal, (requires ?? "").trim()],
      );
      const expected = Object.entries(items).map(([code, { label }]) => {
        const { requires = [], personal }: PermissionDefinition = PERMISSIONS[code as keyof typeof PERMISSIONS];
        return [label, !!personal, requires.map(permissionLabel).join(" e ")];
      });
      expect(rows, title).toEqual(expected);
    }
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
    expect(missingFromRole(new Set(), "controle:editar")).toBeNull();
    expect(missingFromRole(new Set(), "inventario:movimentar")).toBeNull();
    expect(missingFromRole(new Set(), "dados:importar")).toBeNull();
  });

  // um código errado numa função SQL negaria tudo em silêncio
  it("são as únicas que o banco confere", () => {
    const used = [...schema.matchAll(/has_permission\([^()]*, '([^']+)'\)/g)].map(([, code]) => code);
    expect(used.length).toBeGreaterThan(0);
    for (const code of used) expect(PERMISSIONS).toHaveProperty([code]);
  });
});
