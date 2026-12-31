"use client";

import { Field, MultiPicker, searchKey } from "@/components/tasks/fields";
import { indicatorLabel } from "@/lib/tasks/group-plan";
import { originNameIssue } from "@/lib/tasks/labels";
import { ORIGIN_NAME_MAX, originRef, type TaskOrigin } from "@/lib/tasks/model";

export type OriginChoices = { names: string[]; indicators: { code: string; merged: string[]; text: string }[] };

/**
 * De onde a ação surgiu: indicadores (pelo código ou pelas palavras da pergunta) e outros nomes. Um nome novo é só digitar:
 * enquanto alguma ação o usar, ele volta como sugestão nas outras.
 */
export function OriginField({
  id,
  choices,
  value,
  className,
}: {
  id: string;
  choices: OriginChoices;
  value: TaskOrigin[];
  className?: string;
}) {
  const known = new Set(choices.indicators.map((i) => i.code));
  const own = value.flatMap((o) => (o.kind === "outra" ? [o.name] : []));
  const names = [...choices.names, ...own.filter((name) => !choices.names.includes(name))];
  const taken = new Set(names.map(searchKey));
  const options = [
    ...names.map((name) => ({ value: `n:${name}`, label: name })),
    ...choices.indicators.map((i) => ({
      value: `i:${i.code}`,
      label: indicatorLabel(i.code, i.merged),
      detail: i.text,
    })),
    // indicador aposentado que a ação já tem
    ...value.flatMap((o) =>
      o.kind === "indicador" && !known.has(o.code)
        ? [{ value: originRef(o), label: indicatorLabel(o.code, o.merged) }]
        : [],
    ),
  ];
  return (
    <Field
      id={id}
      name="origins"
      label="Origem"
      hint="Indicador (código ou palavras da pergunta) ou outra origem, como Calendário. Para usar uma nova, digite o nome."
      className={className}
    >
      <MultiPicker
        id={id}
        name="origins"
        options={options}
        defaultValue={value.map(originRef)}
        placeholder="Buscar indicador ou digitar a origem…"
        twoLines
        create={(query) =>
          query.length < 2 || query.length > ORIGIN_NAME_MAX || originNameIssue(query) || taken.has(searchKey(query))
            ? null
            : { value: `n:${query}`, label: `Usar “${query}”`, chip: query }
        }
      />
    </Field>
  );
}
