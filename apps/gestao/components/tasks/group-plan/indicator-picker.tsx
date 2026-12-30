"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, FilterField, FilterToggle, SearchField } from "@geas/ui/components/filter-bar";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { createPlan, replaceIndicators } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { searchKey } from "@/components/tasks/fields";
import { CodeLabel } from "@/components/tasks/group-plan/code-label";
import {
  INDICATOR_AREAS,
  MAX_PLAN_INDICATORS,
  PRIORITIES,
  indicatorLabel,
  priorityLabel,
  type GroupIndicator,
} from "@/lib/tasks/group-plan";

type Mode = { type: "novo"; year: number; copyFrom: string | null } | { type: "ajuste"; year: number; planId: string };

/**
 * Escolha dos indicadores de um plano, gravada de uma vez: na criação (já com os do anterior) ou para corrigir um plano.
 * Só aqui aparece a prioridade, de uma pesquisa antiga do grupo, como ajuda na escolha.
 */
export function IndicatorPicker({
  mode,
  indicators,
  initial,
  written,
}: {
  mode: Mode;
  indicators: GroupIndicator[];
  initial: string[];
  /** Com diagnóstico escrito neste plano: tirar pede confirmação. */
  written: string[];
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState(() => new Set(initial));
  const [year, setYear] = useState(String(mode.year));
  const [q, setQ] = useState("");
  const [area, setArea] = useState("");
  const [priority, setPriority] = useState("");
  const [only, setOnly] = useState(false);
  const [saving, start] = useTransition();
  const added = [...chosen].filter((code) => !initial.includes(code)).length;
  const removed = initial.filter((code) => !chosen.has(code));
  const back = `/acoes/plano-de-grupo${mode.type === "ajuste" ? `?plano=${mode.year}` : ""}`;

  const words = searchKey(q).split(/\s+/).filter(Boolean);
  const visible = indicators.filter((item) => {
    const key = searchKey(`${item.code} ${item.merged.join(" ")} ${item.text}`);
    return (
      (!only || chosen.has(item.code)) &&
      (!area || item.area === area) &&
      (!priority || String(item.priority ?? 0) === priority) &&
      words.every((word) => key.includes(word))
    );
  });
  const toggle = (code: string, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });

  const submit = async () => {
    const lost = removed.filter((code) => written.includes(code));
    if (
      lost.length &&
      !(await confirmAction({
        title: `Tirar ${lost.join(", ")} do plano?`,
        description: "O diagnóstico escrito para eles neste plano é apagado.",
        confirmLabel: "Tirar e salvar",
        destructive: true,
      }))
    )
      return;
    const data = new FormData();
    for (const code of chosen) data.append("code", code);
    if (mode.type === "novo") {
      data.set("startYear", year);
      if (mode.copyFrom) data.set("copyFrom", mode.copyFrom);
    } else data.set("planId", mode.planId);
    start(async () => {
      const result = await (mode.type === "novo" ? createPlan : replaceIndicators)({}, data);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      toast.success(mode.type === "novo" ? `Plano ${year} criado.` : "Indicadores do plano salvos.");
      router.push(mode.type === "novo" ? `/acoes/plano-de-grupo?plano=${year}` : back);
    });
  };

  return (
    <>
      <FilterBar>
        {mode.type === "novo" && (
          <FilterField label="Ano do plano" htmlFor="plan-year">
            <Input
              id="plan-year"
              className="w-20"
              inputMode="numeric"
              maxLength={4}
              value={year}
              onChange={(event) => setYear(event.target.value)}
            />
          </FilterField>
        )}
        <SearchField
          label="Buscar indicador por código ou texto"
          placeholder="Buscar por código ou texto"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
        <FilterField label="Área" htmlFor="picker-area">
          <OptionSelect
            id="picker-area"
            className="w-auto"
            value={area}
            emptyLabel="Todas"
            options={INDICATOR_AREAS.map((name) => ({ value: name, label: name }))}
            onValueChange={setArea}
          />
        </FilterField>
        <FilterField label="Prioridade" htmlFor="picker-priority">
          <OptionSelect
            id="picker-priority"
            className="w-auto"
            value={priority}
            emptyLabel="Todas"
            options={[
              ...PRIORITIES.map((item) => ({ value: String(item.value), label: item.label })),
              { value: "0", label: "Não classificado" },
            ]}
            onValueChange={setPriority}
          />
        </FilterField>
        <FilterToggle pressed={only} count={chosen.size} onPressedChange={() => setOnly(!only)}>
          Escolhidos
        </FilterToggle>
      </FilterBar>
      {INDICATOR_AREAS.map((name) => {
        const list = visible.filter((item) => item.area === name);
        if (!list.length) return null;
        return (
          <SectionCard key={name}>
            <SectionHeader title={name}>
              <SectionCount>
                {`${indicators.filter((item) => item.area === name && chosen.has(item.code)).length} escolhidos`}
              </SectionCount>
            </SectionHeader>
            <ul className="m-0 list-none divide-y p-0">
              {list.map((item) => {
                const on = chosen.has(item.code);
                const id = `pick-${item.code}`;
                return (
                  <li key={item.code}>
                    <label
                      htmlFor={id}
                      className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 px-4 py-2.5 text-sm hover:bg-muted/50 md:grid-cols-[auto_6.5rem_minmax(0,1fr)_8rem]"
                    >
                      <Checkbox
                        id={id}
                        className="mt-0.5"
                        checked={on}
                        disabled={!on && chosen.size >= MAX_PLAN_INDICATORS}
                        aria-label={`${indicatorLabel(item.code, item.merged)} ${item.text}`}
                        onCheckedChange={(next) => toggle(item.code, next === true)}
                      />
                      <span className="font-medium max-md:text-xs max-md:text-muted-foreground">
                        <CodeLabel code={item.code} merged={item.merged} />
                      </span>
                      <span className="text-pretty max-md:col-start-2">{item.text}</span>
                      <span className="text-xs leading-5 text-muted-foreground max-md:col-start-2">
                        <span className="md:hidden">Prioridade: </span>
                        {priorityLabel(item.priority)}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        );
      })}
      {visible.length === 0 && (
        <SectionCard>
          <EmptyState title="Nenhum indicador encontrado" description="Mude a busca ou os filtros." />
        </SectionCard>
      )}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 border-t bg-background py-3">
        <p className="m-0 mr-auto text-sm" aria-live="polite">
          <strong className="num">{chosen.size}</strong> de {MAX_PLAN_INDICATORS} indicadores
          {(added > 0 || removed.length > 0) && (
            <span className="text-muted-foreground">
              {" "}
              ({added} a mais, {removed.length} a menos)
            </span>
          )}
        </p>
        <Link href={back} className={buttonVariants({ variant: "outline" })}>
          Cancelar
        </Link>
        <Button
          onClick={() => void submit()}
          disabled={saving || chosen.size === 0 || (mode.type === "ajuste" && !added && !removed.length)}
        >
          {mode.type === "novo" ? "Criar plano" : "Salvar indicadores"}
        </Button>
      </div>
    </>
  );
}
