/**
 * Mensalidades: meses cobrados, vencimento, estado de cada caixinha e sugestões a partir dos rateios.
 * Datas em AAAA-MM-DD, sem fuso (o "hoje" vem de `todayInSaoPaulo`).
 */

/** Março a dezembro. */
export const FEE_MONTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type FeeMonth = (typeof FEE_MONTHS)[number];
export const FEE_MONTH_LABELS: Record<number, string> = {
  3: "Mar",
  4: "Abr",
  5: "Mai",
  6: "Jun",
  7: "Jul",
  8: "Ago",
  9: "Set",
  10: "Out",
  11: "Nov",
  12: "Dez",
};
export const FEE_MONTH_NAMES: Record<number, string> = {
  3: "março",
  4: "abril",
  5: "maio",
  6: "junho",
  7: "julho",
  8: "agosto",
  9: "setembro",
  10: "outubro",
  11: "novembro",
  12: "dezembro",
};

export type DueRule = "dia_fixo" | "dia_util" | "fim_do_mes";
export type FeeSettings = { dueRule: DueRule; dueDay: number; categoryId: string | null };
export const DEFAULT_FEE_SETTINGS: FeeSettings = { dueRule: "dia_fixo", dueDay: 10, categoryId: null };

export const DUE_RULE_LABELS: Record<DueRule, string> = {
  dia_fixo: "Até o dia N do mês",
  dia_util: "Até o N-ésimo dia útil",
  fim_do_mes: "Até o último dia do mês",
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const fromUtc = (date: Date) => iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easter(year: number) {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100,
    d = Math.floor(b / 4),
    e = b % 4;
  const f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31),
    day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(year, month, day);
}

/** Feriados nacionais (fixos e móveis: Carnaval, Sexta-feira Santa, Corpus Christi). */
export function brazilHolidays(year: number): Set<string> {
  const fixed = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"].map(
    (md) => `${year}-${md}`,
  );
  const sunday = easter(year);
  const movable = [-48, -47, -2, 60].map((offset) => fromUtc(addDays(sunday, offset)));
  return new Set([...fixed, ...movable]);
}

/** Data de vencimento da mensalidade do mês, pela regra do grupo. */
export function dueDate(year: number, month: number, settings: Pick<FeeSettings, "dueRule" | "dueDay">) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (settings.dueRule === "fim_do_mes") return iso(year, month, lastDay);
  if (settings.dueRule === "dia_fixo") return iso(year, month, Math.min(settings.dueDay, lastDay));
  const holidays = brazilHolidays(year);
  let count = 0;
  for (let day = 1; day <= lastDay; day += 1) {
    const date = utc(year, month, day);
    const weekday = date.getUTCDay();
    if (weekday === 0 || weekday === 6 || holidays.has(fromUtc(date))) continue;
    count += 1;
    if (count === settings.dueDay) return fromUtc(date);
  }
  return iso(year, month, lastDay);
}

/** Hoje no fuso do grupo. */
export function todayInSaoPaulo(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/**
 * Registrados à mão. "nao_pago" é a dívida confirmada (com observação); "atrasado" é só calculado.
 * "isento" é o mês que não se cobra (ok sem ser pago): não conta como pago, dívida, alerta nem previsto.
 */
export type FeeStatus = "pago" | "atencao" | "nao_pago" | "isento";
export type FeeRecord = {
  associateId: string;
  month: number;
  status: FeeStatus;
  note: string | null;
  splitIds: string[];
};

/** pago/atencao registrados; atrasado = passou do vencimento sem registro; sugestao = rateio a confirmar; vazio = o resto. */
/** "fora": mês em que o associado não está no grupo (saiu, ainda não entrou): sem cobrança nem atraso. */
export type CellState = "pago" | "atencao" | "nao_pago" | "isento" | "atrasado" | "sugestao" | "vazio" | "fora";

export type MovementKind = "entrada" | "saida";
export type AssociateMovement = {
  id: string;
  associateId: string;
  date: string;
  kind: MovementKind;
  reason: string | null;
};

/**
 * Meses (de FEE_MONTHS) em que o associado está no grupo, pelas entradas, saídas e retornos.
 * Sem movimentações: todos. Antes da primeira movimentação, está fora se ela é uma entrada e dentro se é uma saída.
 * O mês conta se ele está no grupo no dia 1º ou se entra durante o mês.
 */
export function monthsInGroup(year: number, movements: Pick<AssociateMovement, "date" | "kind">[]): Set<number> {
  if (!movements.length) return new Set(FEE_MONTHS);
  const sorted = [...movements].sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "saida" ? -1 : 1));
  // Antes da primeira data: dentro só se nela não houver entrada (a saída vem antes da entrada no mesmo dia para o
  // retorno no dia, mas entrada e saída no mesmo dia, uma desistência, não põem ninguém no grupo antes).
  const firstDate = sorted[0].date;
  const startsInside = !sorted.some((m) => m.date === firstDate && m.kind === "entrada");
  const inBefore = (date: string) => {
    let inside = startsInside;
    for (const movement of sorted) {
      if (movement.date >= date) break;
      inside = movement.kind === "entrada";
    }
    return inside;
  };
  const result = new Set<number>();
  for (const month of FEE_MONTHS) {
    const start = iso(year, month, 1);
    const next = month === 12 ? iso(year + 1, 1, 1) : iso(year, month + 1, 1);
    const entersDuring = sorted.some((m) => m.kind === "entrada" && m.date >= start && m.date < next);
    if (inBefore(start) || entersDuring) result.add(month);
  }
  return result;
}

