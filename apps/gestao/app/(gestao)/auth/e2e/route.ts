import { e2eLoginEnabled, e2eSignIn, safeNext } from "@/lib/server/auth";

/**
 * POST /auth/e2e (formulário com `email` e `next`): login sem Google, só para os testes E2E. Responde 404 a não ser
 * com `E2E_LOGIN=1` num servidor de desenvolvimento (lib/server/auth.ts, `e2eLoginEnabled`).
 */
export async function POST(request: Request) {
  if (!e2eLoginEnabled()) return new Response("Não encontrado.", { status: 404 });
  const form = await request.formData();
  const ok = await e2eSignIn(String(form.get("email") ?? ""));
  const destination = ok
    ? safeNext(String(form.get("next") ?? "/"))
    : `/login?erro=${encodeURIComponent("Este e-mail não tem acesso ao Gestão.")}`;

  // O caminho relativo mantém o host e a porta usados pelo navegador, inclusive via IP.
  const location = destination.replace(/[^!-~]/gu, (character) => encodeURIComponent(character));
  return new Response(null, { status: 303, headers: { Location: location } });
}
