import { matchesQuery } from "@/lib/associates/list";
import { monthRows, planRows, rowSearchText, type MonthRows } from "@/lib/associates/training";
import { board } from "@/lib/server/associates/training";
import type { Member } from "@/lib/server/session";

/**
 * Plano de formação na página (e no PDF) de um mês das Ações. "Só as minhas": tudo para quem edita a Formação, e as
 * linhas da própria pessoa para os demais.
 */
export async function trainingMonth(
  member: Member,
  month: string,
  today: string,
  { q, onlyMine }: { q?: string | null; onlyMine?: boolean } = {},
): Promise<MonthRows> {
  const { adults, courses } = await board(member.db, member.groupId);
  const rows = planRows(adults, courses, today).filter(
    (row) =>
      matchesQuery(rowSearchText(row), q ?? "") &&
      (!onlyMine || member.can("formacao:editar") || row.associateId === member.associateId),
  );
  return monthRows(rows, month);
}
