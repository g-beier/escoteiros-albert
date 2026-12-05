"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@geas/ui/components/button";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import type { Star } from "@/lib/associates/scout-life";
import { StarDeliveryDialog } from "./life-notices";

export function GroupLifeRow({
  id,
  name,
  today,
  deliverable,
  showDelivery,
  hasGaps,
  children,
}: {
  id: string;
  name: string;
  today: string;
  deliverable: Star | null;
  showDelivery: boolean;
  hasGaps: boolean;
  children: ReactNode;
}) {
  const [delivery, setDelivery] = useState<Star | null>(null);
  const profile = `/associados/${id}`;
  const life = `${profile}/vida-escoteira`;
  const groups: RowActionGroups = [
    [deliverable && { label: "Registrar entrega…", onSelect: () => setDelivery(deliverable) }],
    [
      { label: "Ver associado", href: profile },
      { label: "Ver detalhes da vida escoteira", href: life },
      hasGaps && { label: "Ver períodos de atividade", href: `${life}#periods-title` },
    ],
  ];

  return (
    <>
      <RowContextMenu
        groups={groups}
        render={
          <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 border-b px-4 py-1 last:border-b-0 lg:grid-cols-[15rem_minmax(0,1fr)_10.5rem_8.5rem]" />
        }
      >
        {children}
        <div className="flex items-center justify-end gap-1">
          {showDelivery && deliverable && (
            <Button
              variant="outline"
              size="sm"
              className="hidden lg:inline-flex"
              onClick={() => setDelivery(deliverable)}
            >
              Registrar entrega…
            </Button>
          )}
          <RowActionsButton groups={groups} label={`Ações de ${name}`} />
        </div>
      </RowContextMenu>
      {delivery && (
        <StarDeliveryDialog
          associateId={id}
          name={name}
          star={delivery}
          today={today}
          onClose={() => setDelivery(null)}
        />
      )}
    </>
  );
}
