import { NextResponse } from "next/server";
import { todayISO } from "@/lib/associates/model";
import { moduleMenus, type ModuleKey } from "@/lib/navigation";
import { countToReview as associatesToReview } from "@/lib/server/associates/associates";
import { countToReview as entriesToReview } from "@/lib/server/finance/entries";
import { pendingCount as movementsToReview } from "@/lib/server/inventory/movements";
import { memberOrError } from "@/lib/server/session";
import { countToReview as tasksToReview } from "@/lib/server/tasks/tasks";

/**
 * GET /menu/pendencias — quantos registros esperam revisão em cada módulo, só dos que a pessoa revisa. O Menu pede ao
 * abrir, para o cabeçalho não custar estas consultas em toda tela. Sem cache: os dados são do grupo.
 */
export async function GET() {
  const member = await memberOrError();
  if ("error" in member) return NextResponse.json({ error: member.error }, { status: 401 });
  const { db, groupId } = member;
  const count: Record<ModuleKey, () => Promise<number>> = {
    acoes: () => tasksToReview(db, groupId, todayISO()),
    associados: () => associatesToReview(db, groupId),
    financeiro: () => entriesToReview(db, groupId),
    inventario: () => movementsToReview(db, groupId),
  };
  const counts = await Promise.all(
    moduleMenus(member)
      .filter((menu) => menu.review)
      .map(async ({ app }) => [app, await count[app]()] as const),
  );
  return NextResponse.json(Object.fromEntries(counts), { headers: { "Cache-Control": "private, no-store" } });
}
