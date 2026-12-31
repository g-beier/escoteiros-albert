import { errorResponse } from "@/lib/server/error-response";
import { zipSync, strToU8 } from "fflate";
import { todayISO } from "@/lib/associates/model";
import { fileSpec } from "@/lib/import/contract";
import { EXPORTABLE } from "@/lib/import/export";
import { recordExport } from "@/lib/server/exports";
import { ExportSource, canExportFile, exportCsv } from "@/lib/server/import";
import { memberOrError } from "@/lib/server/session";

/**
 * GET /importar/exportar: "Exportar tudo", um ZIP com os dados atuais de cada arquivo do contrato dos módulos que a
 * pessoa lê. Enviar o ZIP em Importar recria tudo (os ids vêm junto).
 */
export async function GET() {
  const member = await memberOrError();
  if ("error" in member) return errorResponse(member.error, 403);
  const kinds = EXPORTABLE.filter((kind) => canExportFile(member, kind));
  if (!kinds.length) return errorResponse("Você não tem permissão para exportar dados.", 403);
  const source = new ExportSource(member.db, member.groupId);
  const files: Record<string, Uint8Array> = {};
  for (const kind of kinds) files[fileSpec(kind).file] = strToU8(await exportCsv(source, kind));
  const zip = zipSync(files, { level: 6 });
  await recordExport(member.db, member.groupId, Object.keys(files));
  return new Response(zip as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="geas-dados-${todayISO()}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
