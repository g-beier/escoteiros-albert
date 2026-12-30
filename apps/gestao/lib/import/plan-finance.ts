import { ACCOUNT_KIND_CHOICES, FEE_DUE_RULE_CHOICES, FEE_STATUS_CHOICES } from "@/lib/import/contract";
import type { ReadFile } from "@/lib/import/read";
import type { StateDebt, StateSaleItem } from "@/lib/import/state";
import { nameKey } from "@/lib/import/values";
import {
  citedPerson,
  emptyPlan,
  errorRow,
  findCategory,
  money,
  personPayload,
  showChoice,
  showDate,
  str,
  yesNo,
  type CategoryRef,
  type Change,
  type PlanContext,
  type PlannedFile,
  type RowAction,
} from "@/lib/import/plan";

/**
 * Planos dos arquivos do Financeiro que acompanham lancamentos.csv (exportar tudo → importar): rubricas, contas,
 * formas de pagamento, mensalidades e dívidas. Só funções aqui (o módulo é importado por plan.ts).
 */

const CODE = /^[12](\.\d{1,3}){0,4}$/;
const percent = (value: number) => String(value).replace(".", ",");

/** Compara sem diferença de espaços (o app grava espaço não separável em "R$ 6,00"; a leitura do CSV o troca). */
const spaced = (text: string) => text.replace(/\s+/g, " ").trim();

function compareInto(changes: Change[]) {
  return (field: string, before: string, after: string | undefined) => {
    if (after !== undefined && spaced(after) !== spaced(before)) changes.push({ field, before, after });
  };
}

const categoryLabel = (category: { code: string | null; name: string }) =>
  [category.code, category.name].filter(Boolean).join(" ");

/** Rubrica de receita pelo texto do CSV, entre as do app e as do envio. */
export function incomeCategory(ctx: PlanContext, text: string, errors: string[]): CategoryRef | undefined {
  const found = findCategory(ctx.financeCategories, text);
  if (found.error || !found.category) {
    errors.push(found.error ?? `rubrica "${text}" não existe no app`);
    return undefined;
  }
  if (found.category.kind !== "receita") {
    errors.push(`rubrica ${categoryLabel(found.category)} não é de receita`);
    return undefined;
  }
  return found.category;
}

/** Referência de rubrica no payload: o id, ou o código da rubrica criada no mesmo envio. */
export const categoryPayload = (category: CategoryRef, key = "category") =>
  category.id ? { [`${key}_id`]: category.id } : { [`${key}_code`]: category.code };

/** Rubrica de despesa pelo texto do CSV, entre as do app e as do envio. */
function expenseCategory(ctx: PlanContext, text: string, errors: string[]): CategoryRef | undefined {
  const found = findCategory(ctx.financeCategories, text);
  if (found.error || !found.category) {
    errors.push(found.error ?? `rubrica "${text}" não existe no app`);
    return undefined;
  }
  if (found.category.kind !== "despesa") {
    errors.push(`rubrica ${categoryLabel(found.category)} não é de despesa`);
    return undefined;
  }
  return found.category;
}

// rubricas.csv --------------------------------------------------------------------------------------------------------

