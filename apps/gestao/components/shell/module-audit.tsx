import {
  AUDIT_ENTITY_TYPES,
  describeAudit,
  readAuditFilters,
  type AuditChange,
  type AuditLogRow,
  type AuditModule,
} from "@/lib/audit";
import * as audit from "@/lib/server/audit";
import type { Member } from "@/lib/server/session";
import { AuditFilters } from "./audit-filters";
import { AuditLog } from "./audit-log";

/** Conteúdo de Configurações › Histórico de um módulo: filtros e a página de alterações. */
export async function ModuleAudit({
  member,
  module,
  path,
  searchParams,
  custom,
}: {
  member: Member;
  module: AuditModule;
  path: string;
  searchParams: Record<string, string | string[] | undefined>;
  custom?: (row: AuditLogRow) => { title: string; changes: AuditChange[] } | null;
}) {
  const filters = readAuditFilters(module, searchParams);
  const [rows, actors] = await Promise.all([
    audit.log(member.db, member.groupId, module, filters),
    audit.actors(member.db, member.groupId, module),
  ]);
  const types = Object.entries(AUDIT_ENTITY_TYPES[module])
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  return (
    <>
      <AuditFilters types={types} actors={actors} />
      <AuditLog
        items={describeAudit(rows, module, custom)}
        filters={filters}
        path={path}
        hasMore={rows.length === audit.AUDIT_PAGE_SIZE}
      />
    </>
  );
}
