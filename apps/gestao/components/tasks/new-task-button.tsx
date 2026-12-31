"use client";

import { useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { saveEvent, saveTask } from "@/app/(acoes)/acoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { EventFields } from "@/components/tasks/event-dialog";
import { KindChoice } from "@/components/tasks/kind-choice";
import { TaskFields, type TaskFormContext } from "@/components/tasks/task-dialog";
import { TASK_KIND_LABELS, type TaskKind } from "@/lib/tasks/model";
import { eventIssues, taskIssues } from "@/lib/tasks/validation";

/**
 * "Novo": um cadastro só para eventos e ações. A primeira pergunta é o tipo de cadastro; os campos seguintes são só os
 * que valem para ele (evento: data, órgão e a preparação; ação do mês: o mês; sem data fixa: uma vez nos meses marcados,
 * etapas ou mês a mês; contínua: os meses), então tipo, acompanhamento e prazo nunca se sobrepõem (041).
 */
export function NewDialog({
  open,
  onOpenChange,
  context,
  defaultKind = "evento",
  linkedEventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TaskFormContext;
  defaultKind?: TaskKind;
  linkedEventId?: string;
}) {
  // com o ano aprovado, quem só coordena eventos (ou só ações) vê os tipos dela
  const kinds = linkedEventId ? context.creates.filter((item) => item !== "evento") : context.creates;
  const wanted = linkedEventId ? "sem_data" : defaultKind;
  const [kind, setKind] = useState<TaskKind>(kinds.includes(wanted) ? wanted : kinds[0]);
  const isEvent = kind === "evento";
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={linkedEventId ? "Criar ação vinculada" : "Novo cadastro"}
      action={isEvent ? saveEvent : saveTask}
      submitLabel={isEvent ? "Cadastrar evento" : `Cadastrar ${TASK_KIND_LABELS[kind].toLowerCase()}`}
      hidden={{}}
      validate={isEvent ? eventIssues : taskIssues}
      marksRequired
    >
      <KindChoice value={kind} onValueChange={setKind} kinds={kinds} idPrefix="new" />
      {/* trocar entre evento e ação recomeça os campos (são formulários diferentes); entre ações, eles ficam */}
      {isEvent ? (
        <EventFields key="evento" context={context} organizers={context.organizers} />
      ) : (
        <TaskFields key="acao" context={context} kind={kind} initialEventId={linkedEventId} />
      )}
    </ActionDialog>
  );
}

/** Botão "Novo" (cabeçalho das telas das Ações): abre o cadastro único. Some para quem não cria nada neste ano. */
export function NewTaskButton({
  context,
  defaultKind,
  label = "Novo",
  variant = "default",
  size = "lg",
}: {
  context: TaskFormContext;
  defaultKind?: TaskKind;
  label?: string;
  variant?: "default" | "outline";
  size?: "default" | "lg";
}) {
  const [open, setOpen] = useState(false);
  if (!context.creates.length) return null;
  return (
    <>
      <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" aria-hidden /> {label}
      </Button>
      {open && <NewDialog open onOpenChange={setOpen} context={context} defaultKind={defaultKind} />}
    </>
  );
}
