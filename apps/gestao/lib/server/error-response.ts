import { headers } from "next/headers";

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Página simples: a rota não passa por layout nem pelo CSS do app. */
const page = (message: string) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Não foi possível abrir · GEAS Gestão</title>
<style>
body { margin: 0; min-height: 100dvh; display: grid; place-content: center; padding: 1.5rem; box-sizing: border-box;
  font: 1rem/1.5 "Outfit", "Avenir Next", system-ui, sans-serif; }
main { max-width: 32rem; }
h1 { margin: 0 0 .5rem; font-size: 1.25rem; }
p { margin: 0 0 1rem; overflow-wrap: anywhere; }
</style>
</head>
<body><main><h1>Não foi possível abrir este arquivo</h1><p>${escapeHtml(message)}</p><p><a href="/">Ir para o Início</a></p></main></body>
</html>`;

/**
 * Erro de uma rota de arquivo (PDF, planilha, anexo). Aberta numa aba, responde uma página com o texto; chamada pelo
 * app (`fetch`), JSON com `error`, para o aviso. `message` é sempre um texto nosso, nunca o de uma exceção.
 */
export async function errorResponse(message: string, status = 400) {
  const inBrowser = (await headers()).get("accept")?.includes("text/html");
  const init = { status, headers: { "Cache-Control": "no-store" } };
  return inBrowser
    ? new Response(page(message), { ...init, headers: { ...init.headers, "Content-Type": "text/html; charset=utf-8" } })
    : Response.json({ error: message }, init);
}
