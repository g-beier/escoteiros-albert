import { notFound } from "next/navigation";
import * as registry from "@/lib/server/finance/registry";
import { pageMember } from "@/lib/server/session";

/** Usuário, se pode lançar e cadastros usados pelo formulário de lançamento. */
export async function loadEntryContext() {
  const member = await pageMember();
  if (!member.can("financeiro:ver-lancamentos")) notFound();
  const catalogs = await registry.entryCatalogs(member.db, member.groupId);
  return { member, db: member.db, user: member.user, canEdit: member.can("financeiro:lancar"), catalogs };
}
