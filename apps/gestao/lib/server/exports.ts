import type { Db } from "@/lib/server/db";
import { rpc } from "@/lib/server/pg/db";

/**
 * Registra no histórico quem baixou quais arquivos de dados (só os nomes e o período). Chamar depois de gerar e antes de
 * entregar: se o registro falhar, o arquivo não sai.
 */
export async function recordExport(db: Db, groupId: string, files: string[], period?: { from: string; to: string }) {
  await rpc(db, "data_export_record", {
    p_group_id: groupId,
    p_files: files,
    ...(period && { p_period: `${period.from} a ${period.to}` }),
  });
}