export function cellState(record: FeeRecord | undefined, due: string, today: string, suggested: boolean): CellState {
  if (record) return record.status;
  if (suggested) return "sugestao";
  return today > due ? "atrasado" : "vazio";
}

export type FeeSplit = {
  splitId: string;
  associateId: string;
  /** Nulo para quem não abre lançamentos. */
  entryId: string | null;
  entryDate: string;
  amountCents: number;
  description: string;
  linkedPeriods: number[];
};

/** Valor do ano: mensal e desconto percentual para o pagamento integral (10 meses) até a data-limite. */
export type FeePrice = {
  monthlyCents: number;
  discountPct: number;
  deadline: string | null;
  /** Desconto de irmãos (070): percentual e a partir de qual irmão vale (2 = do segundo em diante). */
  siblingDiscountPct?: number;
  siblingDiscountFrom?: number;
};

export function annualAmounts(price: FeePrice) {
  const full = price.monthlyCents * FEE_MONTHS.length;
  const discounted = Math.round((full * (100 - price.discountPct)) / 100);
  return { full, discounted };
}

/** O rateio é o pagamento integral do ano: valor cheio, ou com desconto se lançado até a data-limite. */
export function isIntegralPayment(split: Pick<FeeSplit, "amountCents" | "entryDate">, price: FeePrice) {
  const { full, discounted } = annualAmounts(price);
  if (split.amountCents === full) return true;
  return (
    price.discountPct > 0 &&
    price.deadline !== null &&
    split.entryDate <= price.deadline &&
    split.amountCents === discounted
  );
}

export type FeeSuggestion = {
  associateId: string;
  month: number;
  splitId: string;
  /** pago, ou atencao quando o valor não fecha uma mensalidade inteira. */
  status: FeeStatus;
  note?: string;
  /** Faz parte de um pagamento integral do ano. */
  integral?: boolean;
};

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl = (cents: number) => BRL.format(cents / 100);

/**
 * Rateios de mensalidade ainda sem caixinha viram sugestões, a partir do mês da data do lançamento (se estiver entre
 * março e dezembro e livre; senão, o primeiro mês livre), seguindo pelos meses livres seguintes:
 * - sem valor do ano configurado: um mês por rateio;
 * - pagamento integral (cheio, ou com desconto até a data-limite): todos os meses livres;
 * - senão, um mês por mensalidade inteira paga; o que sobrar vira Atenção ("pagou R$ 30,00 de R$ 60,00").
 */
/** Valor que vale para o associado: o individual (se houver) com o desconto do ano, senão o do ano. */
export function priceForAssociate(
  base: FeePrice | null,
  individualCents: number | undefined,
  siblingCents?: number,
): FeePrice | null {
  // o individual vale por cima de tudo; senão, o desconto de irmão (o desconto do integral continua valendo sobre ele)
  if (individualCents === undefined && siblingCents !== undefined && base)
    return { ...base, monthlyCents: siblingCents };
  if (individualCents === undefined) return base;
  return { monthlyCents: individualCents, discountPct: base?.discountPct ?? 0, deadline: base?.deadline ?? null };
}

