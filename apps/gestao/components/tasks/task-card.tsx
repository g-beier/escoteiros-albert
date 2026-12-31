"use client";

import { startTransition, useActionState, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  IconCalendarEvent,
  IconCalendarMonth,
  IconCircleDashedCheck,
  IconHistory,
  IconRepeat,
  type Icon,
} from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@geas/ui/components/tooltip";
import { Link } from "@geas/ui/components/link";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { cn } from "@geas/ui/lib/utils";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { readLastList } from "@/components/shell/last-list";
import { deleteTask } from "@/app/(acoes)/acoes/actions";
import { RowActionsButton } from "@/components/shell/row-actions";
import { CheckGrid, isSingleBox } from "@/components/tasks/check-grid";
import { COMMENT_MARK_BUTTON, CommentMark } from "@/components/tasks/comment-mark";
import { EventDialog } from "@/components/tasks/event-dialog";
import { TaskDialog, type TaskFormContext } from "@/components/tasks/task-dialog";
import { responsibleGroups, type MonthCard, type PinnedGroup } from "@/lib/tasks/monthly";
import type { Question } from "@/lib/tasks/group-plan";
import { closedAs, TASK_STATE_LABELS, type TaskState } from "@/lib/tasks/periods";
import { useTaskMoves } from "@/components/tasks/task-moves";
import { monthName } from "@/lib/tasks/dates";
import { taskEventContext } from "@/lib/tasks/labels";
import { TASK_KIND_LABELS, taskPendingFields, type TaskKind, type TaskRow } from "@/lib/tasks/model";

/** Cartão de acompanhamento com o que quem está logado pode fazer nele. */
export type TaskCard = MonthCard & {
  canMark: boolean;
  canEdit: boolean;
  canCancelEvent: boolean;
  /** Perguntas dos indicadores da origem, sob o título; ausente onde o bloco completo vem embaixo (`TaskMotives`). */
  questions?: Question[];
};

const LABEL = "flex shrink-0 items-center bg-muted px-3 text-xs font-semibold text-muted-foreground uppercase";

/**
 * Colunas do grupo pela largura dele (container query): estreito, só a ação (Data e Origem vão embaixo dela); largo,
 * ação | Data | Origem | ⋯ com Data e Origem de largura fixa, alinhadas entre os grupos (8rem na janela do Calendário, 13rem na página, 16rem no
 * bem largo).
 */
const COLUMNS =
  "@3xl:grid @3xl:grid-cols-[minmax(0,1fr)_8rem_8rem_4.75rem] @5xl:grid-cols-[minmax(0,1fr)_13rem_13rem_4.75rem] @6xl:grid-cols-[minmax(0,1fr)_16rem_16rem_4.75rem]";

/** Ícone do tipo antes do título: classifica a linha sem disputar com ela (o nome do tipo só no hover). */
const KIND_ICONS: Record<TaskKind, Icon> = {
  evento: IconCalendarEvent,
  mes: IconCalendarMonth,
  continua: IconRepeat,
  sem_data: IconCircleDashedCheck,
};

const STATE_VARIANT = {
  atrasada: "destructive",
  sem_marca: "caution",
  feita: "success",
  cancelada: "muted",
} as const;

/** Selo da situação da ação; em dia não leva selo. */
export const StateBadge = ({ state }: { state: TaskState }) =>
  state === "em_dia" ? null : <Badge variant={STATE_VARIANT[state]}>{TASK_STATE_LABELS[state]}</Badge>;

/**
 * Exclui a ação (em um evento, só o acompanhamento). Quando a tela permanece aberta, `onDeleted` roda após o sucesso; com
 * `toList` (página da própria ação), volta para a última lista de Ações.
 */
export function useDeleteTask(onDeleted?: () => void, toList = false) {
  const [result, remove, removing] = useActionState(deleteTask, {});
  useActionToast(result);
  const done = useRef(onDeleted);
  useEffect(() => {
    done.current = onDeleted;
  });
  useEffect(() => {
    if (result.success) done.current?.();
  }, [result]);
  const onDelete = async (task: TaskRow) => {
    const confirmed = await confirmAction(
      task.kind === "evento" && task.eventId
        ? {
            title: `Excluir o acompanhamento de “${task.title}”?`,
            description: "Todas as marcas vão junto. O evento, com os comentários, continua em Eventos.",
            confirmLabel: "Excluir acompanhamento",
            destructive: true,
          }
        : {
            title: `Excluir a ação “${task.title}”?`,
            description: "Todo o acompanhamento (marcas, datas e observações) e os comentários vão junto.",
            confirmLabel: "Excluir ação",
            destructive: true,
          },
    );
    if (!confirmed) return;
    const form = new FormData();
    form.set("taskId", task.id);
    if (toList) form.set("voltar", readLastList("acoes"));
    startTransition(() => remove(form));
  };
  return { onDelete, removing };
}

