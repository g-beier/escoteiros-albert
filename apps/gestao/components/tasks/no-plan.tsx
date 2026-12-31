import { EmptyState } from "@geas/ui/components/empty-state";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";

/** Ainda não há Programa de Grupo para o período: quem planeja o ano cria em Configurações › Plano. */
export function NoPlan({ canManage }: { canManage: boolean }) {
  return (
    <EmptyState
      art="start"
      title="Nenhum Programa de Grupo disponível"
      description={
        canManage
          ? "Crie um plano para começar a cadastrar ações e eventos."
          : "Um editor do módulo Ações pode criar o plano."
      }
      action={
        canManage ? (
          <Link href="/acoes/configuracoes/plano?novo=1" className={buttonVariants()}>
            Criar plano
          </Link>
        ) : undefined
      }
    />
  );
}
