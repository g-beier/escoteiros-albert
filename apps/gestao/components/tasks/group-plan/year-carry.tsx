"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@geas/ui/components/badge";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, SearchField } from "@geas/ui/components/filter-bar";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { carryYear } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { searchKey } from "@/components/tasks/fields";

export type CarryItem = {
  id: string;
  title: string;
  who: string;
  /** Data no ano de onde vem, como nas listas. */
  when: string;
  /** Resultado no ano, quando não foi feita. */
  result: string | null;
  /** Já está no ano novo. */
  brought: boolean;
  /** Só nos eventos: a data proposta para o ano novo, e se ele entra para revisar. */
  event?: CarryEvent;
};
type CarryEvent = { startsOn: string; pending: boolean; toReview: boolean };
/** `masculine`: "Marcar todos" (eventos); sem ele, "Marcar todas" (ações, datas). */
export type CarryGroup = { title: string; description?: string; masculine?: boolean; items: CarryItem[] };

/** Escolher o que passa de um ano para o outro. Nada vem marcado: cada grupo tem o seu "Marcar todas". */
export function YearCarry({
  planId,
  from,
  year,
  startsOn,
  groups,
}: {
  planId: string;
  from: number;
  year: number;
  startsOn: string;
  groups: CarryGroup[];
}) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [dates, setDates] = useState<Record<string, CarryEvent>>({});
  const [q, setQ] = useState("");
  const [saving, start] = useTransition();
  const words = searchKey(q).split(/\s+/).filter(Boolean);
  const visible = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const key = searchKey(`${item.title} ${item.who}`);
        return words.every((word) => key.includes(word));
      }),
    }))
    .filter((group) => group.items.length > 0);
  const back = `/acoes/plano-de-grupo?plano=${year}`;
  const toggle = (ids: string[], on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      for (const id of ids)
        if (on) next.add(id);
        else next.delete(id);
      return next;
    });
  const dateOf = (item: CarryItem) => dates[item.id] ?? item.event!;
  const change = (item: CarryItem, patch: Partial<CarryEvent>) =>
    setDates((current) => ({ ...current, [item.id]: { ...(current[item.id] ?? item.event!), ...patch } }));

  const submit = () => {
    const items = groups.flatMap((group) => group.items).filter((item) => chosen.has(item.id));
    const events = items.filter((item) => item.event).map((item) => ({ eventId: item.id, ...dateOf(item) }));
    start(async () => {
      const result = await carryYear(
        planId,
        items.filter((item) => !item.event).map((item) => item.id),
        events,
      );
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success);
      setChosen(new Set());
    });
  };

  return (
    <>
      <FilterBar>
        <SearchField
          label="Buscar ação, evento ou responsável"
          placeholder="Buscar ação, evento ou responsável"
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
      </FilterBar>
      {visible.map((group) => {
        const free = group.items.filter((item) => !item.brought).map((item) => item.id);
        const all = free.length > 0 && free.every((id) => chosen.has(id));
        const toggleLabel = `${all ? "Desmarcar" : "Marcar"} ${group.masculine ? "todos" : "todas"}`;
        return (
          <SectionCard key={group.title} aria-label={group.title}>
            <SectionHeader title={group.title} description={group.description}>
              <SectionCount>{String(group.items.length)}</SectionCount>
              {free.length > 0 && (
                <Button
                  variant="outline"
                  aria-label={`${toggleLabel}: ${group.title}`}
                  onClick={() => toggle(free, !all)}
                >
                  {toggleLabel}
                </Button>
              )}
            </SectionHeader>
            <ul className="m-0 list-none divide-y p-0">
              {group.items.map((item) => {
                const on = chosen.has(item.id);
                const id = `carry-${item.id}`;
                return (
                  <li key={item.id} className="px-4 py-2.5 text-sm">
                    <label
                      htmlFor={id}
                      className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 md:grid-cols-[auto_minmax(0,1fr)_12rem_9rem]"
                    >
                      <Checkbox
                        id={id}
                        className="mt-0.5"
                        checked={on}
                        disabled={item.brought}
                        aria-label={item.title}
                        onCheckedChange={(next) => toggle([item.id], next === true)}
                      />
                      <span className={item.brought ? "text-pretty text-muted-foreground" : "font-medium text-pretty"}>
                        {item.title}{" "}
                        {item.brought ? (
                          <Badge variant="success">Já está em {year}</Badge>
                        ) : (
                          item.result && <Badge variant="muted">{item.result}</Badge>
                        )}
                      </span>
                      <span className="text-xs leading-5 text-muted-foreground max-md:col-start-2">{item.who}</span>
                      <span className="num text-xs leading-5 text-muted-foreground max-md:col-start-2">
                        {item.when}
                      </span>
                    </label>
                    {on && item.event && (
                      <div className="mt-2 ml-7 flex flex-wrap items-center gap-x-4 gap-y-2">
                        <label className="flex items-center gap-2 text-xs font-medium">
                          Data em {year}
                          <Input
                            type="date"
                            className="w-40"
                            aria-label={`Data de ${item.title} em ${year}`}
                            min={startsOn}
                            max={`${year}-12-31`}
                            value={dateOf(item).startsOn}
                            onChange={(event) => change(item, { startsOn: event.target.value, pending: false })}
                          />
                        </label>
                        <label className="flex items-center gap-2 text-xs">
                          <Checkbox
                            checked={dateOf(item).pending}
                            onCheckedChange={(next) => change(item, { pending: next === true })}
                          />
                          Data a definir
                        </label>
                        <label className="flex items-center gap-2 text-xs">
                          <Checkbox
                            checked={dateOf(item).toReview}
                            onCheckedChange={(next) => change(item, { toReview: next === true })}
                          />
                          Para revisar
                        </label>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        );
      })}
      {visible.length === 0 && (
        <SectionCard>
          {groups.length ? (
            <EmptyState title="Nada encontrado" description="Mude a busca." />
          ) : (
            <EmptyState title={`${from} não tem ações nem eventos`} />
          )}
        </SectionCard>
      )}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 border-t bg-background py-3">
        <p className="m-0 mr-auto text-sm" aria-live="polite">
          <strong className="num">{chosen.size}</strong> {chosen.size === 1 ? "item marcado" : "itens marcados"}
        </p>
        <Link href={back} className={buttonVariants({ variant: "ghost" })}>
          Voltar ao plano
        </Link>
        <Button onClick={submit} disabled={saving || !chosen.size}>
          Trazer para {year}
        </Button>
      </div>
    </>
  );
}
