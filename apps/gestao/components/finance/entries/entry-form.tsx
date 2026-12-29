"use client";

import { upperCaseName } from "@geas/ui/lib/text";
import { useMemo, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { FieldIds } from "@geas/ui/lib/field-error";
import { showActionError } from "@geas/ui/lib/use-action-toast";
import { IconArrowDownLeft, IconArrowUpRight, IconCash, IconPlus, IconReceipt2, IconTrash } from "@tabler/icons-react";
import { createDebtLines, createEntry, deleteEntry, updateEntry } from "@/app/actions";
import { createEntryFromStatementLine } from "@/app/(financeiro)/financeiro/extrato/actions";
import { readLastList, type ListScope } from "@/components/shell/last-list";
import { OptionCombobox, OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Input } from "@geas/ui/components/input";
import { MoneyInput } from "@geas/ui/components/money-input";
import { Textarea } from "@geas/ui/components/textarea";
import { NOTES_MAX } from "@/lib/finance/entry-schema";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { accountAfterPaymentChange } from "@/lib/finance/accounts";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import type { EditableEntry } from "@/lib/finance/entries";
import { suggestAllocation, type OpenDebt } from "@/lib/finance/debts";
import { centsToInput, dateBR, money } from "@/lib/format";
import { parseMoneyToCents } from "@/lib/money";
import { cn } from "@geas/ui/lib/utils";
import type { RegistrationDraft } from "@/lib/finance/registration";
import type { CategoryItem } from "@/lib/finance/categories";
import { categorySellsItems, saleBalance, type SaleLot } from "@/lib/finance/sales";
import { CategoryPicker } from "./category-picker";
import { EntryNameLabel } from "./entry-name-label";
import {
  DETAIL_COLUMN,
  LIST_ACTIONS,
  LIST_AND_DETAIL,
  LIST_COLUMN,
  SplitListAction,
  SplitListButton,
} from "./split-list";
import { SaleItemsEditor, itemDraftsTotal, toItemDrafts, type SaleItemDraft } from "./sale-items";

export type CatalogItem = { id: string; name: string; active: boolean };
export type PaymentMethodItem = CatalogItem & { default_account_id?: string | null };
export type Catalogs = {
  categories: CategoryItem[];
  paymentMethods: PaymentMethodItem[];
  associates: CatalogItem[];
  accounts: CatalogItem[];
  /** Lojinha (021): lotes à venda para os itens vendidos. */
  saleLots: SaleLot[];
  /** Linhas em aberto das contas a receber (023, 024): "Paga a dívida" e "Receber da conta". */
  openDebts: OpenDebt[];
};
export type RegistrationEntryPrefill = RegistrationDraft & { direction: Direction; name: string };
type Direction = "entrada" | "saida";

/**
 * Rateio do caixa. `debtId` = a linha da conta que ele paga (rubrica e associado dela). Com itens vendidos, `auto` = o
 * valor acompanha a sugestão (itens − linhas de dívida − outros rateios da rubrica) até a pessoa digitar outro.
 */
type SplitDraft = {
  key: number;
  /** Id do rateio já gravado; vazio num rateio novo. */
  id: string;
  categoryId: string;
  amount: string;
  description: string;
  document: string;
  documentFiled: boolean;
  linkedInvoice: string | null;
  associateId: string;
  items: SaleItemDraft[];
  debtId: string;
  auto: boolean;
};
/**
 * Linha de dívida (024): o que fica a pagar, na conta do associado, fora do caixa e do total. Num rateio com itens
 * vendidos da mesma rubrica e associado, os itens somam o rateio + estas linhas.
 */
type DebtLineDraft = {
  key: number;
  debtId: string;
  categoryId: string;
  description: string;
  associateId: string;
  amount: string;
  paidCents: number;
};
/** "Receber" a conta (024): o lançamento já vem com um rateio ligado a cada linha em aberto (todas, ou a escolhida). */
export type DebtReceivePrefill = {
  associateId: string;
  associateName: string;
  lines: { debtId: string; categoryId: string; description: string; openCents: number }[];
};
/** Linha do extrato que origina o lançamento: data, valor e conta vêm dela (valor e conta ficam travados). */
export type StatementLinePrefill = {
  id: string;
  date: string;
  name: string;
  totalCents: number;
  accountId: string;
  paymentMethodId: string;
};
type Draft = {
  direction: Direction | null;
  date: string;
  name: string;
  total: string;
  paymentMethodId: string;
  accountId: string;
  notes: string;
  splits: SplitDraft[];
  debtLines: DebtLineDraft[];
};

/**
 * Campos do rateio aberto: os obrigatórios primeiro; três colunas quando cabem, duas no meio, uma no celular. A quebra
 * é pela largura da tela (a lista ao lado estreita o painel). Não usar `@container` aqui: dentro do `<fieldset>`, o
 * Chromium deixa o conteúdo sem altura quando um valor muda sozinho (venda com itens).
 */
const FIELDS = "grid grid-cols-1 content-start items-start gap-x-3 gap-y-2.5 px-4 py-3";
const FIELDS_ALONE = `${FIELDS} sm:grid-cols-2 lg:grid-cols-3`;
const FIELDS_BESIDE_LIST = `${FIELDS} sm:grid-cols-2 xl:grid-cols-3`;

let splitKey = 0;
const emptySplit = (): SplitDraft => ({
  key: ++splitKey,
  id: "",
  categoryId: "",
  amount: "",
  description: "",
  document: "",
  documentFiled: false,
  linkedInvoice: null,
  associateId: "",
  items: [],
  debtId: "",
  auto: true,
});
// hoje no fuso do grupo: `toISOString()` é UTC e, depois das 21h, já seria amanhã
const today = () => todayInSaoPaulo();

function toDraft(
  entry: EditableEntry | null,
  fromLine?: StatementLinePrefill,
  receive?: DebtReceivePrefill,
  registration?: RegistrationEntryPrefill,
): Draft {
  const base = {
    paymentMethodId: "",
    accountId: "",
    notes: "",
    debtLines: [] as DebtLineDraft[],
  };
  if (!entry && receive)
    return {
      ...base,
      direction: "entrada",
      date: today(),
      name: upperCaseName(receive.associateName),
      total: centsToInput(receive.lines.reduce((sum, line) => sum + line.openCents, 0)),
      splits: receive.lines.map((line) => ({
        ...emptySplit(),
        categoryId: line.categoryId,
        amount: centsToInput(line.openCents),
        description: line.description,
        associateId: receive.associateId,
        debtId: line.debtId,
      })),
    };
  if (!entry && fromLine)
    return {
      ...base,
      direction: fromLine.totalCents < 0 ? "saida" : "entrada",
      date: fromLine.date,
      name: fromLine.name,
      total: centsToInput(Math.abs(fromLine.totalCents)),
      paymentMethodId: fromLine.paymentMethodId,
      accountId: fromLine.accountId,
      splits: [emptySplit()],
    };
  if (!entry && registration) {
    const total = registration.amountCents === null ? "" : centsToInput(registration.amountCents);
    return {
      ...base,
      direction: registration.direction,
      date: today(),
      name: registration.name,
      total,
      splits: [
        {
          ...emptySplit(),
          associateId: registration.associateId,
          categoryId: registration.categoryId,
          description: registration.description,
          amount: total,
        },
      ],
    };
  }
  if (!entry) return { ...base, direction: null, date: today(), name: "", total: "", splits: [emptySplit()] };
  return {
    direction: entry.totalCents < 0 ? "saida" : "entrada",
    date: entry.date,
    name: entry.name,
    total: centsToInput(Math.abs(entry.totalCents)),
    paymentMethodId: entry.paymentMethodId,
    accountId: entry.accountId,
    notes: entry.notes,
    splits: entry.splits.map((s) => ({
      key: ++splitKey,
      id: s.id,
      categoryId: s.categoryId,
      amount: centsToInput(Math.abs(s.amountCents)),
      description: s.description,
      document: s.document,
      documentFiled: s.documentFiled,
      linkedInvoice: s.linkedInvoice,
      associateId: s.associateId ?? "",
      items: toItemDrafts(s.items ?? []),
      debtId: s.debtId ?? "",
      auto: false,
    })),
    debtLines: (entry.debtLines ?? []).map((line) => ({
      key: ++splitKey,
      debtId: line.debtId,
      categoryId: line.categoryId,
      description: line.description,
      associateId: line.associateId,
      amount: centsToInput(line.amountCents),
      paidCents: line.paidCents,
    })),
  };
}

/** Valor digitado sempre como magnitude; o sinal vem de entrada/saída (total) ou do tipo da rubrica (rateio). */
const magnitude = (value: string) => Math.abs(parseMoneyToCents(value) ?? 0);
const kindFor = (direction: Direction | null) =>
  direction === "entrada" ? "receita" : direction === "saida" ? "despesa" : null;
const directionSign = (direction: Direction | null) => (direction === "saida" ? -1 : 1);

/** Opções ativas, mais as inativas já usadas no lançamento. */
function visibleOptions(items: CatalogItem[], used: string[], inactive = "inativa"): Option[] {
  return items
    .filter((item) => item.active || used.includes(item.id))
    .map((item) => ({ value: item.id, label: item.active ? item.name : `${item.name} (${inactive})` }));
}

/** Campo da action (entrySchema) → id do controle no formulário, para o erro aparecer no campo certo. */
const ENTRY_FIELD_IDS: FieldIds = (field) => {
  const top: Record<string, string> = {
    date: "entry-date",
    name: "entry-name",
    totalCents: "entry-total",
    paymentMethodId: "entry-payment",
    accountId: "entry-account",
    notes: "entry-notes",
  };
  if (top[field]) return top[field];
  const split = field.match(/^splits\.(\d+)\.(categoryId|description|associateId|amountCents)/);
  if (split) return `split-${SPLIT_ID[split[2]]}-${split[1]}`;
  const debt = field.match(/^debtLines\.(\d+)\.(categoryId|description|associateId|amountCents)/);
  if (debt) return `debt-${SPLIT_ID[debt[2]]}-${debt[1]}`;
  return undefined;
};
/** Posição do rateio ou da linha de dívida do campo que a action recusou ("splits.1.description"). */
const FIELD_ROW = /^(splits|debtLines|lines)\.(\d+)\./;
const SPLIT_ID: Record<string, string> = {
  categoryId: "category",
  description: "description",
  associateId: "associate",
  amountCents: "amount",
};
/** "Lançar dívida" (só linhas de dívida): `lines.N.*` são as linhas de dívida do formulário. */
const DEBT_ONLY_FIELD_IDS: FieldIds = (field) => {
  if (field === "date") return "entry-date";
  const line = field.match(/^lines\.(\d+)\.(categoryId|description|associateId|amountCents)/);
  return line ? `debt-${SPLIT_ID[line[2]]}-${line[1]}` : undefined;
};
export function EntryForm({
  entry,
  catalogs,
  canEdit,
  canOwe,
  backHref,
  rememberScope,
  fromLine,
  receive,
  registration,
}: {
  entry: EditableEntry | null;
  catalogs: Catalogs;
  canEdit: boolean;
  /** Vê quem deve: pode receber dívidas e anotar o que ficou devendo. */
  canOwe: boolean;
  backHref: string;
  /** Quando vem de uma lista, lê a última URL memorizada na aba (em vez de `?voltar=` na URL). */
  rememberScope?: ListScope;
  fromLine?: StatementLinePrefill;
  /** "Receber" a conta de um associado em Devedores (024): rateios já ligados às linhas em aberto. */
  receive?: DebtReceivePrefill;
  registration?: RegistrationEntryPrefill;
}) {
  const router = useRouter();
  const targetBack = () => (rememberScope ? readLastList(rememberScope) : backHref);
  const formRef = useRef<HTMLFormElement>(null);
  const renewalRequest = useRef<string | null>(null);
  const [draft, setDraft] = useState<Draft>(() => toDraft(entry, fromLine, receive, registration));
  const [saved, setSaved] = useState<Draft>(() => toDraft(entry, fromLine, receive, registration));
  const [receiving, setReceiving] = useState(false);
  /** Rateio ou linha de dívida aberto à direita (`key`); os outros ficam só na lista. */
  const [selected, setSelected] = useState<number | null>(null);
  const locked = Boolean(fromLine);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const readOnly = !canEdit;
  const dirty = JSON.stringify(stripKeys(draft)) !== JSON.stringify(stripKeys(saved));

  /** Rubricas que vendem itens do inventário (a marca vale para as filhas). */
  const sells = useMemo(
    () => new Set(catalogs.categories.filter((c) => categorySellsItems(c.id, catalogs.categories)).map((c) => c.id)),
    [catalogs.categories],
  );
  const update = (patch: Partial<Draft>) => {
    setDraft((current) => suggestSales({ ...current, ...patch }));
  };
  const updateSplit = (key: number, patch: Partial<SplitDraft>) =>
    update({ splits: draft.splits.map((s) => (s.key === key ? { ...s, ...patch } : s)) });
  /**
   * Valor sugerido dos rateios com itens que a pessoa não mexeu (025): itens da rubrica − linhas de dívida da rubrica −
   * outros rateios da rubrica. Os itens fecham por rubrica, sem casar associado.
   */
  function suggestSales(next: Draft): Draft {
    const itemsIn = (split: SplitDraft) =>
      sells.has(split.categoryId) && !split.debtId ? itemDraftsTotal(split.items) : 0;
    let changed = false;
    const splits = next.splits.map((split) => {
      if (!split.auto || itemsIn(split) === 0) return split;
      const others = next.splits.filter((s) => s.key !== split.key && s.categoryId === split.categoryId);
      const items = next.splits
        .filter((s) => s.categoryId === split.categoryId)
        .reduce((sum, s) => sum + itemsIn(s), 0);
      const owed = next.debtLines
        .filter((l) => l.categoryId === split.categoryId)
        .reduce((sum, l) => sum + magnitude(l.amount), 0);
      const amount = centsToInput(Math.max(items - owed - others.reduce((sum, s) => sum + magnitude(s.amount), 0), 0));
      if (amount === split.amount) return split;
      changed = true;
      return { ...split, amount };
    });
    return changed ? { ...next, splits } : next;
  }
  const updateLine = (key: number, patch: Partial<DebtLineDraft>) =>
    update({ debtLines: draft.debtLines.map((l) => (l.key === key ? { ...l, ...patch } : l)) });

  const options = useMemo(
    () => ({
      paymentMethods: visibleOptions(catalogs.paymentMethods, [draft.paymentMethodId]),
      accounts: visibleOptions(catalogs.accounts, [saved.accountId]),
      associates: visibleOptions(
        catalogs.associates.map((associate) => ({ ...associate, name: upperCaseName(associate.name) })),
        [...draft.splits.map((s) => s.associateId), ...draft.debtLines.map((l) => l.associateId)],
        "inativo",
      ),
    }),
    [catalogs, draft.splits, draft.debtLines, draft.paymentMethodId, saved.accountId],
  );

  /** A conta acompanha a conta padrão da forma de pagamento, salvo se escolhida à mão. */
  function choosePaymentMethod(paymentMethodId: string) {
    if (locked) {
      update({ paymentMethodId });
      return;
    }
    update({
      paymentMethodId,
      accountId: accountAfterPaymentChange(draft, paymentMethodId, catalogs.paymentMethods, catalogs.accounts),
    });
  }
  // rubricas do lançamento salvo: continuam selecionáveis mesmo se inativadas depois
  const usedCategoryIds = useMemo(
    () => [...saved.splits, ...saved.debtLines].map((s) => s.categoryId).filter(Boolean),
    [saved],
  );

  const categoryKinds = useMemo(() => new Map(catalogs.categories.map((c) => [c.id, c.kind])), [catalogs.categories]);
  /** Itens vendidos do lançamento salvo: o que já saiu do estoque volta antes de sair de novo ao editar. */
  const savedItems = useMemo(() => entry?.splits.flatMap((s) => s.items ?? []) ?? [], [entry]);
  const itemsOf = (split: SplitDraft) => (sells.has(split.categoryId) && !split.debtId ? split.items : []);
  const associateName = (id: string) => {
    const name = catalogs.associates.find((a) => a.id === id)?.name;
    return name ? upperCaseName(name) : "o associado";
  };
  /** O que entrou no rateio (com ou sem itens: o valor digitado ou sugerido). */
  const splitMagnitude = (split: SplitDraft) => magnitude(split.amount);

  /** Linhas em aberto do associado do rateio, mais a que ele já paga (mesmo quitada por ele). */
  const debtOptions = (split: SplitDraft): Option[] => {
    const open = catalogs.openDebts.filter((debt) => debt.associate_id === split.associateId);
    const list = open.map((debt) => ({
      value: debt.id,
      label: `${debt.description} · ${dateBR(debt.debt_date)} · falta ${money(debt.open_cents / 100)}`,
    }));
    if (split.debtId && !open.some((debt) => debt.id === split.debtId))
      list.unshift({ value: split.debtId, label: "Dívida já ligada a este rateio" });
    return list;
  };
  /** Rateio passa a pagar a linha: rubrica e descrição dela, valor = o que falta; sem itens. */
  function chooseDebt(split: SplitDraft, debtId: string) {
    const debt = catalogs.openDebts.find((d) => d.id === debtId);
    if (!debtId || !debt) {
      updateSplit(split.key, { debtId: "" });
      return;
    }
    updateSplit(split.key, {
      debtId,
      categoryId: debt.category_id,
      description: split.description || debt.description,
      amount: centsToInput(debt.open_cents),
      items: [],
    });
  }

  /** Receita soma, despesa subtrai; rubrica sem tipo (antiga) ou ainda não escolhida segue entrada/saída. */
  const splitSign = (split: SplitDraft) => {
    const kind = categoryKinds.get(split.categoryId);
    return kind === "receita" ? 1 : kind === "despesa" ? -1 : directionSign(draft.direction);
  };
  const signedSplit = (split: SplitDraft) => splitSign(split) * splitMagnitude(split);
  const totalCents = draft.direction ? directionSign(draft.direction) * magnitude(draft.total) : 0;
  const splitCents = draft.splits.reduce((sum, s) => sum + signedSplit(s), 0);
  const debtCents = draft.debtLines.reduce((sum, l) => sum + magnitude(l.amount), 0);
  const incomeCents = draft.splits.reduce((sum, s) => sum + Math.max(0, signedSplit(s)), 0);
  const expenseCents = draft.splits.reduce((sum, s) => sum + Math.min(0, signedSplit(s)), 0);
  const mixed = incomeCents !== 0 && expenseCents !== 0;
  const balanced = totalCents !== 0 && splitCents === totalCents;
  const remaining = totalCents - splitCents;
  const linesReady = draft.debtLines.every(
    (l) => l.categoryId && l.associateId && l.description.trim().length >= 2 && magnitude(l.amount) > 0,
  );
  // Venda por rubrica (025): itens = recebido nos rateios + a pagar nas linhas de dívida, da mesma rubrica.
  const balances = saleBalance(
    draft.splits.map((s) => ({
      categoryId: s.categoryId,
      amountCents: splitMagnitude(s),
      itemsCents: itemsOf(s).length ? itemDraftsTotal(itemsOf(s)) : 0,
    })),
    draft.debtLines.map((l) => ({ categoryId: l.categoryId, amountCents: magnitude(l.amount) })),
  );
  const balanceOf = (categoryId: string) => balances.find((b) => b.categoryId === categoryId);
  const salesReady = balances.every((b) => b.missingCents === 0);

  /** O que falta no rateio ou na linha de dívida, para a lista avisar do que não está aberto. */
  const missingIn = (row: SplitDraft | DebtLineDraft, needsAssociate: boolean) =>
    !row.categoryId
      ? "falta a rubrica"
      : row.description.trim().length < 2
        ? "falta a descrição"
        : needsAssociate && !row.associateId
          ? "falta o associado"
          : magnitude(row.amount) === 0
            ? "falta o valor"
            : null;
  const splitProblem = (split: SplitDraft) =>
    missingIn(split, false) ??
    (itemsOf(split).length > 0 && balanceOf(split.categoryId)?.missingCents ? "os itens não fecham" : null);
  const rows = [...draft.splits, ...draft.debtLines];
  const openKey = (rows.find((row) => row.key === selected) ?? rows[0])?.key;
  const showList = rows.length > 1;
  const fieldsClass = showList ? FIELDS_BESIDE_LIST : FIELDS_ALONE;
  const wideField = cn("grid gap-1.5 sm:col-span-2", showList ? "xl:col-span-1" : "lg:col-span-1");
  const categoryName = (id: string) => catalogs.categories.find((c) => c.id === id)?.name;

  /** Mostra o erro no campo; se ele é de um rateio fechado, abre o rateio antes. */
  function showError(result: { error?: string; field?: string }, ids: FieldIds) {
    const row = result.error ? result.field?.match(FIELD_ROW) : null;
    const target = row && (row[1] === "splits" ? draft.splits : draft.debtLines)[Number(row[2])];
    if (target) flushSync(() => setSelected(target.key));
    showActionError(formRef.current, result, ids);
  }

  // "Criar dívida com a diferença": entrou menos do que os rateios somam; a diferença vira linha de dívida na rubrica do
  // último rateio de entrada que não paga dívida (o associado vem dele, ou fica para escolher na linha).
  const dueSplit =
    [...draft.splits].reverse().find((s) => categoryKinds.get(s.categoryId) === "receita" && !s.debtId) ?? null;
  const canDue =
    !fromLine &&
    !receive &&
    draft.direction === "entrada" &&
    remaining < 0 &&
    dueSplit !== null &&
    splitMagnitude(dueSplit) + remaining >= 0;
  // Só dívida: lançamento novo de entrada sem valor recebido e com linhas de dívida (venda ou cobrança toda a pagar).
  const onlyDebt =
    !entry &&
    !fromLine &&
    !receive &&
    draft.direction === "entrada" &&
    magnitude(draft.total) === 0 &&
    draft.debtLines.length > 0 &&
    draft.splits.every((s) => splitMagnitude(s) === 0);

  function chooseDirection(direction: Direction) {
    if (direction !== draft.direction) update({ direction });
  }

  function fillRemaining() {
    const last = draft.splits[draft.splits.length - 1];
    if (!last || remaining === 0) return;
    const sign = splitSign(last);
    updateSplit(last.key, { amount: centsToInput(Math.max(0, sign * (signedSplit(last) + remaining))) });
  }

  /** A diferença vira linha de dívida na rubrica do rateio, e o valor do rateio cai para o que entrou. */
  function dueRemaining() {
    if (!dueSplit) return;
    const due = -remaining;
    const line: DebtLineDraft = {
      key: ++splitKey,
      debtId: "",
      categoryId: dueSplit.categoryId,
      description: dueSplit.description,
      associateId: dueSplit.associateId,
      amount: centsToInput(due),
      paidCents: 0,
    };
    if (!line.associateId) setSelected(line.key);
    update({
      debtLines: [...draft.debtLines, line],
      splits: draft.splits.map((s) =>
        s.key === dueSplit.key ? { ...s, amount: centsToInput(splitMagnitude(s) - due), auto: false } : s,
      ),
    });
  }

  /** Os itens da rubrica passam do recebido + a pagar: a falta vira linha de dívida nessa rubrica. */
  function owedMissing(split: SplitDraft, missingCents: number) {
    const key = ++splitKey;
    if (!split.associateId) setSelected(key);
    update({
      debtLines: [
        ...draft.debtLines,
        {
          key,
          debtId: "",
          categoryId: split.categoryId,
          description: split.description,
          associateId: split.associateId,
          amount: centsToInput(missingCents),
          paidCents: 0,
        },
      ],
    });
  }

  function addDebtLine() {
    const from = dueSplit;
    const key = ++splitKey;
    setSelected(key);
    update({
      debtLines: [
        ...draft.debtLines,
        {
          key,
          debtId: "",
          categoryId: from?.categoryId ?? "",
          description: from?.description ?? "",
          associateId: from?.associateId ?? "",
          amount: "",
          paidCents: 0,
        },
      ],
    });
  }

  // Só dívida com itens: uma linha por rubrica com itens (os itens dão o valor dela).
  const onlyDebtSales = balances.every(
    (b) => draft.debtLines.filter((l) => l.categoryId === b.categoryId).length === 1,
  );
  /** Lança só as linhas de dívida (nada entrou): a linha de cada rubrica leva os itens vendidos dela. */
  function submitOnlyDebt() {
    const payload = {
      date: draft.date,
      lines: draft.debtLines.map((l) => {
        const items = draft.splits
          .filter((s) => s.categoryId === l.categoryId)
          .flatMap((s) => itemsOf(s))
          .map((item) => ({
            lotId: item.lotId,
            quantity: Number(item.quantity),
            unitPriceCents: magnitude(item.price),
          }));
        return {
          associateId: l.associateId,
          categoryId: l.categoryId,
          description: l.description,
          amountCents: items.length ? null : magnitude(l.amount),
          items,
        };
      }),
    };
    startTransition(async () => {
      const result = await createDebtLines(payload);
      showError(result, DEBT_ONLY_FIELD_IDS);
      if (result.error) return;
      toast.success("Dívida lançada em Devedores (nada entrou no caixa).");
      router.push(targetBack());
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (readOnly) return;
    // só o rateio aberto está na tela: o navegador não valida os outros, então abre o primeiro que falta preencher
    const incomplete = onlyDebt
      ? undefined
      : (draft.splits.find((split) => missingIn(split, false)) ??
        draft.debtLines.find((line) => missingIn(line, true)));
    if (incomplete && incomplete.key !== openKey) {
      flushSync(() => setSelected(incomplete.key));
      if (!formRef.current?.reportValidity()) return;
    }
    if (onlyDebt) {
      submitOnlyDebt();
      return;
    }
    const payload = {
      date: draft.date,
      name: draft.name,
      paymentMethodId: draft.paymentMethodId,
      accountId: draft.accountId,
      notes: draft.notes,
      totalCents,
      splits: draft.splits.map((s) => ({
        id: s.id || undefined,
        categoryId: s.categoryId,
        amountCents: signedSplit(s),
        description: s.description,
        document: s.document,
        documentFiled: s.documentFiled,
        associateId: s.associateId || null,
        debtId: s.debtId || null,
        items: itemsOf(s).map((item) => ({
          lotId: item.lotId,
          quantity: Number(item.quantity),
          unitPriceCents: magnitude(item.price),
        })),
      })),
      debtLines: draft.debtLines.map((l) => ({
        debtId: l.debtId || null,
        categoryId: l.categoryId,
        description: l.description,
        associateId: l.associateId,
        amountCents: magnitude(l.amount),
      })),
    };
    const renewal =
      registration?.direction === "saida"
        ? { associateId: registration.associateId, requestId: (renewalRequest.current ??= crypto.randomUUID()) }
        : undefined;
    startTransition(async () => {
      const result = entry
        ? await updateEntry(entry.id, payload)
        : fromLine
          ? await createEntryFromStatementLine(fromLine.id, payload)
          : await createEntry(payload, renewal);
      showError(result, ENTRY_FIELD_IDS);
      if (result.error) return;
      if (!entry) {
        toast.success(
          fromLine
            ? "Lançamento criado e conciliado."
            : receive
              ? "Recebimento lançado na conta (Devedores)."
              : draft.debtLines.length
                ? "Lançamento salvo; as linhas de dívida foram para Devedores."
                : "Lançamento salvo.",
        );
        router.push(targetBack());
        return;
      }
      setSaved(draft);
      toast.success("Alterações salvas.");
    });
  }

  function remove() {
    if (!entry) return;
    startTransition(async () => {
      const result = await deleteEntry(entry.id);
      if (result.error) {
        toast.error(result.error);
        setConfirmDelete(false);
        return;
      }
      toast.info("Lançamento excluído.");
      router.push(targetBack());
    });
  }

  /** "Receber da conta": um rateio ligado a cada linha que recebe; substitui um rateio vazio. */
  function addReceipts(rows: { debt: OpenDebt; amountCents: number }[]) {
    const kept = draft.splits.filter((s) => s.categoryId || s.description || s.amount || s.items.length);
    const added = rows.map(({ debt, amountCents }) => ({
      ...emptySplit(),
      categoryId: debt.category_id,
      description: debt.description,
      associateId: debt.associate_id,
      amount: centsToInput(amountCents),
      debtId: debt.id,
    }));
    const sum = rows.reduce((total, row) => total + row.amountCents, 0);
    if (added[0]) setSelected(added[0].key);
    update({
      splits: [...kept, ...added],
      total: draft.total ? draft.total : centsToInput(sum),
      name: draft.name || associateName(rows[0]?.debt.associate_id ?? ""),
    });
    setReceiving(false);
  }

  function addSplit() {
    const split = emptySplit();
    setSelected(split.key);
    update({ splits: [...draft.splits, split] });
  }
  const actions = readOnly
    ? []
    : [
        <SplitListAction
          key="rubrica"
          icon={<IconPlus aria-hidden />}
          title="Adicionar rubrica"
          hint="Divide o valor com outra finalidade"
          onClick={addSplit}
        />,
        draft.direction === "entrada" && catalogs.openDebts.length > 0 && (
          <SplitListAction
            key="receber"
            icon={<IconCash aria-hidden />}
            title="Receber da conta…"
            hint="Abate o que um associado já devia"
            onClick={() => setReceiving(true)}
          />
        ),
        canOwe && draft.direction === "entrada" && (
          <SplitListAction
            key="divida"
            icon={<IconReceipt2 aria-hidden />}
            title="Adicionar dívida"
            hint="Anota o que fica a pagar, fora do caixa"
            onClick={addDebtLine}
          />
        ),
      ].filter((action) => action !== false);

  return (
    // flex, não grid: num grid a barra de salvar (sticky) fica presa à própria linha e não gruda no pé da tela
    <form
      ref={formRef}
      onSubmit={submit}
      onKeyDown={enterMovesOn}
      className="flex flex-col gap-5 [&_:is(input,textarea,button)]:scroll-mb-20"
    >
      <fieldset disabled={readOnly} className="grid gap-3">
        <legend className="mb-2 text-sm font-semibold">Linha do extrato</legend>
        <div role="radiogroup" aria-label="Tipo do lançamento" className="flex flex-wrap items-center gap-2">
          <DirectionButton
            value="entrada"
            current={draft.direction}
            onSelect={chooseDirection}
            disabled={readOnly || locked}
          />
          <DirectionButton
            value="saida"
            current={draft.direction}
            onSelect={chooseDirection}
            disabled={readOnly || locked}
          />
          {!draft.direction && (
            <span className="text-muted-foreground">Comece escolhendo se o dinheiro entrou ou saiu da conta.</span>
          )}
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_10rem]">
          <div className="grid gap-1.5">
            <Label htmlFor="entry-date">Data</Label>
            <Input
              id="entry-date"
              type="date"
              value={draft.date}
              onChange={(e) => update({ date: e.target.value })}
              readOnly={locked}
              title={locked ? "Data da linha do extrato" : undefined}
              required
            />
          </div>
          {!onlyDebt && (
            <div className="grid gap-1.5">
              <EntryNameLabel htmlFor="entry-name" />
              <Input
                id="entry-name"
                maxLength={200}
                placeholder="Ex.: Mercado Bom Preço"
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
                required
              />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="entry-total">
              Valor total
              {draft.direction && (
                <span className={cn("ml-1", draft.direction === "saida" ? "text-destructive" : "text-success")}>
                  · {draft.direction === "saida" ? "saída" : "entrada"}
                </span>
              )}
            </Label>
            <MoneyInput
              id="entry-total"
              value={draft.total}
              onValueChange={(total) => update({ total })}
              readOnly={locked}
              title={locked ? "Valor da linha do extrato" : undefined}
              required={!onlyDebt && draft.debtLines.length === 0}
            />
          </div>
        </div>
        {!onlyDebt && (
          <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
            <div className="grid gap-1.5">
              <Label htmlFor="entry-payment">Forma de pagamento</Label>
              <OptionSelect
                id="entry-payment"
                value={draft.paymentMethodId}
                onValueChange={choosePaymentMethod}
                options={options.paymentMethods}
                disabled={readOnly}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="entry-account">Conta</Label>
              <OptionSelect
                id="entry-account"
                value={draft.accountId}
                onValueChange={(accountId) => update({ accountId })}
                options={options.accounts}
                placeholder="Escolha a conta…"
                disabled={readOnly || locked}
              />
            </div>
          </div>
        )}
        {onlyDebt && !onlyDebtSales && (
          <p role="alert" className="m-0 text-xs font-semibold text-destructive">
            Sem valor recebido, use uma linha de dívida por rubrica com itens vendidos (os itens dão o valor dela).
          </p>
        )}
        {onlyDebt && (
          <p className="m-0 text-xs text-muted-foreground">
            Nada entrou agora: ao salvar, só as linhas de dívida vão para a conta dos associados em Devedores (os itens
            vendidos baixam do estoque). Quando pagarem, use “Receber…”.
          </p>
        )}
      </fieldset>

      <fieldset disabled={readOnly} className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Rateio por rubricas</legend>
        <div className="overflow-clip rounded-lg border">
          <div className={cn(showList && LIST_AND_DETAIL)}>
            {showList && (
              <ul aria-label="Rateios do lançamento" className={LIST_COLUMN}>
                {draft.splits.map((split) => {
                  const problem = split.key === openKey ? null : splitProblem(split);
                  return (
                    <li key={split.key}>
                      <SplitListButton
                        title={split.description || "Sem descrição"}
                        status={problem ?? categoryName(split.categoryId) ?? "Escolha a rubrica"}
                        problem={problem !== null}
                        amountCents={signedSplit(split) || 0} // sem valor, −0 sairia como "-R$ 0,00"
                        selected={split.key === openKey}
                        onSelect={() => setSelected(split.key)}
                      />
                    </li>
                  );
                })}
                {draft.debtLines.map((line) => {
                  const problem = line.key === openKey ? null : missingIn(line, true);
                  return (
                    <li key={line.key}>
                      <SplitListButton
                        title={line.description || "Sem descrição"}
                        status={problem ? `Dívida: ${problem}` : "Dívida, fora do caixa"}
                        problem={problem !== null}
                        amountCents={magnitude(line.amount)}
                        selected={line.key === openKey}
                        onSelect={() => setSelected(line.key)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
            <div className={showList ? DETAIL_COLUMN : "min-w-0"}>
              {draft.splits.map((split, index) =>
                split.key !== openKey ? null : (
                  <div
                    key={split.key}
                    role="group"
                    data-enter-next
                    aria-label={`Rubrica ${index + 1}`}
                    className={fieldsClass}
                  >
                    <div className={wideField}>
                      <Label htmlFor={`split-category-${index}`}>Rubrica</Label>
                      <CategoryPicker
                        id={`split-category-${index}`}
                        value={split.categoryId}
                        onChange={(categoryId) => updateSplit(split.key, { categoryId })}
                        categories={catalogs.categories}
                        preferredKind={kindFor(draft.direction)}
                        usedIds={usedCategoryIds}
                        placeholder="Buscar receita ou despesa…"
                        disabled={readOnly || Boolean(split.debtId)}
                      />
                    </div>
                    <div className={wideField}>
                      <Label htmlFor={`split-description-${index}`}>Descrição</Label>
                      <Input
                        id={`split-description-${index}`}
                        maxLength={200}
                        placeholder="Ex.: Lanche do acampamento"
                        value={split.description}
                        onChange={(e) => updateSplit(split.key, { description: e.target.value })}
                        required={!onlyDebt}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`split-amount-${index}`}>
                        Valor
                        {split.categoryId && (
                          <span className={cn("ml-1", splitSign(split) < 0 ? "text-destructive" : "text-success")}>
                            {splitSign(split) < 0 ? "−" : "+"}
                          </span>
                        )}
                      </Label>
                      <MoneyInput
                        id={`split-amount-${index}`}
                        value={split.amount}
                        onValueChange={(amount) => updateSplit(split.key, { amount, auto: false })}
                        title={
                          itemsOf(split).length
                            ? "Sugerido: itens vendidos − linhas de dívida − outros rateios da rubrica"
                            : undefined
                        }
                        required={!onlyDebt}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`split-associate-${index}`}>Associado (opcional)</Label>
                      <OptionCombobox
                        id={`split-associate-${index}`}
                        value={split.associateId}
                        onValueChange={(associateId) => updateSplit(split.key, { associateId, debtId: "" })}
                        options={options.associates}
                        placeholder={readOnly ? "—" : "Buscar associado…"}
                        emptyText="Nenhum associado encontrado."
                        disabled={readOnly}
                      />
                    </div>
                    {!onlyDebt && (
                      <>
                        <div className="grid gap-1.5">
                          <Label htmlFor={`split-document-${index}`}>Número do documento (opcional)</Label>
                          <Input
                            id={`split-document-${index}`}
                            maxLength={60}
                            placeholder="NF 1234, recibo…"
                            value={split.linkedInvoice ?? split.document}
                            readOnly={readOnly || Boolean(split.linkedInvoice)}
                            onChange={(event) => updateSplit(split.key, { document: event.target.value })}
                          />
                        </div>
                        <Label className="h-7 w-fit cursor-pointer gap-2 font-medium sm:self-end pointer-coarse:h-9">
                          <Checkbox
                            checked={Boolean(split.linkedInvoice) || split.documentFiled}
                            onCheckedChange={(checked) => updateSplit(split.key, { documentFiled: checked === true })}
                            disabled={readOnly || Boolean(split.linkedInvoice)}
                          />
                          Documento do rateio arquivado
                        </Label>
                      </>
                    )}
                    {draft.direction === "entrada" && split.associateId && debtOptions(split).length > 0 && (
                      <div className="col-span-full grid max-w-xl gap-1.5">
                        <Label htmlFor={`split-debt-${index}`}>Paga a dívida (opcional)</Label>
                        <OptionSelect
                          id={`split-debt-${index}`}
                          value={split.debtId}
                          onValueChange={(value) => chooseDebt(split, value)}
                          options={debtOptions(split)}
                          emptyLabel="Não: receita avulsa"
                          disabled={readOnly}
                        />
                        {split.debtId && (
                          <span className="text-xs text-muted-foreground">
                            A rubrica é a da dívida. O valor entra nela e abate o que falta em Devedores.
                          </span>
                        )}
                      </div>
                    )}
                    {itemsOf(split).length > 0 &&
                      (() => {
                        const balance = balanceOf(split.categoryId);
                        if (!balance) return null;
                        const ok = balance.missingCents === 0;
                        return (
                          <p
                            role="status"
                            className={cn(
                              "col-span-full m-0 flex flex-wrap items-center gap-2 text-xs",
                              ok ? "text-success" : "text-destructive",
                            )}
                          >
                            <span>
                              Itens da rubrica <strong className="num">{money(balance.itemsCents / 100)}</strong>{" "}
                              {ok ? "=" : "≠"} recebido{" "}
                              <strong className="num">{money(balance.receivedCents / 100)}</strong> + a pagar{" "}
                              <strong className="num">{money(balance.owedCents / 100)}</strong>
                              {!ok && (
                                <>
                                  : {balance.missingCents > 0 ? "faltam" : "passam"}{" "}
                                  <strong className="num">{money(Math.abs(balance.missingCents) / 100)}</strong>
                                </>
                              )}
                            </span>
                            {!ok && balance.missingCents > 0 && !readOnly && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => owedMissing(split, balance.missingCents)}
                              >
                                Lançar {money(balance.missingCents / 100)} como dívida
                              </Button>
                            )}
                          </p>
                        );
                      })()}
                    {sells.has(split.categoryId) && !split.debtId && (
                      <SaleItemsEditor
                        className="col-span-full"
                        index={index}
                        items={split.items}
                        lots={catalogs.saleLots}
                        savedItems={savedItems}
                        readOnly={readOnly}
                        onChange={(items) => updateSplit(split.key, { items })}
                      />
                    )}
                    {!readOnly && draft.splits.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="justify-self-start sm:col-span-full sm:justify-self-end"
                        aria-label={`Remover rubrica ${index + 1}`}
                        onClick={() => update({ splits: draft.splits.filter((s) => s.key !== split.key) })}
                      >
                        <IconTrash className="size-5" data-icon="inline-start" /> Remover rateio
                      </Button>
                    )}
                  </div>
                ),
              )}

              {draft.debtLines.map((line, index) =>
                line.key !== openKey ? null : (
                  <div
                    key={line.key}
                    role="group"
                    data-enter-next
                    aria-label={`Dívida ${index + 1}`}
                    className={fieldsClass}
                  >
                    <p className="col-span-full m-0 text-xs font-semibold text-destructive">
                      A pagar (vai para a conta do associado em Devedores; não entra no caixa)
                      {line.paidCents > 0 && (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · já pago {money(line.paidCents / 100)}
                        </span>
                      )}
                    </p>
                    <div className={wideField}>
                      <Label htmlFor={`debt-category-${index}`}>Rubrica</Label>
                      <CategoryPicker
                        id={`debt-category-${index}`}
                        value={line.categoryId}
                        onChange={(categoryId) => updateLine(line.key, { categoryId })}
                        categories={catalogs.categories}
                        preferredKind="receita"
                        usedIds={usedCategoryIds}
                        placeholder="Mensalidade, lojinha, atividade…"
                        disabled={readOnly || line.paidCents > 0}
                      />
                    </div>
                    <div className={wideField}>
                      <Label htmlFor={`debt-description-${index}`}>Descrição</Label>
                      <Input
                        id={`debt-description-${index}`}
                        maxLength={200}
                        value={line.description}
                        onChange={(e) => updateLine(line.key, { description: e.target.value })}
                        required
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`debt-amount-${index}`}>Valor</Label>
                      <MoneyInput
                        id={`debt-amount-${index}`}
                        value={line.amount}
                        onValueChange={(amount) => updateLine(line.key, { amount })}
                        required
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`debt-associate-${index}`}>Associado</Label>
                      <OptionCombobox
                        id={`debt-associate-${index}`}
                        value={line.associateId}
                        onValueChange={(associateId) => updateLine(line.key, { associateId })}
                        options={options.associates}
                        placeholder="Quem fica devendo…"
                        emptyText="Nenhum associado encontrado."
                        disabled={readOnly || line.paidCents > 0}
                      />
                    </div>
                    {!readOnly && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="justify-self-start sm:col-span-full sm:justify-self-end"
                        aria-label={`Remover dívida ${index + 1}`}
                        disabled={line.paidCents > 0}
                        title={line.paidCents > 0 ? "Já tem pagamento" : undefined}
                        onClick={() => update({ debtLines: draft.debtLines.filter((l) => l.key !== line.key) })}
                      >
                        <IconTrash className="size-5" data-icon="inline-start" /> Remover dívida
                      </Button>
                    )}
                  </div>
                ),
              )}
            </div>
            {actions.length > 0 && (
              <div
                className={
                  showList
                    ? LIST_ACTIONS
                    : cn(
                        "grid divide-y border-t sm:divide-x sm:divide-y-0",
                        actions.length === 3 && "sm:grid-cols-3",
                        actions.length === 2 && "sm:grid-cols-2",
                      )
                }
              >
                {actions}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span>
            Soma do rateio: <strong className="num">{money(splitCents / 100)}</strong>
            {mixed && (
              <span className="ml-2 text-muted-foreground">
                (receitas <span className="num text-success">{money(incomeCents / 100)}</span>, despesas{" "}
                <span className="num text-destructive">{money(expenseCents / 100)}</span>)
              </span>
            )}
            {debtCents > 0 && (
              <span className="ml-2">
                · a receber <strong className="num text-destructive">{money(debtCents / 100)}</strong>
              </span>
            )}
          </span>
          {!onlyDebt && (
            <span
              role="status"
              aria-live="polite"
              className={cn("font-semibold", balanced ? "text-success" : "text-destructive")}
            >
              {balanced ? "✓ Valores conferem" : `Diferença: ${money(remaining / 100)}`}
            </span>
          )}
        </div>
        {!readOnly && !onlyDebt && !balanced && remaining !== 0 && (
          <div className="flex flex-wrap gap-2">
            {totalCents !== 0 && (
              <Button type="button" variant="outline" size="sm" className="w-fit" onClick={fillRemaining}>
                Lançar diferença na última rubrica
              </Button>
            )}
            {canDue && (
              <Button type="button" variant="outline" size="sm" className="w-fit" onClick={dueRemaining}>
                Criar dívida com a diferença ({money(-remaining / 100)}) de {associateName(dueSplit!.associateId)}
              </Button>
            )}
          </div>
        )}
        {entry && draft.debtLines.length > 0 && (
          <p className="m-0 text-xs text-muted-foreground">
            As linhas de dívida deste lançamento ficam na conta dos associados —{" "}
            <Link href="/financeiro/mensalidades/devedores" className="font-semibold text-primary hover:underline">
              ver em Devedores
            </Link>
          </p>
        )}
      </fieldset>

      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="entry-notes">Observações (opcional)</Label>
          <span className="num text-xs text-muted-foreground" aria-live="polite">
            {draft.notes.length}/{NOTES_MAX}
          </span>
        </div>
        <Textarea
          id="entry-notes"
          rows={5}
          maxLength={NOTES_MAX}
          value={draft.notes}
          readOnly={readOnly}
          onChange={(e) => update({ notes: e.target.value })}
          className="min-h-28 resize-y"
        />
        <p className="m-0 text-xs text-muted-foreground">
          Algum detalhe do lançamento: combinado, quem autorizou, pendência… Entra na busca dos lançamentos.
        </p>
      </div>

      {!readOnly && (
        <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap items-center justify-between gap-2 border-t bg-card px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div>
            {entry && (
              <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
                <IconTrash data-icon="inline-start" /> Excluir lançamento
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => (entry && dirty ? setDraft(saved) : router.push(targetBack()))}
            >
              {entry && dirty ? "Descartar alterações" : "Voltar"}
            </Button>
            {onlyDebt ? (
              <Button type="submit" size="lg" disabled={!linesReady || !onlyDebtSales || pending}>
                {pending ? "Salvando…" : "Lançar dívida"}
              </Button>
            ) : (
              <Button
                type="submit"
                size="lg"
                disabled={
                  !draft.direction || !balanced || !linesReady || !salesReady || pending || (Boolean(entry) && !dirty)
                }
              >
                {pending ? "Salvando…" : entry ? "Salvar alterações" : receive ? "Receber" : "Salvar lançamento"}
              </Button>
            )}
          </div>
        </div>
      )}

      {receiving && (
        <ReceiveDialog
          openDebts={catalogs.openDebts}
          associateName={associateName}
          used={draft.splits.filter((s) => s.debtId).map((s) => s.debtId)}
          onClose={() => setReceiving(false)}
          onAdd={addReceipts}
        />
      )}

      {entry && (
        <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir lançamento?</DialogTitle>
              <DialogDescription>
                “{entry.name}”, todos os seus rateios e os anexos serão excluídos. As linhas de dívida que ele gerou
                saem junto (se ninguém pagou nada delas). A exclusão fica registrada na auditoria.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </Button>
              <Button variant="destructive-solid" onClick={remove} disabled={pending}>
                {pending ? "Excluindo…" : "Excluir"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </form>
  );
}

/**
 * "Receber da conta" (024): escolhe o associado e quanto recebeu; reparte pelas linhas em aberto, da mais antiga para a
 * mais nova (`suggestAllocation`), editável. Cada linha que recebe vira um rateio ligado a ela.
 */
function ReceiveDialog({
  openDebts,
  associateName,
  used,
  onClose,
  onAdd,
}: {
  openDebts: OpenDebt[];
  associateName: (id: string) => string;
  used: string[];
  onClose: () => void;
  onAdd: (rows: { debt: OpenDebt; amountCents: number }[]) => void;
}) {
  const available = openDebts.filter((debt) => !used.includes(debt.id));
  const associateOptions = [...new Set(available.map((debt) => debt.associate_id))]
    .map((id) => {
      const open = available.filter((debt) => debt.associate_id === id).reduce((sum, debt) => sum + debt.open_cents, 0);
      return { value: id, label: upperCaseName(associateName(id)), detail: `${money(open / 100)} em aberto` };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  const [associateId, setAssociateId] = useState(associateOptions.length === 1 ? associateOptions[0].value : "");
  const lines = available.filter((debt) => debt.associate_id === associateId);
  const openTotal = lines.reduce((sum, debt) => sum + debt.open_cents, 0);
  const [received, setReceived] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const distribute = (cents: number, list = lines) =>
    setAmounts(
      Object.fromEntries(
        suggestAllocation(
          cents,
          list.map((d) => ({ id: d.id, date: d.debt_date, openCents: d.open_cents })),
        ).map((a) => [a.id, centsToInput(a.amountCents)]),
      ),
    );
  const chooseAssociate = (id: string) => {
    setAssociateId(id);
    const list = available.filter((debt) => debt.associate_id === id);
    const total = list.reduce((sum, debt) => sum + debt.open_cents, 0);
    setReceived(centsToInput(total));
    distribute(total, list);
  };
  const rows = lines
    .map((debt) => ({ debt, amountCents: Math.abs(parseMoneyToCents(amounts[debt.id] ?? "") ?? 0) }))
    .filter((row) => row.amountCents > 0);
  const sum = rows.reduce((total, row) => total + row.amountCents, 0);
  const over = rows.some((row) => row.amountCents > row.debt.open_cents);
  /** Recebido − repartido: sobra (pagou mais do que deve) ou falta (as linhas somam mais do que entrou). */
  const leftover = Math.abs(parseMoneyToCents(received) ?? 0) - sum;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>Receber da conta</DialogTitle>
          <DialogDescription>
            Quanto o associado pagou: a tela reparte pelas dívidas em aberto, da mais antiga para a mais nova. Ajuste se
            precisar; cada parte vira um rateio na rubrica daquela dívida.
          </DialogDescription>
        </DialogHeader>
        <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div className="grid gap-1.5">
            <Label htmlFor="receive-associate">Associado</Label>
            <OptionCombobox
              id="receive-associate"
              value={associateId}
              onValueChange={chooseAssociate}
              options={associateOptions}
              placeholder="Quem pagou…"
              emptyText="Ninguém com dívida em aberto."
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="receive-amount">Valor recebido</Label>
            <MoneyInput
              id="receive-amount"
              value={received}
              disabled={!associateId}
              onValueChange={(text, cents) => {
                setReceived(text);
                distribute(Math.abs(cents ?? 0));
              }}
            />
          </div>
        </div>
        {associateId && (
          <div className="grid gap-2">
            <ul
              aria-label="Dívidas em aberto"
              className="m-0 max-h-72 list-none divide-y overflow-y-auto rounded-lg border p-0"
            >
              {lines.map((debt) => {
                const tooMuch = Math.abs(parseMoneyToCents(amounts[debt.id] ?? "") ?? 0) > debt.open_cents;
                return (
                  <li key={debt.id} className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-3 px-3 py-2">
                    <Label htmlFor={`receive-${debt.id}`} className="grid gap-0.5">
                      <span className="sr-only">Quanto vai para </span>
                      <span className="text-sm font-semibold">{debt.description}</span>
                      <span
                        className={cn("text-xs font-normal", tooMuch ? "text-destructive" : "text-muted-foreground")}
                      >
                        <span className="num">{dateBR(debt.debt_date)}</span> ·{" "}
                        {tooMuch ? "passa do que falta: " : "falta "}
                        <span className="num">{money(debt.open_cents / 100)}</span>
                      </span>
                    </Label>
                    <MoneyInput
                      id={`receive-${debt.id}`}
                      value={amounts[debt.id] ?? ""}
                      aria-invalid={tooMuch || undefined}
                      onValueChange={(text) => setAmounts((current) => ({ ...current, [debt.id]: text }))}
                    />
                  </li>
                );
              })}
            </ul>
            <p role="status" className="m-0 flex flex-wrap justify-between gap-x-4 text-sm">
              <span>
                Vai para as dívidas: <strong className="num">{money(sum / 100)}</strong>
              </span>
              {leftover === 0 ? (
                <span className="text-muted-foreground">
                  {openTotal > sum ? (
                    <>
                      continua devendo <span className="num">{money((openTotal - sum) / 100)}</span>
                    </>
                  ) : (
                    "quita tudo"
                  )}
                </span>
              ) : (
                <span className="font-semibold text-destructive">
                  {leftover > 0 ? "sobram " : "passam "}
                  <span className="num">{money(Math.abs(leftover) / 100)}</span>
                  {leftover > 0 ? " sem dívida para abater" : " do valor recebido"}
                </span>
              )}
            </p>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" disabled={!rows.length || over} onClick={() => onAdd(rows)}>
            <IconCash data-icon="inline-start" /> Adicionar ao lançamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DirectionButton({
  value,
  current,
  onSelect,
  disabled,
}: {
  value: Direction;
  current: Direction | null;
  onSelect: (value: Direction) => void;
  disabled: boolean;
}) {
  const selected = current === value;
  const entrada = value === "entrada";
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={() => onSelect(value)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:cursor-default",
        selected
          ? entrada
            ? "border-success bg-success-soft text-success"
            : "border-destructive bg-destructive/10 text-destructive"
          : "border-border bg-card text-muted-foreground hover:text-foreground",
        disabled && !selected && "opacity-50",
      )}
    >
      {entrada ? (
        <IconArrowDownLeft className="size-4" aria-hidden />
      ) : (
        <IconArrowUpRight className="size-4" aria-hidden />
      )}
      {entrada ? "Entrada (receita)" : "Saída (despesa)"}
    </button>
  );
}

function stripKeys(draft: Draft) {
  return {
    ...draft,
    splits: draft.splits.map((split) => [
      split.id,
      split.categoryId,
      split.amount,
      split.description,
      split.document,
      split.documentFiled,
      split.associateId,
      split.debtId,
      split.items.map((item) => [item.lotId, item.quantity, item.price]),
    ]),
    debtLines: draft.debtLines.map((line) => [
      line.debtId,
      line.categoryId,
      line.description,
      line.associateId,
      line.amount,
    ]),
  };
}

const FOCUSABLE =
  'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), [role="combobox"]:not([aria-disabled="true"])';

/**
 * Nas linhas de rubrica e de dívida, Enter passa para o próximo campo (como Tab), em vez de salvar o lançamento pela
 * metade; salvar é o botão ou Ctrl/⌘+Enter. Lista aberta de combobox fica com o Enter dela.
 */
function enterMovesOn(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key !== "Enter" || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
  const target = event.target as HTMLElement;
  if (event.defaultPrevented || target.tagName !== "INPUT" || target.getAttribute("aria-expanded") === "true") return;
  if (!target.closest("[data-enter-next]")) return;
  event.preventDefault();
  const fields = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (field) => field.tabIndex >= 0 && field.offsetParent !== null,
  );
  const next = fields[fields.indexOf(target) + (event.shiftKey ? -1 : 1)];
  next?.focus();
  if (next instanceof HTMLInputElement) next.select();
}
