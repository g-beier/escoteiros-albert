import type { ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";

/**
 * Estado vazio de uma lista ou tabela: o que aconteceu (título), por quê ou o que fazer (descrição) e, se houver,
 * a ação. Fica fora da área que rola de lado, para não sumir no celular em tabelas largas.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div data-slot="empty-state" className={cn("grid justify-items-center gap-1.5 px-4 py-8 text-center", className)}>
      <p className="m-0 text-sm font-medium text-foreground">{title}</p>
      {description && <p className="m-0 max-w-prose text-xs text-muted-foreground">{description}</p>}
      {action && <div className="mt-1.5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
