"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { FormFooter } from "@geas/ui/components/form-footer";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import type { PermissionPreset } from "@/lib/server/users";
import { savePreset } from "../actions";
import { PermissionFields } from "../permission-fields";
import { withToast } from "../with-toast";

/** Criar ou mudar um modelo. Salvo, volta para a lista. */
export function PresetForm({ preset }: { preset?: PermissionPreset }) {
  const router = useRouter();
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(preset?.permissions));
  const [state, action, pending] = useActionState(
    withToast(savePreset, () => router.push("/usuarios/modelos")),
    {},
  );
  return (
    <ActionForm action={action} result={state}>
      <input type="hidden" name="presetId" value={preset?.id ?? ""} />
      {[...selected].map((code) => (
        <input key={code} type="hidden" name="permission" value={code} />
      ))}
      <div className="mb-4 grid items-start gap-3 sm:grid-cols-[minmax(200px,20rem)_1fr]">
        <div className="grid gap-1.5">
          <Label htmlFor="preset-name">Nome</Label>
          <Input
            id="preset-name"
            name="name"
            defaultValue={preset?.name}
            placeholder="Ex.: Tesouraria"
            maxLength={60}
            autoComplete="off"
            required
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="preset-description">Descrição (opcional)</Label>
          <Input
            id="preset-description"
            name="description"
            defaultValue={preset?.description}
            placeholder="Ex.: Lança, e outra pessoa revisa."
            maxLength={200}
            autoComplete="off"
          />
        </div>
      </div>
      <PermissionFields selected={selected} onChange={setSelected} />
      <FormFooter
        sticky
        className="mx-0 mt-4 mb-0 bg-background px-0"
        start={
          <span className="text-xs text-muted-foreground" role="status">
            {selected.size === 0
              ? "Escolha ao menos uma permissão"
              : selected.size === 1
                ? "1 permissão"
                : `${selected.size} permissões`}
          </span>
        }
      >
        <Button type="submit" size="lg" disabled={pending || selected.size === 0}>
          {pending ? "Salvando…" : "Salvar modelo"}
        </Button>
      </FormFooter>
    </ActionForm>
  );
}