export function suggestFeeMonths(
  year: number,
  splits: FeeSplit[],
  records: FeeRecord[],
  price?: FeePrice | null | ((associateId: string) => FeePrice | null),
): FeeSuggestion[] {
  const priceOf = typeof price === "function" ? price : () => price ?? null;
  const taken = new Set(records.map((r) => `${r.associateId}:${r.month}`));
  const result: FeeSuggestion[] = [];
  const pending = splits
    .filter((s) => s.linkedPeriods.length === 0 && s.amountCents > 0 && s.entryDate.startsWith(`${year}-`))
    .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.splitId.localeCompare(b.splitId));
  for (const split of pending) {
    const free = FEE_MONTHS.filter((month) => !taken.has(`${split.associateId}:${month}`));
    if (!free.length) continue;
    const entryMonth = Number(split.entryDate.slice(5, 7));
    const start = Math.max(
      0,
      free.findIndex((month) => month >= entryMonth),
    );
    const ordered = free.includes(entryMonth as FeeMonth) ? [...free.slice(start), ...free.slice(0, start)] : free;
    const push = (month: number, extra: Partial<FeeSuggestion> = {}) => {
      taken.add(`${split.associateId}:${month}`);
      result.push({ associateId: split.associateId, month, splitId: split.splitId, status: "pago", ...extra });
    };
    const own = priceOf(split.associateId);
    // sem valor (ou valor zero, ex.: bolsa integral) não há como conferir: um mês por rateio
    if (!own || own.monthlyCents <= 0) {
      push(ordered[0]);
      continue;
    }
    if (isIntegralPayment(split, own)) {
      ordered.forEach((month) => push(month, { integral: true }));
      continue;
    }
    const whole = Math.floor(split.amountCents / own.monthlyCents);
    const rest = split.amountCents % own.monthlyCents;
    ordered.slice(0, whole).forEach((month) => push(month));
    if (rest > 0 && ordered[whole] !== undefined)
      push(ordered[whole], { status: "atencao", note: `pagou ${brl(rest)} de ${brl(own.monthlyCents)}` });
  }
  return result;
}

/** Sugestões de um mesmo pagamento (rateio), para revisar antes de confirmar. */
export type FeeSuggestionGroup = { split: FeeSplit; months: FeeSuggestion[] };

/**
 * Junta as sugestões por rateio, na ordem da data do lançamento; os meses em ordem. Sugestões sem rateio conhecido
 * (não deveria acontecer) ficam de fora.
 */
export function groupFeeSuggestions(
  suggestions: FeeSuggestion[],
  splitsByAssociate: Record<string, FeeSplit[]>,
): FeeSuggestionGroup[] {
  const splits = new Map(Object.values(splitsByAssociate).flatMap((list) => list.map((s) => [s.splitId, s] as const)));
  const groups = new Map<string, FeeSuggestionGroup>();
  for (const suggestion of suggestions) {
    const split = splits.get(suggestion.splitId);
    if (!split) continue;
    const group = groups.get(split.splitId) ?? { split, months: [] };
    group.months.push(suggestion);
    groups.set(split.splitId, group);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, months: g.months.toSorted((a, b) => a.month - b.month) }))
    .sort(
      (a, b) => a.split.entryDate.localeCompare(b.split.entryDate) || a.split.splitId.localeCompare(b.split.splitId),
    );
}

/** Responsável financeiro de quem tem mensalidade: os irmãos têm o mesmo `key` (o id do responsável). */
export type FeePayer = { key: string; name: string };

/** Vínculo jovem × responsável financeiro (`relative_link_rows` com `financial`; um por jovem, 069). */
export type FinancialLink = {
  associateId: string;
  relativeId: string;
  relativeName: string;
  /** O responsável também é associado (ex.: mãe escotista): a mensalidade dele entra na mesma família. */
  relativeAssociateId: string | null;
};

/**
 * Quem paga por quem: cada jovem fica com o seu responsável financeiro; o associado que é ele mesmo o responsável
 * financeiro de algum jovem (a mãe escotista) entra na família. Quem não aparece não tem responsável financeiro.
 */
export function feePayers(links: FinancialLink[]): Record<string, FeePayer> {
  const payers: Record<string, FeePayer> = {};
  for (const link of links) {
    const payer = { key: link.relativeId, name: link.relativeName };
    payers[link.associateId] = payer;
    if (link.relativeAssociateId) payers[link.relativeAssociateId] ??= payer;
  }
  return payers;
}

