"use client";

import { Button } from "@geas/ui/components/button";
import { HomeLink, ModuleLink, STATUS_MODULES, StatusPage, type StatusModule } from "@/components/shell/status-page";

/**
 * Corpo dos `error.tsx`: a tela não carregou (banco fora, conexão caiu, falha no servidor). O texto diz o
 * que fazer e mostra o código (`digest`) que liga a tela ao registro do servidor. A mensagem da exceção nunca aparece,
 * nem em desenvolvimento: está no terminal e no aviso do Next. "Tentar de novo" é o `retry` do Next: busca de novo no servidor o trecho que falhou (o `reset`
 * só redesenhava o que já estava no navegador, e o erro voltava).
 */
export function ErrorScreen({
  error,
  retry,
  module,
}: {
  error: Error & { digest?: string };
  retry: () => void;
  module?: StatusModule;
}) {
  const info = module ? STATUS_MODULES[module] : undefined;
  return (
    <StatusPage
      state="fora-do-lugar"
      title="Não foi possível carregar esta página"
      crumbs={info ? [{ label: info.name, href: info.href }, { label: "Erro" }] : [{ label: "Erro" }]}
      description={
        <>
          Pode ter sido a conexão ou uma falha passageira do servidor; nada do que já estava salvo se perdeu. Tente de
          novo em instantes. Se o erro continuar, avise um administrador do Gestão
          {error.digest ? " e informe o código abaixo" : ""}.
        </>
      }
      code={error.digest}
      actions={
        <>
          {module ? <ModuleLink module={module} /> : <HomeLink />}
          <Button size="lg" onClick={retry}>
            Tentar de novo
          </Button>
        </>
      }
    />
  );
}
