"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import {
  ADJUSTABLE_PERMISSIONS,
  missingFromRole,
  togglePermission,
  type AdjustablePermission,
} from "@/lib/permissions";

const TEXTS: Record<AdjustablePermission, { label: string; help: string; missing?: string }> = {
  "controle:editar": {
    label: "Marcar o Controle de dados",
    help: "Registrar e apagar a situação dos itens, inclusive os acessos removidos.",
    missing: "Antes, dê pelo menos Consulta no Associados.",
  },
  "dados:exportar": {
    label: "Exportar dados",
    help: "Baixar planilhas do que a pessoa já vê, inclusive com dados de menores.",
  },
  "dados:importar": {
    label: "Importar dados",
    help: "Só nos módulos em que a pessoa é Editor; no Financeiro, Administrador. Inclui exportar.",
  },
  "usuarios:gerenciar": {
    label: "Ajustar permissões",
    help: "Usar esta tela para qualquer pessoa do grupo, inclusive para si.",
  },
};

export function PermissionsForm({
  userId,
  email,
  self,
  held,
  save,
}: {
  userId: string;
  email: string;
  self: boolean;
  held: string[];
  save: (previous: ActionResult, formData: FormData) => Promise<ActionResult>;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(held));
  const [state, action, pending] = useActionState(save, {});
  useActionToast(state);
  const before = new Set(held);
  const grant = ADJUSTABLE_PERMISSIONS.filter((code) => selected.has(code) && !before.has(code));
  const revoke = ADJUSTABLE_PERMISSIONS.filter((code) => !selected.has(code) && before.has(code));

  return (
    <ActionForm action={action} result={state}>
      <input type="hidden" name="userId" value={userId} />
      {grant.map((code) => (
        <input key={code} type="hidden" name="grant" value={code} />
      ))}
      {revoke.map((code) => (
        <input key={code} type="hidden" name="revoke" value={code} />
      ))}
      <SectionCard>
        <SectionHeader title={`O que ${email} pode`} />
        <ul className="m-0 list-none p-0">
          {ADJUSTABLE_PERMISSIONS.map((code) => {
            const { label, help, missing } = TEXTS[code];
            const checked = selected.has(code);
            const blocked = !checked && missingFromRole(selected, code) !== null;
            const own = self && code === "usuarios:gerenciar";
            const id = `permission-${code.replace(":", "-")}`;
            return (
              <li key={code} className="flex items-start gap-3 border-b px-4 py-3">
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  checked={checked}
                  disabled={blocked || own}
                  aria-describedby={`${id}-help`}
                  onCheckedChange={(on) => setSelected((current) => togglePermission(current, code, on))}
                />
                <div className="grid gap-0.5">
                  <Label htmlFor={id}>{label}</Label>
                  <p id={`${id}-help`} className="m-0 text-xs text-muted-foreground">
                    {help}
                    {blocked && missing && ` ${missing}`}
                    {own && " Você não pode tirar de si."}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex justify-end px-4 py-3">
          <Button type="submit" disabled={pending || (!grant.length && !revoke.length)}>
            {pending ? "Salvando…" : "Salvar permissões"}
          </Button>
        </div>
      </SectionCard>
    </ActionForm>
  );
}
