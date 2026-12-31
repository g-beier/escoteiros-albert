"use client";

import { useState } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { Link } from "@geas/ui/components/link";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { toast } from "sonner";
import { removeTrainingAdult } from "@/app/(associados)/associados/formacao/actions";
import { RowActionsButton } from "@/components/shell/row-actions";
import {
  ADVISEES_REFERENCE,
  isSenior,
  lineKey,
  lineLabel,
  needColumn,
  needLabel,
  refShort,
  situationLabel,
  type AdvisorGroup,
  type TrainingAdult,
  type TrainingCourse,
} from "@/lib/associates/training";
import { linesColor, needsColor } from "@/lib/associates/training-colors";
import { AdultDialog } from "./adult-dialog";
import { IssueBadges, LinesText, NeedsText } from "./training-text";

const NEED_COLUMNS = [
  { column: 1, short: "PRE", label: "Preliminar" },
  { column: 2, short: "INT", label: "Intermediário" },
  { column: 3, short: "AVA", label: "Avançado" },
  { column: 0, short: "Outros", label: "Outros" },
] as const;
const DATA_CELL = "hidden border-l py-2 text-center lg:table-cell";

/**
 * Adultos por APF, como na planilha (Doc 19): linhas/ramos com a situação ao lado, na cor do ramo (lilás = mais de
 * uma), e as necessidades por nível, na ordem escolhida no diálogo, só com a sigla. O lápis edita tudo num diálogo.
 */