export function planCategories(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const code = (str(v, "code") ?? "").replace(/\.$/, "");
    const label = [code, str(v, "name")].filter(Boolean).join(" ");
    if (code && !CODE.test(code)) errors.push(`código "${code}" inválido (ex.: 1.1, 2.3.1; até 5 níveis)`);
    if (seen.has(code)) errors.push(`mesmo código da linha ${seen.get(code)}`);
    const existing = ctx.financeCategories.find((category) => category.code === code);
    if (code === "1" || code === "2") {
      // As raízes não mudam: a linha só confere.
      plan.rows.push({ line: row.line, action: "igual", label, changes: [], errors: [], warnings: [] });
      continue;
    }
    const parentCode = code.split(".").slice(0, -1).join(".");
    const parent = existing ? undefined : ctx.financeCategories.find((category) => category.code === parentCode);
    const segment = Number(code.split(".").at(-1));
    if (!existing && code && CODE.test(code)) {
      if (!parent) errors.push(`rubrica pai ${parentCode} não existe (venha antes no arquivo ou cadastre no app)`);
      if (segment === 0) errors.push("a simples transferência (.0) não é criada por aqui");
      if (!str(v, "name")) errors.push("rubrica é obrigatória para criar");
    }
    const kind = (existing?.kind ?? (code.startsWith("1") ? "receita" : "despesa")) as "receita" | "despesa";
    const sellsItems = (v.sellsItems as boolean | undefined) ?? existing?.sellsItems ?? false;
    const donation = (v.donation as boolean | undefined) ?? existing?.donation ?? false;
    if (kind === "despesa" && sellsItems) errors.push("só rubricas de receita vendem itens");
    if (kind === "despesa" && donation) errors.push("só rubricas de receita são de doação");
    if (errors.length) {
      plan.rows.push(errorRow(row, label || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(code, row.line);
    const name = str(v, "name") ?? existing!.name;
    const node = {
      name,
      ledgerCode: str(v, "ledgerCode") ?? existing?.ledgerCode ?? null,
      active: (v.active as boolean | undefined) ?? existing?.active ?? true,
      sellsItems,
      donation,
    };
    if (!existing) {
      // Posição entre as irmãs pelo último número do código (a simples transferência é a posição 0).
      const siblings = ctx.financeCategories.filter((category) => category.parentId === parent!.id && parent!.id);
      const hasTransfer = siblings.some((category) => category.transfer);
      // Criada inativa: vale para os lançamentos do envio e fica inativa no fim (import_finish_inactive).
      const created: CategoryRef = {
        code,
        name,
        kind,
        active: true,
        parentId: parent!.id ?? null,
        ledgerCode: node.ledgerCode,
        sellsItems,
        donation,
      };
      ctx.financeCategories.push(created);
      plan.rows.push({
        line: row.line,
        action: "nova",
        label: `${code} ${name}`,
        changes: [{ field: "tipo", before: "", after: kind }],
        errors: [],
        warnings: [],
      });
      plan.payload.push({
        line: row.line,
        key: `n:${code}`,
        parent: parent!.id ?? `n:${parentCode}`,
        position: hasTransfer ? segment : segment - 1,
        ...node,
      });
      continue;
    }
    const changes: Change[] = [];
    const compare = compareInto(changes);
    compare("rubrica", existing.name, str(v, "name"));
    compare("conta contábil", existing.ledgerCode ?? "", str(v, "ledgerCode"));
    compare("venda de itens", yesNo(!!existing.sellsItems), v.sellsItems === undefined ? undefined : yesNo(sellsItems));
    compare("doação", yesNo(!!existing.donation), v.donation === undefined ? undefined : yesNo(donation));
    compare("ativa", yesNo(existing.active), v.active === undefined ? undefined : yesNo(node.active));
    const action: RowAction = changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label: `${code} ${existing.name}`, changes, errors: [], warnings: [] });
    if (action === "atualiza") {
      Object.assign(existing, { name, ledgerCode: node.ledgerCode, active: node.active, sellsItems, donation });
      plan.payload.push({
        line: row.line,
        key: `e:${existing.id}`,
        id: existing.id,
        parent: existing.parentId,
        position: existing.position ?? 0,
        ...node,
      });
    }
  }
  return plan;
}

// contas.csv e formas-pagamento.csv ---------------------------------------------------------------------------------

