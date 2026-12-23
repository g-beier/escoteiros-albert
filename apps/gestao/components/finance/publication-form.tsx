"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { saveFinancePublication } from "@/app/(financeiro)/financeiro/configuracoes/site-actions";

const monthLabel = (end: string) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${end}T12:00Z`),
  );

/** Configurações › Site: até que mês encerrado a página Transparência mostra as contas (só o Administrador muda). */
export function FinancePublicationForm({
  until,
  months,
  canEdit,
}: {
  until: string | null;
  months: string[];
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState(saveFinancePublication, {} as ActionResult);
  useActionToast(state);
  const [value, setValue] = useState(until ?? "");
  const options = until && !months.includes(until) ? [until, ...months] : months;

  return (
    <SectionCard aria-labelledby="finance-publication-title">
      <SectionHeader
        title="Contas na página Transparência"
        titleId="finance-publication-title"
        description="O site mostra o total de cada rubrica por mês, em todos os anos até o mês escolhido. Nomes, descrições e lançamentos não são publicados."
      />
      {/* sem `result`: depois de salvar, os campos continuam com o valor publicado (não limpa) */}
      <ActionForm action={action} className="grid gap-3 p-3">
        <input type="hidden" name="until" value={value} />
        <div className="grid max-w-xs gap-1.5">
          <Label htmlFor="finance-until">Publicar contas até</Label>
          <OptionSelect
            id="finance-until"
            value={value}
            onValueChange={setValue}
            options={options.map((end) => ({ value: end, label: monthLabel(end) }))}
            emptyLabel="Não publicar"
            disabled={!canEdit}
          />
        </div>
        <p className="m-0 text-xs text-muted-foreground">
          Só meses encerrados. Confira antes os lançamentos para revisar e os nomes das rubricas: tudo o que aparece no
          site é público. Correções em meses publicados chegam ao site em cerca de 1 hora.
        </p>
        {canEdit ? (
          <div>
            <Button type="submit" disabled={pending || value === (until ?? "")}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        ) : (
          <p className="m-0 text-xs text-muted-foreground">Só o Administrador do Financeiro publica as contas.</p>
        )}
      </ActionForm>
    </SectionCard>
  );
}
