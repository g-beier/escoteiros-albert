// Fila do registro rápido sem sinal (app instalável): o que foi digitado fica guardado neste aparelho (IndexedDB,
// banco `geas-fila`, o mesmo que public/offline.html lê) e o `OfflineQueue` (components/shell/offline-queue.tsx) envia
// quando a conexão volta. Entram aqui o Lançamento rápido, a Retirada de material, o Novo material, o Novo associado
// as marcas do acompanhamento das Ações e do plano de formação e a chamada da frequência dos jovens (as telas que o service worker guarda para abrir sem sinal); o anexo continua só com sinal. Cada registro leva uma chave (uuid) que o servidor guarda (029, lib/server/submissions.ts): um reenvio depois
// de uma resposta perdida não grava duas vezes. Só roda no navegador.

import type { RollCall } from "@/lib/associates/attendance";

const DB_NAME = "geas-fila";
const STORE = "envios";
/** Aviso de mudança na fila: na mesma aba (evento) e nas outras (BroadcastChannel). */
const CHANGED = "geas-fila";

/** Campos do lançamento rápido, os mesmos que `quickEntry` recebe (sem a chave). */
export type QueuedEntry = {
  date: string;
  name: string;
  paymentMethodId: string;
  totalCents: number;
  description: string | null;
  notes: string | null;
};

export type QueuedItem = {
  /** Chave do envio (uuid gerado no aparelho), enviada como `clientKey`. */
  key: string;
  /** Quem registrou: só essa pessoa envia (aparelho emprestado não grava em nome de outra). */
  userId: string;
  /** O que aparece na fila: "Despesa R$ 12,34 · Mercado", "Retirada: 2 × Lanterna". */
  label: string;
  createdAt: number;
  /** Recusado pelo servidor (não é falta de sinal): fica até a pessoa tentar de novo ou descartar. */
  error?: string;
  /** Recusado porque a marca do acompanhamento mudou no servidor desde que foi feita: dá para enviar por cima. */
  conflict?: boolean;
} & (
  | { kind: "lancamento"; payload: QueuedEntry }
  /** Campos do formulário, como a Server Action recebe (sem a chave). */
  | { kind: "retirada" | "material" | "associado"; payload: [string, string][] }
  /** Marca do acompanhamento: campos do `setCheck`, com `base` (a marca que a pessoa viu) para detectar conflito. */
  | { kind: "marca"; payload: [string, string][] }
  /** Caixa do plano de formação: campos do `markTraining`, com `base` (o que a pessoa via) para detectar conflito. */
  | { kind: "formacao"; payload: [string, string][] }
  /** Chamada da frequência dos jovens (/rapido/frequencia): chave fixa por seção e sábado, a nova troca a anterior. */
  | { kind: "frequencia"; payload: RollCall }
);

export type NewQueuedItem = Omit<QueuedItem, "key" | "createdAt" | "error" | "conflict"> &
  Partial<Pick<QueuedItem, "key">>;

export const offlineQueueAvailable = () => typeof indexedDB !== "undefined";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? new Error("Fila: gravação cancelada."));
    });
  } finally {
    db.close();
  }
}

function changed() {
  window.dispatchEvent(new Event(CHANGED));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(CHANGED);
    channel.postMessage("changed");
    channel.close();
  }
}

/** Guarda um registro na fila; devolve a chave. */
export async function enqueue(item: NewQueuedItem): Promise<string> {
  const stored = { ...item, key: item.key ?? crypto.randomUUID(), createdAt: Date.now() } as QueuedItem;
  await run("readwrite", (store) => store.put(stored));
  changed();
  return stored.key;
}

/** A fila de quem está no aparelho, do mais antigo ao mais novo. */
export async function listQueue(userId: string): Promise<QueuedItem[]> {
  const items = await run<QueuedItem[]>("readonly", (store) => store.getAll());
  return items.filter((item) => item.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeQueued(key: string) {
  await run("readwrite", (store) => store.delete(key));
  changed();
}

/** Marca (ou limpa, com `undefined`) o erro de um registro recusado pelo servidor. */
export async function setQueuedError(key: string, error: string | undefined, conflict?: boolean) {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const read = store.get(key);
      read.onsuccess = () => {
        if (read.result) store.put({ ...read.result, error, conflict: error ? conflict || undefined : undefined });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  changed();
}

/** Campos de texto de um formulário, para guardar na fila. */
export const formEntries = (formData: FormData) =>
  [...formData.entries()].filter(
    (pair): pair is [string, string] => typeof pair[1] === "string" && pair[0] !== "clientKey",
  );

/** Avisa quando a fila muda (nesta aba ou em outra); devolve a função que para de ouvir. */
export function onQueueChange(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANGED) : null;
  channel?.addEventListener("message", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    channel?.close();
  };
}

/**
 * Falhou por falta de conexão (e não porque o servidor recusou)? Sem rede, a chamada da Server Action rejeita com
 * `TypeError` ("Failed to fetch", "Load failed" no Safari, "NetworkError…" no Firefox).
 *
 * Quem grava tenta sempre e só enfileira quando a chamada falha; nunca decide antes por `navigator.onLine`: o Chrome às
 * vezes diz que está sem rede com ela funcionando, e tudo ia para a fila, que também não saía.
 */
export function isConnectionError(error: unknown, online = typeof navigator === "undefined" || navigator.onLine) {
  // redirect()/notFound() do Next chegam como erro com `digest`: são respostas do servidor, não falta de sinal
  if (error && typeof error === "object" && "digest" in error) return false;
  return !online || error instanceof TypeError;
}
