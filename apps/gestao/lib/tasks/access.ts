import type { Permission } from "@/lib/permissions";
import { TASK_KINDS, type PlanStatus, type TaskKind } from "@/lib/tasks/model";

/** Quem vê a tela: o que pode (`Member.can`) e quem é, para "as minhas". Puro. */
export type TaskViewer = { can: (permission: Permission) => boolean; user: { id: string } };
/** `planStatus`: a trava do ano (`task_year_check`). Aprovado, só a coordenação cria e muda; encerrado, ninguém. */
type Owned = { mine: boolean; createdBy: string | null; planStatus: PlanStatus };

/** Marcar o acompanhamento: de qualquer ação, ou só das que a pessoa responde. As mesmas regras de `task_check_set`. */
export const canMarkTask = ({ can }: TaskViewer, task: Pick<Owned, "mine" | "planStatus">) =>
  task.planStatus !== "encerrado" && (can("acoes:marcar-todas") || (can("acoes:marcar-minhas") && task.mine));

/** Coordenação muda sempre (menos no encerrado); quem criou ou responde, só em rascunho. */
const canEdit = ({ can, user }: TaskViewer, item: Owned, coordinates: boolean) =>
  can("acoes:criar") &&
  item.planStatus !== "encerrado" &&
  (coordinates || (item.planStatus === "rascunho" && (item.mine || item.createdBy === user.id)));

/** Mudar ou excluir a ação (`task_for_edit`); a do evento, também quem muda eventos. */
export const canEditTask = (viewer: TaskViewer, task: Owned & { kind: string }) =>
  canEdit(
    viewer,
    task,
    viewer.can("acoes:editar-acoes") || (task.kind === "evento" && viewer.can("acoes:editar-eventos")),
  );

/** Mudar ou excluir o evento (`task_event_for_edit`). `mine`: responde por alguma ação dele. */
export const canEditEvent = (viewer: TaskViewer, event: Owned) =>
  canEdit(viewer, event, viewer.can("acoes:editar-eventos"));

/** O que o "Novo" oferece no ano (`task_save`, `task_event_save`); vazio = sem o botão. */
export function creatableKinds({ can }: Pick<TaskViewer, "can">, status: PlanStatus): readonly TaskKind[] {
  if (!can("acoes:criar") || status === "encerrado") return [];
  if (status === "rascunho") return TASK_KINDS;
  return TASK_KINDS.filter((kind) => can(kind === "evento" ? "acoes:editar-eventos" : "acoes:editar-acoes"));
}

/** O que os formulários das Ações precisam saber de quem os abre, no ano do plano. */
export const formAccess = (viewer: Pick<TaskViewer, "can">, status: PlanStatus) => ({
  creates: creatableKinds(viewer, status),
  /** Quem planeja: marca o supersábado do mês pelo diálogo do evento. */
  canManagePlan: viewer.can("acoes:planejar") && status !== "encerrado",
});

/** Para quem criava ações e, com o ano aprovado ou encerrado, não cria mais: o porquê e a quem pedir. */
export function lockedYearNote(viewer: Pick<TaskViewer, "can">, plan: { year: number; status: PlanStatus }) {
  if (plan.status === "encerrado") return `O ano de ${plan.year} está encerrado: fica só para consulta.`;
  if (!viewer.can("acoes:criar") || creatableKinds(viewer, plan.status).length) return null;
  return `O plano de ${plan.year} já foi aprovado: para criar ou mudar uma ação ou um evento, fale com a coordenação das Ações.`;
}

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