/** Edição de uma ação: a de um evento abre o diálogo do evento (o evento é a ação). */
export function TaskEditDialog({
  task,
  context,
  plans,
  events = context.events,
  onClose,
}: {
  task: TaskRow;
  context: TaskFormContext;
  plans?: TaskFormContext["plan"][];
  events?: TaskFormContext["events"];
  onClose: () => void;
}) {
  const event = task.kind === "evento" && task.eventId ? events.find((e) => e.id === task.eventId) : undefined;
  const plan = plans?.find((p) => p.id === task.planId);
  const ctx = plan ? { ...context, plan, events: events.filter((e) => e.planId === plan.id) } : context;
  const onOpenChange = (open: boolean) => !open && onClose();
  return event ? (
    <EventDialog open onOpenChange={onOpenChange} context={ctx} organizers={ctx.organizers} event={event} task={task} />
  ) : (
    <TaskDialog open onOpenChange={onOpenChange} context={ctx} task={task} />
  );
}

/** Ícone do tipo da ação, com o nome para o leitor de tela e no hover (no toque não abre: o tipo é secundário). */
function KindIcon({ kind }: { kind: TaskKind }) {
  const KindGlyph = KIND_ICONS[kind];
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="mt-0.5 flex shrink-0 text-muted-foreground" />}>
        <KindGlyph className="size-4" aria-hidden />
        <span className="sr-only">{TASK_KIND_LABELS[kind]}: </span>
      </TooltipTrigger>
      <TooltipContent>{TASK_KIND_LABELS[kind]}</TooltipContent>
    </Tooltip>
  );
}

/** Observação da ação: até duas linhas; "mais" abre o resto quando não coube. */
function ClampedNotes({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, text]);
  return (
    <div className="mt-1 max-w-[75ch]">
      <p
        ref={ref}
        className={cn("m-0 text-sm leading-relaxed whitespace-pre-line text-foreground", !open && "line-clamp-2")}
        data-copy
      >
        <span className="sr-only">Observação: </span>
        {text}
      </p>
      {(overflows || open) && (
        <button
          type="button"
          className="mt-0.5 text-xs font-medium text-primary hover:underline"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "menos" : "mais"}
        </button>
      )}
    </div>
  );
}

/**
 * Grupo de responsável, como no Doc 04: a faixa com quem responde (colorida) e os rótulos Data e Origem uma vez só;
 * embaixo, uma linha por ação. A página da ação, a Lista e o Calendário usam o mesmo grupo com uma linha.
 */
export function ResponsibleGroupView({
  responsible,
  fill,
  pending = false,
  sticky = false,
  label,
  children,
}: {
  responsible: string;
  fill: string;
  /** Responsável a definir: o nome em vermelho. */
  pending?: boolean;
  /** A faixa fica no topo da tela, com o respiro do `MonthBoard`, enquanto o grupo rola (a janela do Calendário, com uma ação só, não precisa). */
  sticky?: boolean;
  /** Nome do grupo para o leitor de tela (padrão: "Responsável: …"). */
  label?: string;
  children: ReactNode;
}) {
  return (
    // overflow-clip, não hidden: hidden viraria contêiner de rolagem e a faixa não grudaria no topo
    <section className="@container overflow-clip surface" aria-label={label ?? `Responsável: ${responsible}`}>
      <div
        className={cn(
          "flex h-9 border-b bg-muted",
          sticky && "sticky top-3 z-20 shadow-[0_-1px_0_var(--border)]",
          COLUMNS,
        )}
        data-sticky-bar={sticky || undefined}
      >
        <div className="flex min-w-0 items-stretch">
          <span className={LABEL}>Responsável</span>
          <span
            className={cn("flex min-w-0 items-center px-3 py-1.5 text-sm font-bold", pending && "text-destructive")}
            style={{ background: fill }}
            title={pending ? "Responsável a definir" : undefined}
          >
            <span className="truncate">{responsible}</span>
            {pending && <span className="sr-only"> (a definir)</span>}
          </span>
        </div>
        <span className={cn(LABEL, "hidden justify-center @3xl:flex")}>Data</span>
        <span className={cn(LABEL, "hidden justify-center @3xl:flex")}>Origem</span>
        <span className="hidden bg-muted @3xl:block" aria-hidden />
      </div>
      <div className="divide-y">{children}</div>
    </section>
  );
}

