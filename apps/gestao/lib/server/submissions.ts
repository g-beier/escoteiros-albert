import type { Db } from "@/lib/server/db";
import { rpc } from "@/lib/server/pg/db";

/** Registro que pode vir da fila do app sem sinal (029, 030). */
export type SubmissionKind = "lancamento" | "retirada" | "material" | "associado";

/** Id do que já foi criado com esta chave do aparelho (reenvio da fila), ou null se é a primeira vez. */
export async function previous(db: Db, groupId: string, clientKey: string, kind: SubmissionKind) {
  return ((await rpc(db, "client_submission_result", {
    p_group_id: groupId,
    p_client_key: clientKey,
    p_kind: kind,
  })) ?? null) as string | null;
}

/** Guarda a chave depois de gravar, para um reenvio não criar de novo. */
export async function remember(db: Db, groupId: string, clientKey: string, kind: SubmissionKind, resultId: string) {
  await rpc(db, "client_submission_record", {
    p_group_id: groupId,
    p_client_key: clientKey,
    p_kind: kind,
    p_result_id: resultId,
  });
}
