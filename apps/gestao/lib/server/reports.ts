import { existsSync } from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import type { ReactElement } from "react";
import { NextResponse } from "next/server";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { pdfDocumentName, type PdfDocumentName } from "@/components/reports/pdf-documents";
import type { PdfJob, PdfResult } from "@/lib/server/pdf-worker";

// Geração dos relatórios em PDF (react-pdf, no servidor) e a resposta HTTP. O layout comum fica em components/reports/.
//
// Montar um PDF ocupa a CPU por segundos (o inventário inteiro, dezenas); na thread principal isso para o servidor
// inteiro. Em produção os relatórios de components/reports/pdf-documents.ts vão para uma worker thread (bundle
// pdf-worker/pdf-worker.mjs, gerado por scripts/build-pdf-worker.mjs no `npm run build`), um de cada vez. Sem o
// bundle (next dev, testes), com PDF_WORKER=off, para outros componentes ou props que não atravessam, gera aqui.

// Caminho montado em tempo de execução: o Turbopack não pode segui-lo (incluiria a worker no bundle do Next).
const WORKER_FILE = path.join(
  /* turbopackIgnore: true */ process.cwd(),
  process.env.PDF_WORKER_DIR ?? "pdf-worker",
  "pdf-worker.mjs",
);
const TIMEOUT_MS = 180_000;

type Pending = { resolve: (pdf: Buffer) => void; reject: (error: Error) => void; timer: NodeJS.Timeout };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
/** Fila: um PDF por vez na worker (memória previsível; a fila é curta). */
let tail: Promise<unknown> = Promise.resolve();

const workerEnabled = () =>
  process.env.NODE_ENV === "production" && process.env.PDF_WORKER !== "off" && existsSync(WORKER_FILE);

function failAll(error: Error) {
  for (const [id, job] of pending) {
    clearTimeout(job.timer);
    job.reject(error);
    pending.delete(id);
  }
}

function getWorker(): Worker {
  if (worker) return worker;
  // heap próprio: um PDF enorme derruba só a worker (recriada no próximo pedido), não o servidor
  const created = new Worker(/* turbopackIgnore: true */ WORKER_FILE, {
    env: process.env,
    resourceLimits: { maxOldGenerationSizeMb: 1536 },
  });
  created.on("message", (result: PdfResult) => {
    const job = pending.get(result.id);
    if (!job) return;
    pending.delete(result.id);
    clearTimeout(job.timer);
    if ("error" in result) job.reject(new Error(result.error));
    else job.resolve(Buffer.from(result.pdf.buffer, result.pdf.byteOffset, result.pdf.byteLength));
  });
  created.on("error", (error) => {
    console.error("worker de PDF", error);
    if (worker === created) worker = null;
    failAll(error);
  });
  created.on("exit", (code) => {
    if (worker === created) worker = null;
    failAll(new Error(`worker de PDF saiu (código ${code})`));
  });
  // não segura o processo aberto só por ela
  created.unref();
  worker = created;
  return created;
}

function inWorker(name: PdfDocumentName, props: Record<string, unknown>): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const id = nextId++;
    const target = getWorker();
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`PDF ${name}: mais de ${TIMEOUT_MS / 1000} s`));
      // um PDF preso trava a fila: recomeça a worker
      void target.terminate();
    }, TIMEOUT_MS);
    pending.set(id, { resolve, reject, timer });
    try {
      target.postMessage({ id, name, props } satisfies PdfJob);
    } catch (error) {
      // props que não atravessam (DataCloneError): quem chamou gera aqui
      pending.delete(id);
      clearTimeout(timer);
      reject(Object.assign(error instanceof Error ? error : new Error(String(error)), { clone: true }));
    }
  });
}

export async function renderReport(document: ReactElement<DocumentProps>): Promise<Buffer> {
  const name = pdfDocumentName(document.type);
  const started = performance.now();
  if (name && workerEnabled()) {
    const job = tail.then(() => inWorker(name, document.props as Record<string, unknown>));
    tail = job.catch(() => undefined);
    try {
      const pdf = await job;
      console.log(`PDF ${name}: ${Math.round(performance.now() - started)} ms (worker, com fila)`);
      return pdf;
    } catch (error) {
      if (!(error instanceof Error && "clone" in error)) throw error;
      console.warn(`PDF ${name}: props não atravessam para a worker; gerando na thread principal`);
    }
  }
  const pdf = await renderToBuffer(document);
  if (name) console.log(`PDF ${name}: ${Math.round(performance.now() - started)} ms (thread principal)`);
  return pdf;
}

/** PDF para abrir no navegador (`inline`) ou baixar (`attachment`). */
export function pdfResponse(pdf: Buffer, filename: string, download = false) {
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
