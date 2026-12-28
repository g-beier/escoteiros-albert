import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/finance/export/route-helpers";
import * as receipts from "@/lib/server/finance/receipts";
import { permissionOrError } from "@/lib/server/session";

/** GET /financeiro/comprovantes/assinatura: a imagem atual da assinatura do presidente (prévia em Configurações › Comprovantes). */
export async function GET() {
  const member = await permissionOrError("recibos:ver");
  if ("error" in member) return errorResponse(member.error, 403);
  const png = await receipts.signatureImage(member.db, member.groupId);
  if (!png) return errorResponse("Sem assinatura cadastrada.", 404);
  return new NextResponse(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
}
