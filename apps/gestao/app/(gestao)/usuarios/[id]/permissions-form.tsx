"use client";

import { useActionState, useState } from "react";
import { FormFooter } from "@geas/ui/components/form-footer";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField } from "@geas/ui/components/filter-bar";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import type { PermissionPreset } from "@/lib/server/users";
import { PermissionFields } from "../permission-fields";
import type { FormAction } from "../with-toast";

const MANAGE = "usuarios:gerenciar";

export function PermissionsForm({
  userId,
  self,
  held,
  presets,
  save,
}: {
  userId: string;
  self: boolean;
  held: string[];
  presets: PermissionPreset[];
  save: FormAction;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(held));
  const [state, action, pending] = useActionState(save, {});
  useActionToast(state);
  const before = new Set(held);
  const grant = [...selected].filter((code) => !before.has(code));
  const revoke = held.filter((code) => !selected.has(code));
  const changes = grant.length + revoke.length;
  // ninguém tira de si a permissão de ajustar, nem por um modelo
  const filled = (preset: PermissionPreset) => new Set([...preset.permissions, ...(self ? [MANAGE] : [])]);
  const matching = presets.find((preset) => {
    const codes = filled(preset);
    return codes.size === selected.size && [...codes].every((code) => selected.has(code));
  });

  function fill(presetId: string) {
    const preset = presets.find(({ id }) => id === presetId);
    if (preset) setSelected(filled(preset));
  }

  return (
    <>
      {presets.length > 0 && (
        <FilterBar aria-label="Modelo">
          <FilterField label="Preencher com um modelo" htmlFor="permissions-preset">
            <OptionSelect
              id="permissions-preset"
              value={matching?.id ?? ""}
              placeholder="Escolha um modelo"
              options={presets.map(({ id, name }) => ({ value: id, label: name }))}
              onValueChange={fill}
            />
          </FilterField>
          <span className="text-xs text-muted-foreground">
            Troca a lista inteira pela do modelo. Ajuste o que quiser antes de salvar.
          </span>
        </FilterBar>
      )}
      <ActionForm action={action} result={state}>
        <input type="hidden" name="userId" value={userId} />
        {grant.map((code) => (
          <input key={code} type="hidden" name="grant" value={code} />
        ))}
        {revoke.map((code) => (
          <input key={code} type="hidden" name="revoke" value={code} />
        ))}
        <PermissionFields
          selected={selected}
          onChange={setSelected}
          before={before}
          locked={self ? { code: MANAGE, reason: "Você não pode tirar de si." } : undefined}
        />
        <FormFooter
          sticky
          className="mx-0 mt-4 mb-0 bg-background px-0"
          start={
            <span className="text-xs text-muted-foreground" role="status">
              {changes === 0 ? "" : changes === 1 ? "1 mudança" : `${changes} mudanças`}
            </span>
          }
        >
          <Button type="submit" size="lg" disabled={pending || changes === 0}>
            {pending ? "Salvando…" : "Salvar permissões"}
          </Button>
        </FormFooter>
      </ActionForm>
    </>
  );
}
