import { NextResponse } from "next/server";
import { memberOrError } from "@/lib/server/session";
import { notices, unreadCount } from "@/lib/server/tasks/comments";

/**
 * GET /menu/avisos — o sininho: quantos comentários a pessoa ainda não leu e, com `?lista=1`, os avisos. A contagem é
 * pedida depois que a página abre e a lista só ao abrir o painel, para o cabeçalho não custar consulta em toda tela.
 */
export async function GET(request: Request) {
  const member = await memberOrError();
  if ("error" in member) return NextResponse.json({ error: member.error }, { status: 401 });
  if (!member.can("acoes:ver")) return NextResponse.json({ error: "Sem acesso às Ações." }, { status: 403 });
  const list = new URL(request.url).searchParams.get("lista") === "1";
  const [unread, items] = await Promise.all([unreadCount(member), list ? notices(member) : undefined]);
  return NextResponse.json({ unread, items }, { headers: { "Cache-Control": "private, no-store" } });
}