export function planAccounts(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const name = str(v, "name") ?? "";
    const key = nameKey(name);
    if (seen.has(key)) errors.push(`mesma conta da linha ${seen.get(key)}`);
    if (errors.length) {
      plan.rows.push(errorRow(row, name || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(key, row.line);
    const existing = ctx.state.finance.accounts.find((account) => nameKey(account.name) === key);
    const account = {
      name: existing?.name ?? name,
      kind: str(v, "kind") ?? existing?.kind ?? "corrente",
      bank: str(v, "bank") ?? existing?.bank ?? null,
      branch: str(v, "branch") ?? existing?.branch ?? null,
      number: str(v, "number") ?? existing?.number ?? null,
      openingBalance: (v.openingBalance as number | undefined) ?? existing?.openingBalance ?? 0,
      openingDate: str(v, "openingDate") ?? existing?.openingDate ?? null,
      ledgerCode: str(v, "ledgerCode") ?? existing?.ledgerCode ?? null,
      active: (v.active as boolean | undefined) ?? existing?.active ?? true,
    };
    ctx.financeAccounts.set(key, { name: account.name, active: existing ? account.active : true });
    if (!existing) {
      plan.rows.push({
        line: row.line,
        action: "nova",
        label: name,
        changes: [{ field: "tipo", before: "", after: showChoice(ACCOUNT_KIND_CHOICES, account.kind) }],
        errors: [],
        warnings: [],
      });
      plan.payload.push({ line: row.line, ...account });
      continue;
    }
    const changes: Change[] = [];
    const compare = compareInto(changes);
    compare(
      "tipo",
      showChoice(ACCOUNT_KIND_CHOICES, existing.kind),
      str(v, "kind") && showChoice(ACCOUNT_KIND_CHOICES, account.kind),
    );
    compare("banco", existing.bank ?? "", str(v, "bank"));
    compare("agência", existing.branch ?? "", str(v, "branch"));
    compare("número", existing.number ?? "", str(v, "number"));
    compare(
      "saldo inicial",
      money(existing.openingBalance ?? 0),
      v.openingBalance === undefined ? undefined : money(account.openingBalance),
    );
    compare("data do saldo", showDate(existing.openingDate), str(v, "openingDate") && showDate(account.openingDate));
    compare("conta contábil", existing.ledgerCode ?? "", str(v, "ledgerCode"));
    compare("ativa", yesNo(existing.active), v.active === undefined ? undefined : yesNo(account.active));
    const action: RowAction = changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label: existing.name, changes, errors: [], warnings: [] });
    if (action === "atualiza") plan.payload.push({ line: row.line, id: existing.id, ...account });
  }
  return plan;
}

export function planPaymentMethods(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const name = str(v, "name") ?? "";
    const key = nameKey(name);
    if (seen.has(key)) errors.push(`mesma forma da linha ${seen.get(key)}`);
    const accountName = str(v, "account");
    const account = accountName ? ctx.financeAccounts.get(nameKey(accountName)) : undefined;
    if (accountName && !account) errors.push(`conta "${accountName}" não existe (cadastre em contas.csv)`);
    if (errors.length) {
      plan.rows.push(errorRow(row, name || `linha ${row.line}`, errors));
      continue;
    }
    seen.set(key, row.line);
    const existing = ctx.state.finance.paymentMethods.find((method) => nameKey(method.name) === key);
    const method = {
      name: existing?.name ?? name,
      account: account?.name ?? existing?.defaultAccount ?? null,
      active: (v.active as boolean | undefined) ?? existing?.active ?? true,
    };
    ctx.financeMethods.set(key, { name: method.name, active: existing ? method.active : true });
    if (!existing) {
      plan.rows.push({
        line: row.line,
        action: "nova",
        label: name,
        changes: method.account ? [{ field: "conta padrão", before: "", after: method.account }] : [],
        errors: [],
        warnings: [],
      });
      plan.payload.push({ line: row.line, ...method });
      continue;
    }
    const changes: Change[] = [];
    const compare = compareInto(changes);
    compare("conta padrão", existing.defaultAccount ?? "", account?.name);
    compare("ativa", yesNo(existing.active), v.active === undefined ? undefined : yesNo(method.active));
    const action: RowAction = changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label: existing.name, changes, errors: [], warnings: [] });
    if (action === "atualiza") plan.payload.push({ line: row.line, id: existing.id, ...method });
  }
  return plan;
}

// mensalidades-config.csv ---------------------------------------------------------------------------------------------

