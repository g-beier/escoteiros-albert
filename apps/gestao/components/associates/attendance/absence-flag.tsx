"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { acknowledgeAbsences } from "@/app/(associados)/associados/frequencia/actions";
import { ABSENCE_STREAK, ABSENCE_TOTAL, type AbsenceCount } from "@/lib/associates/attendance-alerts";

const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/**
 * Alerta de faltas ao lado do nome na grade dos jovens: ícone (vermelho = seguidas, âmbar = no ano) e popover com as
 * contas. A DME (Editor do Associados) dá OK ali: as faltas até a última contada deixam de valer para o alerta.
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
  const streak = alert.kind === "seguidas";
  const summary = streak
    ? `${alert.streak} faltas seguidas` + (alert.absences > alert.streak ? `, ${alert.absences} no ano` : "")
    : `${alert.absences} faltas no ano`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(event) => event.stopPropagation()}
            className={cn(
              "inline-flex size-5 shrink-0 items-center justify-center rounded-sm hover:bg-muted",
              streak ? "text-destructive" : "text-caution",
            )}
          />
        }
        aria-label={`Faltas de ${name}: ${summary}`}
        title={summary}
      >
        <IconAlertTriangle className="size-3.5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <div className="flex flex-col gap-2 text-sm">
          <p className="m-0 font-semibold">{name}</p>
          <p
            className={cn("m-0 flex items-center gap-1.5 font-semibold", streak ? "text-destructive" : "text-caution")}
          >
            <IconAlertTriangle className="size-4 shrink-0" aria-hidden />
            {summary}
          </p>
          <p className="m-0 text-xs text-muted-foreground">
            Última falta em {dayMonth(alert.lastDay)}. O alerta acende com {ABSENCE_STREAK} faltas não justificadas
            seguidas ou {ABSENCE_TOTAL} no ano.
          </p>
          {canEdit ? (
            <>
              <p className="m-0 text-xs text-muted-foreground">
                Com o OK, as faltas até {dayMonth(alert.lastDay)} deixam de contar; uma falta nova volta a contar do
                zero.
              </p>
              <Button
                size="sm"
                className="self-end"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await acknowledgeAbsences(associateId, alert.lastDay);
                    if (result.error) toast.error(result.error);
                    else {
                      toast.success(`Alerta de faltas de ${name} desligado.`);
                      setOpen(false);
                    }
                  })
                }
              >
                {pending ? "Salvando…" : "OK, alerta visto"}
              </Button>
            </>
          ) : (
            <p className="m-0 text-xs text-muted-foreground">A DME dá o OK quando já tratou das faltas.</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
