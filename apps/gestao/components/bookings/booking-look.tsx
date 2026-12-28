import { cn } from "@geas/ui/lib/utils";

/** A cor da seção escurecida o bastante para aparecer sobre branco (o amarelo da Alcateia some puro). */
const strong = (fill: string) => `color-mix(in oklab, ${fill} 80%, var(--foreground))`;

/** Reserva na grade: a cor da seção em meio-tom e contorno fino, mais forte. O pedido fica sem véu, tracejado. */
export const bookingLook = (fill: string, pending: boolean) => ({
  background: pending ? "var(--card)" : `color-mix(in oklab, ${fill} 55%, var(--card))`,
  borderColor: pending ? strong(fill) : `color-mix(in oklab, ${fill} 82%, var(--foreground))`,
});

/** Bolinha que identifica a seção, igual na grade, nos detalhes e na programação. */
export function SectionDot({ fill, className }: { fill: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-2.5 shrink-0 rounded-full border", className)}
      style={{ background: fill, borderColor: strong(fill) }}
    />
  );
}
