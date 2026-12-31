"use client";

import { useTransition, type ReactNode } from "react";
import { IconPencil } from "@tabler/icons-react";
import { toast } from "sonner";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { RowActionsButton, type RowAction, type RowActionGroups } from "@/components/shell/row-actions";

/**
 * Linha de cadastro nas Configurações (contas, formas de pagamento, divisões, famílias, itens de controle): o mesmo
 * jeito em todos os módulos. A coluna Status só mostra a situação; a última coluna tem o lápis (Editar) e o ⋯ com
 * Inativar/Reativar e Excluir, as mesmas ações do clique direito na linha (`RowContextMenu`).
 *
 * Excluir só vale para o que nunca foi usado: quando há uso, o item aparece desabilitado com o motivo, e Inativar é o
 * caminho (some dos cadastros novos e continua nos antigos).
 */

/** Ativa (o normal, em texto discreto) / Inativa (selo) (`feminine`: conta, família, divisão; senão item). */
export function ActiveBadge({ active, feminine = true }: { active: boolean; feminine?: boolean }) {
  if (active) return <span className="text-xs text-muted-foreground">{feminine ? "Ativa" : "Ativo"}</span>;
  return (
    <Badge size="md" variant="muted">
      {feminine ? "Inativa" : "Inativo"}
    </Badge>
  );
}

/** Item de menu Excluir que explica por que não dá, em vez de sumir. */
function deleteAction(onDelete: () => void, blocked: string | null | undefined): RowAction {
  return {
    label: blocked ? (
      <span className="grid gap-0.5">
        <span>Excluir</span>
        <span className="text-xs text-muted-foreground">{blocked}</span>
      </span>
    ) : (
      "Excluir…"
    ),
    destructive: !blocked,
    disabled: !!blocked,
    onSelect: blocked ? undefined : onDelete,
  };
}

export type CatalogActions = {
  /** Abre o diálogo de edição. */
  onEdit?: () => void;
  /** Ações próprias do cadastro (ex.: "Nova subdivisão"), no primeiro grupo, depois de Editar. */
  extra?: (RowAction | false | null | undefined)[];
  active?: boolean;
  onToggle?: () => void;
  onDelete?: () => void;
  /** Motivo de não poder excluir (ex.: "Tem 12 lançamentos"); vazio = pode. */
  deleteBlocked?: string | null;
  /** Uma ação da linha está rodando: Inativar e Excluir ficam desabilitados até ela voltar. */
  busy?: boolean;
};

/** Grupos de ações de uma linha de cadastro, para o ⋯ e o clique direito. */
export function catalogActionGroups({
  onEdit,
  extra = [],
  active,
  onToggle,
  onDelete,
  deleteBlocked,
  busy = false,
}: CatalogActions): RowActionGroups {
  const remove = onDelete && deleteAction(onDelete, deleteBlocked);
  return [
    [onEdit && { label: "Editar…", onSelect: onEdit }, ...extra],
    [onToggle && { label: active ? "Inativar" : "Reativar", onSelect: onToggle, disabled: busy }],
    [remove && { ...remove, disabled: remove.disabled || busy }],
  ];
}

/** Última célula da linha: lápis para editar (o caminho mais comum, à vista) e ⋯ com o resto. */
export function CatalogRowActions({
  name,
  groups,
  onEdit,
  children,
}: {
  /** Nome do registro, para os rótulos acessíveis. */
  name: string;
  groups: RowActionGroups;
  onEdit?: () => void;
  /** Botões próprios antes do lápis, raros. */
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      {children}
      {onEdit && (
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Editar ${name}`} onClick={onEdit}>
          <IconPencil />
        </Button>
      )}
      <RowActionsButton groups={groups} label={`Mais ações de ${name}`} />
    </div>
  );
}

/**
 * Executa uma Server Action de cadastro (inativar, excluir) e mostra o resultado; `confirm` pede confirmação antes.
 * Devolve `[run, pending]`.
 */
export function useCatalogCommand() {
  const [pending, start] = useTransition();
  const run = async (
    action: () => Promise<ActionResult>,
    /** Vermelho por padrão (exclusões); `destructive: false` para o que dá para desfazer. */
    confirm?: { title: string; description?: ReactNode; confirmLabel: string; destructive?: boolean },
  ) => {
    // A confirmação fica fora da transition: dentro dela, o diálogo só apareceria quando a transition terminasse.
    if (confirm && !(await confirmAction({ destructive: true, ...confirm }))) return;
    start(async () => {
      const result = await action();
      if (result.error) toast.error(result.error);
      else if (result.success) (result.tone === "neutral" ? toast.info : toast.success)(result.success);
    });
  };
  return [run, pending] as const;
}
