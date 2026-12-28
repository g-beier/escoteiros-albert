import { SectionTabs, type Crumb } from "@geas/ui";
import type { Member } from "@/lib/server/session";
import { permittedSettings, type SettingsTab } from "@/lib/tasks/access";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  plano: "Plano do ano",
  areas: "Áreas",
  orgaos: "Órgãos",
  historico: "Histórico",
};

/** Caminho das telas de Configurações: Início › Ações › Configurações › aba. */
export function settingsCrumbs(current: SettingsTab): Crumb[] {
  return [
    { label: "Ações", href: "/acoes" },
    { label: "Configurações", href: "/acoes/configuracoes" },
    { label: SETTINGS_LABELS[current] },
  ];
}

/** Só as abas que a pessoa pode mudar (docs/permissoes.md). */
export function SettingsTabs({ current, member }: { current: SettingsTab; member: Member }) {
  const tabs = permittedSettings(member).map((tab) => ({
    href: `/acoes/configuracoes/${tab}`,
    label: SETTINGS_LABELS[tab],
    active: tab === current,
  }));
  return <SectionTabs label="Configurações" tabs={tabs} />;
}
