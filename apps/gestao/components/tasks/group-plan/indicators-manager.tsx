"use client";

import { useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, FilterField, FilterToggle, SearchField } from "@geas/ui/components/filter-bar";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { Textarea } from "@geas/ui/components/textarea";
import { deleteIndicator, saveIndicator, setIndicatorActive } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";
import { RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { Field, searchKey } from "@/components/tasks/fields";
import { CodeLabel } from "@/components/tasks/group-plan/code-label";
import { useUrlFilters } from "@/components/tasks/group-plan/use-url-filters";
import {
  INDICATOR_AREAS,
  INDICATOR_MAX,
  indicatorIssues,
  indicatorLabel,
  isOwnIndicator,
  type GroupIndicator,
} from "@/lib/tasks/group-plan";

/** Configurações › Indicadores: todos os do grupo, por área. A escolha para um plano fica no próprio plano. */
export function IndicatorsManager({ indicators }: { indicators: GroupIndicator[] }) {
  const [params, setFilters] = useUrlFilters();
  const [q, setQ] = useState(params.get("q") ?? "");
  const area = params.get("area") ?? "";
  const retiredOnly = params.get("ver") === "aposentados";
  const [editing, setEditing] = useState<GroupIndicator | "new" | null>(null);
  const [run, running] = useCatalogCommand();
  const words = searchKey(q).split(/\s+/).filter(Boolean);
  const retired = indicators.filter((item) => !item.active).length;
  const visible = indicators.filter((item) => {
    const key = searchKey(`${item.code} ${item.merged.join(" ")} ${item.text}`);
    return item.active !== retiredOnly && (!area || item.area === area) && words.every((word) => key.includes(word));
  });
  return (
    <>
      <FilterBar
        end={
          <Button onClick={() => setEditing("new")}>
            <IconPlus data-icon="inline-start" /> Novo indicador
          </Button>
        }
      >
        <SearchField
          label="Buscar indicador por código ou texto"
          placeholder="Buscar por código ou texto"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setFilters({ q: event.target.value.trim() || null });
          }}
        />
        <FilterField label="Área" htmlFor="indicator-area">
          <OptionSelect
            id="indicator-area"
            className="w-auto"
            value={area}
            emptyLabel="Todas"
            options={INDICATOR_AREAS.map((name) => ({ value: name, label: name }))}
            onValueChange={(value) => setFilters({ area: value || null })}
          />
        </FilterField>
        {(retired > 0 || retiredOnly) && (
          <FilterToggle
            pressed={retiredOnly}
            count={retired}
            onPressedChange={() => setFilters({ ver: retiredOnly ? null : "aposentados" })}
          >
            Aposentados
          </FilterToggle>
        )}
      </FilterBar>
      {INDICATOR_AREAS.map((name) => {
        const list = visible.filter((item) => item.area === name);
        if (!list.length) return null;
        return (
          <SectionCard key={name}>
            <SectionHeader title={name}>
              <SectionCount>{`${list.length} ${list.length === 1 ? "indicador" : "indicadores"}`}</SectionCount>
            </SectionHeader>
            <div className="overflow-x-auto">
              <Table className="max-md:min-w-0">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="hidden w-32 md:table-cell">Código</TableHead>
                    <TableHead>Indicador</TableHead>
                    <TableHead className="hidden w-36 md:table-cell">Nos planos</TableHead>
                    <TableHead className="w-10 md:w-20">
                      <span className="sr-only">Editar</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((item) => {
                    const label = indicatorLabel(item.code, item.merged);
                    const groups: RowActionGroups = [
                      [{ label: "Editar…", onSelect: () => setEditing(item) }],
                      [
                        {
                          label: item.active ? "Aposentar" : "Reativar",
                          disabled: running,
                          onSelect: () => run(() => setIndicatorActive(item.code, !item.active)),
                        },
                      ],
                      [
                        isOwnIndicator(item.code) &&
                          !item.tasks &&
                          !item.plans.length && {
                            label: "Apagar…",
                            destructive: true,
                            disabled: running,
                            onSelect: () =>
                              run(() => deleteIndicator(item.code), {
                                title: `Apagar o indicador ${label}?`,
                                confirmLabel: "Apagar",
                              }),
                          },
                      ],
                    ];
                    return (
                      <RowContextMenu key={item.code} groups={groups} render={<TableRow />}>
                        <TableCell className="hidden font-medium md:table-cell">
                          <CodeLabel code={item.code} merged={item.merged} />
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <span className="block text-xs font-medium text-muted-foreground md:hidden">
                            <CodeLabel code={item.code} merged={item.merged} />
                          </span>
                          <span className="text-pretty" data-copy>
                            {item.text}
                          </span>{" "}
                          {isOwnIndicator(item.code) && <Badge variant="info">Do grupo</Badge>}
                          {item.edition && (
                            <span className="text-xs whitespace-nowrap text-muted-foreground">
                              {item.edition} na nova edição
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="hidden num text-muted-foreground md:table-cell">
                          {item.plans.map((plan) => plan.year).join(", ")}
                        </TableCell>
                        <TableCell>
                          <CatalogRowActions
                            name={`indicador ${label}`}
                            groups={groups}
                            onEdit={() => setEditing(item)}
                          />
                        </TableCell>
                      </RowContextMenu>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        );
      })}
      {visible.length === 0 && (
        <SectionCard>
          <EmptyState title="Nenhum indicador encontrado" description="Mude a busca ou os filtros." />
        </SectionCard>
      )}
      {editing && (
        <IndicatorDialog indicator={editing === "new" ? null : editing} area={area} onClose={() => setEditing(null)} />
      )}
    </>
  );
}

function IndicatorDialog({
  indicator,
  area: suggested,
  onClose,
}: {
  indicator: GroupIndicator | null;
  /** Área filtrada na lista: já vem escolhida no indicador novo. */
  area: string;
  onClose: () => void;
}) {
  const [area, setArea] = useState<string>(indicator?.area ?? (suggested || INDICATOR_AREAS[0]));
  const old = indicator?.plans.filter((plan) => plan.text !== indicator.text) ?? [];
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        indicator ? `Editar indicador ${indicatorLabel(indicator.code, indicator.merged)}` : "Novo indicador do grupo"
      }
      description={
        indicator
          ? "Planos em rascunho acompanham a mudança. Os aprovados guardam o texto da época."
          : "Recebe um código próprio (G01, G02…), que serve também como origem das ações."
      }
      action={saveIndicator}
      submitLabel="Salvar"
      validate={indicatorIssues}
      hidden={{ indicatorCode: indicator?.code ?? "", area, priority: String(indicator?.priority ?? "") }}
    >
      <Field
        id="indicator-text"
        name="text"
        label="Indicador"
        hint="Uma pergunta que o grupo responde com sim, em parte ou não."
        className="sm:col-span-2"
      >
        <Textarea
          id="indicator-text"
          name="text"
          defaultValue={indicator?.text}
          maxLength={INDICATOR_MAX}
          rows={3}
          required
        />
      </Field>
      <Field id="indicator-form-area" name="area" label="Área">
        <OptionSelect
          id="indicator-form-area"
          value={area}
          options={INDICATOR_AREAS.map((name) => ({ value: name, label: name }))}
          onValueChange={setArea}
        />
      </Field>
      <Field id="indicator-edition" name="edition" label="Número na nova edição (opcional)">
        <Input id="indicator-edition" name="edition" defaultValue={indicator?.edition ?? ""} maxLength={10} />
      </Field>
      {old.length > 0 && (
        <div className="grid gap-1 text-sm sm:col-span-2">
          <p className="m-0 text-xs font-medium">Como estava nos planos</p>
          <ul className="m-0 grid list-none gap-1 p-0 text-muted-foreground">
            {old.map((plan) => (
              <li key={plan.year}>
                <span className="num font-medium">{plan.year}</span>: {plan.text}
              </li>
            ))}
          </ul>
        </div>
      )}
    </ActionDialog>
  );
}
