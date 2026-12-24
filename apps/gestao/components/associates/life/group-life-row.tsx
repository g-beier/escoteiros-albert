"use client";

import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { useState, type ReactNode } from "react";
import { personBar } from "@geas/ui/lib/person-bar";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import type { Star } from "@/lib/associates/scout-life";
import { StarDeliveryDialog } from "./life-notices";

export function GroupLifeRow({
  id,
  name,
  today,
  deliverable,
  hasGaps,
  color,
  children,
}: {
  id: string;
  name: string;
  today: string;
  deliverable: Star | null;
  hasGaps: boolean;
  /** Cor da pessoa (`personColors`): barra à esquerda. */
  color: string;
  children: ReactNode;
}) {
  const [delivery, setDelivery] = useState<Star | null>(null);
  const bar = personBar(color);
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
          <li
            style={bar.style}
            className={cn(
              "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 border-b px-4 py-1 last:rounded-b-xl last:border-b-0 lg:grid-cols-[15rem_minmax(0,1fr)_10.5rem_auto]",
              bar.className,
            )}
          />
        }
      >
        {children}
        <div className="flex items-center justify-end gap-1">
          <RowActionsButton groups={groups} label={`Ações de ${upperCaseName(name)}`} />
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
