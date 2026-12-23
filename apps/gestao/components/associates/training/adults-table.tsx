"use client";

import { Fragment, useState } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { Link } from "@geas/ui/components/link";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { upperCaseName } from "@geas/ui/lib/text";
import { toast } from "sonner";
import { removeTrainingAdult } from "@/app/(associados)/associados/formacao/actions";
import { RowActionsButton } from "@/components/shell/row-actions";
import { ADVISEES_REFERENCE, type AdvisorGroup, type TrainingAdult } from "@/lib/associates/training";
import { AdultDialog } from "./adult-dialog";
import { IssueBadges, LinesText, NeedsText } from "./training-text";

/** Adultos em faixas por APF: situação, necessidades e avisos; o lápis edita tudo num diálogo. */
export function AdultsTable({
  groups,
  adults,
  canEdit,
}: {
  groups: AdvisorGroup[];
  adults: TrainingAdult[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<TrainingAdult | null>(null);
  // contado no grupo todo: um filtro não muda quantos o APF acompanha
  const advisees = (id: string) => adults.filter((a) => a.advisorId === id && a.active && (a.acting || a.registered));

  async function remove(adult: TrainingAdult) {
    const confirmed = await confirmAction({
      title: `Apagar os registros de ${upperCaseName(adult.name)}?`,
      description: "APF, situação formativa e necessidades são apagados. Cursos e ações continuam.",
      confirmLabel: "Apagar",
      destructive: true,
    });
    if (!confirmed) return;
    const result = await removeTrainingAdult(adult.id);
    if (result.error) toast.error(result.error);
    else if (result.success) toast.info(result.success);
  }

  return (
    <>
      <Table className="max-md:min-w-0">
        <TableCaption className="sr-only">Adultos por APF, com situação formativa e necessidades</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="md:w-[30%]">Adulto</TableHead>
            <TableHead className="hidden md:table-cell">Situação formativa</TableHead>
            <TableHead className="hidden md:table-cell">Necessidades</TableHead>
            {canEdit && (
              <TableHead className="w-20">
                <span className="sr-only">Ações</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map(({ advisor, overloaded, adults: list }) => {
            const count = advisor ? advisees(advisor.id).length : list.length;
            return (
              <Fragment key={advisor?.id ?? "sem"}>
                <TableRow className="bg-muted hover:bg-muted">
                  <th scope="rowgroup" colSpan={canEdit ? 4 : 3} className="px-3 py-1.5 text-left normal-case">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-foreground">
                      {advisor ? (
                        <>
                          <span className="text-xs font-normal text-muted-foreground">APF</span>
                          {upperCaseName(advisor.name)}
                        </>
                      ) : (
                        "Sem APF"
                      )}
                      <span className="text-xs font-normal text-muted-foreground">
                        {count}{" "}
                        {advisor
                          ? count === 1
                            ? "assessorando"
                            : "assessorandos"
                          : count === 1
                            ? "adulto"
                            : "adultos"}
                      </span>
                      {overloaded && (
                        <Badge variant="caution" size="md">
                          Acima da referência de {ADVISEES_REFERENCE}
                        </Badge>
                      )}
                    </span>
                  </th>
                </TableRow>
                {list.map(({ adult, issues }) => (
                  <TableRow key={adult.id}>
                    <TableCell className="align-top whitespace-normal">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link
                          href={`/associados/${adult.id}`}
                          className="font-medium hover:underline"
                          data-copy
                          draggable={false}
                        >
                          {upperCaseName(adult.name)}
                        </Link>
                        {/* na faixa "Sem APF" o selo só repetiria o título */}
                        <IssueBadges issues={issues.filter((i) => i !== "sem_apf")} />
                      </span>
                      {adult.notes && <p className="m-0 mt-0.5 text-xs text-muted-foreground">{adult.notes}</p>}
                      <div className="mt-1.5 grid gap-1.5 text-xs md:hidden">
                        <LinesText lines={adult.lines} />
                        <div>
                          <span className="block text-muted-foreground">Necessidades</span>
                          <NeedsText needs={adult.needs} />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden align-top whitespace-normal md:table-cell">
                      <LinesText lines={adult.lines} />
                    </TableCell>
                    <TableCell className="hidden align-top whitespace-normal md:table-cell">
                      <NeedsText needs={adult.needs} />
                    </TableCell>
                    {canEdit && (
                      <TableCell className="align-top">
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
                                  label: "Apagar registros do plano…",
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
                ))}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
      {editing && (
        <AdultDialog
          key={editing.id}
          adult={editing}
          adults={adults}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </>
  );
}
