import { parentPort } from "node:worker_threads";
import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import { PDF_DOCUMENTS, type PdfDocumentName } from "@/components/reports/pdf-documents";

// Worker de PDF: entrada de um bundle à parte (scripts/build-pdf-worker.mjs), carregada por lib/server/pdf-render.ts.
// Recebe o nome do relatório e as props, devolve o PDF. Um pedido por vez (a fila fica na thread principal).

export type PdfJob = { id: number; name: PdfDocumentName; props: Record<string, unknown> };
export type PdfResult = { id: number; pdf: Uint8Array } | { id: number; error: string };

parentPort?.on("message", async ({ id, name, props }: PdfJob) => {
  try {
    const element = createElement(PDF_DOCUMENTS[name] as never, props) as ReactElement<DocumentProps>;
    const buffer = await renderToBuffer(element);
    const pdf = new Uint8Array(buffer);
    parentPort?.postMessage({ id, pdf } satisfies PdfResult, [pdf.buffer]);
  } catch (error) {
    parentPort?.postMessage({
      id,
      error: error instanceof Error ? (error.stack ?? error.message) : String(error),
    } satisfies PdfResult);
  }
});
