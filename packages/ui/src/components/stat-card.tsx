import { Link } from "@geas/ui/components/link";
import type { ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";

const TONES = {
  success: "text-success",
  destructive: "text-destructive",
  warning: "text-caution",
  neutral: "text-foreground",
} as const;

export type StatTone = keyof typeof TONES;

/** Indicador do Início: rótulo pequeno e valor em destaque; com `href`, o cartão inteiro é link. */
export function StatCard({
  label,
  value,
  tone = "neutral",
  href,
  icon,
}: {
  label: string;
  value: ReactNode;
  tone?: StatTone;
  href?: string;
  icon?: ReactNode;
}) {
  const body = (
    <>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("flex items-center gap-1.5 num text-xl font-bold", TONES[tone])}>
        {icon}
        {value}
      </span>
    </>
  );
  const className = "surface grid gap-1 px-4 py-3";
  return href ? (
    <Link href={href} className={cn(className, "transition-colors hover:border-primary")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Lista do Início (últimos lançamentos, movimentações…): cartão com título, link "ver todos" e itens; sem itens (children vazio ou `false`), mostra `empty` ou, sem ele, só o cabeçalho. */
export function ListCard({
  title,
  titleId,
  count,
  href,
  linkLabel,
  description,
  actions,
  empty,
  children,
  className,
}: {
  title: string;
  titleId: string;
  /** Total da lista, discreto ao lado do título (quando ela mostra só as primeiras linhas). */
  count?: number;
  href?: string;
  linkLabel?: string;
  description?: ReactNode;
  actions?: ReactNode;
  empty?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const hasBody = Boolean(children || empty);
  return (
    <section aria-labelledby={titleId} className={cn("flex flex-col overflow-hidden surface", className)}>
      <header
        className={cn(
          "flex items-center justify-between gap-3 px-4 py-2.5 pointer-coarse:min-h-11",
          hasBody && "border-b",
        )}
      >
        <div className="min-w-0">
          <div className="text-sm">
            <h2 id={titleId} className="m-0 inline font-semibold">
              {title}
            </h2>
            {count !== undefined && <span className="ml-2 num text-xs text-muted-foreground">{count}</span>}
          </div>
          {description && <p className="m-0 text-xs text-pretty text-muted-foreground">{description}</p>}
        </div>
        {(href || actions) && (
          <div className="flex shrink-0 items-center gap-2">
            {href && (
              <Link href={href} className="touch-target text-xs font-semibold text-primary hover:underline">
                {linkLabel ?? "Ver todos"}
              </Link>
            )}
            {actions}
          </div>
        )}
      </header>
      {children || (empty && <p className="px-4 py-8 text-center text-xs text-muted-foreground">{empty}</p>)}
    </section>
  );
}
