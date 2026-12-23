"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveForecasts } from "@/app/(gestao)/presenca/actions";
import type { ForecastMark, ForecastResponse } from "@/lib/server/associates/attendance-forecast";

/** Uma célula da previsão; `dateRevision` = a data que a pessoa viu (o banco recusa se ela mudou). */
export type ForecastCell = { sessionId: string; associateId: string; dateRevision: number };

/** `note` ausente mantém a observação de cada célula; `quiet` deixa o erro para quem chamou mostrar. */
export type SaveForecast = (
  cells: ForecastCell[],
  mark: ForecastMark | null,
  options?: { note?: string; quiet?: boolean },
) => Promise<{ error?: string }>;

type Edit = { response: ForecastResponse | null; token: number; saving: boolean };

export const forecastKey = (sessionId: string, associateId: string) => `${sessionId}:${associateId}`;

/**
 * Respostas da previsão com gravação otimista: a tela mostra a resposta na hora e as próximas não esperam a rede.
 * O que ainda está sendo gravado fica por cima do que o servidor devolve; um erro desfaz só aquelas células.
 */
export function useForecastAnswers(responses: ForecastResponse[]) {
  const router = useRouter();
  const [edits, setEdits] = useState<ReadonlyMap<string, Edit>>(() => new Map());
  const [source, setSource] = useState(responses);
  if (source !== responses) {
    // dados novos do servidor: já trazem o que terminou de gravar
    setSource(responses);
    setEdits((current) => new Map([...current].filter(([, edit]) => edit.saving)));
  }
  const [saving, setSaving] = useState(0);
  const [saved, setSaved] = useState(false);
  const token = useRef(0);

  const answers = useMemo(() => {
    const map = new Map(responses.map((r) => [forecastKey(r.session_id, r.associate_id), r]));
    for (const [key, { response }] of edits) {
      if (response) map.set(key, response);
      else map.delete(key);
    }
    return map;
  }, [responses, edits]);

  // sair da página (troca de módulo é carga completa) no meio da gravação perderia as respostas da fila
  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);

  const save: SaveForecast = async (cells, mark, { note, quiet } = {}) => {
    const changed = cells.flatMap((cell) => {
      const before = answers.get(forecastKey(cell.sessionId, cell.associateId));
      const nextNote = (note ?? before?.note ?? "").trim();
      const same = mark
        ? before?.mark === mark && (before.note ?? "") === nextNote && before.review_status === "revisado"
        : !before;
      return same ? [] : [{ ...cell, note: nextNote }];
    });
    if (!changed.length) return {};
    const id = ++token.current;
    const keys = changed.map((cell) => forecastKey(cell.sessionId, cell.associateId));
    setEdits((current) => {
      const next = new Map(current);
      changed.forEach((cell, i) =>
        next.set(keys[i], {
          token: id,
          saving: true,
          response: mark && {
            session_id: cell.sessionId,
            associate_id: cell.associateId,
            mark,
            note: cell.note || null,
            review_status: "revisado",
          },
        }),
      );
      return next;
    });
    setSaving((n) => n + 1);
    setSaved(false);
    let result: { error?: string };
    try {
      result = await saveForecasts(changed, mark);
    } catch {
      result = { error: "Não foi possível salvar. Confira a conexão e tente de novo." };
    }
    const failed = Boolean(result.error);
    setEdits((current) => {
      const next = new Map(current);
      for (const key of keys) {
        const edit = next.get(key);
        if (edit?.token !== id) continue; // já há uma resposta mais nova nesta célula
        if (failed) next.delete(key);
        else next.set(key, { ...edit, saving: false });
      }
      return next;
    });
    setSaving((n) => n - 1);
    if (failed) {
      if (!quiet) toast.error(result.error);
      router.refresh();
    } else setSaved(true);
    return result;
  };

  return { answers, save, status: saving ? "Salvando…" : saved ? "Salvo" : "" };
}
