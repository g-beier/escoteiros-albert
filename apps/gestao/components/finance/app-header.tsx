import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { financeSections, permittedSettings, type FinanceSection } from "@/lib/finance/access";
import { roleLabel, type Member } from "@/lib/server/session";

const isCurrent = (section: FinanceSection, path: string) =>
  section === "resumo" ? path === "/financeiro" : path.startsWith(`/financeiro/${section}`);

export const isSettingsPath = (path: string) => path.startsWith("/financeiro/configuracoes");

/** Só as áreas que a pessoa vê; Configurações (engrenagem) só para quem muda alguma. */
export function AppHeader({ member, current }: { member: Member; current: string }) {
  return (
    <SharedHeader
      brand={<Brand module="financeiro" />}
      navigation={financeSections(member).map(({ section, label, href }) => ({
        href,
        label,
        active: isCurrent(section, current),
      }))}
      settings={
        permittedSettings(member).length
          ? { href: "/financeiro/configuracoes", label: "Configurações", active: isSettingsPath(current) }
          : undefined
      }
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.finance)} current={current} />}
    />
  );
}
