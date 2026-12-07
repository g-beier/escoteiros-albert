"use client";

import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { saveRevenueInvoiceGroup } from "@/app/(financeiro)/financeiro/recibos/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import type { InvoiceCategory, InvoiceGroup } from "@/lib/server/finance/revenue-invoices";

export function InvoiceGroupSettings({
  groups,
  categories,
}: {
  groups: InvoiceGroup[];
  categories: InvoiceCategory[];
}) {
  const [editing, setEditing] = useState<InvoiceGroup | "new" | null>(null);
  const current = editing === "new" ? null : editing;
  const groupByCategory = new Map(groups.flatMap((group) => group.categoryIds.map((id) => [id, group] as const)));
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  return (
    <SectionCard>
      <SectionHeader
        title="Grupos de rubricas para notas fiscais"
        description="As receitas das rubricas de cada grupo são somadas por mês em Comprovantes. Cada rubrica pode pertencer a um grupo."
      >
        <Button type="button" onClick={() => setEditing("new")}>
          Novo grupo
        </Button>
      </SectionHeader>
      {groups.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">Nenhum grupo cadastrado.</p>
      ) : (
        <ul className="divide-y">
          {groups.map((group) => {
            const names = group.categoryIds.flatMap((id) => categoryById.get(id)?.name ?? []);
            return (
              <li key={group.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{group.name}</p>
                  <p className="text-sm text-muted-foreground">{names.join(" · ") || "Sem rubricas elegíveis."}</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing(group)}>
                  Editar <span className="sr-only">{group.name}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <ActionDialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={current ? "Editar grupo de notas fiscais" : "Novo grupo de notas fiscais"}
          description="Alterar as rubricas recalcula a conferência de todos os meses. As notas já registradas no grupo continuam vinculadas a ele."
          action={saveRevenueInvoiceGroup}
          submitLabel="Salvar grupo"
          hidden={{ id: current?.id ?? "" }}
        >
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="invoice-group-name">Nome do grupo</Label>
            <Input
              id="invoice-group-name"
              name="name"
              defaultValue={current?.name}
              required
              minLength={2}
              maxLength={100}
            />
          </div>
          <fieldset className="min-w-0 sm:col-span-2">
            <legend className="mb-1.5 text-sm font-medium">Rubricas de receita</legend>
            {categories.length ? (
              <div className="max-h-64 overflow-y-auto rounded-md border p-2">
                {categories.map((category) => {
                  const owner = groupByCategory.get(category.id);
                  const assignedElsewhere = owner !== undefined && owner.id !== current?.id;
                  return (
                    <label key={category.id} className="flex items-baseline gap-2 rounded-sm px-2 py-1.5 text-sm">
                      <input
                        type="checkbox"
                        name="categories"
                        value={category.id}
                        defaultChecked={owner !== undefined && owner.id === current?.id}
                        disabled={assignedElsewhere}
                        className="accent-primary"
                      />
                      <span>
                        {category.name}
                        {!category.active && <span className="text-muted-foreground"> · Inativa</span>}
                        {assignedElsewhere && <span className="text-muted-foreground"> · {owner.name}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma rubrica elegível para nota fiscal.</p>
            )}
          </fieldset>
        </ActionDialog>
      )}
    </SectionCard>
  );
}
