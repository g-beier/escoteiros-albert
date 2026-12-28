import { NextResponse } from "next/server";
import type { Permission } from "@/lib/permissions";
import { permissionOrError } from "@/lib/server/session";
import { XLSX_MIME } from "./xlsx";

/** Cliente e grupo do usuário logado; baixar exige `dados:exportar`, além de ver os dados do arquivo. */
export async function exportContext(permission: Permission = "financeiro:ver-lancamentos") {
  const member = await permissionOrError(permission, "Você não tem permissão para ver estes dados.");
  if ("error" in member) return { error: errorResponse(member.error, 403) };
  if (!member.can("dados:exportar"))
    return { error: errorResponse("Você não tem permissão para exportar dados.", 403) };
  return { db: member.db, groupId: member.groupId };
}

export function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function xlsxResponse(buffer: Buffer, filename: string) {
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": XLSX_MIME,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export const CSV_MIME = "text/csv";

export function csvResponse(bytes: Uint8Array, filename: string, charset: string) {
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": `${CSV_MIME}; charset=${charset}`,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
