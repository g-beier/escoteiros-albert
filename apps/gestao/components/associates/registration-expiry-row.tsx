"use client";

import { useState, type ReactNode } from "react";
import { Link } from "@geas/ui/components/link";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import type { HomeExpiry } from "@/lib/server/associates/home";
import { ControlStatusDialog, type StatusTarget } from "./control-status-dialog";

export function RegistrationExpiryRow({
  expiry,
  today,
  canEditControl,
  canLaunch,
  canCreateDebt,
  children,
}: {
  expiry: HomeExpiry;
  today: string;
  canEditControl: boolean;
  canLaunch: boolean;
  canCreateDebt: boolean;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<StatusTarget | null>(null);
  const { associateId, name, isRegistration, validity, baseYear } = expiry;
  const person = { id: associateId, name };
  const finance = isRegistration && canLaunch;
  const debt = isRegistration && canCreateDebt;
  const query = `registro=${encodeURIComponent(associateId)}`;
  const entryHref = `/financeiro/lancamentos/novo?${query}`;
  const groups: RowActionGroups = [
    [
      finance && { label: "Registrar renovação", href: `${entryHref}&direcao=saida` },
      finance && { label: "Receber pagamento", href: `${entryHref}&direcao=entrada` },
      debt && { label: "Criar dívida", href: `/financeiro/mensalidades/devedores?${query}` },
    ],
    [
      canEditControl && { label: "Atualizar validade", onSelect: () => setTarget({ person, ...validity }) },
      canEditControl &&
        baseYear && {
          label: "Atualizar ano-base",
          onSelect: () => setTarget({ person, ...baseYear }),
        },
    ],
  ];

  return (
    <>
      <RowContextMenu
        groups={groups}
        render={
          <li className="flex items-center gap-1 border-t pr-2 first:border-t-0 focus-within:bg-muted hover:bg-muted" />
        }
      >
        {finance || debt || canEditControl ? (
          <div className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2 text-sm">{children}</div>
        ) : (
          <Link
            href={`/associados/${associateId}`}
            className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2 text-sm"
          >
            {children}
          </Link>
        )}
        <RowActionsButton groups={groups} label={`Ações de ${expiry.item}: ${name}`} />
      </RowContextMenu>
      {target && <ControlStatusDialog target={target} today={today} onClose={() => setTarget(null)} />}
    </>
  );
}