export type FeeBalance = {
  expected: number;
  received: number;
  /** O que falta no ano, com os meses que ainda vão vencer. */
  open: number;
  /** A parte de `open` que já venceu ou foi marcada "não pago": só ela aparece em vermelho. */
  late: number;
  integral: boolean;
};

/**
 * Previsto × recebido por associado: 10 mensalidades (ou o valor integral com desconto, se pago assim);
 * isento no ano não tem previsto; meses marcados "isento" saem do previsto. `open` nunca é negativo.
 */
export function feeBalance(
  row: Pick<FeeRow, "exemption"> & { monthsInGroup?: number; exemptMonths?: number; overdue?: number },
  splits: FeeSplit[],
  year: number,
  price: FeePrice | null,
): FeeBalance {
  const inYear = splits.filter((s) => s.entryDate.startsWith(`${year}-`));
  const received = inYear.reduce((sum, s) => sum + s.amountCents, 0);
  if (!price || row.exemption) return { expected: 0, received, open: 0, late: 0, integral: false };
  const months = Math.max(0, (row.monthsInGroup ?? FEE_MONTHS.length) - (row.exemptMonths ?? 0));
  const { full, discounted } = annualAmounts(price);
  // o desconto do integral só vale para quem está no grupo o ano todo
  const integral =
    months === FEE_MONTHS.length &&
    inYear.some((s) => isIntegralPayment(s, price) && s.amountCents === discounted && discounted !== full);
  const expected = integral ? discounted : months === FEE_MONTHS.length ? full : price.monthlyCents * months;
  const open = Math.max(0, expected - received);
  return { expected, received, open, late: Math.min(open, (row.overdue ?? 0) * price.monthlyCents), integral };
}

/** Contagem de cada estado no mês; `late` soma os atrasados calculados e os "não pago" registrados. */
export type MonthSummary = Record<CellState, number> & { late: number };

/** Totais por mês (as linhas passadas; a grade exclui os ocultos). */
export function monthSummary(states: CellState[][]): MonthSummary[] {
  return FEE_MONTHS.map((_, column) => {
    const summary: MonthSummary = {
      pago: 0,
      atencao: 0,
      nao_pago: 0,
      isento: 0,
      atrasado: 0,
      sugestao: 0,
      vazio: 0,
      fora: 0,
      late: 0,
    };
    for (const row of states) {
      const state = row[column];
      if (!state) continue;
      summary[state] += 1;
      if (state === "atrasado" || state === "nao_pago") summary.late += 1;
    }
    return summary;
  });
}

// Grade do ano -------------------------------------------------------------------------

export type FeeAssociate = {
  id: string;
  name: string;
  branch: string;
  section: string | null;
  patrol?: string | null;
  active: boolean;
  /** Provisório não paga mensalidade; a contagem começa no mês em que vira definitivo (`definitiveOn`). */
  registration?: string;
  definitiveOn?: string | null;
};

/**
 * Meses cobrados: os meses no grupo a partir do registro definitivo. Provisório: nenhum. Sem data do definitivo
 * (cadastro antigo ou definitivo desde a entrada): todos os meses no grupo. O mês do definitivo só é cobrado se o
 * definitivo veio até o vencimento dele; depois disso, a cobrança começa no mês seguinte.
 */
export function chargedMonths(
  year: number,
  inGroup: Set<number>,
  associate: Pick<FeeAssociate, "registration" | "definitiveOn">,
  settings: Pick<FeeSettings, "dueRule" | "dueDay">,
): Set<number> {
  if (associate.registration === "provisorio") return new Set();
  if (!associate.definitiveOn) return inGroup;
  const definitiveOn = associate.definitiveOn.slice(0, 10);
  const since = Number(definitiveOn.slice(0, 4));
  let fromMonth = since < year ? 1 : since > year ? 13 : Number(definitiveOn.slice(5, 7));
  if (since === year && definitiveOn > dueDate(year, fromMonth, settings)) fromMonth += 1;
  return new Set([...inGroup].filter((month) => month >= fromMonth));
}

/** Isenção no ano; `automatic` = adulto isento por padrão (070), que sai marcando "paga mensalidade". */
export type FeeExemption = { associateId: string; reason: string; automatic?: boolean };

