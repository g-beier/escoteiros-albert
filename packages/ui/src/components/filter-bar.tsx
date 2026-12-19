import type { ComponentProps, ReactNode } from "react";
import { IconSearch } from "@tabler/icons-react";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Toggle } from "@geas/ui/components/toggle";
import { cn } from "@geas/ui/lib/utils";

/**
 * Barra de filtros de uma lista, a mesma em todos os módulos, logo abaixo do cabeçalho da página:
 * busca primeiro, depois os filtros (selects com rótulo ao lado, `FilterField`), os botões de alternar
 * ("Só as minhas", "Só pendências") e "Limpar filtros"; à direita (`end`), o que muda só a arrumação da lista
 * ("Agrupar por", "Colunas"). Uma linha de controles de 28px, que quebra em telas estreitas.
 */
export function FilterBar({
  children,
  end,
  className,
  ...props
}: Omit<ComponentProps<"section">, "children"> & { children?: ReactNode; end?: ReactNode }) {
  return (
    <section
      aria-label="Filtros"
      className={cn("flex flex-wrap items-center gap-2", className)}
      data-slot="filter-bar"
      {...props}
    >
      {children}
      {end && <div className="ml-auto flex flex-wrap items-center gap-2">{end}</div>}
    </section>
  );
}

/**
 * Campo de busca das listas: lupa, só `aria-label` e exemplo no placeholder (regra dos campos de busca),
 * largura fixa a partir de `sm` (22rem) para não esticar a linha inteira. Com texto, a borda fica roxa.
 */
export function SearchField({
  label,
  className,
  value,
  ...props
}: Omit<ComponentProps<typeof Input>, "type" | "aria-label"> & { label: string }) {
  const filled = typeof value === "string" ? value.trim() !== "" : Boolean(value);
  return (
    <div className={cn("relative w-full min-w-48 sm:w-88", className)}>
      <IconSearch
        className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        aria-label={label}
        className={cn("pl-7", filled && "border-primary")}
        value={value}
        {...props}
      />
    </div>
  );
}

/**
 * Filtro com rótulo visível ao lado do controle ("Situação [Ativos]"), no mesmo desenho do seletor de ano do
 * cabeçalho: a linha de filtros fica com uma altura só, sem rótulos empilhados.
 */
export function FilterField({
  label,
  htmlFor,
  id,
  children,
  className,
}: {
  label: ReactNode;
  /** id do controle (para `<label htmlFor>`). */
  htmlFor?: string;
  /** id do rótulo, para controles sem `htmlFor` (grupos de botões: `aria-labelledby`). */
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Label htmlFor={htmlFor} id={id} className="text-xs font-normal whitespace-nowrap text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

/**
 * Filtro rápido de alternar na barra ("Para revisar 3", "Provisório 1"): um `Toggle` contorno com a contagem ao
 * lado, sempre no mesmo lugar da barra. Sem nada a mostrar (0) e desligado, fica desabilitado em vez de sumir, para a
 * barra não mudar de forma. `tone="caution"`: a contagem em âmbar, quando há algo vencido ou vencendo.
 */
export function FilterToggle({
  count,
  tone,
  children,
  pressed,
  disabled,
  className,
  ...props
}: ComponentProps<typeof Toggle> & { count?: number; tone?: "caution" }) {
  return (
    <Toggle
      variant="outline"
      pressed={pressed}
      disabled={disabled ?? (!pressed && count === 0)}
      className={cn("gap-1.5 pointer-coarse:h-9", className)}
      {...props}
    >
      {children}
      {count !== undefined && (
        <span
          className={cn(
            "inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-muted px-1 num text-[11px] leading-none font-semibold text-foreground group-aria-pressed/toggle:bg-primary-foreground/20 group-aria-pressed/toggle:text-primary-foreground",
            tone === "caution" && "bg-caution-soft text-caution",
          )}
        >
          {count}
        </span>
      )}
    </Toggle>
  );
}
