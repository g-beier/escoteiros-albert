import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { dbErrorText, isUnknownDbError, savedErrorText } from "./db-errors";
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

  it("o texto do próprio Postgres nunca aparece", () => {
    const raw = 'duplicate key value violates unique constraint "x"';
    expect(dbErrorText(raw, "23505")).toBe("Já existe um registro igual a este.");
    expect(dbErrorText("permission denied for function x", "42501")).toBe("Você não tem permissão para fazer isso.");
    expect(dbErrorText("{não é json")).toMatch(/^Não foi possível concluir/);
    expect(dbErrorText('{"key": "chave_que_nao_existe", "args": ["x"]}')).toMatch(/^Não foi possível concluir/);
    expect(isUnknownDbError(raw)).toBe(true);
    expect(isUnknownDbError("informe_a_data")).toBe(false);
  });

  it("nem dentro da linha de uma importação ou do histórico; nomes e frases nossas ficam", () => {
    const line = dbErrorText(
      JSON.stringify({
        key: "contas_csv_linha",
        args: ["3", 'null value in column "name" violates not-null constraint'],
      }),
    );
    expect(line).toMatch(/^contas\.csv, linha 3: Não foi possível concluir/);
    expect(savedErrorText("Lançamento conciliado")).toBe("Lançamento conciliado");
    expect(savedErrorText("Maria Fictícia")).toBe("Maria Fictícia");
  });
});
