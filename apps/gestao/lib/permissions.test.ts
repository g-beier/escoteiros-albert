import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PERMISSIONS, type PermissionDefinition } from "./permissions";

const schema = fs.readFileSync(path.join(__dirname, "../db/init/schema.sql"), "utf8");
const catalog = Object.entries<PermissionDefinition>(PERMISSIONS);

describe("permissões", () => {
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

  // um código errado numa função SQL negaria tudo em silêncio
  it("são as únicas que o banco confere", () => {
    const used = [...schema.matchAll(/has_permission\([^()]*, '([^']+)'\)/g)].map(([, code]) => code);
    expect(used.length).toBeGreaterThan(0);
    for (const code of used) expect(PERMISSIONS).toHaveProperty([code]);
  });
});