export const ADULT_EXEMPTION_REASON = "adulto (isento por padrão)";

/**
 * Adultos são isentos por padrão (070): cada adulto ativo sem isenção registrada e que não escolheu pagar no ano ganha
 * uma isenção automática.
 */
export function withAdultExemptions(
  associates: Pick<FeeAssociate, "id" | "branch" | "active">[],
  exemptions: FeeExemption[],
  adultPayers: Set<string>,
): FeeExemption[] {
  const exempt = new Set(exemptions.map((e) => e.associateId));
  const automatic = associates
    // só os ativos: um adulto que saiu não volta à grade só por causa da isenção automática
    .filter((a) => a.active && a.branch === "adulto" && !exempt.has(a.id) && !adultPayers.has(a.id))
    .map((a) => ({ associateId: a.id, reason: ADULT_EXEMPTION_REASON, automatic: true }));
  return [...exemptions, ...automatic];
}

/** Valor com desconto de irmão: posição entre os irmãos (1 = o mais velho) e o valor do mês. */
export type SiblingPrice = { rank: number; monthlyCents: number };

/**
 * Desconto de irmãos (mesma conta de `fee_month_cents`, 070): irmãos = jovens ativos com o mesmo responsável
 * financeiro, sem os isentos no ano, do mais velho para o mais novo (sem nascimento por último, depois nome); do
 * irmão `siblingDiscountFrom` em diante o mês sai com `siblingDiscountPct` de desconto (arredondado ao centavo).
 */
