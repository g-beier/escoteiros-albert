import type { Permission } from "@/lib/permissions";

/** Quem vê a tela: o que pode (`Member.can`) e quem é, para "as minhas". Puro. */
export type TaskViewer = { can: (permission: Permission) => boolean; user: { id: string } };
type Owned = { mine: boolean; createdBy: string | null };

/** Marcar o acompanhamento: de qualquer ação, ou só das que a pessoa responde. As mesmas regras de `task_check_set`. */
export const canMarkTask = ({ can }: TaskViewer, task: Pick<Owned, "mine">) =>
  can("acoes:marcar-todas") || (can("acoes:marcar-minhas") && task.mine);

const canEditOwn = ({ can, user }: TaskViewer, item: Owned) =>
  can("acoes:criar") && (item.mine || item.createdBy === user.id);

/** Mudar ou excluir a ação (`task_for_edit`); a do evento, também quem muda eventos. */
export const canEditTask = (viewer: TaskViewer, task: Owned & { kind: string }) =>
  canEditOwn(viewer, task) ||
  (viewer.can("acoes:criar") &&
    (viewer.can("acoes:editar-acoes") || (task.kind === "evento" && viewer.can("acoes:editar-eventos"))));

/** Mudar ou excluir o evento (`task_event_for_edit`). `mine`: responde por alguma ação dele. */
export const canEditEvent = (viewer: TaskViewer, event: Owned) =>
  canEditOwn(viewer, event) || (viewer.can("acoes:criar") && viewer.can("acoes:editar-eventos"));

export type SettingsTab = "plano" | "indicadores" | "areas" | "orgaos" | "historico";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  plano: "Plano do ano",
  indicadores: "Indicadores",
  areas: "Áreas",
  orgaos: "Órgãos",
  historico: "Histórico",
};

/** Abas das Configurações das Ações que a pessoa abre; vazio = sem a engrenagem. */
export function permittedSettings({ can }: Pick<TaskViewer, "can">): SettingsTab[] {
  const configures = can("acoes:configurar");
  return [
    can("acoes:planejar") && "plano",
    can("acoes:planejar") && "indicadores",
    configures && "areas",
    configures && "orgaos",
    can("historico:ver") && can("acoes:ver") && "historico",
  ].filter((tab): tab is SettingsTab => !!tab);
}
