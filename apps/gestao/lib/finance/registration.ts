import type { CategoryItem } from "./categories";

export type RegistrationSettings = {
  amountCents: number | null;
  provisionalAmountCents: number | null;
  expenseCategoryId: string | null;
  incomeCategoryId: string | null;
};

export type RegistrationDraft = {
  associateId: string;
  categoryId: string;
  amountCents: number | null;
  description: string;
};

export function registrationDraft(
  associateId: string,
  direction: "entrada" | "saida",
  settings: RegistrationSettings,
  categories: CategoryItem[],
): RegistrationDraft {
  const income = direction === "entrada";
  const id = income ? settings.incomeCategoryId : settings.expenseCategoryId;
  const kind = income ? "receita" : "despesa";
  const category = categories.find((c) => c.id === id && c.active && c.kind === kind && c.parent_id);
  return {
    associateId,
    categoryId: category?.id ?? "",
    amountCents: settings.amountCents,
    description: "Registro escoteiro",
  };
}
