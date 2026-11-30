import type { ComponentProps, ReactNode } from "react";
import { IconFileUpload } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";

/**
 * Campo de arquivo: uma caixa tracejada com ícone e texto (o nome escolhido ou o convite) que abre o seletor do
 * sistema. O `<input type="file">` fica escondido dentro; o rótulo visível vem de fora (`<Label htmlFor={id}>`).
 * `size="lg"` para telas de celular (registro rápido).
 */
export function FilePicker({
  id,
  text,
  icon,
  size = "default",
  live = false,
  className,
  ...input
}: Omit<ComponentProps<"input">, "type" | "size" | "className"> & {
  id: string;
  /** O que mostrar: nome(s) do arquivo escolhido, ou o convite ("Escolher arquivo…"). */
  text: ReactNode;
  icon?: ReactNode;
  size?: "default" | "lg";
  /** Anuncia mudanças do texto (ex.: "Enviando…"). */
  live?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input bg-card transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-muted has-disabled:cursor-wait has-disabled:opacity-60",
        size === "lg" ? "min-h-11 px-3 text-base sm:text-sm" : "h-7 px-2 text-xs pointer-coarse:h-9",
        className,
      )}
    >
      {icon ?? (
        <IconFileUpload
          className={cn("shrink-0 text-muted-foreground", size === "lg" ? "size-5" : "size-4")}
          aria-hidden
        />
      )}
      <span className="min-w-0 truncate" aria-live={live ? "polite" : undefined}>
        {text}
      </span>
      <input id={id} type="file" className="sr-only" {...input} />
    </label>
  );
}
