import { NextResponse } from "next/server";

/**
 * Resposta da API pública do site: qualquer origem lê (os dados são públicos e não há cookie envolvido) e o navegador
 * guarda por 5 min. Erro responde 503 sem detalhe; o site mostra o conteúdo reserva.
 */
export async function publicJson(name: string, load: () => Promise<unknown>) {
  const headers = { "Access-Control-Allow-Origin": "*" };
  try {
    return NextResponse.json(await load(), { headers: { ...headers, "Cache-Control": "public, max-age=300" } });
  } catch (error) {
    console.error(`API pública (${name})`, error);
    return NextResponse.json(
      { error: "Indisponível no momento." },
      { status: 503, headers: { ...headers, "Cache-Control": "no-store" } },
    );
  }
}
