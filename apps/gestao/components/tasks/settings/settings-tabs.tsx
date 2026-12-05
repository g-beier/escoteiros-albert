import { SectionTabs, type Crumb } from "@geas/ui";
import { TASKS_SETTINGS_HOME } from "@/components/tasks/app-header";

export type SettingsTab = "plano" | "areas" | "orgaos" | "espacos" | "historico";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  plano: "Plano do ano",
  areas: "Áreas",
  orgaos: "Órgãos",
  espacos: "Espaços",
  historico: "Histórico",
};

/** Caminho das telas de Configurações: Início › Ações › Configurações › aba. */
export function settingsCrumbs(current: SettingsTab): Crumb[] {
  return [
    { label: "Ações", href: "/acoes" },
    { label: "Configurações", href: TASKS_SETTINGS_HOME },
    { label: SETTINGS_LABELS[current] },
  ];
}

/** Configurações das Ações: todos veem; só o Editor altera. Histórico (067) só para o Editor. */
export function SettingsTabs({ current, canReview = false }: { current: SettingsTab; canReview?: boolean }) {
  const tabs = (Object.keys(SETTINGS_LABELS) as SettingsTab[])
    .filter((tab) => tab !== "espacos" && (tab !== "historico" || canReview))
    .map((tab) => ({
      href: `/acoes/configuracoes/${tab}`,
      label: SETTINGS_LABELS[tab],
      active: tab === current,
    }));
  return <SectionTabs label="Configurações" tabs={tabs} />;
}
