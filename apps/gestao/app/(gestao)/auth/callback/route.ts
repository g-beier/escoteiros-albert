import { NextResponse, type NextRequest } from "next/server";
import type { LoginErrorCode } from "@/lib/login-errors";
import { appUrl, finishGoogleLogin, LoginError, pruneSessions } from "@/lib/server/auth";

/** GET /auth/callback: volta do Google; abre a sessão ou mostra o motivo na tela de login. */
export async function GET(request: NextRequest) {
  try {
    const next = await finishGoogleLogin(request.nextUrl.searchParams);
    if (Math.random() < 0.05) await pruneSessions();
    return NextResponse.redirect(new URL(next, appUrl()), 303);
  } catch (error) {
    if (error instanceof LoginError) return failed(error.code);
    console.error("login Google", error);
    return failed("indisponivel");
  }
}

const failed = (code: LoginErrorCode) => NextResponse.redirect(new URL(`/login?erro=${code}`, appUrl()), 303);
