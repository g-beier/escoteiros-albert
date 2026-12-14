"use client";

import { upperCaseName } from "@geas/ui/lib/text";
import { useState, type ReactNode } from "react";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { branchLabels, type ScoutBranch } from "@/lib/associates/model";
import type { Star } from "@/lib/associates/scout-life";
import { PassageDialog } from "./associate-actions";
import { StarDeliveryDialog } from "./life/life-notices";
import type { Catalog } from "./placement-select";

type AlertAction =
  { kind: "star"; star: Star } | { kind: "passage"; branch: ScoutBranch; next: ScoutBranch; catalog: Catalog };

export function HomeAssociateAlertRow({
  id,
  name,
  today,
  canRead,
  action,
  children,
}: {
  id: string;
  name: string;
  today: string;
  canRead: boolean;
  action: AlertAction | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const profile = `/associados/${id}`;
  const label = action?.kind === "star" ? "Registrar entrega…" : "Registrar passagem…";
  const groups: RowActionGroups = [
    [action && { label, onSelect: () => setOpen(true) }],
    [
      canRead && { label: "Ver associado", href: profile },
      canRead && { label: "Ver vida escoteira", href: `${profile}/vida-escoteira` },
    ],
  ];

  return (
    <>
      <RowContextMenu
        groups={groups}
        includeLinks
        render={
          <li className="flex items-center gap-1 border-t pr-2 first:border-t-0 focus-within:bg-muted hover:bg-muted" />
        }
      >
        {children}
        <RowActionsButton groups={groups} label={`Ações de ${upperCaseName(name)}`} />
      </RowContextMenu>
      {open && action?.kind === "star" && (
        <StarDeliveryDialog
          associateId={id}
          name={name}
          star={action.star}
          today={today}
          onClose={() => setOpen(false)}
        />
      )}
      {open && action?.kind === "passage" && (
        <PassageDialog
          associateId={id}
          name={name}
          origin={branchLabels[action.branch]}
          next={action.next}
          catalog={action.catalog}
          today={today}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
