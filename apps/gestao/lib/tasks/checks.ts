import { dayMonth } from "@/lib/tasks/dates";
import { CHECK_LABELS, isCheckValue, type CheckValue } from "@/lib/tasks/model";

/**
 * Marca de uma caixa do acompanhamento como a fila sem sinal compara: o que a pessoa viu (`base`), o que quer gravar e
 * o que está no servidor no envio. Observação normalizada como `tasks_clean` do SQL (espaços juntados, vazia = nula).
 */
export type CheckState = { value: CheckValue | null; doneOn: string | null; note: string | null };

export const EMPTY_CHECK: CheckState = { value: null, doneOn: null, note: null };

const cleanNote = (note: string | null | undefined) => note?.replace(/\s+/g, " ").trim() || null;

export function normalizeCheck(check: Partial<CheckState> | null | undefined): CheckState {
  return {
    value: check?.value && isCheckValue(check.value) ? check.value : null,
    doneOn: check?.doneOn || null,
    note: cleanNote(check?.note),
  };
}

export function sameCheck(a: Partial<CheckState> | null, b: Partial<CheckState> | null) {
  const x = normalizeCheck(a);
  const y = normalizeCheck(b);
  return x.value === y.value && x.doneOn === y.doneOn && x.note === y.note;
}

/** Lê o `base` que a fila manda (JSON); inválido conta como caixa vazia. */
export function parseCheckBase(text: string): CheckState {
  try {
    return normalizeCheck(JSON.parse(text) as Partial<CheckState>);
  } catch {
    return EMPTY_CHECK;
  }
}

/**
 * Envio de uma marca feita sem sinal: `igual` = o servidor já tem o que se quer (reenvio depois de resposta perdida),
 * `gravar` = ninguém mexeu desde então, `conflito` = outra pessoa (ou outro aparelho) mudou a caixa.
 */
export function replayDecision(base: CheckState, wanted: CheckState, current: CheckState | null) {
  if (sameCheck(current, wanted)) return "igual" as const;
  if (sameCheck(current, base)) return "gravar" as const;
  return "conflito" as const;
}

/** Como a caixa aparece numa mensagem: "4.4", "OK", "NÃO", "-----", "vazia". */
export function describeCheck(check: CheckState | null) {
  const c = normalizeCheck(check);
  const shown = c.doneOn ? dayMonth(c.doneOn) : c.value ? CHECK_LABELS[c.value] : "vazia";
  return c.note ? `${shown} (“${c.note}”)` : shown;
}
