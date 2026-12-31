"use client";

import { useActionState, useState } from "react";
import { saveBillingSettings, type BillingSettingsState } from "@/app/(financeiro)/financeiro/mensalidades/actions";
import { CategoryPicker } from "@/components/finance/entries/category-picker";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionBody, SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { MoneyInput } from "@geas/ui/components/money-input";
import { Label } from "@geas/ui/components/label";
import { FormFooter } from "@geas/ui/components/form-footer";
import { ActionForm } from "@geas/ui/components/action-form";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import type { CategoryItem } from "@/lib/finance/categories";
import type { RegistrationSettings } from "@/lib/finance/registration";
import { centsToInput, dateBR, money } from "@/lib/format";
import { parseMoneyToCents } from "@/lib/money";
import {
  annualAmounts,
  dueDate,
  FEE_MONTH_LABELS,
  FEE_MONTHS,
  type DueRule,
  type FeePrice,
  type FeeSettings,
} from "@/lib/finance/fees";
import { RegistrationSettingsFields, type RegistrationSettingsDraft } from "./registration-settings-form";

const ruleOptions = [
  { value: "dia_fixo", label: "Dia fixo do mês" },
  { value: "dia_util", label: "Dia útil do mês" },
  { value: "fim_do_mes", label: "Último dia do mês" },
];

type YearDraft = { monthly: string; discount: string; deadline: string; siblingDiscount: string; siblingFrom: string };

function yearDraft(year: number, price?: FeePrice): YearDraft {
  return {
    monthly: price ? centsToInput(price.monthlyCents) : "",
    discount: price ? String(price.discountPct).replace(".", ",") : "0",
    deadline: price ? (price.deadline ?? "") : `${year}-03-31`,
    siblingDiscount: String(price?.siblingDiscountPct ?? 0).replace(".", ","),
    siblingFrom: String(price?.siblingDiscountFrom ?? 2),
  };
}

const SIBLING_FROM_OPTIONS = [2, 3, 4, 5].map((n) => ({ value: String(n), label: `A partir do ${n}º irmão` }));

function registrationDraft(settings: RegistrationSettings): RegistrationSettingsDraft {
  return {
    amount: settings.amountCents === null ? "" : centsToInput(settings.amountCents),
    provisionalAmount: settings.provisionalAmountCents === null ? "" : centsToInput(settings.provisionalAmountCents),
    expense: settings.expenseCategoryId ?? "",
    income: settings.incomeCategoryId ?? "",
  };
}