export function planFeeConfig(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const fees = ctx.state.finance.fees;
  const seen = new Map<number, number>();
  let settingsDone = false;
  let registrationDone = false;
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const year = v.year as number | undefined;
    const hasRegistration =
      !registrationDone &&
      (v.registrationAmount !== undefined || str(v, "registrationExpense") || str(v, "registrationIncome"));
    const registrationExpense =
      hasRegistration && str(v, "registrationExpense")
        ? expenseCategory(ctx, str(v, "registrationExpense")!, errors)
        : undefined;
    const registrationIncome =
      hasRegistration && str(v, "registrationIncome")
        ? incomeCategory(ctx, str(v, "registrationIncome")!, errors)
        : undefined;
    if (year !== undefined && seen.has(year)) errors.push(`mesmo ano da linha ${seen.get(year)}`);
    const existing = fees?.years.find((entry) => entry.year === year);
    if (!existing && v.monthly === undefined) errors.push("valor mensal é obrigatório para criar o ano");
    const hasSettings = !settingsDone && (str(v, "dueRule") || v.dueDay !== undefined || str(v, "category"));
    const category = hasSettings && str(v, "category") ? incomeCategory(ctx, str(v, "category")!, errors) : undefined;
    const label = String(year ?? `linha ${row.line}`);
    if (errors.length || year === undefined) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(year, row.line);
    const settings = {
      year,
      monthly: (v.monthly as number | undefined) ?? existing!.monthly,
      annualDiscount: (v.annualDiscount as number | undefined) ?? existing?.annualDiscount ?? 0,
      annualDeadline: str(v, "annualDeadline") ?? existing?.annualDeadline ?? null,
      siblingDiscount: (v.siblingDiscount as number | undefined) ?? existing?.siblingDiscount ?? 0,
      siblingFrom: (v.siblingFrom as number | undefined) ?? existing?.siblingFrom ?? 2,
    };
    const changes: Change[] = [];
    const compare = compareInto(changes);
    if (existing) {
      compare("valor mensal", money(existing.monthly), v.monthly === undefined ? undefined : money(settings.monthly));
      compare(
        "desconto anual",
        percent(existing.annualDiscount),
        v.annualDiscount === undefined ? undefined : percent(settings.annualDiscount),
      );
      compare(
        "prazo do anual",
        showDate(existing.annualDeadline),
        str(v, "annualDeadline") && showDate(settings.annualDeadline),
      );
      compare(
        "desconto irmãos",
        percent(existing.siblingDiscount),
        v.siblingDiscount === undefined ? undefined : percent(settings.siblingDiscount),
      );
      compare(
        "irmão a partir de",
        String(existing.siblingFrom),
        v.siblingFrom === undefined ? undefined : String(settings.siblingFrom),
      );
    } else changes.push({ field: "valor mensal", before: "", after: money(settings.monthly) });
    const payload: Record<string, unknown> = { line: row.line, ...settings };
    if (hasSettings) {
      settingsDone = true;
      const current = fees?.settings;
      const dueRule = str(v, "dueRule") ?? current?.dueRule ?? "dia_fixo";
      const dueDay = (v.dueDay as number | undefined) ?? current?.dueDay ?? 10;
      const categoryId = category ? category.id : current?.categoryId;
      const currentCategory = ctx.financeCategories.find((entry) => entry.id && entry.id === current?.categoryId);
      const settingsChanges: Change[] = [];
      const compareSettings = compareInto(settingsChanges);
      compareSettings(
        "vencimento",
        current ? showChoice(FEE_DUE_RULE_CHOICES, current.dueRule) : "",
        str(v, "dueRule") && showChoice(FEE_DUE_RULE_CHOICES, dueRule),
      );
      compareSettings(
        "dia",
        current ? String(current.dueDay) : "",
        v.dueDay === undefined ? undefined : String(dueDay),
      );
      compareSettings(
        "rubrica",
        currentCategory ? categoryLabel(currentCategory) : "",
        category ? categoryLabel(category) : undefined,
      );
      if (settingsChanges.length) {
        changes.push(...settingsChanges);
        payload.settings = {
          dueRule,
          dueDay,
          ...(category ? categoryPayload(category) : { category_id: categoryId ?? null }),
        };
      }
    }
    if (hasRegistration) {
      registrationDone = true;
      const current = ctx.state.finance.fees?.registration;
      const name = (id: string | null | undefined) => {
        const found = ctx.financeCategories.find((entry) => entry.id && entry.id === id);
        return found ? categoryLabel(found) : "";
      };
      const amount = (v.registrationAmount as number | undefined) ?? current?.amount ?? null;
      const registrationChanges: Change[] = [];
      const compareRegistration = compareInto(registrationChanges);
      compareRegistration(
        "registro valor",
        current?.amount != null ? money(current.amount) : "",
        v.registrationAmount === undefined ? undefined : money(amount!),
      );
      compareRegistration(
        "registro rubrica despesa",
        name(current?.expenseCategoryId),
        registrationExpense && categoryLabel(registrationExpense),
      );
      compareRegistration(
        "registro rubrica receita",
        name(current?.incomeCategoryId),
        registrationIncome && categoryLabel(registrationIncome),
      );
      if (registrationChanges.length) {
        changes.push(...registrationChanges);
        payload.registration = {
          amount,
          ...(registrationExpense
            ? categoryPayload(registrationExpense, "expense")
            : { expense_id: current?.expenseCategoryId ?? null }),
          ...(registrationIncome
            ? categoryPayload(registrationIncome, "income")
            : { income_id: current?.incomeCategoryId ?? null }),
        };
      }
    }
    const action: RowAction = !existing ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual") plan.payload.push(payload);
  }
  return plan;
}

