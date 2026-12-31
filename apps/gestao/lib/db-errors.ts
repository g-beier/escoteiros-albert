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

/** Frases do próprio Postgres, em inglês e com nomes de tabela e coluna: nunca vão para a tela. */
const POSTGRES_TEXT =
  /violates|duplicate key|invalid input|invalid byte|permission denied|does not exist|out of range|null value in|value too long|syntax error|division by zero|could not|cannot |must be |deadlock|canceling statement|is not unique|has no field|more than one row/i;

/** O que dizer de um erro do próprio Postgres, pelo SQLSTATE. */
function postgresText(code = ""): string {
  if (code === "42501") return "Você não tem permissão para fazer isso.";
  if (code === "23505") return "Já existe um registro igual a este.";
  if (code === "23503") return "Este registro está ligado a outros, ou um deles não existe mais. Recarregue a página.";
  if (code === "40001" || code === "40P01" || code === "55P03")
    return "Outra pessoa mudou os mesmos dados agora. Tente de novo.";
  if (code.startsWith("22") || code.startsWith("23"))
    return "Algum valor informado não é aceito. Confira os dados e tente de novo.";
  return "Não foi possível concluir. Tente de novo em instantes; se continuar, avise um administrador do Gestão.";
}

function argText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return savedErrorText(value);
  return typeof value === "object" ? "" : String(value);
}

function known(message: string): string | null {
  const withArgs = coded(message);
  const key = withArgs?.key ?? message;
  if (!Object.hasOwn(catalog, key)) return null;
  return withArgs
    ? catalog[key].replace(/\{(\d+)\}/g, (_, n: string) => argText(withArgs.args[Number(n) - 1]))
    : catalog[key];
}

/** O banco mandou um texto que não é do catálogo: quem trata registra o original no log. */
export const isUnknownDbError = (message: string) => known(message) === null;

/**
 * Texto para o usuário de um erro do banco: chave do catálogo ou JSON de `public.err`. O que o próprio Postgres escreve
 * vira uma frase geral, pelo SQLSTATE (`code`).
 */
export const dbErrorText = (message: string, code?: string): string => known(message) ?? postgresText(code);

/** O mesmo para um texto guardado ou repassado (histórico, linha de importação), que também pode ser só um nome ou uma frase nossa. */
export const savedErrorText = (message: string): string =>
  known(message) ?? (coded(message) || POSTGRES_TEXT.test(message) ? postgresText() : message);
