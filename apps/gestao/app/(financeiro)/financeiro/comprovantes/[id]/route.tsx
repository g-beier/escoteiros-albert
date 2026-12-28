import type { ReactElement } from "react";
import type { NextRequest } from "next/server";
import type { DocumentProps } from "@react-pdf/renderer";
import { z } from "zod";
import { ReceiptPdf } from "@/components/finance/receipts/receipt-pdf";
import { receiptFilename } from "@/lib/finance/receipts";
import { errorResponse } from "@/lib/finance/export/route-helpers";
import * as receipts from "@/lib/server/finance/receipts";
import { pdfResponse, renderReport } from "@/lib/server/reports";
import { permissionOrError } from "@/lib/server/session";
import { appUrl } from "@/lib/server/auth";

/**
 * GET /financeiro/comprovantes/<id>[?baixar=1]: recibo de doação ou de pagamento em PDF (2ª via idêntica: a assinatura do
 * presidente é a da emissão; cancelado sai marcado). Quem tem `recibos:ver` (RLS).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return errorResponse("Recibo não encontrado.", 404);
  const member = await permissionOrError("recibos:ver", "Você não tem permissão para ver recibos.");
  if ("error" in member) return errorResponse(member.error, 403);
  const data = await receipts.forPdf(member.db, id);
  if (!data) return errorResponse("Recibo não encontrado.", 404);
  try {
    const pdf = await renderReport(
      (
        <ReceiptPdf
          {...data}
          entryUrl={data.receipt.entryId ? `${appUrl()}/financeiro/lancamentos/${data.receipt.entryId}` : null}
        />
      ) as ReactElement<DocumentProps>,
    );
    return pdfResponse(
      pdf,
      receiptFilename(data.receipt.kind, data.receipt.number, data.receipt.year),
      request.nextUrl.searchParams.get("baixar") === "1",
    );
  } catch (error) {
    console.error("recibo", id, error);
    return errorResponse("Não foi possível gerar o recibo.", 500);
  }
}