// mensalidades-associados.csv -----------------------------------------------------------------------------------------

export function planFeePeople(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const fees = ctx.state.finance.fees;
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const person = citedPerson(ctx, v, errors);
    const year = v.year as number | undefined;
    if (v.price !== undefined && !str(v, "priceReason")) errors.push("informe o motivo do preço individual");
    if (v.price === undefined && str(v, "priceReason")) errors.push("motivo do preço sem preço individual");
    const key = person ? `${ctx.personKey(person)}|${year}` : "";
    if (key && seen.has(key)) errors.push(`mesma pessoa e ano da linha ${seen.get(key)}`);
    const label = `${str(v, "person") ?? ""} · ${year ?? ""}`;
    if (errors.length || !person || year === undefined) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const id = person.id;
    const price = id ? fees?.prices.find((entry) => entry.associateId === id && entry.year === year) : undefined;
    const exemption = id
      ? fees?.exemptions.find((entry) => entry.associateId === id && entry.year === year)
      : undefined;
    const pays = !!id && !!fees?.adultPayers.some((entry) => entry.associateId === id && entry.year === year);
    const changes: Change[] = [];
    const compare = compareInto(changes);
    const payload: Record<string, unknown> = { line: row.line, ...personPayload(person), year };
    const priceText = (cents: number, reason: string) => `${money(cents)} (${reason})`;
    if (v.price !== undefined) {
      const after = priceText(v.price as number, str(v, "priceReason")!);
      compare("preço individual", price ? priceText(price.monthly, price.reason) : "", after);
      if (!price || price.monthly !== v.price || price.reason !== str(v, "priceReason")) {
        payload.price = v.price;
        payload.priceReason = str(v, "priceReason");
      }
    }
    if (str(v, "exemption")) {
      compare("isenção", exemption?.reason ?? "", str(v, "exemption"));
      if (exemption?.reason !== str(v, "exemption")) payload.exemption = str(v, "exemption");
    }
    if (typeof v.adultPays === "boolean") {
      compare("adulto paga", yesNo(pays), yesNo(v.adultPays));
      if (pays !== v.adultPays) payload.adultPays = v.adultPays;
    }
    const action: RowAction = changes.length ? (price || exemption || pays ? "atualiza" : "nova") : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual") plan.payload.push(payload);
  }
  return plan;
}

// mensalidades.csv ----------------------------------------------------------------------------------------------------

