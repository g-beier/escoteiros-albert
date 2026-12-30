"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@geas/ui/components/button";
import { FilterField } from "@geas/ui/components/filter-bar";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { saveVersion } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";

export function VersionSelect({
  name,
  label,
  value,
  emptyLabel,
  options,
}: {
  name: string;
  label: string;
  value: string;
  emptyLabel?: string;
  options: { value: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <FilterField label={label} htmlFor={`version-${name}`}>
      <OptionSelect
        id={`version-${name}`}
        className="w-auto"
        value={value}
        emptyLabel={emptyLabel}
        options={options}
        onValueChange={(next) => {
          const params = new URLSearchParams(window.location.search);
          if (next) params.set(name, next);
          else params.delete(name);
          router.push(`/acoes/plano-de-grupo/alteracoes?${params}`);
        }}
      />
    </FilterField>
  );
}

/** Guarda o plano como está, com nome ("Revisão de junho"), para comparar depois. */
export function SaveVersionButton({ planId }: { planId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Guardar versão
      </Button>
      {open && (
        <ActionDialog
          open
          onOpenChange={setOpen}
          title="Guardar versão do plano"
          description="Guarda como o ano está agora: o plano, as ações e os eventos, para comparar depois."
          action={saveVersion}
          submitLabel="Guardar"
          hidden={{ planId }}
        >
          <Field id="version-label" name="label" label="Nome da versão" className="sm:col-span-2">
            <Input id="version-label" name="label" placeholder="Revisão de junho" maxLength={80} required />
          </Field>
        </ActionDialog>
      )}
    </>
  );
}
