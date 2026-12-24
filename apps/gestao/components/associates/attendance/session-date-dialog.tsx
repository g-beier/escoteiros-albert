"use client";

import { useState } from "react";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { changeSessionDate } from "@/app/(associados)/associados/frequencia/actions";
import { ActionDialog } from "@/components/shell/action-dialog";

/**
 * Muda a data de um lançamento dos adultos (frequência e previsão): as marcas e as respostas são do lançamento e vão
 * junto. O vinculado muda pelo evento do Ações, que leva a mesma duração para a nova data.
 */
export function SessionDateDialog({
  session,
  onClose,
}: {
  session: { key: string; day: string; date: string; label: string | null; linked?: boolean };
  onClose: () => void;
}) {
  const [day, setDay] = useState(session.day);
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Mudar a data"
      description={[session.label, session.date].filter(Boolean).join(" · ")}
      action={changeSessionDate}
      submitLabel="Mudar a data"
      submitDisabled={!day || day === session.day}
      hidden={{ sessionId: session.key, from: session.day }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="session-day">Nova data</Label>
        <Input
          id="session-day"
          name="day"
          type="date"
          required
          value={day}
          onChange={(event) => setDay(event.target.value)}
          className="pointer-coarse:h-11"
        />
      </div>
      <p className="m-0 text-sm text-muted-foreground sm:col-span-2">
        As presenças lançadas e as respostas da previsão vão junto. As respostas ficam para revisar, para cada um
        confirmar se ainda vai.
        {session.linked && " O evento também muda de data no Ações, com a mesma duração."}
      </p>
    </ActionDialog>
  );
}
