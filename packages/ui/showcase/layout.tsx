import type { ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";

/** Uma seção da vitrine, com âncora para o menu. */
export function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="m-0 mb-4 border-b pb-2 text-xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Um exemplo: título, os arquivos de `components/` que ele mostra e o componente em uso. */
export function Block({
  title,
  of,
  wide,
  children,
}: {
  title: string;
  of: readonly string[];
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={cn("min-w-0 surface p-4", wide && "xl:col-span-2")}>
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="m-0 text-sm font-semibold">{title}</h3>
        <code className="text-[11px] text-muted-foreground">{of.join(" · ")}</code>
      </header>
      {children}
    </section>
  );
}

export const Row = ({ className, ...props }: React.ComponentProps<"div">) => (
  <div className={cn("flex flex-wrap items-center gap-2", className)} {...props} />
);
