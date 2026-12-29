import { cn } from "@geas/ui/lib/utils";
import { money } from "@/lib/format";

export type PaymentMethodOption = { id: string; name: string; active: boolean };

export const brl = (cents: number) => money(cents / 100);

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

export function Amount({ cents, className }: { cents: number; className?: string }) {
  return (
    <span
      className={cn(
        "shrink-0 text-right num font-semibold whitespace-nowrap",
        cents < 0 ? "text-destructive" : "text-success",
        className,
      )}
    >
      {brl(cents)}
    </span>
  );
}
