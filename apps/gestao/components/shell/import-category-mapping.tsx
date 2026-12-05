import { useId } from "react";
import { Label } from "@geas/ui/components/label";
import { OptionCombobox } from "@geas/ui/components/option-controls";
import { findCategory } from "@/lib/import/plan";
import type { ReadFile } from "@/lib/import/read";
import type { StateCategory } from "@/lib/import/state";
import { nameKey } from "@/lib/import/values";

const categoryLabel = ({ code, name }: StateCategory) => [code, name].filter(Boolean).join(" · ");

export function ImportCategoryMapping({
  file,
  categories,
  choices,
  disabled,
  onChange,
}: {
  file: ReadFile;
  categories: StateCategory[];
  choices: Record<string, string>;
  disabled: boolean;
  onChange: (key: string, id: string) => void;
}) {
  const id = useId();
  const sources = new Map<string, { label: string; count: number }>();
  for (const { values } of file.rows) {
    if (typeof values.category !== "string") continue;
    const key = nameKey(values.category);
    const source = sources.get(key);
    if (source) source.count++;
    else sources.set(key, { label: values.category, count: 1 });
  }
  if (!sources.size) return null;

  const options = categories
    .filter(({ active, kind }) => active && kind)
    .map((category) => ({
      value: category.id,
      label: `${categoryLabel(category)} (${category.kind})`,
    }));
  const rows = [...sources].map(([key, source]) => {
    const match = findCategory(categories, source.label);
    const category = match.category?.active && match.category.kind ? match.category : undefined;
    return { key, ...source, category, warning: match.warning ?? match.error };
  });
  rows.sort((a, b) => Number(!!a.category) - Number(!!b.category) || a.label.localeCompare(b.label, "pt-BR"));

  return (
    <details className="rounded-md border" open>
      <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">Mapear rubricas do CSV</summary>
      <p className="m-0 px-3 pb-2 text-xs text-muted-foreground">
        Escolha uma rubrica do sistema para aplicar a todos os rateios com a mesma rubrica de origem. A rubrica
        escolhida define se o valor entra como receita ou despesa.
      </p>
      {rows.map(({ key, label, count, category, warning }, index) => {
        const fieldId = `${id}-${index}`;
        const selected = Object.hasOwn(choices, key) ? choices[key]! : "";
        return (
          <div key={key} className="grid gap-2 border-t px-3 py-2 sm:grid-cols-2 sm:items-center">
            <div className="grid gap-0.5">
              <Label htmlFor={fieldId}>
                <span className="sr-only">Rubrica do sistema para </span>
                {label}
              </Label>
              <span className="text-xs text-muted-foreground">
                {count} {count === 1 ? "rateio" : "rateios"} ·{" "}
                {category ? `Correspondência automática: ${categoryLabel(category)}` : "Escolha uma rubrica ativa"}
              </span>
              {!selected && warning && <span className="text-xs text-warning">{warning}</span>}
            </div>
            <OptionCombobox
              id={fieldId}
              options={options}
              value={selected}
              placeholder={category ? "Escolher outra rubrica" : "Buscar rubrica ativa…"}
              disabled={disabled}
              onValueChange={(value) => onChange(key, value)}
            />
          </div>
        );
      })}
    </details>
  );
}
