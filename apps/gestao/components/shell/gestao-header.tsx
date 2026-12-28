import { AppHeader, type AppNavItem } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { Brand } from "@/components/shell/brand";
import { roleLabel, type Member } from "@/lib/server/session";

/** Registro rápido no cabeçalho de todas as telas, para quem registra em um módulo ou responde à previsão. */
export function quickLink(member: Member, current: string): AppNavItem | undefined {
  const canQuick =
    !!member.associateId ||
    member.can("financeiro:lancar") ||
    member.can("inventario:movimentar") ||
    member.can("associados:editar-cadastro") ||
    member.can("frequencia:lancar") ||
    member.can("acoes:marcar-minhas");
  return canQuick ? { href: "/rapido", label: "Registro rápido", active: current.startsWith("/rapido") } : undefined;
}

/** Papel mostrado nas telas comuns: o maior entre os módulos. */
function highestRole(member: Member) {
  return [member.finance, member.inventory, member.associates, member.tasks].reduce((best, next) =>
    next.canAdmin ||
    (!best.canAdmin && next.canReview) ||
    (!best.canReview && next.canWrite) ||
    (!best.canWrite && next.canRead)
      ? next
      : best,
  );
}

/**
 * Cabeçalho das telas comuns (Início, Registro rápido, Importar, Usuários): sem áreas; os módulos ficam no seletor
 * ao lado do logo.
 */
export function GestaoHeader({ current, member }: { current: string; member: Member }) {
  return (
    <AppHeader
      brand={<Brand module="gestao" />}
      navigation={[]}
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(highestRole(member))} current={current} />}
    />
  );
}
