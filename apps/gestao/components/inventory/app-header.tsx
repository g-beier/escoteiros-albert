import { AppHeader as SharedHeader } from "@geas/ui";
import { AccountMenu } from "@/components/shell/account-menu";
import { quickLink } from "@/components/shell/gestao-header";
import { Brand } from "@/components/shell/brand";
import { permittedSettings } from "@/lib/inventory/access";
import { roleLabel, type Member } from "@/lib/server/session";

/**
 * Menu = 2º segmento da rota (/inventario/<menu>); a raiz /inventario abre Materiais; Divisões e Famílias ficam em Configurações (engrenagem, só com as abas permitidas).
 * Registro rápido (raio, telas de celular) só para quem registra (quickLink).
 */
const sections = [
  {
    href: "/inventario/materiais",
    label: "Materiais",
    match: (path: string) => path.startsWith("/inventario/materiais"),
  },
  {
    href: "/inventario/movimentacoes",
    label: "Movimentações",
    match: (path: string) => path.startsWith("/inventario/movimentacoes"),
  },
];

export function AppHeader({ current, member }: { current: string; member: Member }) {
  const [tab] = permittedSettings(member);
  return (
    <SharedHeader
      brand={<Brand module="inventario" />}
      navigation={sections.map((item) => ({ href: item.href, label: item.label, active: item.match(current) }))}
      settings={
        tab && {
          href: `/inventario/configuracoes/${tab}`,
          label: "Configurações",
          active: current.startsWith("/inventario/configuracoes"),
        }
      }
      quick={quickLink(member, current)}
      account={<AccountMenu member={member} role={roleLabel(member.inventory)} current={current} />}
    />
  );
}
