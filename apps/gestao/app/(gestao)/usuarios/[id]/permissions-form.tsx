"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { PERMISSION_GROUPS, permissionLabel, type PermissionText } from "@/lib/permission-labels";
import { ADJUSTABLE_PERMISSIONS, isAdjustable, missingFromRole, togglePermission } from "@/lib/permissions";

export function PermissionsForm({
  userId,
  self,
  held,
  save,
}: {
  userId: string;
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

  const changes = grant.length + revoke.length;

  return (
    <ActionForm action={action} result={state}>
      <input type="hidden" name="userId" value={userId} />
      {grant.map((code) => (
        <input key={code} type="hidden" name="grant" value={code} />
      ))}
      {revoke.map((code) => (
        <input key={code} type="hidden" name="revoke" value={code} />
      ))}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {PERMISSION_GROUPS.map(({ title, items }) => {
          const shown = Object.entries<PermissionText>(items).filter(([code]) => isAdjustable(code));
          return (
            shown.length > 0 && (
              <SectionCard key={title}>
                <SectionHeader title={title} />
                <ul className="m-0 list-none p-0">
                  {shown.map(([code, { label, help }]) => {
                    const checked = selected.has(code);
                    const missing = checked ? null : missingFromRole(selected, code);
                    const own = self && code === "usuarios:gerenciar";
                    const id = `permission-${code.replace(":", "-")}`;
                    return (
                      <li key={code} className="flex items-start gap-3 border-b px-4 py-2.5 last:border-b-0">
                        <Checkbox
                          id={id}
                          className="mt-0.5"
                          checked={checked}
                          disabled={missing !== null || own}
                          aria-describedby={`${id}-help`}
                          onCheckedChange={(on) => setSelected((current) => togglePermission(current, code, on))}
                        />
                        <div className="grid gap-0.5">
                          <Label htmlFor={id}>{label}</Label>
                          <p id={`${id}-help`} className="m-0 text-xs text-muted-foreground">
                            {help}
                            {missing && ` Exige “${permissionLabel(missing)}”, que vem do papel no módulo.`}
                            {own && " Você não pode tirar de si."}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </SectionCard>
            )
          );
        })}
      </div>
      <div className="sticky bottom-0 mt-4 flex items-center justify-end gap-3 border-t bg-background py-3">
        <span className="text-xs text-muted-foreground" role="status">
          {changes === 0 ? "" : changes === 1 ? "1 mudança" : `${changes} mudanças`}
        </span>
        <Button type="submit" disabled={pending || changes === 0}>
          {pending ? "Salvando…" : "Salvar permissões"}
        </Button>
      </div>
    </ActionForm>
  );
}