export function BillingSettingsForm({
  settings,
  categories,
  prices,
  registration,
  currentYear,
}: {
  settings: FeeSettings;
  categories: CategoryItem[];
  prices: Record<number, FeePrice>;
  registration: RegistrationSettings;
  currentYear: number;
}) {
  const [rule, setRule] = useState(settings.dueRule);
  const [day, setDay] = useState(String(settings.dueDay));
  const [categoryId, setCategoryId] = useState(settings.categoryId ?? "");
  const [reg, setReg] = useState(() => registrationDraft(registration));
  const [year, setYear] = useState(currentYear);
  const [drafts, setDrafts] = useState<Record<number, YearDraft>>({});
  const [state, action, pending] = useActionState(async (previous: BillingSettingsState, data: FormData) => {
    const result = await saveBillingSettings(previous, data);
    if (result.editYear) setYear(result.editYear);
    if (result.success) setDrafts({});
    return result;
  }, {});
  useActionToast(state);

  const years = [...new Set([currentYear - 1, currentYear, currentYear + 1, ...Object.keys(prices).map(Number)])].sort(
    (a, b) => b - a,
  );
  const annual = drafts[year] ?? yearDraft(year, prices[year]);
  const updateAnnual = (patch: Partial<YearDraft>) =>
    setDrafts((previous) => ({ ...previous, [year]: { ...annual, ...patch } }));
  const editedYears = Object.entries(drafts).flatMap(([key, draft]) => {
    const editedYear = Number(key);
    const original = yearDraft(editedYear, prices[editedYear]);
    return draft.monthly !== original.monthly ||
      draft.discount !== original.discount ||
      draft.deadline !== original.deadline ||
      draft.siblingDiscount !== original.siblingDiscount ||
      draft.siblingFrom !== original.siblingFrom
      ? [{ year: editedYear, ...draft }]
      : [];
  });
  const dayNumber = rule === "fim_do_mes" ? 10 : Number(day);
  const maxDay = rule === "dia_util" ? 20 : 28;
  const validDay = Number.isInteger(dayNumber) && dayNumber >= 1 && dayNumber <= maxDay;
  const feesChanged =
    rule !== settings.dueRule || dayNumber !== settings.dueDay || categoryId !== (settings.categoryId ?? "");
  const originalReg = registrationDraft(registration);
  const registrationChanged =
    reg.amount !== originalReg.amount ||
    reg.provisionalAmount !== originalReg.provisionalAmount ||
    reg.expense !== originalReg.expense ||
    reg.income !== originalReg.income;
  const dirty = feesChanged || registrationChanged || editedYears.length > 0;

  const monthlyCents = parseMoneyToCents(annual.monthly);
  const discountPct = Number(annual.discount.replace(",", ".")) || 0;
  const siblingPct = Number(annual.siblingDiscount.replace(",", ".")) || 0;
  // anuidade do irmão com desconto: as 10 mensalidades com o desconto de irmão e, sobre elas, o desconto do integral
  const siblingMonthly =
    monthlyCents && monthlyCents > 0 && siblingPct > 0 ? Math.round((monthlyCents * (100 - siblingPct)) / 100) : null;
  const siblingYear =
    siblingMonthly !== null
      ? {
          monthly: siblingMonthly,
          ...annualAmounts({ monthlyCents: siblingMonthly, discountPct, deadline: annual.deadline || null }),
        }
      : null;
  const preview =
    monthlyCents && monthlyCents > 0
      ? annualAmounts({ monthlyCents, discountPct, deadline: annual.deadline || null })
      : null;

  return (
    <ActionForm action={action} result={state} className="grid gap-4">
      <input type="hidden" name="saveFees" value={feesChanged ? "1" : "0"} />
      <input type="hidden" name="saveRegistration" value={registrationChanged ? "1" : "0"} />
      <input type="hidden" name="yearDrafts" value={JSON.stringify(editedYears)} />
      <fieldset disabled={pending} className="m-0 grid min-w-0 gap-4 border-0 p-0">
        <legend className="sr-only">Configurações de mensalidade e registro</legend>
        <SectionCard aria-labelledby="fee-settings-title">
          <SectionHeader title="Vencimento e rubrica da mensalidade" titleId="fee-settings-title" />
          <SectionBody>
            <input type="hidden" name="dueRule" value={rule} />
            <input type="hidden" name="categoryId" value={categoryId} />
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(8rem,0.55fr)_minmax(0,1.4fr)]">
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="fee-rule">Regra de vencimento</Label>
                <OptionSelect
                  id="fee-rule"
                  value={rule}
                  onValueChange={(value) => setRule(value as DueRule)}
                  options={ruleOptions}
                />
              </div>
              {rule !== "fim_do_mes" ? (
                <div className="grid min-w-0 gap-1.5">
                  <Label htmlFor="fee-day">{rule === "dia_util" ? "Dia útil (1 a 20)" : "Dia do mês (1 a 28)"}</Label>
                  <Input
                    id="fee-day"
                    name="dueDay"
                    type="number"
                    min={1}
                    max={maxDay}
                    value={day}
                    onChange={(event) => setDay(event.target.value)}
                    className="num"
                    required
                    aria-invalid={!validDay || undefined}
                  />
                </div>
              ) : (
                <input type="hidden" name="dueDay" value="10" />
              )}
              <div className="grid min-w-0 gap-1.5 sm:col-span-2 lg:col-span-1 lg:col-start-3">
                <Label htmlFor="fee-category">Rubrica de mensalidade</Label>
                <CategoryPicker
                  id="fee-category"
                  value={categoryId}
                  onChange={setCategoryId}
                  categories={categories}
                  preferredKind="receita"
                  usedIds={[]}
                  placeholder="Buscar rubrica…"
                />
              </div>
            </div>
            <p className="m-0 text-xs text-muted-foreground">
              {categoryId
                ? "A grade sugere pagamentos a partir de rateios vinculados a um associado nesta rubrica ou em suas subrubricas."
                : "Escolha uma rubrica para a grade sugerir pagamentos de mensalidade."}
            </p>
            {validDay && (
              <div className="grid gap-1 rounded-md bg-muted px-3 py-2 text-xs">
                <span className="font-medium">Vencimentos de {currentYear}</span>
                <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
                  {FEE_MONTHS.map((month) => (
                    <li key={month} className="num">
                      {FEE_MONTH_LABELS[month]}{" "}
                      {dateBR(dueDate(currentYear, month, { dueRule: rule, dueDay: dayNumber })).slice(0, 5)}
                    </li>
                  ))}
                </ul>
                {rule === "dia_util" && (
                  <p className="m-0 text-muted-foreground">
                    A contagem considera segunda a sexta e exclui feriados nacionais, Carnaval, Sexta-feira Santa e
                    Corpus Christi.
                  </p>
                )}
              </div>
            )}
          </SectionBody>
        </SectionCard>

        <SectionCard aria-labelledby="fee-year-title">
          <SectionHeader
            title="Valor e desconto por ano"
            titleId="fee-year-title"
            description="As mensalidades vão de março a dezembro. O desconto do integral vale para quem paga as 10 de uma vez até a data escolhida. Adultos são isentos por padrão; quem quiser pagar é marcado no menu da linha, na grade."
          />
          <SectionBody>
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="fee-year">Ano</Label>
                <OptionSelect
                  id="fee-year"
                  value={String(year)}
                  onValueChange={(value) => setYear(Number(value))}
                  options={years.map((y) => ({
                    value: String(y),
                    label: prices[y] ? String(y) : `${y} (sem valor definido)`,
                  }))}
                />
              </div>
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="fee-monthly">Valor mensal</Label>
                <MoneyInput
                  id="fee-monthly"
                  name="monthly"
                  value={annual.monthly}
                  onValueChange={(monthly) => updateAnnual({ monthly })}
                />
              </div>
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="fee-discount">Desconto no pagamento integral (%)</Label>
                <Input
                  id="fee-discount"
                  name="discount"
                  inputMode="decimal"
                  value={annual.discount}
                  onChange={(event) => updateAnnual({ discount: event.target.value })}
                  className="num"
                />
              </div>
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="fee-deadline">Prazo para o desconto</Label>
                <Input
                  id="fee-deadline"
                  name="deadline"
                  type="date"
                  value={annual.deadline}
                  onChange={(event) => updateAnnual({ deadline: event.target.value })}
                  className="num"
                />
              </div>
            </div>
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="fee-sibling-discount">Desconto de irmãos (%)</Label>
                <Input
                  id="fee-sibling-discount"
                  name="siblingDiscount"
                  inputMode="decimal"
                  value={annual.siblingDiscount}
                  onChange={(event) => updateAnnual({ siblingDiscount: event.target.value })}
                  className="num"
                />
              </div>
              <div className="grid min-w-0 gap-1.5">
                <Label htmlFor="fee-sibling-from">Começa a contar</Label>
                <OptionSelect
                  id="fee-sibling-from"
                  value={annual.siblingFrom}
                  onValueChange={(siblingFrom) => updateAnnual({ siblingFrom })}
                  options={SIBLING_FROM_OPTIONS}
                />
              </div>
              <p className="m-0 text-xs text-muted-foreground sm:col-span-2">
                Irmãos são os jovens com o mesmo responsável financeiro, contados do mais velho para o mais novo (os
                isentos não contam). Um valor individual vale por cima do desconto.
              </p>
            </div>
            {preview && (
              <p className="m-0 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                Total sem desconto: <strong className="num text-foreground">{money(preview.full / 100)}</strong>
                {discountPct > 0 && annual.deadline && (
                  <>
                    {" "}
                    · com desconto até <span className="num">{dateBR(annual.deadline)}</span>:{" "}
                    <strong className="num text-success">{money(preview.discounted / 100)}</strong>
                  </>
                )}
                {siblingYear && (
                  <>
                    <br />
                    Irmão a partir do {annual.siblingFrom}º:{" "}
                    <strong className="num text-success">{money(siblingYear.monthly / 100)}</strong>/mês · ano{" "}
                    <strong className="num text-foreground">{money(siblingYear.full / 100)}</strong>
                    {discountPct > 0 && annual.deadline && (
                      <>
                        {" "}
                        · integral até <span className="num">{dateBR(annual.deadline)}</span>:{" "}
                        <strong className="num text-success">{money(siblingYear.discounted / 100)}</strong>
                      </>
                    )}
                  </>
                )}
              </p>
            )}
          </SectionBody>
        </SectionCard>

        <RegistrationSettingsFields draft={reg} onChange={setReg} categories={categories} />
      </fieldset>

      <FormFooter
        className="border-t pt-3"
        start={
          <span role="status" className="text-xs text-muted-foreground">
            {dirty && !pending ? "Alterações não salvas" : ""}
          </span>
        }
      >
        <Button type="submit" size="lg" disabled={!dirty || pending || !validDay}>
          {pending ? "Salvando…" : "Salvar alterações"}
        </Button>
      </FormFooter>
    </ActionForm>
  );
}
