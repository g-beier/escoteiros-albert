import type { ControlStatus } from "@/lib/associates/controls";
import {
  removalGroups,
  type LeavePendency,
  type LeavePerson,
  type LeaveRelative,
  type LeaveStatus,
  type RemovalGroup,
} from "@/lib/associates/leaving";
import type { Kinship } from "@/lib/associates/relatives";
import type { Db } from "@/lib/server/db";
import { fetchFeeYear } from "@/lib/server/finance/fees";
import { rows, run } from "@/lib/server/pg/db";
import { items as controlItems } from "./controls";

// Assistente de desligamento (/associados/desligamento): lê as pessoas escolhidas, os responsáveis que saem junto e
// as situações dos itens "remover no desligamento" (RLS do Associados); as pendências só para quem lê o Financeiro.

export type LeaveContext = { people: LeavePerson[]; groups: RemovalGroup[] };

export async function leaveContext(db: Db, groupId: string, ids: readonly string[]): Promise<LeaveContext> {
  if (!ids.length) return { people: [], groups: [] };
  const list = [...ids];
  const [items, data] = await Promise.all([
    controlItems(db, groupId),
    run(db, async (sql) => {
      const [people, links] = await Promise.all([
        sql`select a.id, a.name, a.active,
              (select max(m.movement_date) from public.associate_movements m
                where m.associate_id = a.id and m.kind = 'saida')::text as "leftOn",
              (select max(m.movement_date) from public.associate_movements m
                where m.associate_id = a.id and m.kind = 'entrada')::text as "enteredOn"
            from public.associates a where a.group_id = ${groupId} and a.id = any(${list}::uuid[])`,
        sql`select l.associate_id as "associateId", l.relative_id as "relativeId", l.kinship::text as kinship,
              l.kinship_note as "kinshipNote", r.name
            from public.relative_links l join public.relatives r on r.id = l.relative_id
            where l.group_id = ${groupId} and l.associate_id = any(${list}::uuid[]) order by l.position, r.name`,
      ]);
      const relativeIds = [...new Set([...links].map((l) => l.relativeId as string))];
      // fica no grupo: acompanha outro jovem ativo fora da seleção ou é associado ativo (a mesma regra do trigger)
      const [stays, statuses] = await Promise.all([
        relativeIds.length
          ? sql`select l.relative_id as id from public.relative_links l join public.associates a on a.id = l.associate_id
                where l.relative_id = any(${relativeIds}::uuid[]) and a.active and not (a.id = any(${list}::uuid[]))
                union
                select r.id from public.relatives r join public.associates a on a.id = r.associate_id
                where r.id = any(${relativeIds}::uuid[]) and a.active`
          : Promise.resolve([]),
        sql`select associate_id as "associateId", relative_id as "relativeId", item_id as "itemId", status::text as status,
              status_date::text as "statusDate", note
            from public.control_statuses where group_id = ${groupId}
              and (associate_id = any(${list}::uuid[]) or relative_id = any(${relativeIds}::uuid[]))`,
      ]);
      return {
        people: [...people] as unknown as LeavePerson[],
        links: [...links] as unknown as {
          associateId: string;
          relativeId: string;
          kinship: Kinship;
          kinshipNote: string | null;
          name: string;
        }[],
        stays: new Set([...stays].map((row) => row.id as string)),
        statuses: [...statuses] as unknown as (LeaveStatus & { status: ControlStatus })[],
      };
    }),
  ]);
  // na ordem pedida (a da lista ou do perfil)
  const people = list.flatMap((id) => data.people.find((p) => p.id === id) ?? []);
  const relatives = new Map<string, LeaveRelative>();
  for (const link of data.links) {
    const relative = relatives.get(link.relativeId) ?? {
      id: link.relativeId,
      name: link.name,
      links: [],
      staysInGroup: data.stays.has(link.relativeId),
    };
    relative.links.push({ associateId: link.associateId, kinship: link.kinship, kinshipNote: link.kinshipNote });
    relatives.set(link.relativeId, relative);
  }
  const removable = items.filter((item) => item.active && item.remove_on_leave);
  return { people, groups: removalGroups(people, [...relatives.values()], removable, data.statuses) };
}

/** Mensalidades atrasadas no ano e saldo em aberto em Devedores de cada pessoa (só para quem lê o Financeiro). */
export async function leavePendencies(
  db: Db,
  groupId: string,
  ids: readonly string[],
  year: number,
): Promise<LeavePendency[]> {
  if (!ids.length) return [];
  const list = [...ids];
  const [fees, debts] = await Promise.all([
    fetchFeeYear(db, groupId, year),
    rows<{ associate_id: string; open: string }>(
      db,
      (sql) => sql`
      select associate_id, sum(amount_cents - paid_cents)::text as open from public.debt_rows(${groupId})
      where associate_id = any(${list}::uuid[]) group by associate_id`,
    ),
  ]);
  return list.map((associateId) => ({
    associateId,
    overdueMonths: fees.rows.find((row) => row.associate.id === associateId && !row.hidden)?.overdue ?? 0,
    openDebtCents: Math.max(0, Number(debts.find((d) => d.associate_id === associateId)?.open ?? 0)),
  }));
}

/**
 * Desligados com acesso "a remover" (deles ou de responsáveis que saíram com eles), por nome: o aviso da lista e a
 * retomada do assistente com todos de uma vez (`?pendentes=1`).
 */
export async function pendingRemovalIds(db: Db, groupId: string): Promise<string[]> {
  const list = await rows<{ id: string }>(
    db,
    (sql) => sql`
    select a.id from public.associates a where a.group_id = ${groupId} and not a.active and exists (
      select 1 from public.control_statuses s join public.control_items i on i.id = s.item_id
      where s.status = 'a_remover' and i.active and i.remove_on_leave and (
        s.associate_id = a.id
        or s.relative_id in (select l.relative_id from public.relative_links l where l.associate_id = a.id)))
    order by a.name, a.id`,
  );
  return list.map((row) => row.id);
}

/** Última entrada entre as pessoas: o desligamento não pode ser antes dela (a função do banco também recusa). */
export async function latestEntry(db: Db, groupId: string, ids: readonly string[]): Promise<string | null> {
  if (!ids.length) return null;
  const [row] = await rows<{ day: string | null }>(
    db,
    (sql) => sql`
    select max(m.movement_date)::text as day from public.associate_movements m
    where m.group_id = ${groupId} and m.kind = 'entrada' and m.associate_id = any(${[...ids]}::uuid[])`,
  );
  return row?.day ?? null;
}
