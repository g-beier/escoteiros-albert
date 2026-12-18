import { cn } from "@geas/ui/lib/utils";

/** Cartão de seção (cadastros, listas, importação): superfície com borda suave, cabeçalho com título e ações. */
export function SectionCard({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("overflow-clip surface", className)} {...props} />;
}

export function SectionHeader({
  title,
  titleId,
  description,
  children,
}: {
  title: React.ReactNode;
  titleId?: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b px-4 py-2.5 sm:flex-nowrap">
      <div className="min-w-0 sm:max-w-3xl">
        <h2 id={titleId} className="m-0 text-base font-semibold">
          {title}
        </h2>
        {description && <p className="m-0 text-xs text-balance text-muted-foreground">{description}</p>}
      </div>
      {/* contagem e ações sempre à direita, na linha do título, mesmo com descrição longa */}
      {children && <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">{children}</div>}
    </header>
  );
}

/** Corpo do cartão (formulários): mesmo respiro em todos os cadastros. */
export function SectionBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("grid gap-3 p-3", className)} {...props} />;
}

/** Contagem discreta no cabeçalho ("3 ativas de 4"). */
export function SectionCount({ children }: { children: React.ReactNode }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}
