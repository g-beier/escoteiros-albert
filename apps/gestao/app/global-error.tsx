"use client";

import { Button } from "@geas/ui/components/button";
import "./globals.css";

/**
 * Última rede: falha no próprio layout raiz, onde o `error.tsx` do módulo não alcança. Substitui o <html> inteiro, por
 * isso não usa cabeçalho, sessão nem nada que possa ter causado a falha.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="pt-BR" data-app="gestao">
      <body>
        <title>Erro · GEAS Gestão</title>
        <main className="mx-auto grid min-h-dvh max-w-md content-center gap-4 p-6">
          <h1 className="m-0 text-xl font-semibold">Não foi possível abrir o Gestão</h1>
          <p className="m-0 text-sm/relaxed text-muted-foreground">
            Pode ter sido a conexão ou uma falha passageira do servidor. Tente de novo em instantes. Se continuar, avise
            um administrador do Gestão{error.digest ? " e informe o código abaixo" : ""}.
          </p>
          {error.digest && (
            <p className="m-0 text-xs text-muted-foreground">
              Código do erro: <span className="num text-foreground select-all">{error.digest}</span>
            </p>
          )}
          <Button size="lg" className="justify-self-start" onClick={retry}>
            Tentar de novo
          </Button>
        </main>
      </body>
    </html>
  );
}
