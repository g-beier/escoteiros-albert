"use client";

import { upperCaseName } from "@geas/ui/lib/text";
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
  canEffectuate = false,
  children,
}: {
  expiry: HomeExpiry;
  today: string;
  canEditControl: boolean;
  canLaunch: boolean;
  canCreateDebt: boolean;
  /** Abre o assistente do POP 01 (efetivação) a partir do cartão de inscrição do perfil. */
  canEffectuate?: boolean;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<StatusTarget | null>(null);
  const { associateId, name, provisional, validity, baseYear } = expiry;
  const person = { id: associateId, name };
  const query = `registro=${encodeURIComponent(associateId)}`;
  const entryHref = `/financeiro/lancamentos/novo?${query}`;
  const groups: RowActionGroups = [
    [canEffectuate && provisional && { label: "Registro definitivo…", href: `/associados/${associateId}#inscricao` }],
    [
      canLaunch && { label: "Registrar renovação", href: `${entryHref}&direcao=saida` },
      canLaunch && { label: "Receber pagamento", href: `${entryHref}&direcao=entrada` },
      canCreateDebt && { label: "Criar dívida", href: `/financeiro/mensalidades/devedores?${query}` },
    ],
    [
      canEditControl && validity && { label: "Atualizar validade", onSelect: () => setTarget({ person, ...validity }) },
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
        {!provisional && (canLaunch || canCreateDebt || canEditControl) ? (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">{children}</div>
        ) : (
          <Link
            href={`/associados/${associateId}`}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm"
          >
            {children}
          </Link>
        )}
        <RowActionsButton groups={groups} label={`Ações de ${expiry.item}: ${upperCaseName(name)}`} />
      </RowContextMenu>
      {target && <ControlStatusDialog target={target} today={today} onClose={() => setTarget(null)} />}
    </>
  );
}
