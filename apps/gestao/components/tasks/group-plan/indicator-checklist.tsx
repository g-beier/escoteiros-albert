"use client";

import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { SearchField } from "@geas/ui/components/filter-bar";
import { useFieldError } from "@geas/ui/components/action-form";
import { cn } from "@geas/ui/lib/utils";
import { Field, searchKey } from "@/components/tasks/fields";
import { AREA_ICON } from "@/components/tasks/group-plan/area-index";
import { CodeLabel } from "@/components/tasks/group-plan/code-label";
import { INDICATOR_AREAS, indicatorLabel, type PlanIndicator } from "@/lib/tasks/group-plan";

/**
 * Indicadores do plano a que a meta se liga, com a pergunta inteira: os que já eram dela primeiro (a ordem é a da
 * abertura, marcar não tira a linha do lugar) e os outros por área. Na tela estreita, os outros abrem com um botão.
 */
export function IndicatorChecklist({
  id,
  name,
  indicators,
  defaultValue,
  className,
}: {
  id: string;
  name: string;
  indicators: PlanIndicator[];
  defaultValue: string[];
  className?: string;
}) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(defaultValue));
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const { clear } = useFieldError(name);
  const words = searchKey(q).split(/\s+/).filter(Boolean);
  const found = indicators.filter((item) => {
    const key = searchKey(`${indicatorLabel(item.code, item.merged)} ${item.text}`);
    return words.every((word) => key.includes(word));
  });
  const first = found.filter((item) => defaultValue.includes(item.code));
  const others = found.filter((item) => !defaultValue.includes(item.code));
  const toggle = (code: string, on: boolean) => {
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });
    clear();
  };
  const row = (item: PlanIndicator) => (
    <li key={item.code}>
      <label
        className={cn(
          "grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 px-3 py-2 text-sm leading-snug hover:bg-muted pointer-coarse:py-3",
          chosen.has(item.code) && "bg-brand-purple-soft hover:bg-brand-purple-soft",
        )}
      >
        <Checkbox
          className="mt-0.5"
          checked={chosen.has(item.code)}
          onCheckedChange={(on) => toggle(item.code, on === true)}
        />
        <span className="min-w-0">
          <span className="font-semibold">
            <CodeLabel code={item.code} merged={item.merged} />
          </span>
          <span className="block text-xs text-pretty">{item.text}</span>
        </span>
      </label>
    </li>
  );
  return (
    <Field
      id={id}
      name={name}
      label="Indicadores"
      aside={
        <span className="num text-xs text-muted-foreground" aria-live="polite">
          {chosen.size} {chosen.size === 1 ? "escolhido" : "escolhidos"}
        </span>
      }
      className={cn("min-w-0 grid-cols-[minmax(0,1fr)]", className)}
    >
      {[...chosen].map((code) => (
        <input key={code} type="hidden" name={name} value={code} />
      ))}
      <div className="flex min-h-0 flex-col overflow-clip rounded-md border border-input lg:relative lg:min-h-96">
        <div className="border-b p-2">
          <SearchField
            id={id}
            label="Buscar indicador do plano"
            placeholder="Buscar por código ou texto"
            className="min-w-0 sm:w-full"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            // Enter na busca não salva a meta
            onKeyDown={(event) => event.key === "Enter" && !event.ctrlKey && !event.metaKey && event.preventDefault()}
          />
        </div>
        <div className="min-h-0 flex-1 lg:absolute lg:inset-x-0 lg:top-[calc(2.75rem+1px)] lg:bottom-0 lg:overflow-y-auto lg:overscroll-contain">
          {first.length > 0 && <ul className="m-0 grid list-none divide-y p-0">{first.map(row)}</ul>}
          {!all && !q && others.length > 0 && (
            <Button type="button" variant="ghost" className="m-2 lg:hidden" onClick={() => setAll(true)}>
              Ver os outros {others.length}
            </Button>
          )}
          <div className={cn(!all && !q && "max-lg:hidden")}>
            {INDICATOR_AREAS.map((area) => {
              const items = others.filter((item) => item.area === area);
              const AreaIcon = AREA_ICON[area];
              return (
                items.length > 0 && (
                  <section key={area} aria-label={area} className="border-t first:border-t-0">
                    <h3 className="m-0 flex items-center gap-2 bg-muted px-3 py-1.5 text-xs font-semibold">
                      <AreaIcon size={16} aria-hidden className="shrink-0" />
                      {area}
                    </h3>
                    <ul className="m-0 grid list-none divide-y p-0">{items.map(row)}</ul>
                  </section>
                )
              );
            })}
          </div>
          {found.length === 0 && <p className="m-0 p-3 text-xs text-muted-foreground">Nenhum indicador encontrado.</p>}
        </div>
      </div>
    </Field>
  );
}