/**
 * Uma ação dentro do grupo: ícone do tipo, título, selos e a observação; Data e Origem nas colunas fixas; o menu ⋯
 * (abrir; editar, cancelar e excluir para quem pode). A caixa única vai na mesma linha, colada à Data; as faixas de meses,
 * etapas ou seções descem para baixo, alinhadas à direita.
 */
export function TaskRowView({
  card,
  onEdit,
  onDelete,
  showPlan = false,
  showOpen = true,
  showComments = showOpen,
  compactClosed = false,
  userId,
  canReview,
  onSaved,
}: {
  canReview: boolean;
  card: TaskCard;
  /** Sem ele, o menu não oferece "Editar…". */
  onEdit?: () => void;
  /** Ausente enquanto uma exclusão está em andamento. */
  onDelete?: () => void;
  showPlan?: boolean;
  /** "Abrir a ação" no menu (não na própria página da ação). */
  showOpen?: boolean;
  /** Marca de comentários e "Comentários…" no menu; não onde a conversa já está embaixo. */
  showComments?: boolean;
  /** Nas listas, a cancelada é uma linha só; por inteiro, fica na janela e na página dela. */
  compactClosed?: boolean;
  userId?: string;
  onSaved?: () => void;
}) {
  const { task } = card;
  const followsEvent = task.kind === "evento" && Boolean(task.eventId);
  const eventContext = taskEventContext(task);
  const pending = taskPendingFields(task);
  const notes = task.notes?.trim();
  const single = isSingleBox(card);
  const closed = closedAs(task) !== null;
  const moves = useTaskMoves(card, onSaved);
  const menu = (showOpen || card.canEdit || card.canCancelEvent) && (
    <RowActionsButton
      label={`Mais ações de ${task.title}`}
      groups={[
        [
          card.canEdit && onEdit && { label: followsEvent ? "Editar evento…" : "Editar…", onSelect: onEdit },
          showOpen && { label: "Abrir a ação", href: `/acoes/${task.id}` },
          showComments && { label: "Comentários…", href: `/acoes/${task.id}#comentarios` },
        ],
        moves.items,
        [
          card.canEdit && {
            label: followsEvent ? "Excluir acompanhamento…" : "Excluir ação…",
            destructive: true,
            disabled: !onDelete,
            onSelect: onDelete,
          },
        ],
      ]}
    />
  );
  const comments = showComments && Boolean(task.comments) && (
    <Link href={`/acoes/${task.id}#comentarios`} className={COMMENT_MARK_BUTTON}>
      <CommentMark count={task.comments} />
    </Link>
  );
  const date = (
    <span
      className={cn("num font-semibold text-primary", pending.has("data") && "text-destructive")}
      title={pending.has("data") ? "Data a definir" : undefined}
    >
      {card.date || "—"}
      {pending.has("data") && <span className="sr-only"> (a definir)</span>}
    </span>
  );
  const origin = <span className="text-primary">{card.origin || "—"}</span>;
  const grid = (
    <CheckGrid
      card={card}
      canMark={card.canMark}
      canReview={canReview}
      userId={userId}
      onSaved={onSaved}
      className={single ? "p-0" : undefined}
    />
  );
  // primeira linha (ícone, título, caixa única, Data, Origem, ⋯) com a altura da caixa: tudo alinhado por ela
  const line = "flex min-h-[1.875rem] items-center";
  if (closed && compactClosed)
    return (
      <article className="flex items-center gap-2 px-3 py-1 text-sm text-muted-foreground" aria-label={task.title}>
        <KindIcon kind={task.kind} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
          <h3 className="m-0 text-sm font-normal line-through" data-copy>
            {task.title}
          </h3>
          <StateBadge state={card.state} />
          {task.outcomeNote && (
            <span className="text-xs" data-copy>
              {task.outcomeNote}
            </span>
          )}
        </div>
        {(comments || menu) && (
          <span className="-mr-1.5 flex shrink-0 items-center">
            {comments}
            {menu}
          </span>
        )}
        {moves.dialog}
      </article>
    );
  return (
    <article className={COLUMNS} aria-label={task.title}>
      <div className="min-w-0 px-3 py-2.5">
        <div className="flex items-start gap-3">
          {/* a caixa única fica ao lado do título; quando o título ficaria estreito demais (celular), desce */}
          <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-2">
              <span className={line}>
                <KindIcon kind={task.kind} />
              </span>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                <h3
                  className={cn(
                    "m-0 py-1 text-base leading-snug font-semibold",
                    closed ? "text-muted-foreground line-through" : "text-primary",
                  )}
                  data-copy
                >
                  {task.title}
                </h3>
                {showPlan && <Badge variant="muted">Plano {task.planYear}</Badge>}
                <StateBadge state={card.state} />
                {card.openSince && card.state === "em_dia" && (
                  <Badge variant="caution" title="Não foi feita no mês marcado: continua aqui até ser feita">
                    <IconHistory data-icon="inline-start" aria-hidden />
                    Em aberto desde {monthName(card.openSince).slice(0, 3).toLowerCase()}.
                  </Badge>
                )}
              </div>
            </div>
            {single && <div className="ml-auto shrink-0">{grid}</div>}
          </div>
          {(comments || menu) && (
            <span className={cn(line, "-mr-1.5 shrink-0 @3xl:hidden")}>
              {comments}
              {menu}
            </span>
          )}
        </div>
        {/* embaixo da linha do título, na largura toda da ação (também sob a caixa única) */}
        <div className="pl-6">
          {eventContext && <p className="m-0 text-xs text-muted-foreground">{eventContext}</p>}
          {/* o selo ao lado do título já diz "Cancelada" */}
          {task.outcomeNote && (
            <p className="m-0 text-sm" data-copy>
              Motivo: {task.outcomeNote}
            </p>
          )}
          {notes && <ClampedNotes text={notes} />}
          {card.questions?.map((question) => (
            <p key={question.label} className="m-0 mt-1 text-xs text-muted-foreground" data-copy>
              <span className="num font-semibold">{question.label}</span> {question.text}
            </p>
          ))}
          {/* estreito: Data e Origem embaixo da ação, com o rótulo */}
          <p className="m-0 mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm @3xl:hidden">
            <span>
              <span className="text-xs text-muted-foreground uppercase">Data </span>
              {date}
            </span>
            <span>
              <span className="text-xs text-muted-foreground uppercase">Origem </span>
              {origin}
            </span>
          </p>
        </div>
      </div>
      {/* Data e Origem no alto, na altura da linha do título; sem fio vertical (as colunas fixas já alinham) */}
      <div className="hidden px-3 py-2.5 text-center text-sm leading-tight @3xl:block">
        <div className={cn(line, "justify-center")}>{date}</div>
      </div>
      <div className="hidden px-3 py-2.5 text-center text-sm leading-tight @3xl:block">
        <div className={cn(line, "justify-center")}>{origin}</div>
      </div>
      <div className="hidden py-2.5 @3xl:block">
        <div className={cn(line, "justify-end pr-2")}>
          {comments}
          {menu}
        </div>
      </div>
      {!single && <div className="@3xl:col-span-4">{grid}</div>}
      {moves.dialog}
    </article>
  );
}

