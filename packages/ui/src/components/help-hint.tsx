"use client";

import type * as React from "react";
import { IconHelpCircle } from "@tabler/icons-react";
import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";

/**
 * Botão "?" ao lado do rótulo de um campo que abre uma explicação curta. É um popover (clique ou toque), não um
 * tooltip: no celular não existe "passar o mouse". Fica fora do `<Label>` para o clique não focar o campo. `-my-1`
 * mantém a altura da linha igual à do rótulo (12px), para o campo alinhar com os vizinhos sem "?".
 */
export function HelpHint({
  label,
  children,
  className,
}: {
  /** Nome acessível do botão, ex.: "O que é o nome do lançamento". */
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        aria-label={label}
        className={cn(
          "-my-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground/70 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:text-muted-foreground",
          className,
        )}
      >
        <IconHelpCircle className="size-3.5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 gap-1 bg-popover p-2.5 text-xs leading-relaxed text-muted-foreground shadow-sm ring-border"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
