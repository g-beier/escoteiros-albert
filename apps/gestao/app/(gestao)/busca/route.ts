import { upperCaseName } from "@geas/ui/lib/text";
import { NextResponse, type NextRequest } from "next/server";
import { canListAssociates } from "@/lib/associates/access";
import { placementLabel, todayISO } from "@/lib/associates/model";
import type { SearchHit, SearchResponse } from "@/lib/search";
import { HELP_PATH, helpArticlePath } from "@/lib/ajuda";
import { searchTerms } from "@/lib/inventory/search";
import { findHelpArticles, helpSectionLabel, helpSectionOf } from "@/lib/pops";
import { listHelpArticles } from "@/lib/server/pops";
import { searchAll } from "@/lib/server/search";
import { memberOrError } from "@/lib/server/session";
import { eventHref } from "@/lib/tasks/home-agenda";
import { eventDetail, taskDetail } from "@/lib/tasks/search";

/** Quantos de cada grupo o menu da busca do Início mostra. */
const MENU_SHOWN = 5;

/**
 * GET /busca?q= — busca geral do Início (menu suspenso): associados, eventos, ações e materiais, cada um para
 * quem vê o módulo, e os artigos da Central de Ajuda, de todos (a ordem da lista e do teclado). Associados primeiro: o nome de uma pessoa também acha as ações dela. Sem
 * cache: os dados são do grupo.
 */
export async function GET(request: NextRequest) {
  const member = await memberOrError();
  if ("error" in member) return NextResponse.json({ error: member.error }, { status: 401 });
  const query = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  const found = await searchAll(member.db, member.groupId, query.trim().length >= 2 ? query : "", {
    materials: member.can("inventario:ver"),
    associates: canListAssociates(member),
    tasks: member.can("acoes:ver"),
  });
  const articles = findHelpArticles(await listHelpArticles(), searchTerms(found.search));
  const year = Number(todayISO().slice(0, 4));
  const hits: SearchHit[] = [
    ...found.associates.slice(0, MENU_SHOWN).map((person) => ({
      kind: "associado" as const,
      id: person.id,
      href: `/associados/${person.id}`,
      title: upperCaseName(person.name),
      detail: placementLabel(person),
    })),
    ...found.events.slice(0, MENU_SHOWN).map((event) => ({
      kind: "evento" as const,
      id: event.id,
      href: eventHref(event),
      title: event.title,
      detail: eventDetail(event, year),
    })),
    ...found.tasks.slice(0, MENU_SHOWN).map((task) => ({
      kind: "acao" as const,
      id: task.id,
      href: `/acoes/${task.id}`,
      title: task.title,
      detail: taskDetail(task, year),
    })),
    ...found.materials.slice(0, MENU_SHOWN).map((row) => ({
      kind: "material" as const,
      id: row.id,
      href: `/inventario/materiais/${row.id}`,
      title: row.name,
      detail: `${row.quantity} em estoque${row.below_minimum ? " · abaixo do mínimo" : ""}`,
      warn: row.below_minimum,
    })),
    ...articles.slice(0, MENU_SHOWN).map((article) => {
      const section = helpSectionOf(article);
      return {
        kind: "ajuda" as const,
        id: `${section}/${article.slug}`,
        href: helpArticlePath(section, article.slug),
        title: article.code ? `${article.code} · ${article.title}` : article.title,
        // "Apresentação" se repete em cada módulo: a seção diz de qual é
        detail: [helpSectionLabel(section), article.summary].filter(Boolean).join(" · "),
      };
    }),
  ];
  const withQuery = `com “${found.search}”`;
  const q = encodeURIComponent(found.search);
  const body: SearchResponse = {
    query: found.search,
    hits,
    more: {
      ...(found.associates.length > MENU_SHOWN && {
        associado: { href: `/associados?q=${q}`, label: `Ver todos os associados ${withQuery}` },
      }),
      // as listas das Ações são de um ano só: abre o do primeiro resultado, e o link diz qual
      ...(found.events.length > MENU_SHOWN && {
        evento: {
          href: `/acoes/eventos?ano=${found.events[0].planYear}&q=${q}`,
          label: `Ver os eventos de ${found.events[0].planYear} ${withQuery}`,
        },
      }),
      ...(found.tasks.length > MENU_SHOWN && {
        acao: {
          href: `/acoes/lista?ano=${found.tasks[0].planYear}&q=${q}`,
          label: `Ver as ações de ${found.tasks[0].planYear} ${withQuery}`,
        },
      }),
      ...(found.materials.length > MENU_SHOWN && {
        material: { href: `/inventario/materiais?q=${q}`, label: `Ver todos os materiais ${withQuery}` },
      }),
      // a Ajuda não tem lista filtrada
      ...(articles.length > MENU_SHOWN && { ajuda: { href: HELP_PATH, label: "Abrir a Central de Ajuda" } }),
    },
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
