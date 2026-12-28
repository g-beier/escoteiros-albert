import { NextResponse, type NextRequest } from "next/server";
import { SESSION_DAYS } from "@/lib/auth";
import { clientAddress, createLimiter, isHeavy, isProbe } from "@/lib/rate-limit";

// Checagem otimista: sem o cookie de sessão, vai para o login. A sessão é validada no banco por cada página e
// action (lib/server/session.ts); aqui não há consulta. A cada página aberta o cookie ganha mais SESSION_DAYS: quem
// decide se a sessão vale continua sendo o banco. Só em GET de documento, para não desfazer o "Sair" (POST).
// `/publico/` é a API do site: só somas que o Administrador publicou (lib/server/site.ts).
// Arquivos do app instalável (PWA) são públicos: o navegador os pede sem sessão.
const PUBLIC = [
  "/login",
  "/auth/",
  "/privacidade",
  "/publico/",
  "/manifest.webmanifest",
  "/sw.js",
  "/offline.html",
  "/robots.txt",
];
const SESSION_COOKIES = ["__Host-geas_session", "geas_session"];

const limiter = createLimiter();
/** Só em produção: no desenvolvimento e nos e2e tudo sai de um IP. RATE_LIMIT=off desliga (teste de carga). */
const LIMITED = process.env.NODE_ENV === "production" && process.env.RATE_LIMIT !== "off";

/** Segundos até poder tentar de novo, ou 0. */
function waitSeconds(request: NextRequest, session: string | undefined): number {
  if (!LIMITED) return 0;
  const { pathname } = request.nextUrl;
  const address = clientAddress(request.headers.get("x-forwarded-for"));
  // o cookie ainda não foi conferido: o limite por IP vale também para quem inventa um a cada pedido
  let wait = limiter.hit("address", address);
  if (!wait && !session) wait = limiter.hit("anonymous", address);
  if (!wait && pathname.startsWith("/auth/")) wait = limiter.hit("login", address);
  if (!wait && session && isHeavy(pathname)) wait = limiter.hit("heavy", session.slice(0, 100));
  return wait;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = SESSION_COOKIES.map((name) => request.cookies.get(name)).find((cookie) => cookie !== undefined);
  const wait = waitSeconds(request, session?.value);
  if (wait)
    return new NextResponse("Muitos pedidos em pouco tempo. Espere um minuto e tente de novo.", {
      status: 429,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": String(wait),
      },
    });
  if (isProbe(pathname)) return new NextResponse(null, { status: 404 });
  if (PUBLIC.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) return NextResponse.next();
  if (session) {
    const response = NextResponse.next();
    if (request.method === "GET" && (request.headers.get("sec-fetch-dest") ?? "document") === "document") {
      response.cookies.set(session.name, session.value, {
        httpOnly: true,
        secure: session.name.startsWith("__Host-"),
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_DAYS * 86_400,
      });
    }
    return response;
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
