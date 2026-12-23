"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { saveAssociatesPublication } from "@/app/(associados)/associados/configuracoes/site/actions";

/** Configurações › Site: contagem de associados na página Transparência (só o Administrador muda). */
export function AssociatesPublicationForm({
  enabled,
  youth,
  adults,
  canEdit,
}: {
  enabled: boolean;
  youth: number;
  adults: number;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(saveAssociatesPublication, {} as ActionResult);
  useActionToast(state);
  const [checked, setChecked] = useState(enabled);

  return (
    <SectionCard aria-labelledby="associates-publication-title">
      <SectionHeader
        title="Contagem na página Transparência"
        titleId="associates-publication-title"
        description="O site mostra só dois números, os jovens e os adultos ativos, com registro provisório ou definitivo. Nenhum nome é publicado."
      />
      {/* sem `result`: depois de salvar, os campos continuam com o valor publicado (não limpa) */}
      <ActionForm action={action} className="grid gap-3 p-3">
        <input type="hidden" name="enabled" value={checked ? "1" : ""} />
        <div className="flex items-center gap-2">
          <Checkbox
            id="associates-count"
            checked={checked}
            onCheckedChange={(next) => setChecked(next === true)}
            disabled={!canEdit}
          />
          <Label htmlFor="associates-count">Mostrar a contagem de associados no site</Label>
        </div>
        <p className="m-0 text-sm">
          Hoje: <span className="num font-semibold">{youth}</span> jovens e{" "}
          <span className="num font-semibold">{adults}</span> adultos.
        </p>
        <p className="m-0 text-xs text-muted-foreground">
          Entradas e saídas chegam ao site em cerca de 1 hora. Desligada, o site mostra a última contagem escrita nele.
        </p>
        {canEdit ? (
          <div>
            <Button type="submit" disabled={pending || checked === enabled}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        ) : (
          <p className="m-0 text-xs text-muted-foreground">Só o Administrador do Associados publica a contagem.</p>
        )}
      </ActionForm>
    </SectionCard>
  );
}
