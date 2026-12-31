import type { SaleItem } from "./sales";
import type { EntryView } from "@/lib/finance/entry-rows";

export type EditableEntry = {
  id: string;
  date: string;
  name: string;
  paymentMethodId: string;
  accountId: string;
  notes: string;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  /** Para revisar: veio do registro rápido, de quem lança sem revisar ou foi sinalizado (049, 065). */
  toReview?: boolean;
  /** Motivo de quem sinalizou para revisar (065); some quando é revisado. */
  reviewNote?: string | null;
  splits: {
    id: string;
    categoryId: string;
    amountCents: number;
    description: string;
    document: string;
    documentFiled: boolean;
    linkedInvoice: string | null;
    associateId: string | null;
    items: SaleItem[];
    /** Dívida que o rateio paga (023). */
    debtId: string | null;
  }[];
  /** Linhas de dívida que este lançamento gerou (024): editáveis no formulário. */
  debtLines?: {
    debtId: string;
    categoryId: string;
    description: string;
    associateId: string;
    amountCents: number;
    paidCents: number;
  }[];
};

const LIST_KEYS = [
  "ordem",
  "dir",
  "de",
  "ate",
  "conta",
  "forma",
  "pasta",
  "conciliado",
  "associado",
  "divisao",
  "rubrica",
  "q",
  "ofx",
  "valor_de",
  "valor_ate",
  "revisao",
] as const;

/** Caminho de uma visão da lista (`/financeiro/lancamentos/movimentacoes` ou `/financeiro/lancamentos/detalhamento`), com a query dos filtros. */
export function entriesPath(view: EntryView, query = "") {
  return `/financeiro/lancamentos/${view}${query ? `?${query}` : ""}`;
}

/** Query string da lista (só chaves conhecidas): os filtros, que seguem de uma visão para a outra e voltam dos detalhes. */
export function listQuery(params: Record<string, string | string[] | undefined> | URLSearchParams) {
  const get = (key: string) => (params instanceof URLSearchParams ? params.get(key) : [params[key]].flat()[0]);
  const allowed = new URLSearchParams();
  for (const key of LIST_KEYS) {
    const value = get(key)?.trim();
    if (value) allowed.set(key, value);
  }
  return allowed.toString();
}

const LIST_PATH = /^\/financeiro\/lancamentos\/(movimentacoes|detalhamento)(?:\?(.*))?$/;

const ENROLLMENT_PATH = /^\/associados\/(?:inscricao|voluntarios)\/[0-9a-f-]{36}(?:\?passo=[a-z_]+)?$/;

/** Volta de um lançamento de registro: para a inscrição (assistente do POP 01 ou 03) de onde se veio, senão para o Início. */
export function registrationBackHref(voltar: string | string[] | undefined) {
  const raw = Array.isArray(voltar) ? voltar[0] : voltar;
  return raw && ENROLLMENT_PATH.test(raw) ? raw : "/";
}

/** Volta para a lista de onde se veio (`voltar` = caminho da visão + filtros); qualquer outra coisa vai para Movimentações. */
export function listHref(voltar: string | string[] | undefined) {
  const raw = Array.isArray(voltar) ? voltar[0] : voltar;
  const match = raw ? LIST_PATH.exec(raw) : null;
  if (!match) return entriesPath("movimentacoes");
  return entriesPath(match[1] as EntryView, listQuery(new URLSearchParams(match[2] ?? "")));
}
