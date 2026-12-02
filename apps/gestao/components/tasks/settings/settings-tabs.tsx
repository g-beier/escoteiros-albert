import { SectionTabs, type Crumb } from "@geas/ui";
import { TASKS_SETTINGS_HOME } from "@/components/tasks/app-header";

export type SettingsTab = "plano" | "areas" | "orgaos" | "espacos";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  plano: "Plano do ano",
  areas: "Áreas",
  orgaos: "Órgãos",
  espacos: "Espaços",
};

/** Caminho das telas de Configurações: Início › Ações › Configurações › aba. */
export function settingsCrumbs(current: SettingsTab): Crumb[] {
  return [
    { label: "Ações", href: "/acoes" },
    { label: "Configurações", href: TASKS_SETTINGS_HOME },
    { label: SETTINGS_LABELS[current] },
  ];
}

/** Configurações das Ações: todos veem; só o Editor altera. */
export function SettingsTabs({ current }: { current: SettingsTab }) {
  const tabs = (Object.keys(SETTINGS_LABELS) as SettingsTab[])
    .filter((tab) => tab !== "espacos")
    .map((tab) => ({
      href: `/acoes/configuracoes/${tab}`,
      label: SETTINGS_LABELS[tab],
      active: tab === current,
    }));
  return <SectionTabs label="Configurações" tabs={tabs} />;
}
