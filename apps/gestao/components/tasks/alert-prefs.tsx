"use client";

import { useActionState, useState } from "react";
import { IconAdjustments } from "@tabler/icons-react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { saveAlertPrefs } from "@/app/(acoes)/acoes/actions";
import { ALERT_SCOPE_LABELS, type AlertPrefs } from "@/lib/tasks/model";

/** "Todas" não é opção: é o que a visão "Grupo todo" mostra. */
const OPTIONS = (["minhas", "area"] as const).map((scope) => ({ value: scope, label: ALERT_SCOPE_LABELS[scope] }));

/** Ajuste dos avisos das Ações no Início: quais ações entram em "Meus avisos" e quantos dias à frente. */
export function AlertPrefsButton({ prefs }: { prefs: AlertPrefs }) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<string>(prefs.scope);
  const [state, action, pending] = useActionState(
    async (previous: Parameters<typeof saveAlertPrefs>[0], data: FormData) => {
      const result = await saveAlertPrefs(previous, data);
      if (!result.error) setOpen(false);
      return result;
    },
    {},
  );
  useActionToast(state);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="icon-sm" className="touch-target" aria-label="Ajustar os avisos das Ações" />
        }
      >
        <IconAdjustments aria-hidden />
      </PopoverTrigger>
      <PopoverContent className="w-64">
        <ActionForm action={action} result={state} className="grid gap-3">
          <input type="hidden" name="scope" value={scope} />
          <div className="grid gap-1.5">
            <Label htmlFor="alert-scope">Em “Meus avisos”, ver</Label>
            <OptionSelect id="alert-scope" value={scope} onValueChange={setScope} options={OPTIONS} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="alert-window">Dias à frente</Label>
            <Input
              id="alert-window"
              name="windowDays"
              type="number"
              min={1}
              max={90}
              defaultValue={prefs.windowDays}
              className="num"
            />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "Salvando…" : "Salvar"}
          </Button>
        </ActionForm>
      </PopoverContent>
    </Popover>
  );
}