/** Uma ação sozinha (janela do Calendário): o grupo do responsável dela com uma linha. */
export function TaskCardView(props: Parameters<typeof TaskRowView>[0]) {
  const { card } = props;
  return (
    <ResponsibleGroupView
      responsible={card.responsible}
      fill={card.fill}
      pending={taskPendingFields(card.task).has("responsavel")}
    >
      <TaskRowView {...props} />
    </ResponsibleGroupView>
  );
}

/** Cartões em grupos de responsável (Acompanhamento, Lista, página da ação). */
export function TaskGroups({
  cards,
  renderRow,
  pinned,
  pinnedRow,
}: {
  cards: TaskCard[];
  renderRow: (card: TaskCard) => ReactNode;
  /** Grupo que recebe `pinnedRow` depois das ações dele. */
  pinned?: PinnedGroup;
  pinnedRow?: ReactNode;
}) {
  return responsibleGroups(cards, pinned).map((group) => (
    <ResponsibleGroupView
      key={group.key}
      responsible={group.responsible}
      fill={group.fill}
      pending={group.pending}
      sticky
    >
      {group.cards.filter((card) => !closedAs(card.task)).map(renderRow)}
      {group.key === pinned?.key && pinnedRow}
      {group.cards.filter((card) => closedAs(card.task)).map(renderRow)}
    </ResponsibleGroupView>
  ));
}