export function planFeeRecords(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const records = ctx.state.finance.fees?.records ?? [];
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const person = citedPerson(ctx, v, errors);
    const year = v.year as number | undefined;
    const month = v.month as number | undefined;
    const monthKey = year && month ? `${year}-${String(month).padStart(2, "0")}-01` : "";
    const key = person ? `${ctx.personKey(person)}|${monthKey}` : "";
    if (key && seen.has(key)) errors.push(`mesmo mês da linha ${seen.get(key)}`);
    const label = `${str(v, "person") ?? ""} · ${month ?? ""}/${year ?? ""}`;
    if (errors.length || !person || !monthKey) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    ctx.feeMonths.add(key);
    const status = str(v, "status")!;
    const existing = person.id
      ? records.find((entry) => entry.associateId === person.id && entry.year === year && entry.month === month)
      : undefined;
    const changes: Change[] = [];
    const compare = compareInto(changes);
    // Mês com dívida aparece como não pago na exportação (o pagamento vem dos rateios).
    const before = existing ? (existing.debtId ? "nao_pago" : existing.status) : "";
    compare("situação", before && showChoice(FEE_STATUS_CHOICES, before), showChoice(FEE_STATUS_CHOICES, status));
    compare("observação", existing?.note ?? "", str(v, "note"));
    const action: RowAction = !existing ? "nova" : changes.length ? "atualiza" : "igual";
    const warnings =
      existing?.debtId && status !== "nao_pago" && existing.status !== status
        ? ["o mês tem dívida: a situação muda só se a dívida não tiver pagamento"]
        : [];
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        ...personPayload(person),
        year,
        month,
        status: existing?.debtId && status === "nao_pago" ? existing.status : status,
        note: str(v, "note") ?? existing?.note ?? null,
      });
  }
  return plan;
}

// dividas.csv ---------------------------------------------------------------------------------------------------------

const debtSignature = (associate: string, date: string, category: string, amount: number, description: string) =>
  [associate, date, category, amount, nameKey(description)].join("|");

export function planDebts(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const finance = ctx.state.finance;
  const debts = finance.debts ?? [];
  const byId = new Map(debts.map((debt) => [debt.id, debt]));
  const remaining = new Map<string, StateDebt[]>();
  for (const debt of debts) {
    const key = debtSignature(debt.associateId, debt.date, debt.categoryId, debt.amount, debt.description);
    remaining.set(key, [...(remaining.get(key) ?? []), debt]);
  }
  const agreements = { ...(finance.agreements ?? {}) };
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const warnings: string[] = [];
    const person = citedPerson(ctx, v, errors);
    const category = str(v, "category") ? incomeCategory(ctx, str(v, "category")!, errors) : undefined;
    const amount = v.amount as number | undefined;
    if (amount === 0) errors.push("valor zero");
    const date = str(v, "date") ?? "";
    const feeMonth = str(v, "feeMonth");
    const label = `${str(v, "person") ?? ""} · ${str(v, "description") ?? ""} · ${amount === undefined ? "" : money(amount)}`;
    if (feeMonth && person && !ctx.feeMonths.has(`${ctx.personKey(person)}|${feeMonth}`))
      errors.push(`mensalidade ${showDate(feeMonth).slice(3)} não está marcada (mensalidades.csv)`);
    if (errors.length || !person || !category || amount === undefined) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    const id = str(v, "id");
    let existing = id ? byId.get(id) : undefined;
    if (!existing && feeMonth && person.id)
      existing = debts.find((debt) => debt.associateId === person.id && debt.feeMonth === feeMonth);
    if (!existing && person.id && category.id) {
      const candidates = remaining.get(debtSignature(person.id, date, category.id, amount, str(v, "description")!));
      existing = candidates?.shift();
      if (existing && id)
        warnings.push("o id do arquivo não está no app: a dívida foi achada pela data, rubrica e valor");
    }
    const agreement = str(v, "agreement");
    const agreementKey = ctx.personKey(person);
    const changes: Change[] = [];
    let agreementChanged = false;
    if (agreement && agreements[agreementKey] !== agreement) {
      changes.push({ field: "acordo", before: agreements[agreementKey] ?? "", after: agreement });
      agreements[agreementKey] = agreement;
      agreementChanged = true;
    }
    const base = { line: row.line, ...personPayload(person), ...(agreementChanged ? { agreement } : {}) };
    if (existing) {
      ctx.debtIds.add(existing.id);
      if (id && existing.id !== id) ctx.debtIds.add(id);
      plan.rows.push({
        line: row.line,
        action: changes.length ? "atualiza" : "igual",
        label,
        changes,
        errors: [],
        warnings,
      });
      if (agreementChanged) plan.payload.push({ ...base, existing: existing.id });
      continue;
    }
    if (id) ctx.debtIds.add(id);
    plan.rows.push({
      line: row.line,
      action: "nova",
      label,
      changes: [
        { field: "dívida", before: "", after: `${showDate(date)} · ${categoryLabel(category)} · ${money(amount)}` },
        ...changes,
      ],
      errors: [],
      warnings,
    });
    plan.payload.push({
      ...base,
      ...(id ? { presetId: id } : {}),
      date,
      ...categoryPayload(category),
      amount,
      description: str(v, "description"),
      ...(feeMonth ? { feeMonth } : {}),
    });
  }
  return plan;
}

