/**
 * Arrastar a linha na chamada rápida dos jovens (/rapido/frequencia), como nos apps de celular: para a direita marca
 * presença, para a esquerda falta. Curto dá a marca comum (OK / F); puxando mais aparece a outra do mesmo lado
 * (`–` "não estava" junto do OK, FJ junto do F). Regras puras: o componente só mede e anima.
 */

/** Marca escolhida pelo arrasto (`null` = não chegou a marcar). */
export type SwipeMark = "ok" | "na" | "f" | "fj";

/** Distâncias (px) a partir das quais o arrasto marca: curto e longo. Proporcionais à largura da linha, com mínimo. */
export function swipeThresholds(width: number) {
  return { short: Math.max(56, width * 0.18), long: Math.max(140, width * 0.45) };
}

/** Marca que o arrasto de `dx` px (positivo = direita) daria ao soltar. */
export function swipeZone(dx: number, width: number): SwipeMark | null {
  const { short, long } = swipeThresholds(width);
  const distance = Math.abs(dx);
  if (distance < short) return null;
  if (dx > 0) return distance >= long ? "na" : "ok";
  return distance >= long ? "fj" : "f";
}

/** Velocidade (px/ms) a partir da qual um arrasto rápido e curto conta como o curto ("piparote"). */
export const FLICK_VELOCITY = 0.5;
/** Distância mínima de um piparote: abaixo disso é um toque que escorregou. */
export const FLICK_MIN = 24;

/** Marca ao soltar: a da distância, ou a comum do lado quando o dedo saiu rápido no sentido do arrasto. */
export function swipeRelease(dx: number, velocity: number, width: number): SwipeMark | null {
  const zone = swipeZone(dx, width);
  if (zone) return zone;
  if (Math.abs(dx) >= FLICK_MIN && Math.abs(velocity) >= FLICK_VELOCITY && Math.sign(velocity) === Math.sign(dx))
    return dx > 0 ? "ok" : "f";
  return null;
}

/**
 * Deslocamento visual da linha para o dedo em `dx`: acompanha 1:1 até 60% da largura e depois resiste (elástico),
 * para mostrar que já não há outra marca adiante.
 */
export function swipeOffset(dx: number, width: number): number {
  const limit = width * 0.6;
  const distance = Math.abs(dx);
  if (distance <= limit) return dx;
  return Math.sign(dx) * (limit + (distance - limit) * 0.3);
}
