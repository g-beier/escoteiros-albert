"use client";

import { Label } from "@geas/ui/components/label";
import { MoneyInput } from "@geas/ui/components/money-input";
import { SectionBody, SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { CategoryPicker } from "@/components/finance/entries/category-picker";
import type { CategoryItem } from "@/lib/finance/categories";

export type RegistrationSettingsDraft = { amount: string; provisionalAmount: string; expense: string; income: string };

export function RegistrationSettingsFields({
  draft,
  onChange,
  categories,
}: {
  draft: RegistrationSettingsDraft;
  onChange: (draft: RegistrationSettingsDraft) => void;
  categories: CategoryItem[];
}) {
  return (
    <SectionCard aria-labelledby="registration-settings-title">
      <SectionHeader
        title="Registro escoteiro"
        titleId="registration-settings-title"
        description="O Gestão sugere os valores no assistente de inscrição e nos lançamentos de registro."
      />
      <SectionBody>
        <div className="grid items-end gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="registration-amount">Valor do registro definitivo e da renovação</Label>
            <MoneyInput
              id="registration-amount"
              name="amount"
              value={draft.amount}
              onValueChange={(amount) => onChange({ ...draft, amount })}
            />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="registration-provisional-amount">Valor do registro provisório</Label>
            <MoneyInput
              id="registration-provisional-amount"
              name="provisionalAmount"
              value={draft.provisionalAmount}
              onValueChange={(provisionalAmount) => onChange({ ...draft, provisionalAmount })}
            />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="registration-income">Rubrica para receber pagamentos e anotar dívidas</Label>
            <input type="hidden" name="incomeCategoryId" value={draft.income} />
            <CategoryPicker
              id="registration-income"
              value={draft.income}
              onChange={(income) => onChange({ ...draft, income })}
              categories={categories.filter((c) => c.kind === "receita")}
              preferredKind="receita"
              usedIds={draft.income ? [draft.income] : []}
              placeholder="Buscar rubrica…"
            />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="registration-expense">Rubrica para pagar a renovação</Label>
            <input type="hidden" name="expenseCategoryId" value={draft.expense} />
            <CategoryPicker
              id="registration-expense"
              value={draft.expense}
              onChange={(expense) => onChange({ ...draft, expense })}
              categories={categories.filter((c) => c.kind === "despesa")}
              preferredKind="despesa"
              usedIds={draft.expense ? [draft.expense] : []}
              placeholder="Buscar rubrica…"
            />
          </div>
        </div>
        <p className="m-0 text-xs text-muted-foreground">
          Você pode deixar campos em branco e preenchê-los na hora de lançar.
        </p>
      </SectionBody>
    </SectionCard>
  );
}
