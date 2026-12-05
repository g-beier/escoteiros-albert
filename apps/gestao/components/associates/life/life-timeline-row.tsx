"use client";

import { useState, type ReactNode } from "react";
import { Input } from "@geas/ui/components/input";
import { correctLifeEntry } from "@/app/(associados)/associados/life-actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { RowActionsButton, RowContextMenu, type RowAction } from "@/components/shell/row-actions";
import { lifeBranchLabel, type LifeEvent, type LifeExclusion, type LifePeriod } from "@/lib/associates/scout-life";
import { Field } from "../associate-form";
import { EventDialog, ExclusionDialog, PeriodDialog } from "./life-editors";

type Edit =
  | { kind: "entry"; date: string }
  | { kind: "period"; period: LifePeriod }
  | { kind: "event"; event: LifeEvent }
  | { kind: "exclusion"; exclusion: LifeExclusion };

export function LifeTimelineRow({
  children,
  title,
  associateId,
  today,
  entryDate,
  periods,
  event,
  exclusion,
}: {
  children: ReactNode;
  title: string;
  associateId: string;
  today: string;
  entryDate?: string;
  periods: LifePeriod[];
  event?: LifeEvent;
  exclusion?: LifeExclusion;
}) {
  const [edit, setEdit] = useState<Edit>();
  const actions: RowAction[] = [
    ...(entryDate
      ? [{ label: "Corrigir data de entrada", onSelect: () => setEdit({ kind: "entry", date: entryDate }) }]
      : []),
    ...periods.map((period) => ({
      label: `Corrigir período de ${lifeBranchLabel(period.branch)}`,
      onSelect: () => setEdit({ kind: "period", period }),
    })),
    ...(event ? [{ label: "Corrigir evento", onSelect: () => setEdit({ kind: "event", event }) }] : []),
    ...(exclusion
      ? [{ label: "Corrigir período não contabilizado", onSelect: () => setEdit({ kind: "exclusion", exclusion }) }]
      : []),
  ];
  const groups = [actions];
  const onOpenChange = (open: boolean) => {
    if (!open) setEdit(undefined);
  };
  const dialogProps = { associateId, today, onOpenChange };

  return (
    <>
      <RowContextMenu groups={groups} render={<li className="flex items-start gap-2.5" />}>
        {children}
        <RowActionsButton groups={groups} label={`Ações de ${title}`} />
      </RowContextMenu>
      {edit?.kind === "entry" && (
        <ActionDialog
          open
          onOpenChange={onOpenChange}
          title="Corrigir data de entrada"
          action={correctLifeEntry}
          submitLabel="Salvar data de entrada"
          hidden={{ associateId }}
          description="Atualiza a entrada inicial na ficha e na linha do tempo."
        >
          <Field id="life-entry-date" label="Data de entrada">
            <Input
              id="life-entry-date"
              name="date"
              type="date"
              required
              max={today}
              defaultValue={edit.date}
              className="num"
            />
          </Field>
        </ActionDialog>
      )}
      {edit?.kind === "period" && <PeriodDialog {...dialogProps} period={edit.period} />}
      {edit?.kind === "event" && <EventDialog {...dialogProps} event={edit.event} />}
      {edit?.kind === "exclusion" && <ExclusionDialog {...dialogProps} exclusion={edit.exclusion} />}
    </>
  );
}
