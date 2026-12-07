import { upperCaseName } from "@geas/ui/lib/text";
import { NextResponse, type NextRequest } from "next/server";
import { placementLabel } from "@/lib/associates/model";
import type { SearchHit, SearchResponse } from "@/lib/search";
import { SEARCH_SHOWN, searchAll } from "@/lib/server/search";
import { memberOrError } from "@/lib/server/session";

/** Quantos de cada módulo o menu da busca do Início mostra. */
const MENU_SHOWN = 8;

/**
 * GET /busca?q= — busca geral do Início (menu suspenso): associados para quem vê o Associados, depois materiais
 * para quem vê o Inventário (a ordem da lista e do teclado). Sem cache: os dados são do grupo.
 */
export async function GET(request: NextRequest) {
  const member = await memberOrError();
  if ("error" in member) return NextResponse.json({ error: member.error }, { status: 401 });
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  const found = await searchAll(member.db, member.groupId, query.trim().length >= 2 ? query : "", {
    materials: member.inventory.canRead,
    associates: member.associates.canRead,
  });
  const hits: SearchHit[] = [
    ...found.associates.slice(0, MENU_SHOWN).map((person) => ({
      kind: "associado" as const,
      id: person.id,
      href: `/associados/${person.id}`,
      title: upperCaseName(person.name),
      detail: placementLabel(person),
    })),
    ...found.materials.slice(0, MENU_SHOWN).map((row) => ({
      kind: "material" as const,
      id: row.id,
      href: `/inventario/materiais/${row.id}`,
      title: row.name,
      detail: `${row.quantity} em estoque${row.below_minimum ? " · abaixo do mínimo" : ""}`,
      warn: row.below_minimum,
    })),
  ];
  const body: SearchResponse = {
    query: found.search,
    hits,
    more: {
      material: found.materials.length > MENU_SHOWN,
      associado: found.associates.length > Math.min(MENU_SHOWN, SEARCH_SHOWN),
    },
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
