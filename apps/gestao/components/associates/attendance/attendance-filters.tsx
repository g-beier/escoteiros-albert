"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconEye, IconEyeOff } from "@tabler/icons-react";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";

/** Jovens: esconder seções da grade (`?ocultar=<ids>`), mantendo os outros filtros. */
export function SectionFilter({ sections, hidden }: { sections: { id: string; name: string }[]; hidden: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const apply = (next: string[]) => {
    const query = new URLSearchParams(params);
    if (next.length) query.set("ocultar", next.join(","));
    else query.delete("ocultar");
    const text = query.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  if (sections.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span id="filter-sections-label" className="mr-1 text-xs font-medium text-muted-foreground">
        Ocultar seção
      </span>
      <ToggleGroup
        multiple
        variant="outline"
        aria-labelledby="filter-sections-label"
        value={hidden}
        onValueChange={(next) => apply(next as string[])}
        className="flex-wrap"
      >
        {sections.map((section) => {
          const off = hidden.includes(section.id);
          return (
            <ToggleGroupItem
              key={section.id}
              value={section.id}
              className={cn(off && "text-muted-foreground line-through")}
            >
              {off ? (
                <IconEyeOff data-icon="inline-start" aria-hidden />
              ) : (
                <IconEye data-icon="inline-start" aria-hidden />
              )}
              {section.name}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    </div>
  );
}
