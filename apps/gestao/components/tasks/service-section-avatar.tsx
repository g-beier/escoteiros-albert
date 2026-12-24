"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@geas/ui/components/popover";
import { initials } from "@geas/ui/lib/text";

/**
 * Seção de serviço como avatar: iniciais na cor do ramo, com o rótulo ao lado. O nome inteiro aparece ao passar o mouse,
 * tocar ou abrir pelo teclado.
 */
export function ServiceSectionAvatar({ name, color }: { name: string; color: string }) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={100}
        type="button"
        aria-label={`Seção de serviço: ${name}`}
        className="relative flex shrink-0 cursor-pointer items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-1"
      >
        <span className="text-right text-xs leading-tight text-muted-foreground">
          Seção de
          <br />
          serviço
        </span>
        <span
          className="grid size-9 place-items-center rounded-full text-sm font-semibold text-foreground"
          style={{ backgroundColor: color }}
        >
          {initials(name)}
        </span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto px-3 py-2 text-sm font-semibold">
        {name}
      </PopoverContent>
    </Popover>
  );
}
