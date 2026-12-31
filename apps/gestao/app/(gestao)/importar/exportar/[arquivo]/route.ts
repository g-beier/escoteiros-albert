import { errorResponse } from "@/lib/server/error-response";
import type { NextRequest } from "next/server";
import { MODULE_NAMES, fileSpec } from "@/lib/import/contract";
import { isExportable } from "@/lib/import/export";
import { recordExport } from "@/lib/server/exports";
import { ExportSource, canExport, canExportFile, exportCsv } from "@/lib/server/import";
import { memberOrError } from "@/lib/server/session";

/** GET /importar/exportar/<tipo>: dados atuais no formato do contrato (docs/importacao.md), para corrigir e reimportar. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ arquivo: string }> }) {
  const kind = (await params).arquivo.replace(/\.csv$/, "");
  if (!isExportable(kind)) return errorResponse("Arquivo desconhecido.", 404);
  const member = await memberOrError();
  if ("error" in member) return errorResponse(member.error, 403);
  if (!member.can("dados:exportar")) return errorResponse("Você não tem permissão para exportar dados.", 403);
  const owner = fileSpec(kind).module;
  if (!canExport(member, owner))
    return errorResponse(`Sem acesso ${owner === "acoes" ? "às" : "ao"} ${MODULE_NAMES[owner]}.`, 403);
  if (!canExportFile(member, kind))
    return errorResponse(`Você não tem as permissões para exportar ${fileSpec(kind).file}.`, 403);
  const csv = await exportCsv(new ExportSource(member.db, member.groupId), kind);
  await recordExport(member.db, member.groupId, [fileSpec(kind).file]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${kind}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
