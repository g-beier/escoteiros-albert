import type { Permission } from "@/lib/permissions";
import { TASK_KINDS, type PlanStatus, type TaskKind, type TaskRow } from "@/lib/tasks/model";
import { closedAs, type TaskState } from "@/lib/tasks/periods";

/** Quem vê a tela: o que pode (`Member.can`) e quem é, para "as minhas". Puro. */
export type TaskViewer = { can: (permission: Permission) => boolean; user: { id: string } };
/** `planStatus`: a trava do ano (`task_year_check`). Aprovado, só a coordenação cria e muda; encerrado, ninguém. */
type Owned = { mine: boolean; createdBy: string | null; planStatus: PlanStatus };

/**
 * Marcar o acompanhamento: de qualquer ação, ou só das que a pessoa responde; nunca numa cancelada. As mesmas
 * regras de `task_check_set`.
 */
export const canMarkTask = (
  { can }: TaskViewer,
  task: Pick<Owned, "mine" | "planStatus"> & { kind?: string } & Partial<Pick<TaskRow, "outcome" | "eventOutcome">>,
) =>
  task.planStatus !== "encerrado" &&
  !closedAs(task) &&
  (can("acoes:marcar-todas") || (can("acoes:marcar-minhas") && task.mine));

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

/** Cancelar o evento e desfazer (`task_event_outcome_set`), com o ano aprovado; em rascunho ele se edita ou exclui. */
export const canCancelEvent = ({ can }: Pick<TaskViewer, "can">, planStatus: PlanStatus) =>
  planStatus === "aprovado" && can("acoes:criar") && can("acoes:editar-eventos");

/** O que quem vê pode fazer num cartão de acompanhamento. */
export const cardAccess = (viewer: TaskViewer, task: TaskRow) => ({
  canMark: canMarkTask(viewer, task),
  canEdit: canEditTask(viewer, task),
  canCancelEvent: task.kind === "evento" && Boolean(task.eventId) && canCancelEvent(viewer, task.planStatus),
});

/**
 * Cancelar e desfazer, para quem pode editar a ação (`task_outcome_set`). Só com o ano aprovado:
 * em rascunho a ação se edita ou exclui. Mudar de mês é editar o prazo. A ação de um evento segue o evento; a contínua só
 * se cancela.
 */
export function taskMoves(task: TaskRow, state: TaskState) {
  const follows = task.kind === "evento" && Boolean(task.eventId);
  const open = !follows && !task.outcome && task.planStatus === "aprovado" && state !== "feita";
  return {
    cancel: open,
    undo: !follows && Boolean(task.outcome) && task.planStatus !== "encerrado",
  };
}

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
  /** Quem revisa: o formulário de um evento para revisar oferece marcar como revisado. */
  canReview: viewer.can("acoes:revisar-acoes") && status !== "encerrado",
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
