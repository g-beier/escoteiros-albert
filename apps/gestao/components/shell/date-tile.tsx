import { MONTHS_SHORT } from "@/lib/format";

/** Dia e mês à esquerda da linha, para as listas da agenda se lerem pela data. */
export function DateTile({ iso }: { iso: string }) {
  return (
    <span className="grid w-9 shrink-0 gap-0.5 text-center num">
      <span className="text-lg leading-none font-semibold">{iso.slice(8, 10)}</span>
      <span className="text-xs leading-none text-muted-foreground">{MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]}</span>
    </span>
  );
}
