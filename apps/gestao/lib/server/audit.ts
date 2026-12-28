import { auditActorLabel, type AuditFilters, type AuditLogRow, type AuditModule } from "@/lib/audit";
import type { Db } from "@/lib/server/db";
import { rpc } from "@/lib/server/pg/db";

// Histórico de alterações por módulo (067): leitura pela função `audit_log` (confere `historico:ver` e os dados que a pessoa vê).

export const AUDIT_PAGE_SIZE = 50;

/** Uma página do histórico do módulo, do mais recente para o mais antigo. */
export async function log(db: Db, groupId: string, module: AuditModule, filters: AuditFilters): Promise<AuditLogRow[]> {
  const rows = await rpc(db, "audit_log", {
    p_group_id: groupId,
    p_module: module,
    p_entity_type: filters.entityType ?? undefined,
    p_entity_id: filters.entityId ?? undefined,
    p_actor: filters.actor ?? undefined,
    p_from: filters.from ?? undefined,
    p_to: filters.to ?? undefined,
    p_before: filters.before ?? undefined,
    p_limit: AUDIT_PAGE_SIZE,
  });
  return rows.map((row) => ({
    ...row,
    created_at: new Date(row.created_at).toISOString(),
    details: (row.details ?? null) as Record<string, unknown> | null,
  })) as AuditLogRow[];
}

/** Quem aparece no histórico do módulo (filtro "Quem"). */
export async function actors(db: Db, groupId: string, module: AuditModule) {
  const rows = await rpc(db, "audit_actors", { p_group_id: groupId, p_module: module });
  return rows.map((row) => ({ value: row.actor_id, label: auditActorLabel(row.actor_label) }));
}