// lojinha-vendas.csv --------------------------------------------------------------------------------------------------

export function planSaleItems(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const finance = ctx.state.finance;
  const signature = (item: Pick<StateSaleItem, "split" | "material" | "variant" | "quantity" | "price">) =>
    [item.split ?? "", nameKey(item.material), nameKey(item.variant ?? ""), item.quantity, item.price].join("|");
  const sold = new Map<string, string[]>();
  for (const item of finance.sales ?? []) {
    const owner = (item.entryId ?? item.debtId)!;
    sold.set(owner, [...(sold.get(owner) ?? []), signature(item)]);
  }
  const withItems = new Set(sold.keys());
  const rows = file.rows.map((row) => {
    const v = row.values;
    const errors = [...row.errors];
    const entryId = str(v, "entryId");
    const debtId = str(v, "debtId");
    const owner = entryId ?? debtId;
    if (!entryId === !debtId) errors.push("informe o lançamento id ou a dívida id (só um)");
    if (debtId && v.split !== undefined) errors.push("rateio só vale com lançamento id");
    if (entryId && !finance.entries.some((entry) => entry.id === entryId) && !ctx.entryIds.has(entryId))
      errors.push("lançamento não encontrado (envie lancamentos.csv junto)");
    if (debtId && !ctx.debtIds.has(debtId)) errors.push("dívida não encontrada (envie dividas.csv junto)");
    return { row, v, errors, entryId, debtId, owner };
  });
  // a venda entra inteira ou não entra: os itens de uma rubrica somam o valor dela
  const broken = new Set(rows.flatMap((item) => (item.errors.length && item.owner ? [item.owner] : [])));
  for (const { row, v, errors, entryId, debtId, owner } of rows) {
    const material = str(v, "material") ?? "";
    const variant = str(v, "variant") ?? null;
    const quantity = v.quantity as number | undefined;
    const price = v.price as number | undefined;
    const label = `${quantity ?? ""} × ${[material, variant].filter(Boolean).join(" · ")}`;
    if (!errors.length && owner && broken.has(owner)) errors.push("outra linha da mesma venda tem erro");
    if (errors.length || !owner || quantity === undefined || price === undefined) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    const split = entryId ? ((v.split as number | undefined) ?? 1) : null;
    if (withItems.has(owner)) {
      const left = sold.get(owner)!;
      const at = left.indexOf(signature({ split, material, variant, quantity, price }));
      if (at >= 0) left.splice(at, 1);
      plan.rows.push({
        line: row.line,
        action: "igual",
        label,
        changes: [],
        errors: [],
        warnings: at >= 0 ? [] : ["a venda já tem itens no app: não muda"],
      });
      continue;
    }
    plan.rows.push({
      line: row.line,
      action: "nova",
      label,
      changes: [{ field: "item", before: "", after: `${label} a ${money(price)}` }],
      errors: [],
      warnings: [],
    });
    plan.payload.push({
      line: row.line,
      ...(entryId ? { entryId, split } : { debtId }),
      material,
      location: str(v, "location"),
      ...(variant ? { variant } : {}),
      ...(str(v, "condition") ? { condition: str(v, "condition") } : {}),
      ...(str(v, "expires") ? { expires: str(v, "expires") } : {}),
      ...(v.unitValue !== undefined ? { unitValue: v.unitValue } : {}),
      quantity,
      price,
    });
  }
  return plan;
}
