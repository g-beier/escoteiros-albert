import messages from "./db-errors.json";

// Mensagens de erro das funções SQL. O banco manda só a chave; o texto para o usuário fica em db-errors.json.
//   sem parâmetros: raise exception 'chave';
//   com parâmetros: raise exception '%', public.err('chave', jsonb_build_array(a, b));  → {1}, {2} no texto
// Um parâmetro pode ser outra mensagem do banco (sqlerrm repassado em importações): é traduzido também.
// Para mudar um texto, edite só o JSON; chave nova exige o JSON e o schema.sql (db-errors.test.ts confere os dois).

const catalog: Readonly<Record<string, string>> = messages;

type Coded = { key: string; args: unknown[] };

function coded(message: string): Coded | null {
  if (!message.startsWith("{")) return null;
  try {
    const value = JSON.parse(message) as Partial<Coded>;
    return typeof value?.key === "string"
      ? { key: value.key, args: Array.isArray(value.args) ? value.args : [] }
      : null;
  } catch {
    return null;
  }
}

function argText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return dbErrorText(value);
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/** Texto para o usuário de uma mensagem do banco: chave do catálogo, JSON de `public.err` ou texto do próprio Postgres (devolvido como veio). */
export function dbErrorText(message: string): string {
  const withArgs = coded(message);
  if (!withArgs) return Object.hasOwn(catalog, message) ? catalog[message] : message;
  const template = Object.hasOwn(catalog, withArgs.key) ? catalog[withArgs.key] : withArgs.key;
  return template.replace(/\{(\d+)\}/g, (_, n: string) => argText(withArgs.args[Number(n) - 1]));
}
