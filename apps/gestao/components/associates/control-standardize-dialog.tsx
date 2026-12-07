"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { confirmSubmit } from "@geas/ui/components/confirm-dialog";
import { Field } from "./associate-form";
import { standardizeControlStatus } from "@/app/(associados)/associados/controle/actions";
import {
  CONTROL_STATUSES,
  directorateLabels,
  isControlStatus,
  statusLabels,
  valueKindLabels,
  type ControlItem,
  type ControlStatus,
} from "@/lib/associates/controls";
export type StandardizePerson = { id: string; relative: boolean };

export type StandardizeTarget = {
  item: ControlItem;
  people: StandardizePerson[];
};

export function ControlStandardizeDialog({
  target,
  today,
  onClose,
}: {
  target: StandardizeTarget | null;
  today: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-[min(32rem,calc(100%-2rem))]">
        {target && <StandardizeForm key={target.item.id} target={target} today={today} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function StandardizeForm({
  target,
  today,
  onClose,
}: {
  target: StandardizeTarget;
  today: string;
  onClose: () => void;
}) {
  const { item, people } = target;
  const [status, setStatus] = useState<ControlStatus | "">(
    item.value_kind === "situacao" ? "ok" : item.value_kind === "data_etapa" ? "pendente" : "",
  );
  const [valueYear, setValueYear] = useState(String(today.slice(0, 4)));
  const [valueDate, setValueDate] = useState(today);
  const [, action, pending] = useActionState(
    async (previous: Parameters<typeof standardizeControlStatus>[0], data: FormData) => {
      const next = await standardizeControlStatus(previous, data);
      if (next.error && !next.field) toast.error(next.error);
      if (next.success) {
        toast.success(next.success);
        onClose();
      }
      return next;
    },
    {},
  );

  const usesDateValue =
    item.value_kind === "data" || item.value_kind === "data_registro" || item.value_kind === "data_etapa";
  const dateIsValue =
    item.value_kind === "data_etapa" ? status === "pendente" || status === "ok" : status === "" || status === "ok";
  const valueLabel =
    status && status !== "ok" && !(item.value_kind === "data_etapa" && status === "pendente")
      ? statusLabels[status]
      : item.value_kind === "situacao"
        ? statusLabels[status as ControlStatus]
        : item.value_kind === "ano"
          ? valueYear || "ano não informado"
          : valueDate || "data não informada";
  const options = CONTROL_STATUSES.map((value) => ({ value, label: statusLabels[value] }));

  return (
    <>
      <DialogHeader>
        <DialogTitle>Padronizar coluna</DialogTitle>
        <DialogDescription>
          {item.name} · {directorateLabels[item.directorate]} · {valueKindLabels[item.value_kind]}
        </DialogDescription>
      </DialogHeader>
      <form
        onSubmit={(event) =>
          confirmSubmit(
            event,
            {
              title: `Padronizar “${item.name}”?`,
              description: (
                <>
                  {people.length} {people.length === 1 ? "pessoa terá" : "pessoas terão"} o valor “{valueLabel}” nesta
                  coluna. Os valores, as situações e as observações atuais dessas células serão substituídos. Esta
                  alteração se aplica somente às linhas visíveis no filtro atual.
                </>
              ),
              confirmLabel: "Padronizar coluna",
              destructive: true,
            },
            action,
          )
        }
        className="grid gap-3"
      >
        <input type="hidden" name="itemId" value={item.id} />
        <input type="hidden" name="people" value={JSON.stringify(people)} />
        <input type="hidden" name="status" value={status} />
        {(item.value_kind === "situacao" || item.value_kind === "ano" || item.value_kind === "data") &&
          status !== "nao" && <input type="hidden" name="statusDate" value={today} />}
        <Field
          id="control-standardize-status"
          label={item.value_kind === "situacao" ? "Valor para padronizar" : "Situação"}
        >
          <OptionSelect
            id="control-standardize-status"
            value={status}
            onValueChange={(value) => {
              if (!value) {
                setStatus("");
                return;
              }
              if (isControlStatus(value)) setStatus(value);
            }}
            options={options}
            emptyLabel={
              item.value_kind === "data_registro"
                ? "Data registrada"
                : item.value_kind === "data_etapa" || item.value_kind === "situacao"
                  ? undefined
                  : "Data informada"
            }
          />
        </Field>
        {item.value_kind === "ano" && dateIsValue && (
          <Field id="control-standardize-year" label="Ano">
            <Input
              id="control-standardize-year"
              name="valueYear"
              type="number"
              inputMode="numeric"
              min={1900}
              max={2100}
              step={1}
              required
              className="num"
              value={valueYear}
              onChange={(event) => setValueYear(event.target.value)}
            />
          </Field>
        )}
        {usesDateValue && dateIsValue && (
          <Field
            id="control-standardize-date"
            label={
              item.value_kind === "data_registro"
                ? "Data do curso"
                : item.value_kind === "data_etapa"
                  ? "Data de início"
                  : "Data"
            }
          >
            <Input
              id="control-standardize-date"
              name={item.value_kind === "data" ? "validUntil" : "statusDate"}
              type="date"
              required
              className="num"
              value={valueDate}
              onChange={(event) => setValueDate(event.target.value)}
            />
          </Field>
        )}
        <p className="m-0 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-muted-foreground">
          <IconAlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          Substitui os registros existentes e remove as observações das células afetadas.
        </p>
        <DialogFooter className="sm:flex-row-reverse">
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || people.length === 0} variant="destructive">
              {pending ? "Padronizando…" : "Padronizar coluna"}
            </Button>
          </div>
        </DialogFooter>
      </form>
    </>
  );
}
