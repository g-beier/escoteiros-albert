import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { roleLabel, type Member } from "@/lib/server/session";

const sections = [
  { href: "/financeiro", label: "Resumo", match: (path: string) => path === "/financeiro" },
  {
    href: "/financeiro/lancamentos/movimentacoes",
    label: "Lançamentos",
    match: (path: string) => path.startsWith("/financeiro/lancamentos"),
  },
  {
    href: "/financeiro/extrato/conciliar",
    label: "Extrato",
    match: (path: string) => path.startsWith("/financeiro/extrato"),
  },
  {
    href: "/financeiro/mensalidades/controle",
    label: "Mensalidades",
    match: (path: string) => path.startsWith("/financeiro/mensalidades"),
  },
  {
    href: "/financeiro/comprovantes",
    label: "Comprovantes",
    match: (path: string) => path.startsWith("/financeiro/comprovantes"),
  },
];

export const isSettingsPath = (path: string) => path.startsWith("/financeiro/configuracoes");

/** Registro rápido (raio) para quem lança (Colaborador ou mais); Configurações (engrenagem) só para quem as mantém: Editor ou mais. */
export function AppHeader({ member, current }: { member: Member; current: string }) {
  return (
    <SharedHeader
      brand={<Brand module="financeiro" />}
      navigation={sections.map((item) => ({ href: item.href, label: item.label, active: item.match(current) }))}
      settings={
        member.finance.canReview
          ? { href: "/financeiro/configuracoes", label: "Configurações", active: isSettingsPath(current) }
          : undefined
      }
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.finance)} current={current} />}
    />
  );
}
