"use client";

import { useRouter } from "next/navigation";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { FilterField } from "@geas/ui/components/filter-bar";

/** Seletor de ano compacto do cabeçalho: cada ano leva ao seu link (o servidor monta os links, com os demais filtros). */
export function YearSelect({ year, links }: { year: number; links: { year: number; href: string }[] }) {
  const router = useRouter();
  return (
    <FilterField label="Ano" htmlFor="year-select">
      <OptionSelect
        id="year-select"
        value={String(year)}
        className="w-auto"
        placeholder="Ano"
        options={links.map((link) => ({ value: String(link.year), label: String(link.year) }))}
        onValueChange={(value) => {
          const link = links.find((l) => String(l.year) === value);
          if (link) router.push(link.href);
        }}
      />
    </FilterField>
  );
}
