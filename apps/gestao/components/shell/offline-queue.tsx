"use client";

import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { IconAlertTriangle, IconCloudUpload, IconLoader2 } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { setCheck } from "@/app/(acoes)/acoes/actions";
import { quickEntry, replayAssociate, replayInventory } from "@/app/(gestao)/rapido/actions";
import { markTraining } from "@/app/(associados)/associados/formacao/actions";
import { saveRollCall } from "@/app/(associados)/associados/frequencia/actions";
import {
  isConnectionError,
  listQueue,
  offlineQueueAvailable,
  onQueueChange,
  removeQueued,
  setQueuedError,
  type QueuedItem,
} from "@/lib/offline-queue";

/** Com algo esperando, tenta de novo a cada tanto (o evento `online` nem sempre vem quando o sinal volta fraco). */
const RETRY_MS = 30_000;

type Outcome = "sent" | "refused" | "offline";

/** Marca do acompanhamento (ou do plano de formação) como a Server Action recebe; `force` envia por cima de uma marca que mudou no servidor. */
function checkForm(payload: [string, string][], force: boolean) {
  const data = new FormData();
  for (const [key, value] of payload) data.append(key, value);
  if (force) data.set("force", "1");
  return data;
}

async function send(item: QueuedItem, force = false): Promise<Outcome> {
  try {
    const result: { error?: string; conflict?: boolean } =
      item.kind === "lancamento"
        ? await quickEntry({ ...item.payload, clientKey: item.key })
        : item.kind === "associado"
          ? await replayAssociate([...item.payload, ["clientKey", item.key]])
          : item.kind === "marca"
            ? await setCheck({}, checkForm(item.payload, force))
            : item.kind === "formacao"
              ? await markTraining({}, checkForm(item.payload, force))
              : item.kind === "frequencia"
                ? await saveRollCall(item.payload, force)
                : await replayInventory([...item.payload, ["clientKey", item.key]]);
    if (result.error) {
      await setQueuedError(item.key, result.error, result.conflict);
      return "refused";
    }
    await removeQueued(item.key);
    return "sent";
  } catch (error) {
    if (isConnectionError(error)) return "offline";
    await setQueuedError(item.key, "Não foi possível enviar. Tente de novo.");
    return "refused";
  }
}

const when = (time: number) =>
  new Date(time).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Fila do registro rápido sem sinal (lib/offline-queue.ts), no cabeçalho de todas as telas: envia sozinha quando a
 * conexão volta (ao abrir o app, no evento `online`, ao voltar para a aba e a cada 30 s), mostra "N na fila" e deixa
 * tentar de novo (com "Enviando…" no botão e o resultado em seguida) ou descartar um registro que o servidor recusou.
 * Sem nada na fila, não aparece.
 */