export function siblingPrices(
  associates: (Pick<FeeAssociate, "id" | "name" | "branch" | "active"> & { birthDate?: string | null })[],
  payers: Record<string, FeePayer>,
  exemptions: FeeExemption[],
  price: FeePrice | null,
): Record<string, SiblingPrice> {
  const pct = price?.siblingDiscountPct ?? 0;
  if (!price || pct <= 0) return {};
  const from = price.siblingDiscountFrom ?? 2;
  const exempt = new Set(exemptions.map((e) => e.associateId));
  const families = new Map<string, typeof associates>();
  for (const a of associates) {
    const payer = payers[a.id];
    if (!payer || a.branch === "adulto" || !a.active || exempt.has(a.id)) continue;
    const family = families.get(payer.key) ?? [];
    family.push(a);
    families.set(payer.key, family);
  }
  const result: Record<string, SiblingPrice> = {};
  const discounted = Math.round((price.monthlyCents * (100 - pct)) / 100);
  for (const family of families.values()) {
    family
      .toSorted(
        (a, b) =>
          (a.birthDate ?? "9999").localeCompare(b.birthDate ?? "9999") ||
          (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
          (a.id < b.id ? -1 : 1),
      )
      .forEach((a, index) => {
        if (index + 1 >= from) result[a.id] = { rank: index + 1, monthlyCents: discounted };
      });
  }
  return result;
}

export type FeeRow = {
  associate: FeeAssociate;
  exemption: FeeExemption | null;
  /** Entradas e saídas do associado (todas, em ordem de data). */
  movements: AssociateMovement[];
  /** Meses do ano cobrados: no grupo e com registro definitivo (0 = oculto no ano). */
  monthsInGroup: number;
  /** Meses no grupo marcados "isento" (não cobrados). */
  exemptMonths: number;
  /**
   * Por que a linha fica oculta por padrão: isento no ano, fora do grupo o ano todo, ainda provisório ou definitivo
   * tarde demais para algum mês do ano ser cobrado.
   */
  hidden: "isento" | "fora" | "provisorio" | "definitivo" | null;
  /** Um por mês de FEE_MONTHS. */
  cells: { month: number; state: CellState; record?: FeeRecord; suggestion?: FeeSuggestion }[];
  paid: number;
  overdue: number;
};

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base", numeric: true });

/**
 * Linhas da grade: associados ativos e os inativos com registro no ano, em ordem alfabética.
 * Isentos vêm marcados (sem atrasos); `overdue` conta os meses atrasados.
 */
export function buildFeeRows(input: {
  year: number;
  today: string;
  settings: FeeSettings;
  associates: FeeAssociate[];
  records: FeeRecord[];
  exemptions: FeeExemption[];
  suggestions: FeeSuggestion[];
  movements?: AssociateMovement[];
}): FeeRow[] {
  const { year, today, settings } = input;
  const dues = FEE_MONTHS.map((month) => dueDate(year, month, settings));
  const recordKey = (associateId: string, month: number) => `${associateId}:${month}`;
  const records = new Map(input.records.map((r) => [recordKey(r.associateId, r.month), r]));
  const suggestions = new Map(input.suggestions.map((s) => [recordKey(s.associateId, s.month), s]));
  const exemptions = new Map(input.exemptions.map((e) => [e.associateId, e]));
  const withRecord = new Set(input.records.map((r) => r.associateId));
  const movementsOf = new Map<string, AssociateMovement[]>();
  for (const movement of [...(input.movements ?? [])].sort((a, b) => a.date.localeCompare(b.date))) {
    movementsOf.set(movement.associateId, [...(movementsOf.get(movement.associateId) ?? []), movement]);
  }
  return input.associates
    .filter((a) => a.active || withRecord.has(a.id) || exemptions.has(a.id) || movementsOf.has(a.id))
    .sort(byName)
    .map((associate) => {
      const exemption = exemptions.get(associate.id) ?? null;
      const movements = movementsOf.get(associate.id) ?? [];
      const present = monthsInGroup(year, movements);
      const inGroup = chargedMonths(year, present, associate, settings);
      const provisional = associate.registration === "provisorio";
      const cells = FEE_MONTHS.map((month, i) => {
        const record = records.get(recordKey(associate.id, month));
        const suggestion = suggestions.get(recordKey(associate.id, month));
        // fora do grupo: sem cobrança (um registro manual continua valendo)
        const state: CellState =
          !record && !inGroup.has(month) ? "fora" : cellState(record, dues[i], today, Boolean(suggestion));
        // isento não fica atrasado
        return { month, state: exemption && state === "atrasado" ? ("vazio" as const) : state, record, suggestion };
      });
      return {
        associate,
        exemption,
        cells,
        movements,
        monthsInGroup: inGroup.size,
        exemptMonths: cells.filter((c) => c.state === "isento" && inGroup.has(c.month)).length,
        hidden: exemption
          ? ("isento" as const)
          : inGroup.size === 0
            ? provisional
              ? ("provisorio" as const)
              : present.size
                ? ("definitivo" as const)
                : ("fora" as const)
            : null,
        paid: cells.filter((c) => c.state === "pago").length,
        // atrasado (calculado) e não pago (registrado) contam como dívida
        overdue: cells.filter((c) => c.state === "atrasado" || c.state === "nao_pago").length,
      };
    });
}

/** Quem tem mensalidades atrasadas, do maior número para o menor (empate: nome). */
export function overdueRanking(rows: FeeRow[]) {
  return rows
    .filter((row) => !row.hidden && row.overdue > 0)
    .sort((a, b) => b.overdue - a.overdue || byName(a.associate, b.associate))
    .map((row) => ({ associate: row.associate, overdue: row.overdue }));
}

export type FeeAmounts = {
  /** Total recebido por associado no ano (centavos). */
  byAssociate: Record<string, number>;
  /** Recebido em cada mês de FEE_MONTHS, pela data do lançamento. */
  byMonth: number[];
  /** Recebido em janeiro e fevereiro (fora da grade). */
  outsideGrid: number;
  total: number;
  count: number;
};

/**
 * Valores de mensalidade recebidos no ano: rateios da rubrica de mensalidade lançados no ano, pela data do
 * lançamento (um pagamento de vários meses conta uma vez, no mês em que entrou).
 */
export function feeAmounts(year: number, splitsByAssociate: Record<string, FeeSplit[]>): FeeAmounts {
  const result: FeeAmounts = { byAssociate: {}, byMonth: FEE_MONTHS.map(() => 0), outsideGrid: 0, total: 0, count: 0 };
  for (const [associateId, splits] of Object.entries(splitsByAssociate)) {
    for (const split of splits) {
      if (!split.entryDate.startsWith(`${year}-`)) continue;
      const month = Number(split.entryDate.slice(5, 7));
      const column = FEE_MONTHS.indexOf(month as FeeMonth);
      if (column >= 0) result.byMonth[column] += split.amountCents;
      else result.outsideGrid += split.amountCents;
      result.byAssociate[associateId] = (result.byAssociate[associateId] ?? 0) + split.amountCents;
      result.total += split.amountCents;
      result.count += 1;
    }
  }
  return result;
}
