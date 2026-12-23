"use client";

import { Fragment, useState, useTransition } from "react";
import { Badge } from "@geas/ui/components/badge";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { toast } from "sonner";
import { deleteTrainingAction, setTrainingStatus } from "@/app/(associados)/associados/formacao/actions";
import { RowActionsButton } from "@/components/shell/row-actions";
import {
  courseDates,
  courseLabel,
  PARTICIPATION_STATUSES,
  statusLabels,
  type ForecastGroup,
  type ForecastGrouping,
  type ForecastRow,
  type ParticipationStatus,
  type TrainingAction,
  type TrainingAdult,
  type TrainingCourse,
} from "@/lib/associates/training";
import { MONTHS_SHORT } from "@/lib/format";
import { TrainingActionDialog } from "./action-dialog";
import { DoneDialog, NotDoneDialog, rowTarget } from "./status-dialogs";

function CourseDates({ course, year }: { course: TrainingCourse; year: number }) {
  const pending = course.datePending || course.alternatives.length > 0;
  return (
    <span
      className={cn("num whitespace-nowrap", pending && "text-destructive")}
      title={pending ? "Data a definir" : undefined}
    >
      {courseDates(course, year)}
    </span>
  );
}

/** Previsão do ano em faixas (mês, pessoa ou curso); o Editor muda a situação na própria linha. */
export function ForecastTable({
  groups,
  by,
  adults,
  canEdit,
  canOpenEvent,
  today,
  year,
}: {
  groups: ForecastGroup[];
  by: ForecastGrouping;
  adults: TrainingAdult[];
  canEdit: boolean;
  canOpenEvent: boolean;
  today: string;
  year: number;
}) {
  const [dialog, setDialog] = useState<{ row: ForecastRow; to: "realizado" | "nao_realizado" } | null>(null);
  const [editing, setEditing] = useState<TrainingAction | null>(null);
  const [pending, start] = useTransition();
  const show = (result: ActionResult) => {
    if (result.error) toast.error(result.error);
    else if (result.success) toast.info(result.success);
  };

  function change(row: ForecastRow, status: string) {
    if (status === row.status) return;
    if (status === "realizado" || status === "nao_realizado") return setDialog({ row, to: status });
    start(async () => {
      const data = new FormData();
      for (const [key, value] of Object.entries({ ...rowTarget(row), status })) data.set(key, value);
      show(await setTrainingStatus({}, data));
    });
  }
  async function remove(action: TrainingAction) {
    const confirmed = await confirmAction({
      title: "Excluir esta ação?",
      description: `${upperCaseName(action.name)}: ${action.title}`,
      confirmLabel: "Excluir",
      destructive: true,
    });
    if (confirmed) show(await deleteTrainingAction(action.id));
  }

  /** `place`: a célula aparece na coluna (desktop) ou sob o texto (celular); os ids não se repetem. */
  const statusCell = (row: ForecastRow, place: "column" | "inline") => {
    if (row.type === "curso" && row.course.canceled) return <Badge variant="muted">Curso cancelado</Badge>;
    // inscrição só existe em curso
    const options = PARTICIPATION_STATUSES.filter((s) => row.type === "curso" || s !== "inscrito");
    const label: ParticipationStatus = row.status;
    return (
      <div className="grid justify-items-start gap-0.5">
        <span className="flex flex-wrap items-center gap-1.5">
          {canEdit ? (
            <OptionSelect
              id={`training-status-${place}-${row.key}`}
              aria-label={`Situação de ${upperCaseName(row.name)}`}
              value={row.status}
              disabled={pending}
              className="w-36"
              options={options.map((value) => ({ value, label: statusLabels[value] }))}
              onValueChange={(value) => change(row, value)}
            />
          ) : (
            statusLabels[label]
          )}
          {row.late && (
            <Badge variant="caution" size="md">
              A confirmar
            </Badge>
          )}
        </span>
        {row.reason && <span className="text-xs text-muted-foreground">{row.reason}</span>}
      </div>
    );
  };

  const adult = dialog && adults.find((a) => a.id === dialog.row.associateId);
  const columns = 3 + (by === "pessoa" ? 0 : 1);
  return (
    <>
      <Table className="max-md:min-w-0">
        <TableCaption className="sr-only">Cursos e ações de {year}</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="hidden w-28 md:table-cell">Data</TableHead>
            {by !== "pessoa" && <TableHead className="hidden md:table-cell">Adulto</TableHead>}
            <TableHead>
              <span className="md:hidden">Curso ou ação</span>
              <span className="max-md:hidden">O que fazer</span>
            </TableHead>
            <TableHead className="hidden w-64 md:table-cell">Situação</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <Fragment key={group.key}>
              <TableRow className="bg-muted hover:bg-muted">
                <th scope="rowgroup" colSpan={columns + 1} className="px-3 py-1.5 text-left normal-case">
                  <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
                    {by === "pessoa" ? upperCaseName(group.title) : group.title}
                    {group.course && (
                      <span className="flex flex-wrap gap-x-2 text-xs font-normal text-muted-foreground">
                        <CourseDates course={group.course} year={year} />
                        {courseLabel(group.course)}
                        {group.course.location && <span>{group.course.location}</span>}
                      </span>
                    )}
                    <span className="text-xs font-normal text-muted-foreground">
                      {group.rows.length} {group.rows.length === 1 ? "previsão" : "previsões"}
                    </span>
                  </span>
                </th>
              </TableRow>
              {group.rows.map((row) => {
                const when =
                  row.type === "curso" ? (
                    <CourseDates course={row.course} year={year} />
                  ) : (
                    <span className="text-muted-foreground">{row.month ? MONTHS_SHORT[row.month - 1] : "sem mês"}</span>
                  );
                return (
                  <TableRow key={row.key}>
                    <TableCell className="hidden align-top md:table-cell">{when}</TableCell>
                    {by !== "pessoa" && (
                      <TableCell className="hidden align-top whitespace-normal md:table-cell">
                        {upperCaseName(row.name)}
                      </TableCell>
                    )}
                    <TableCell className="align-top whitespace-normal">
                      <span className="grid text-xs md:hidden">
                        {by !== "pessoa" && <strong className="font-semibold">{upperCaseName(row.name)}</strong>}
                        {when}
                      </span>
                      {row.type === "curso" ? (
                        <>
                          {row.course.title}
                          {by !== "curso" && courseLabel(row.course) !== row.course.title && (
                            <span className="block text-xs text-muted-foreground">{courseLabel(row.course)}</span>
                          )}
                          {row.person.funded && (
                            <span className="block text-xs text-muted-foreground">Custeado pelo grupo</span>
                          )}
                        </>
                      ) : (
                        row.action.title
                      )}
                      <div className="mt-1.5 md:hidden">{statusCell(row, "inline")}</div>
                    </TableCell>
                    <TableCell className="hidden align-top whitespace-normal md:table-cell">
                      {statusCell(row, "column")}
                    </TableCell>
                    <TableCell className="align-top">
                      <RowActionsButton
                        label={`Mais ações: ${upperCaseName(row.name)}`}
                        groups={[
                          [
                            { label: "Abrir ficha", href: `/associados/${row.associateId}` },
                            row.type === "curso" &&
                              canOpenEvent && {
                                label: "Abrir curso em Ações",
                                href: `/acoes/eventos?ano=${year}#evento-${row.course.id}`,
                              },
                            row.type === "acao" &&
                              canEdit && { label: "Editar ação…", onSelect: () => setEditing(row.action) },
                          ],
                          [
                            row.type === "acao" &&
                              canEdit && {
                                label: "Excluir ação…",
                                destructive: true,
                                onSelect: () => void remove(row.action),
                              },
                          ],
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </Fragment>
          ))}
        </TableBody>
      </Table>
      {dialog?.to === "nao_realizado" && (
        <NotDoneDialog row={dialog.row} onOpenChange={(open) => !open && setDialog(null)} />
      )}
      {dialog?.to === "realizado" && adult && (
        <DoneDialog row={dialog.row} adult={adult} today={today} onOpenChange={(open) => !open && setDialog(null)} />
      )}
      {editing && (
        <TrainingActionDialog
          key={editing.id}
          action={editing}
          adults={adults}
          year={year}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </>
  );
}