export function AdultsTable({
  groups,
  adults,
  courses,
  today,
  canEdit,
}: {
  groups: AdvisorGroup[];
  adults: TrainingAdult[];
  courses: TrainingCourse[];
  today: string;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<TrainingAdult | null>(null);
  // contado no grupo todo: um filtro não muda quantos o APF acompanha
  const advisees = (id: string) => adults.filter((a) => a.advisorId === id && a.active && (a.acting || a.registered));

  async function remove(adult: TrainingAdult) {
    const confirmed = await confirmAction({
      title: `Excluir os registros de ${upperCaseName(adult.name)}?`,
      description: "APF, situação formativa e necessidades são excluídos. A participação em cursos continua.",
      confirmLabel: "Excluir",
      destructive: true,
    });
    if (!confirmed) return;
    const result = await removeTrainingAdult(adult.id);
    if (result.error) toast.error(result.error);
    else if (result.success) toast.info(result.success);
  }

  return (
    <>
      <Table className="max-lg:min-w-0">
        <TableCaption className="sr-only">Adultos por APF, com situação formativa e necessidades</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead rowSpan={2} className="hidden w-[15%] lg:table-cell">
              <abbr title="Assessor Pessoal de Formação" className="no-underline">
                APF
              </abbr>
            </TableHead>
            <TableHead rowSpan={2}>Adulto</TableHead>
            <TableHead rowSpan={2} className="hidden w-44 text-center lg:table-cell">
              Linha/ramo
            </TableHead>
            <TableHead rowSpan={2} className="hidden w-52 text-center lg:table-cell">
              Situação formativa
            </TableHead>
            <TableHead colSpan={4} scope="colgroup" className="hidden h-7 text-center lg:table-cell">
              Necessidades
            </TableHead>
            {canEdit && (
              <TableHead rowSpan={2} className="w-18">
                <span className="sr-only">Ações</span>
              </TableHead>
            )}
          </TableRow>
          <TableRow className="hidden lg:table-row">
            {NEED_COLUMNS.map(({ column, short, label }) => (
              <TableHead key={column} className={cn("h-7 text-center", column ? "w-18" : "w-36 min-w-23")}>
                {short === label ? (
                  label
                ) : (
                  <abbr title={label} className="no-underline">
                    {short}
                  </abbr>
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        {groups.map(({ advisor, overloaded, adults: list }, groupIndex) => {
          const count = advisor ? advisees(advisor.id).length : list.length;
          const name = advisor ? upperCaseName(advisor.name) : "Sem APF";
          const total = `${count} ${advisor ? (count === 1 ? "assessorando" : "assessorandos") : count === 1 ? "adulto" : "adultos"}`;
          const totalText = overloaded ? (
            <Badge variant="caution" title={`Acima da referência de ${ADVISEES_REFERENCE} por APF`}>
              {total}
            </Badge>
          ) : (
            <span className="font-normal text-muted-foreground">{total}</span>
          );
          return (
            // um corpo por APF: a régua entre eles é mais escura que a das linhas
            <TableBody key={advisor?.id ?? "sem"} className="border-b border-input last:border-b-0">
              {/* no celular não há a coluna: o APF vira uma faixa */}
              <TableRow className="bg-muted hover:bg-muted lg:hidden">
                <th scope="rowgroup" colSpan={canEdit ? 2 : 1} className="px-3 py-1 text-left text-xs normal-case">
                  <span className="flex flex-wrap items-center gap-x-2 text-foreground">
                    {advisor && <span className="font-normal text-muted-foreground">APF</span>}
                    <span className="font-semibold">{name}</span>
                    {totalText}
                  </span>
                </th>
              </TableRow>
              {list.map(({ adult, issues }, index) => {
                const fill = linesColor(adult.lines) ?? undefined;
                return (
                  <TableRow
                    key={adult.id}
                    // o td desenha a própria borda de cima: a régua do grupo precisa ir nas células
                    className={cn(index === 0 && groupIndex > 0 && "lg:[&>td]:border-t-input lg:[&>th]:border-t-input")}
                  >
                    {index === 0 && (
                      <th
                        scope="rowgroup"
                        rowSpan={list.length}
                        className="hidden border-r bg-card px-3 py-2 text-left align-middle text-sm font-medium tracking-normal whitespace-normal text-foreground normal-case lg:table-cell"
                      >
                        {name}
                        {/* com uma pessoa só, a própria linha já mostra */}
                        {count > 1 && <span className="mt-0.5 block text-xs">{totalText}</span>}
                      </th>
                    )}
                    <TableCell className="py-2 whitespace-normal max-lg:align-top">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <Link
                          href={`/associados/${adult.id}`}
                          className="font-medium hover:underline"
                          data-copy
                          draggable={false}
                        >
                          {upperCaseName(adult.name)}
                        </Link>
                        {/* em "Sem APF" o selo só repetiria o grupo */}
                        <IssueBadges issues={issues.filter((i) => i !== "sem_apf")} />
                      </span>
                      {adult.notes && <p className="m-0 text-xs text-muted-foreground">{adult.notes}</p>}
                      <div className="mt-1 grid gap-1 lg:hidden">
                        <div
                          className={cn(fill && "rounded-sm px-2 py-1 text-foreground [&_*]:text-foreground")}
                          style={{ backgroundColor: fill }}
                        >
                          <LinesText lines={adult.lines} />
                        </div>
                        {adult.needs.length > 0 && (
                          <div className="flex gap-x-2">
                            <span className="text-muted-foreground">Necessita</span>
                            <NeedsText needs={adult.needs} />
                          </div>
                        )}
                      </div>
                    </TableCell>
                    {/* as duas listas têm uma linha por linha/ramo, na mesma ordem: leem-se lado a lado */}
                    <TableCell className={DATA_CELL} style={{ backgroundColor: fill }}>
                      {adult.lines.length > 0 ? (
                        <ul className="m-0 list-none p-0">
                          {adult.lines.map((line) => (
                            <li key={lineKey(line)}>{lineLabel(line)}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted-foreground">Sem registro</span>
                      )}
                    </TableCell>
                    <TableCell className={DATA_CELL} style={{ backgroundColor: fill }}>
                      <ul className="m-0 list-none p-0">
                        {adult.lines.map((line) => (
                          <li key={lineKey(line)} className={cn(isSenior(line) && "font-semibold")}>
                            {situationLabel(line)}
                            {/* a sigla só ajuda quando há mais de uma linha */}
                            {adult.lines.length > 1 && line.completed + line.course > 0 && ` ${refShort(line)}`}
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                    {NEED_COLUMNS.map(({ column }) => {
                      const needs = adult.needs.filter((need) => needColumn(need) === column);
                      return (
                        <TableCell
                          key={column}
                          className={cn(DATA_CELL, "px-2 whitespace-normal", !needs.length && "bg-muted")}
                          style={{ backgroundColor: needsColor(needs.filter(() => column > 0)) ?? undefined }}
                        >
                          {needs.length > 0 && (
                            <ul className="m-0 list-none p-0">
                              {needs.map((need) => {
                                // a coluna já diz o nível: fica só a sigla do ramo ou da linha
                                const text =
                                  column && need.line
                                    ? refShort({ line: need.line, branch: need.branch })
                                    : needLabel(need);
                                return (
                                  <li key={need.id}>
                                    {need.done ? (
                                      <s>
                                        <span className="sr-only">Realizado: </span>
                                        {text}
                                      </s>
                                    ) : (
                                      text
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </TableCell>
                      );
                    })}
                    {canEdit && (
                      <TableCell className="px-2 py-0.5 max-lg:align-top lg:border-l">
                        <span className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Editar o plano de ${upperCaseName(adult.name)}`}
                            onClick={() => setEditing(adult)}
                          >
                            <IconPencil />
                          </Button>
                          <RowActionsButton
                            label={`Mais ações de ${upperCaseName(adult.name)}`}
                            groups={[
                              [{ label: "Abrir ficha", href: `/associados/${adult.id}` }],
                              [
                                adult.registered && {
                                  label: "Excluir registros do plano…",
                                  destructive: true,
                                  onSelect: () => void remove(adult),
                                },
                              ],
                            ]}
                          />
                        </span>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          );
        })}
      </Table>
      {editing && (
        <AdultDialog
          key={editing.id}
          adult={editing}
          adults={adults}
          courses={courses}
          today={today}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </>
  );
}
