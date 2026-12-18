import type { ReactNode } from "react";
import { IconChevronRight, IconX } from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";

/**
 * Aviso de pendência no cabeçalho da página (linha `notices` do PageHeader): ícone, número e texto, levando à lista
 * filtrada ("12 para revisar ›"). Com o filtro já aplicado (`active`), o mesmo aviso vira o jeito de tirá-lo (×).
 * Um formato só para todos os avisos; ações (exportar, criar) são botões, nunca avisos.
 */
export function AttentionLink({
  href,
  icon,
  active = false,
  tone = "caution",
  title,
  children,
}: {
  href: string;
  icon: ReactNode;
  active?: boolean;
  /** `urgent`: vermelho suave (como o selo "Vencido"), para o que já venceu ou vence nos próximos dias. */
  tone?: "caution" | "urgent";
  title?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      title={title}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border border-caution-line bg-caution-soft pr-2 pl-2.5 text-xs font-semibold text-caution no-underline transition-colors hover:bg-[color-mix(in_oklch,var(--color-caution-soft),var(--color-caution)_10%)] pointer-coarse:h-9 [&_svg]:size-4 [&_svg]:shrink-0",
        active && "border-caution",
        // o mesmo vermelho suave do selo "Vencido" (Badge destructive), não um bloco cheio
        tone === "urgent" && "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20",
        tone === "urgent" && active && "border-destructive",
      )}
    >
      {icon}
      <span>{children}</span>
      {active ? (
        <>
          <IconX aria-hidden />
          <span className="sr-only">(tirar o filtro)</span>
        </>
      ) : (
        <IconChevronRight aria-hidden />
      )}
    </Link>
  );
}
