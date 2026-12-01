"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const localToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/**
 * Hoje (São Paulo) no navegador: as telas do registro rápido podem abrir do cache do aparelho, sem sinal, com a data
 * de quando foram guardadas. Na hidratação vale a do servidor; depois, a mais recente das duas.
 */
export function useToday(serverToday: string) {
  const today = useSyncExternalStore(subscribe, localToday, () => serverToday);
  return today > serverToday ? today : serverToday;
}
