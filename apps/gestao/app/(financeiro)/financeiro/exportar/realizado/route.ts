import type { NextRequest } from "next/server";
import { recordExport } from "@/lib/server/exports";
import { fetchRealizedModel } from "@/lib/server/finance/reports";
import { exportContext, xlsxResponse } from "@/lib/finance/export/route-helpers";
import { errorResponse } from "@/lib/server/error-response";
import { realizedWorkbook } from "@/lib/finance/export/xlsx";

/** GET /exportar/realizado?ano=AAAA */
export async function GET(request: NextRequest) {
  const year = Number(request.nextUrl.searchParams.get("ano"));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return errorResponse("Ano inválido.");

  const context = await exportContext("financeiro:ver-resumo");
  if (context.error) return context.error;
  try {
    const model = await fetchRealizedModel(context.db, context.groupId, year);
    const workbook = await realizedWorkbook(model);
    await recordExport(context.db, context.groupId, [`realizado-${year}.xlsx`]);
    return xlsxResponse(workbook, `realizado-${year}.xlsx`);
  } catch (error) {
    console.error("export realizado", error);
    return errorResponse("Não foi possível gerar a planilha.", 500);
  }
}
