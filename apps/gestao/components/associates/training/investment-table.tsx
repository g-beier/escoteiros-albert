"use client";

import { Fragment, useState, useTransition } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { MoneyInput } from "@geas/ui/components/money-input";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@geas/ui/components/table";
import { shortPersonName, upperCaseName } from "@geas/ui/lib/text";
import { toast } from "sonner";
import { saveTrainingPrice, setTrainingStatus } from "@/app/(associados)/associados/formacao/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import {
  courseDates,
  priceLabel,
  type CoursePerson,
  type FundingCheck,
  type Investment,
  type TrainingCourse,
} from "@/lib/associates/training";
import { centsToInput, formatCents } from "@/lib/format";

/** Custeio por categoria e curso: marca quem o grupo custeia e o valor de cada curso; o total se soma sozinho. */
export function InvestmentTable({
  data,
  checks,
  year,
  canEdit,
}: {
  data: Investment;
  /** Frequência no ano anterior, por associado. */
  checks: Record<string, FundingCheck>;
  year: number;
  canEdit: boolean;
}) {
  const [pricing, setPricing] = useState<TrainingCourse | null>(null);
  const [pending, start] = useTransition();

  function fund(course: TrainingCourse, person: CoursePerson, funded: boolean) {
    start(async () => {
      const form = new FormData();
      form.set("eventId", course.id);
      form.set("associateId", person.associateId);
      form.set("status", person.status);
      form.set("funded", funded ? "on" : "");
      const result = await setTrainingStatus({}, form);
      if (result.error) toast.error(result.error);
    });
  }
  const presence = (person: CoursePerson) => {
    const check = checks[person.associateId];
    if (!check || check.percent === null) return <span className="text-muted-foreground">sem frequência</span>;
    return (
      <span className={check.reaches === false ? "num text-destructive" : "num text-muted-foreground"}>
        {check.percent}%{check.reaches === false && <span className="sr-only"> (abaixo da referência)</span>}
      </span>
    );
  };

  return (
    <>
      <Table className="max-md:min-w-0">
        <TableCaption className="sr-only">Investimento em formação de adultos em {year}</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Curso</TableHead>
            <TableHead className="hidden md:table-cell">Participantes (marque quem o grupo custeia)</TableHead>
            <TableHead className="w-28 text-right">Valor</TableHead>
            <TableHead className="hidden w-20 text-right md:table-cell">Custeados</TableHead>
            <TableHead className="hidden w-28 text-right md:table-cell">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.groups.map((group) => (
            <Fragment key={group.key}>
              <TableRow className="bg-muted font-semibold hover:bg-muted">
                <TableCell colSpan={2} className="max-md:hidden">
                  {group.label}
                </TableCell>
                <TableCell className="md:hidden">{group.label}</TableCell>
                <TableCell className="text-right num">
                  <span className="md:hidden">{formatCents(group.totalCents)}</span>
                </TableCell>
                <TableCell className="hidden text-right num md:table-cell">{group.funded}</TableCell>
                <TableCell className="hidden text-right num md:table-cell">{formatCents(group.totalCents)}</TableCell>
              </TableRow>
              {group.courses.map(({ course, people, funded, totalCents }) => {
                const list = (
                  <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
                    {people.map((person) => (
                      <li key={person.associateId} className="flex items-center gap-1.5">
                        {canEdit ? (
                          <Label className="gap-1.5 font-normal" title={upperCaseName(person.name)}>
                            <Checkbox
                              checked={person.funded}
                              disabled={pending}
                              onCheckedChange={(v) => fund(course, person, v === true)}
                              aria-label={`Custear ${upperCaseName(person.name)}`}
                            />
                            {shortPersonName(person.name, person.nickname)}
                          </Label>
                        ) : (
                          <span
                            title={upperCaseName(person.name)}
                            className={person.funded ? "font-semibold" : undefined}
                          >
                            {shortPersonName(person.name, person.nickname)}
                            {person.funded && " (custeado)"}
                          </span>
                        )}
                        <span className="text-xs">{presence(person)}</span>
                      </li>
                    ))}
                  </ul>
                );
                return (
                  <TableRow key={course.id}>
                    <TableCell className="align-top whitespace-normal">
                      {course.title}
                      <span className="block num text-xs text-muted-foreground">{courseDates(course, year)}</span>
                      <div className="mt-1.5 grid gap-1.5 md:hidden">
                        {list}
                        {funded > 0 && (
                          <span className="num text-xs text-muted-foreground">
                            {funded} {funded === 1 ? "custeado" : "custeados"}:{" "}
                            {totalCents === null ? "sem valor" : formatCents(totalCents)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="hidden align-top whitespace-normal md:table-cell">{list}</TableCell>
                    <TableCell className="text-right align-top num">
                      <span className="inline-flex items-center gap-1">
                        <span className={course.priceCents === null ? "text-muted-foreground" : undefined}>
                          {priceLabel(course.priceCents)}
                        </span>
                        {canEdit && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Editar o valor de ${course.title}`}
                            onClick={() => setPricing(course)}
                          >
                            <IconPencil />
                          </Button>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="hidden text-right align-top num md:table-cell">{funded}</TableCell>
                    <TableCell className="hidden text-right align-top num md:table-cell">
                      {totalCents === null ? <span className="text-caution">sem valor</span> : formatCents(totalCents)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </Fragment>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2} className="font-semibold max-md:hidden">
              Total
            </TableCell>
            <TableCell className="font-semibold md:hidden">Total</TableCell>
            <TableCell className="text-right num font-semibold">
              <span className="md:hidden">{formatCents(data.totalCents)}</span>
            </TableCell>
            <TableCell className="hidden text-right num font-semibold md:table-cell">{data.funded}</TableCell>
            <TableCell className="hidden text-right num font-semibold md:table-cell">
              {formatCents(data.totalCents)}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
      {data.missingPrice > 0 && (
        <p className="m-0 border-t px-4 py-2 text-xs text-caution">
          {data.missingPrice === 1
            ? "Um curso com custeio está sem valor e não entra no total."
            : `${data.missingPrice} cursos com custeio estão sem valor e não entram no total.`}
        </p>
      )}
      {pricing && (
        <ActionDialog
          key={pricing.id}
          open
          onOpenChange={(open) => !open && setPricing(null)}
          title="Valor do curso"
          description={pricing.title}
          action={saveTrainingPrice}
          submitLabel="Salvar"
          hidden={{ eventId: pricing.id }}
        >
          <Field id="training-price" name="price" label="Valor por pessoa" hint="Em branco: sem valor definido.">
            <MoneyInput id="training-price" name="price" defaultValue={centsToInput(pricing.priceCents)} />
          </Field>
        </ActionDialog>
      )}
    </>
  );
}
