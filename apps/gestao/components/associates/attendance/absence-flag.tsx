"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { acknowledgeAbsences } from "@/app/(associados)/associados/frequencia/actions";
import { ABSENCE_STREAK, ABSENCE_TOTAL, type AbsenceCount } from "@/lib/associates/attendance-alerts";

const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/**
 * Alerta de faltas ao lado do nome na grade dos jovens: ícone (vermelho = seguidas, âmbar = no ano) e popover com as
 * contas. Quem lança a frequência (a DME) dá OK ali: as faltas até a última contada deixam de valer para o alerta.
 */
export function AbsenceFlag({
  associateId,
  count: alert,
  name,
  canEdit,
}: {
  associateId: string;
  count: AbsenceCount;
  name: string;
  canEdit: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const streak = alert.kind === "seguidas";
  const summary = streak
    ? `${alert.streak} faltas seguidas` + (alert.absences > alert.streak ? `, ${alert.absences} no ano` : "")
    : `${alert.absences} faltas no ano`;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setError("");
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <button
            type="button"
            onMouseDown={(event) => event.stopPropagation()}
            className={cn(
              "inline-flex size-5 shrink-0 items-center justify-center rounded-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
              streak ? "text-destructive" : "text-caution",
            )}
          />
        }
        aria-label={`Faltas de ${name}: ${summary}`}
        title={summary}
      >
        <IconAlertTriangle className="size-3.5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="gap-3">
        <PopoverHeader>
          <PopoverTitle>{name}</PopoverTitle>
          <PopoverDescription className={cn("font-medium", streak ? "text-destructive" : "text-caution")}>
            {summary}
          </PopoverDescription>
        </PopoverHeader>
        <p className="m-0 text-muted-foreground">
          Última falta em {dayMonth(alert.lastDay)}. O alerta acende com {ABSENCE_STREAK} faltas não justificadas
          seguidas ou {ABSENCE_TOTAL} no ano.
        </p>
        <p className="m-0 text-muted-foreground">
          {canEdit
            ? `Ao marcar como visto, as faltas até ${dayMonth(alert.lastDay)} deixam de contar; uma falta nova volta a contar do zero.`
            : "A DME marca como visto quando já tratou das faltas."}
        </p>
        {error && (
          <p role="alert" className="m-0 text-destructive">
            {error}
          </p>
        )}
        {canEdit && (
          <div className="flex flex-row-reverse gap-2">
            <Button
              className="pointer-coarse:h-11"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  setError("");
                  try {
                    const result = await acknowledgeAbsences(associateId, alert.lastDay);
                    if (result.error) setError(result.error);
                    else {
                      toast.success(`Alerta de faltas de ${name} marcado como visto.`);
                      setOpen(false);
                    }
                  } catch {
                    setError("Não foi possível salvar. Confira a conexão e tente de novo.");
                  }
                })
              }
            >
              {pending ? "Salvando…" : "Marcar como visto"}
            </Button>
            <Button variant="ghost" className="pointer-coarse:h-11" disabled={pending} onClick={() => setOpen(false)}>
              Cancelar
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
