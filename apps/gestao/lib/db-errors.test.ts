import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { dbErrorText } from "./db-errors";
import messages from "./db-errors.json";

// Sem as linhas de comentário (os exemplos de uso em public.err não são chaves).
const schema = readFileSync(resolve(__dirname, "../db/init/schema.sql"), "utf8").replace(/^\s*--.*$/gm, "");
const catalog: Record<string, string> = messages;
const placeholders = (text: string) => new Set([...text.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])));

describe("catálogo de mensagens do banco", () => {
  const plain = [...schema.matchAll(/raise exception '([a-z0-9_]+)'/gi)].map((m) => m[1]);
  const withArgs = [...schema.matchAll(/public\.err\('([a-z0-9_]+)'/g)].map((m) => m[1]);

  it("toda chave do schema.sql tem texto", () => {
    const missing = [...new Set([...plain, ...withArgs])].filter((key) => !Object.hasOwn(catalog, key));
    expect(missing).toEqual([]);
  });

  it("toda chave do catálogo é usada no schema.sql", () => {
    expect(Object.keys(catalog).filter((key) => !schema.includes(`'${key}'`))).toEqual([]);
  });

  it("chaves sem parâmetros não têm {n}; com parâmetros, {1} a {n} sem buracos", () => {
    expect(plain.filter((key) => placeholders(catalog[key] ?? "").size > 0)).toEqual([]);
    const gaps = withArgs.filter((key) => {
      const used = placeholders(catalog[key] ?? "");
      return used.size === 0 || [...used].some((n) => n < 1 || n > used.size);
    });
    expect(gaps).toEqual([]);
  });

  it("chaves só com minúsculas, dígitos e _", () => {
    expect(Object.keys(catalog).filter((key) => !/^[a-z0-9_]+$/.test(key))).toEqual([]);
  });
});

describe("dbErrorText", () => {
  it("troca a chave pelo texto", () => {
    expect(dbErrorText("informe_a_data")).toBe("Informe a data");
  });

  it("preenche os parâmetros de public.err", () => {
    expect(dbErrorText('{"key": "selecione_ao_menos_um", "args": ["lançamento"]}')).toBe(
      catalog.selecione_ao_menos_um.replace("{1}", "lançamento"),
    );
  });

  it("traduz mensagem do banco repassada como parâmetro (sqlerrm nas importações)", () => {
    const inner = '{"key": "familiar_nao_encontrado_2", "args": ["Fulano"]}';
    expect(dbErrorText(JSON.stringify({ key: "item_com_erro", args: ["Ficha", inner] }))).toBe(
      'Ficha: familiar "Fulano" não encontrado',
    );
    expect(dbErrorText(JSON.stringify({ key: "item_com_erro", args: ["Ficha", "informe_a_data"] }))).toBe(
      "Ficha: Informe a data",
    );
  });

  it("devolve como veio o que não é do catálogo (erros do próprio Postgres)", () => {
    expect(dbErrorText('duplicate key value violates unique constraint "x"')).toBe(
      'duplicate key value violates unique constraint "x"',
    );
    expect(dbErrorText("{não é json")).toBe("{não é json");
  });
});
