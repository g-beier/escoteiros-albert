import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import logo from "@geas/ui/assets/logo.svg";
import googleLogo from "@/assets/google.svg";
import { BrandFloor } from "@/components/shell/brand-floor";
import { loginErrorText } from "@/lib/login-errors";
import { currentUser, e2eLoginEnabled, safeNext } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Entrar · GEAS Gestão" };

/** Uma ação só: entrar com a conta Google. As peças da marca ficam no pé; nada compete com o botão. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ erro?: string; next?: string }> }) {
  const params = await searchParams;
  if (await currentUser()) redirect(safeNext(params.next));
  const next = safeNext(params.next);
  const error = loginErrorText(params.erro);
  return (
    <div className="flex min-h-svh flex-col bg-background">
      {/* a sobra de altura fica mais embaixo que em cima (2:3), longe das peças */}
      <main className="mx-auto grid w-full max-w-[28rem] flex-1 grid-rows-[2fr_auto_3fr] px-6">
        <div className="row-start-2 py-10">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.src} alt="Grupo Escoteiro Albert Schweitzer" className="h-12 w-auto" />
            <span className="border-l py-2.5 pl-4 text-[12px] font-extrabold tracking-[0.16em] uppercase">Gestão</span>
          </div>
          <h1 className="mt-10 mb-2 text-[2rem] leading-tight font-bold tracking-tight sm:mt-14">Entrar no Gestão</h1>
          <p className="m-0 text-base text-balance text-muted-foreground">
            Use a conta Google do <span className="whitespace-nowrap">e-mail</span> cadastrado para você.
          </p>
          {error && (
            <p role="alert" className="mt-6 mb-0 rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
              {error}
            </p>
          )}
          <a
            href={`/auth/google?next=${encodeURIComponent(next)}`}
            className={cn(buttonVariants(), "mt-7 h-12 w-full gap-2.5 text-base font-semibold pointer-coarse:h-12")}
          >
            <span className="grid size-6 place-items-center rounded-full bg-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={googleLogo.src} alt="" className="size-4" />
            </span>
            Entrar com Google
          </a>
          {/* a recusa já diz a quem pedir */}
          {!error && (
            <p className="mt-5 mb-0 text-sm text-muted-foreground">Sem acesso? Peça a um administrador do Gestão.</p>
          )}
          <p className="mt-5 mb-0 text-xs">
            <Link
              href="/privacidade"
              className="text-muted-foreground underline underline-offset-4 hover:text-foreground pointer-coarse:inline-block pointer-coarse:py-3"
            >
              Política de privacidade
            </Link>
          </p>
          {e2eLoginEnabled() && (
            <form
              method="post"
              action="/auth/e2e"
              aria-label="Login de teste"
              className="mt-6 grid grid-cols-[1fr_auto] items-end gap-2 border-t pt-4"
            >
              <input type="hidden" name="next" value={next} />
              <div className="grid gap-1.5">
                <Label htmlFor="e2e-email">E-mail (teste)</Label>
                <Input id="e2e-email" name="email" type="email" placeholder="e2e@exemplo.org" required />
              </div>
              <Button type="submit" variant="outline">
                Entrar (teste)
              </Button>
            </form>
          )}
        </div>
      </main>
      <BrandFloor />
    </div>
  );
}
