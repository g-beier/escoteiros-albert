import type { ReactElement } from "react";
import type { NextRequest } from "next/server";
import type { DocumentProps } from "@react-pdf/renderer";
import { z } from "zod";
import { DonationReceiptPdf } from "@/components/finance/receipts/donation-receipt-pdf";
import { receiptFilename } from "@/lib/finance/receipts";
import { errorResponse } from "@/lib/finance/export/route-helpers";
import * as receipts from "@/lib/server/finance/receipts";
import { pdfResponse, renderReport } from "@/lib/server/reports";
import { financeReaderOrError } from "@/lib/server/session";

/**
 * GET /financeiro/recibos/<id>[?baixar=1]: recibo de doação em PDF (2ª via idêntica: a assinatura é a da emissão;
 * cancelado sai marcado). Quem lê o Financeiro (RLS).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return errorResponse("Recibo não encontrado.", 404);
  const member = await financeReaderOrError();
  if ("error" in member) return errorResponse(member.error, 403);
  const data = await receipts.forPdf(member.db, id);
  if (!data) return errorResponse("Recibo não encontrado.", 404);
  try {
    const pdf = await renderReport((<DonationReceiptPdf {...data} />) as ReactElement<DocumentProps>);
    return pdfResponse(
      pdf,
      receiptFilename(data.receipt.number, data.receipt.year),
      request.nextUrl.searchParams.get("baixar") === "1",
    );
  } catch (error) {
    console.error("recibo de doação", id, error);
    return errorResponse("Não foi possível gerar o recibo.", 500);
  }
}
