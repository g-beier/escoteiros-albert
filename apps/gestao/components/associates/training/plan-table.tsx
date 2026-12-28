"use client";

import { Fragment, useCallback, useEffect, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { HelpHint } from "@geas/ui/components/help-hint";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { toast } from "sonner";
import { acceptTrainingIssue, markTraining } from "@/app/(associados)/associados/formacao/actions";
import { RowActionsButton, type RowActionGroups } from "@/components/shell/row-actions";
import {
  chooseValue,
  courseDates,
  markKey,
  needName,
  planIssueLabels,
  rowMark,
  statusLabels,
  type PlanRow,
  type TrainingCourse,
  type TrainingMark,
} from "@/lib/associates/training";
import { dateBR, monthYearBR } from "@/lib/format";
import {
  enqueue,
  isConnectionError,
  listQueue,
  offlineQueueAvailable,
  onQueueChange,
  removeQueued,
  type QueuedItem,
} from "@/lib/offline-queue";

export type PlanGroup = { key: string; title: string; detail?: ReactNode; rows: PlanRow[] };

/** Marcas desta pessoa que ainda estão na fila do aparelho, por linha. */
function useQueuedTraining(userId?: string) {
  const [queued, setQueued] = useState(new Map<string, { key: string; value: string }>());
  const refresh = useCallback(async () => {
    if (!userId || !offlineQueueAvailable()) return;
    const items = await listQueue(userId).catch((): QueuedItem[] => []);
    setQueued(
      new Map(
        items.flatMap((item) => {
          if (item.kind !== "formacao") return [];
          const mark = Object.fromEntries(item.payload) as TrainingMark;
          return [[markKey(mark), { key: item.key, value: mark.value }] as const];
        }),
      ),
    );
  }, [userId]);
  useEffect(() => {
    if (!userId || !offlineQueueAvailable()) return;
    void Promise.resolve().then(refresh);
    return onQueueChange(() => void refresh());
  }, [userId, refresh]);
  return queued;
}

export function CourseDates({ course, year }: { course: TrainingCourse; year: number }) {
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

function CourseDetails({ course, year }: { course: TrainingCourse; year: number }) {
  return (
    <li className="grid">
      <span className="font-semibold text-foreground">{course.title}</span>
      <span>
        <CourseDates course={course} year={year} /> · {course.location || "local não informado"}
      </span>
      <span>
        {course.registrationUntil
          ? `Inscrições até ${dateBR(course.registrationUntil)}`
          : "Prazo das inscrições não informado"}
      </span>
      <span>{course.tracked ? "Com acompanhamento em Ações" : "Sem acompanhamento em Ações"}</span>
    </li>
  );
}

const KIND_HELP: Record<PlanRow["kind"], string> = {
  escolher: "Há mais de um curso possível. Fique com um até o prazo.",
  curso: "Acompanhe a inscrição e a participação no curso.",
  concluir: "O curso já foi feito: falta concluir o nível.",
  procurar: "Nenhum curso escolhido, e o curso ainda não consta na situação formativa.",
  livre: "Necessidade escrita à mão, sem curso ligado.",
};

/** O "?" da linha: o que falta, os cursos com data, local e prazo, e a necessidade. */
function RowDetails({ row, year }: { row: PlanRow; year: number }) {
  const courses = row.course ? [row.course] : row.options;
  return (
    <HelpHint label={`Detalhes de ${upperCaseName(row.name)}: ${row.text}`}>
      <p className="m-0">{KIND_HELP[row.kind]}</p>
      {row.needs.length > 0 && (
        <p className="m-0">
          Necessidade: <span className="font-semibold text-foreground">{row.needs.map(needName).join(", ")}</span>
        </p>
      )}
      {row.month && !row.course && <p className="m-0">Previsto para {monthYearBR(row.month)}</p>}
      {courses.length > 0 && (
        <ul className="m-0 grid list-none gap-2 p-0 pt-1">
          {courses.map((course) => (
            <CourseDetails key={course.id} course={course} year={year} />
          ))}
        </ul>
      )}
    </HelpHint>
  );
}

const BOX_CELL = "w-16 px-1 text-center align-top sm:w-24";

/**
 * As linhas da previsão, como na planilha: quem, o que fazer e as caixas Inscrito (só em curso) e Realizado. A mesma
 * tabela na Formação e no cartão do mês das Ações. Sem sinal, a marca vai para a fila do aparelho.
 */
export function PlanTable({
  caption,
  headClassName,
  groups,
  year,
  hideName = false,
  canMark,
  canOpenEvent,
  userId,
  since,
  menu,
  onPlan,
  onUpdate,
}: {
  caption: string;
  /** Cabeçalho que gruda no topo da tela: a tabela deixa de rolar para o lado (o contêiner impediria o sticky). */
  headClassName?: string;
  groups: PlanGroup[];
  year: number;
  /** Agrupado por pessoa: o nome está na faixa. */
  hideName?: boolean;
  /** Pode mudar a formação. */
  canMark: boolean;
  canOpenEvent: boolean;
  userId: string;
  /** Mês da tela: o que vem de antes diz "desde jan. 2027". */
  since?: string;
  /** Outras ações da linha. */
  menu?: (row: PlanRow) => RowActionGroups[number];
  onPlan: (row: PlanRow) => void;
  onUpdate: (row: PlanRow) => void;
}) {
  const queued = useQueuedTraining(userId);
  const [sent, addSent] = useOptimistic<Record<string, string>, [string, string]>({}, (state, [key, value]) => ({
    ...state,
    [key]: value,
  }));
  const [pending, start] = useTransition();

  function mark(row: PlanRow, value: string) {
    const current = { ...rowMark(row), value };
    const key = markKey(current);
    const waiting = queued.get(key);
    start(async () => {
      addSent([key, value]);
      const data = new FormData();
      for (const [name, text] of Object.entries(current)) data.set(name, text);
      try {
        if (offlineQueueAvailable() && !navigator.onLine) throw new TypeError("offline");
        const result = await markTraining({}, data);
        if (result.error) return void toast.error(result.error);
        if (waiting) await removeQueued(waiting.key).catch(() => {});
        if (value === "realizado" || value === "1")
          toast.success("Realizado.", {
            description: "A situação formativa não muda sozinha.",
            action: { label: "Atualizar formação…", onClick: () => onUpdate(row) },
          });
      } catch (error) {
        if (!offlineQueueAvailable() || !isConnectionError(error)) throw error;
        if (waiting) await removeQueued(waiting.key);
        // voltou ao que já está gravado: não há o que enviar
        if (value === current.base) return;
        const what =
          current.kind === "escolha"
            ? "curso escolhido"
            : value === "inscrito"
              ? "inscrito"
              : value === "realizado" || value === "1"
                ? "realizado"
                : "sem marca";
        await enqueue({
          kind: "formacao",
          userId,
          label: `Formação: ${upperCaseName(row.name)} · ${row.text}: ${what}`,
          payload: Object.entries(current),
        });
        if (!waiting) toast.info("Sem sinal: marca guardada na fila. Vai sozinha quando a conexão voltar.");
      }
    });
  }
  async function accept(row: PlanRow) {
    const data = new FormData();
    data.set("eventId", row.course!.id);
    for (const need of row.needs) if (!need.done) data.append("needId", need.id);
    const result = await acceptTrainingIssue(data);
    if (result.error) toast.error(result.error);
  }

  function boxes(row: PlanRow) {
    const base = rowMark(row);
    const key = markKey(base);
    const waiting = queued.has(key);
    const value = sent[key] ?? queued.get(key)?.value ?? base.base;
    const who = `${upperCaseName(row.name)}: ${row.text}`;
    const outline = waiting && "outline-2 outline-offset-2 outline-foreground/50 outline-dashed";
    const box = (label: string, checked: boolean, next: string, disabled = false) => (
      <Checkbox
        checked={checked}
        disabled={!canMark || pending || disabled}
        aria-label={`${label}: ${who}${waiting ? " (na fila para enviar)" : ""}`}
        className={cn("size-5 disabled:opacity-100", outline)}
        onCheckedChange={() => mark(row, next)}
      />
    );
    if (row.course) {
      const done = value === "realizado";
      const enrolled = done || value === "inscrito";
      const off = row.course.canceled;
      return [
        box("Inscrito", enrolled, enrolled ? "previsto" : "inscrito", done || off),
        box("Realizado", done, done ? "inscrito" : "realizado", off),
      ];
    }
    if (row.kind === "procurar" || row.kind === "escolher") {
      if (!canMark) return [null, box("Realizado", false, "", true)];
      if (row.kind === "procurar")
        return [
          null,
          <Button
            key="plan"
            size="sm"
            variant="outline"
            aria-label={`Escolher curso: ${who}`}
            onClick={() => onPlan(row)}
          >
            Escolher
          </Button>,
        ];
      return [
        null,
        <Popover key="choose">
          <PopoverTrigger
            render={
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                className={cn(outline)}
                aria-label={`Escolher curso: ${who}${waiting ? " (na fila para enviar)" : ""}`}
              />
            }
          >
            Escolher
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 gap-2">
            <PopoverTitle className="text-sm font-semibold">Com qual curso ficar?</PopoverTitle>
            {row.options.map((course) => (
              <Button
                key={course.id}
                variant="outline"
                className="h-auto justify-start rounded-md py-1.5 text-left whitespace-normal"
                disabled={pending}
                onClick={() => mark(row, chooseValue(row, course.id))}
              >
                <span className="grid">
                  <span>{course.title}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    <CourseDates course={course} year={year} />
                    {course.location && ` · ${course.location}`}
                  </span>
                </span>
              </Button>
            ))}
          </PopoverContent>
        </Popover>,
      ];
    }
    return [null, box("Realizado", value === "1", value === "1" ? "" : "1")];
  }

  return (
    <Table className="max-md:min-w-0" containerClassName={headClassName && "overflow-visible"}>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader className={headClassName}>
        <TableRow className="hover:bg-transparent">
          <TableHead className="hidden w-28 md:table-cell">Data</TableHead>
          {!hideName && <TableHead className="hidden w-[30%] md:table-cell">Adulto</TableHead>}
          <TableHead>O que fazer</TableHead>
          <TableHead className="w-16 px-1 text-center sm:w-24">Inscrito</TableHead>
          <TableHead className="w-16 px-1 text-center sm:w-24">Realizado</TableHead>
          <TableHead className="w-10 px-1">
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((group) => (
          <Fragment key={group.key}>
            <TableRow className="bg-muted hover:bg-muted">
              <th scope="rowgroup" colSpan={hideName ? 5 : 6} className="px-3 py-1.5 text-left normal-case">
                <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-foreground">
                  {group.title}
                  {group.detail}
                </span>
              </th>
            </TableRow>
            {group.rows.map((row) => {
              const [enrolled, done] = boxes(row);
              const when = row.course ? (
                <CourseDates course={row.course} year={year} />
              ) : row.month ? (
                <span className="text-muted-foreground">{monthYearBR(row.month)}</span>
              ) : (
                <span className="text-muted-foreground">sem mês</span>
              );
              const person = (
                <span className="inline-flex items-center gap-1">
                  {upperCaseName(row.name)}
                  <RowDetails row={row} year={year} />
                </span>
              );
              const toEnroll = row.course && !row.course.canceled && row.status === "previsto";
              const overdue = row.deadline !== null && row.late;
              return (
                <TableRow key={row.key}>
                  <TableCell className="hidden align-top md:table-cell">{when}</TableCell>
                  {!hideName && (
                    <TableCell className="hidden align-top whitespace-normal md:table-cell">{person}</TableCell>
                  )}
                  <TableCell className="align-top whitespace-normal">
                    <span className={cn("grid text-xs", !hideName && "font-semibold", "md:hidden")}>
                      {!hideName && person}
                      <span className="font-normal">{when}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {row.text}
                      {hideName && <RowDetails row={row} year={year} />}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground empty:hidden">
                      {row.deadline && (
                        <span className={cn(overdue && "font-medium text-destructive")}>
                          {row.course ? "inscrever" : "escolher"} até {dateBR(row.deadline)}
                        </span>
                      )}
                      {toEnroll && !row.deadline && <span>prazo das inscrições não informado</span>}
                      {toEnroll && !since && row.from && <span>acompanhar desde {monthYearBR(row.from)}</span>}
                      {row.funded && <span>custeado pelo grupo</span>}
                      {row.status === "nao_realizado" && (
                        <span>
                          {statusLabels.nao_realizado}
                          {row.reason && `: ${row.reason}`}
                        </span>
                      )}
                      {since && row.month && row.month < since && <span>desde {monthYearBR(row.month)}</span>}
                      {row.course?.canceled && <Badge variant="muted">Curso cancelado</Badge>}
                      {row.late && <Badge variant="caution">Sem marca</Badge>}
                      {row.issue && <Badge variant="caution">{planIssueLabels[row.issue]}</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className={cn(BOX_CELL, enrolled === null && "bg-muted")}>
                    {enrolled ? (
                      <span className="flex justify-center">{enrolled}</span>
                    ) : (
                      <span className="sr-only">não se aplica</span>
                    )}
                  </TableCell>
                  <TableCell className={BOX_CELL}>
                    <span className="flex justify-center">{done}</span>
                  </TableCell>
                  <TableCell className="px-1 align-top">
                    <RowActionsButton
                      label={`Mais ações: ${upperCaseName(row.name)}, ${row.text}`}
                      groups={[
                        [
                          canMark &&
                            row.needs.some((n) => !n.done) && { label: "Planejar…", onSelect: () => onPlan(row) },
                          canMark && { label: "Atualizar formação…", onSelect: () => onUpdate(row) },
                          canMark && row.issue && { label: "Está certo assim", onSelect: () => void accept(row) },
                        ],
                        menu?.(row) ?? [],
                        [
                          canOpenEvent &&
                            row.course && {
                              label: "Abrir curso em Ações",
                              href: `/acoes/eventos?ano=${row.course.startsOn.slice(0, 4)}#evento-${row.course.id}`,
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
  );
}
