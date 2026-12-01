"use client";

import { PageBody, PageHeader } from "@geas/ui";
import { Button } from "@geas/ui/components/button";

/** Falha ao ler o banco numa tela das Ações (DataError de lib/server): mensagem e tentar de novo. */
export default function TasksError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PageBody width="narrow">
      <PageHeader
        title="Não foi possível carregar"
        crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Erro" }]}
        description={
          process.env.NODE_ENV === "production"
            ? "Tente de novo em instantes. Se continuar, avise um administrador do Gestão."
            : error.message
        }
        actions={<Button onClick={reset}>Tentar de novo</Button>}
      />
    </PageBody>
  );
}
