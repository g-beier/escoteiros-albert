"use client";

import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { PERMISSION_GROUPS, type PermissionText } from "@/lib/permission-labels";
import { togglePermission } from "@/lib/permissions";

/** Todas as permissões, por assunto, para marcar. Com `before`, diz o que cada mudança vai fazer ao salvar. */
export function PermissionFields({
  selected,
  onChange,
  before,
  locked,
}: {
  selected: ReadonlySet<string>;
  onChange: (next: ReadonlySet<string>) => void;
  before?: ReadonlySet<string>;
  /** Permissão que não pode ser desmarcada, com o motivo. */
  locked?: { code: string; reason: string };
}) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {PERMISSION_GROUPS.map(({ title, items }) => (
        <SectionCard key={title}>
          <SectionHeader title={title} />
          <ul className="m-0 list-none p-0">
            {Object.entries<PermissionText>(items).map(([code, { label, help }]) => {
              const checked = selected.has(code);
              const changed = before && before.has(code) !== checked;
              const id = `permission-${code.replace(":", "-")}`;
              return (
                <li key={code} className="flex items-start gap-3 border-b px-4 py-2.5 last:border-b-0">
                  <Checkbox
                    id={id}
                    className="mt-0.5"
                    checked={checked}
                    disabled={locked?.code === code}
                    aria-describedby={`${id}-help`}
                    onCheckedChange={(on) => onChange(togglePermission(selected, code, on))}
                  />
                  <div className="grid gap-0.5">
                    <Label htmlFor={id}>{label}</Label>
                    <p id={`${id}-help`} className="m-0 text-xs text-muted-foreground">
                      {help}
                      {locked?.code === code && ` ${locked.reason}`}
                      {changed && (
                        <strong className="font-semibold text-foreground">
                          {checked ? " Vai ganhar ao salvar." : " Vai perder ao salvar."}
                        </strong>
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      ))}
    </div>
  );
}