export function OfflineQueue({ userId }: { userId: string }) {
  const [items, setItems] = useState<QueuedItem[]>([]);
  const [sending, setSending] = useState(false);
  /** Registro em "Tentar de novo" agora. */
  const [retrying, setRetrying] = useState<string | null>(null);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (!offlineQueueAvailable()) return [];
    const list = await listQueue(userId).catch(() => []);
    setItems(list);
    return list;
  }, [userId]);

  const flush = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    try {
      const waiting = (await refresh()).filter((item) => !item.error);
      if (!waiting.length) return;
      setSending(true);
      let sent = 0;
      for (const item of waiting) {
        const outcome = await send(item);
        if (outcome === "offline") break;
        if (outcome === "sent") sent += 1;
        else toast.error(`Não enviado: ${item.label}. Veja a fila.`);
      }
      if (sent) toast.success(sent === 1 ? "1 registro da fila enviado." : `${sent} registros da fila enviados.`);
    } finally {
      busy.current = false;
      setSending(false);
      await refresh();
    }
  }, [refresh]);

  useEffect(() => {
    if (!offlineQueueAvailable()) return;
    void flush();
    const onVisible = () => document.visibilityState === "visible" && void flush();
    const stop = onQueueChange(() => void refresh());
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [flush, refresh]);

  const waiting = items.filter((item) => !item.error).length;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void flush(), RETRY_MS);
    return () => window.clearInterval(timer);
  }, [waiting, flush]);

  if (!items.length) return null;
  const refused = items.length - waiting;

  /**
   * Tenta só este registro, na hora: o botão mostra "Enviando…" e o resultado vem num aviso. Numa marca recusada por
   * conflito, envia por cima (`force`).
   */
  async function retry(item: QueuedItem) {
    if (busy.current) {
      toast.info("Já há um envio da fila em andamento. Tente de novo em instantes.");
      return;
    }
    busy.current = true;
    setRetrying(item.key);
    try {
      const outcome = navigator.onLine ? await send(item, Boolean(item.conflict)) : "offline";
      if (outcome === "sent") toast.success(`Enviado: ${item.label}.`);
      else if (outcome === "offline")
        toast.error("Ainda sem conexão. O registro continua na fila; tente quando o sinal voltar.");
      else {
        const error = (await listQueue(userId)).find((row) => row.key === item.key)?.error;
        toast.error(`Não enviado de novo${error ? `: ${error}` : "."}`);
      }
    } finally {
      busy.current = false;
      setRetrying(null);
      await refresh();
    }
  }

  async function discard(item: QueuedItem) {
    const confirmed = await confirmAction({
      title: `Descartar “${item.label}”?`,
      description: "O que foi digitado se perde.",
      confirmLabel: "Descartar",
      destructive: true,
    });
    if (!confirmed) return;
    await removeQueued(item.key);
    toast.success("Registro descartado.");
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium max-[480px]:px-2",
              refused
                ? "border-destructive/40 bg-destructive/10 text-destructive"
                : "border-caution-line bg-caution-soft text-caution",
            )}
          />
        }
      >
        {refused ? (
          <IconAlertTriangle className="size-4" aria-hidden />
        ) : (
          <IconCloudUpload className={cn("size-4", sending && "animate-pulse")} aria-hidden />
        )}
        {/* no celular estreito, só o número (o cabeçalho não tem espaço); o nome continua para leitor de tela */}
        <span className="num">
          {items.length}
          <span className="max-[480px]:sr-only"> na fila</span>
        </span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-1.5rem))] gap-2 p-0">
        <div className="border-b px-3 py-2.5">
          <PopoverTitle className="text-sm font-semibold">Na fila para enviar</PopoverTitle>
          <p className="m-0 mt-0.5 text-xs text-muted-foreground">
            Registrado sem sinal e guardado neste aparelho. Vai sozinho quando a conexão voltar, com o app aberto.
          </p>
        </div>
        <ul className="m-0 max-h-80 list-none overflow-y-auto p-0" aria-label="Registros na fila">
          {items.map((item) => (
            <li key={item.key} className="grid gap-1.5 border-t px-3 py-2.5 first:border-t-0">
              <span className="text-sm font-medium">{item.label}</span>
              <span className={cn("text-xs", item.error ? "text-destructive" : "text-muted-foreground")}>
                <span className="num">{when(item.createdAt)}</span> ·{" "}
                {item.error ? `Não enviado: ${item.error}` : sending ? "Enviando…" : "Esperando conexão"}
              </span>
              {item.error && (
                <span className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={retrying !== null}
                    aria-busy={retrying === item.key || undefined}
                    onClick={() => void retry(item)}
                  >
                    {retrying === item.key ? (
                      <>
                        <IconLoader2 className="animate-spin motion-reduce:animate-none" aria-hidden />
                        Enviando…
                      </>
                    ) : item.conflict ? (
                      "Enviar por cima"
                    ) : (
                      "Tentar de novo"
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={retrying === item.key}
                    onClick={() => void discard(item)}
                  >
                    Descartar
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
