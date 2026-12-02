import { EmptyState } from "@geas/ui/components/empty-state";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";

/** Ainda não há Programa de Grupo para o período: o Editor cria em Configurações › Plano. */
export function NoPlan({ canManage, year }: { canManage: boolean; year: number }) {
  return (
    <EmptyState
      title={`Sem Programa de Grupo para ${year}`}
      description={
        canManage
          ? "Crie o plano para começar a cadastrar as ações e os eventos do ano."
          : "O plano deste ano ainda precisa ser criado por um editor do módulo Ações."
      }
      action={
        canManage ? (
          <Link href={`/acoes/configuracoes/plano?novo=${year}`} className={buttonVariants()}>
            Criar o plano de {year}
          </Link>
        ) : undefined
      }
    />
  );
}
