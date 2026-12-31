import type { NextRequest } from "next/server";
import { LEDGER_EXPORT_COLUMNS, SPLIT_EXPORT_COLUMNS } from "@/lib/finance/export/columns";
import { encodeCsv, isCsvEncoding, toCsv } from "@/lib/finance/export/csv";
import { recordExport } from "@/lib/server/exports";
import { ExportTooLargeError, fetchAllLedgerRows, fetchAllSplitRows } from "@/lib/server/finance/reports";
import { periodBounds } from "@/lib/finance/export/period";
import { csvResponse, exportContext, xlsxResponse } from "@/lib/finance/export/route-helpers";
import { errorResponse } from "@/lib/server/error-response";
import { ledgerWorkbook, splitWorkbook } from "@/lib/finance/export/xlsx";

/**
 * GET /exportar/fluxo?visao=movimentacoes|detalhamento&de=AAAA-MM-DD&ate=AAAA-MM-DD[&formato=xlsx|csv&codificacao=utf-8|windows-1252]
 * (limites inclusivos). XLSX formatado com totais, ou CSV com as mesmas colunas.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const byCategory = params.get("visao") === "detalhamento";
  const csv = params.get("formato") === "csv";
  const encoding = isCsvEncoding(params.get("codificacao"))
    ? (params.get("codificacao") as "utf-8" | "windows-1252")
    : "utf-8";
  const period = periodBounds({ kind: "personalizado", from: params.get("de") ?? "", to: params.get("ate") ?? "" });
  if (!period) return errorResponse("Período inválido: informe datas válidas, com início antes do fim.");

  const context = await exportContext();
  if (context.error) return context.error;
  const name = `fluxo-${byCategory ? "detalhamento" : "movimentacoes"}_${period.from}_${period.to}`;
  const record = () =>
    recordExport(
      context.db,
      context.groupId,
      [`fluxo-${byCategory ? "detalhamento" : "movimentacoes"}.${csv ? "csv" : "xlsx"}`],
      period,
    );
  try {
    if (byCategory) {
      const rows = await fetchAllSplitRows(context.db, context.groupId, period);
      await record();
      return csv
        ? csvResponse(encodeCsv(toCsv(SPLIT_EXPORT_COLUMNS, rows), encoding), `${name}.csv`, encoding)
        : xlsxResponse(await splitWorkbook(rows, period), `${name}.xlsx`);
    }
    const rows = await fetchAllLedgerRows(context.db, context.groupId, period);
    await record();
    return csv
      ? csvResponse(encodeCsv(toCsv(LEDGER_EXPORT_COLUMNS, rows), encoding), `${name}.csv`, encoding)
      : xlsxResponse(await ledgerWorkbook(rows, period), `${name}.xlsx`);
  } catch (error) {
    if (error instanceof ExportTooLargeError) return errorResponse(error.message, 413);
    console.error("export fluxo", error);
    return errorResponse("Não foi possível gerar o arquivo.", 500);
  }
}
