"use client";

import { useState } from "react";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { upperCaseName } from "@geas/ui/lib/text";
import { planTraining } from "@/app/(associados)/associados/formacao/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field, MultiPicker } from "@/components/tasks/fields";
import {
  courseDates,
  followFrom,
  needName,
  REGISTRATION_NOTICE_DAYS,
  type PlanRow,
  type TrainingCourse,
  type TrainingNeed,
} from "@/lib/associates/training";
import { monthYearBR } from "@/lib/format";
import { addMonths, monthOf } from "@/lib/tasks/dates";
import { shortTitle } from "@/lib/tasks/labels";

/** Cursos que ainda dá para fazer, e os já ligados (`keep`) mesmo que tenham passado. */
export const courseOptions = (courses: TrainingCourse[], today: string, keep: string[]) =>
  courses
    .filter((c) => keep.includes(c.id) || (!c.canceled && (c.endsOn ?? c.startsOn) >= today))
    .map((c) => ({
      value: c.id,
      label: c.title,
      detail: [courseDates(c), c.location].filter(Boolean).join(" · "),
      chip: shortTitle(c),
      chipDetail: courseDates(c),
      keywords: c.short ?? undefined,
    }));
/** Deste mês até o fim do ano que vem, mais o já gravado. */
export function monthOptions(today: string, keep: string | null) {
  const months: string[] = [];
  const last = `${Number(today.slice(0, 4)) + 1}-12-01`;
  for (let m = monthOf(today); m <= last; m = addMonths(m, 1)) months.push(m);
  if (keep && !months.includes(keep)) months.push(keep);
  return months.sort().map((value) => ({ value, label: monthYearBR(value) }));
}

/**
 * O mês da necessidade. Sem curso, é o mês de fazer. Com curso, a data é a dele: aqui se diz desde quando acompanhar as
 * inscrições, até o mês do prazo; sem escolher, é automático.
 */
export function NeedMonthField({
  id,
  name,
  month,
  onChange,
  courses,
  selected,
  today,
}: {
  id: string;
  name: string;
  month: string;
  onChange: (month: string) => void;
  courses: TrainingCourse[];
  /** Ids dos cursos escolhidos. */
  selected: string[];
  today: string;
}) {
  const chosen = courses.filter((c) => selected.includes(c.id) && !c.canceled);
  const follow = followFrom(chosen, month || null);
  const auto = followFrom(chosen, null);
  const value = month && follow ? follow.from : month;
  const options = monthOptions(today, value || null);
  return (
    <Field
      id={id}
      name={name}
      label={follow ? "Acompanhar desde" : "Mês"}
      className="col-span-full min-w-0 grid-cols-[minmax(0,1fr)]"
      hint={
        follow
          ? chosen.some((c) => c.registrationUntil)
            ? `Automático: ${REGISTRATION_NOTICE_DAYS} dias antes do fim das inscrições.`
            : `Prazo das inscrições não informado. Automático: ${REGISTRATION_NOTICE_DAYS} dias antes do curso.`
          : undefined
      }
    >
      <OptionSelect
        id={id}
        className="sm:w-62"
        value={value}
        emptyLabel={auto ? `Automático (${monthYearBR(auto.from)})` : "Sem mês"}
        options={follow ? options.filter((o) => o.value <= monthOf(follow.limit)) : options}
        onValueChange={onChange}
      />
    </Field>
  );
}

/** Com quais cursos a necessidade é atendida e em que mês acompanhar. */
export function PlanDialog({
  row,
  courses,
  today,
  onOpenChange,
}: {
  row: PlanRow;
  courses: TrainingCourse[];
  today: string;
  onOpenChange: (open: boolean) => void;
}) {
  const open = row.needs.filter((n) => !n.done);
  const [need, setNeed] = useState<TrainingNeed>(open[0]!);
  const [month, setMonth] = useState(need.month ?? "");
  const linked = need.courses.map((c) => c.eventId);
  const [selected, setSelected] = useState(linked);
  const count = selected.length;
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={`Planejar: ${needName(need)}`}
      description={upperCaseName(row.name)}
      action={planTraining}
      submitLabel="Salvar"
      hidden={{ needId: need.id, month }}
    >
      {open.length > 1 && (
        <Field id="plan-need" name="needId" label="Necessidade" className="sm:col-span-2">
          <OptionSelect
            id="plan-need"
            value={need.id}
            options={open.map((n) => ({ value: n.id, label: needName(n) }))}
            onValueChange={(id) => {
              const next = open.find((n) => n.id === id)!;
              setNeed(next);
              setMonth(next.month ?? "");
              setSelected(next.courses.map((c) => c.eventId));
            }}
          />
        </Field>
      )}
      <Field id="plan-courses" name="eventId" label="Cursos que atendem" className="sm:col-span-2">
        <MultiPicker
          key={need.id}
          id="plan-courses"
          name="eventId"
          options={courseOptions(courses, today, linked)}
          defaultValue={linked}
          placeholder="Buscar curso…"
          stacked
          onChange={setSelected}
        />
      </Field>
      <p className="m-0 text-xs text-muted-foreground sm:col-span-2">
        {count > 1
          ? "Mais de um curso: a linha pede para escolher, em ordem de preferência."
          : count === 1
            ? "Um curso: a linha acompanha a inscrição, antes do prazo, e depois a participação."
            : "Nenhum curso: fica a conclusão do nível, ou um curso ainda por escolher."}
      </p>
      <NeedMonthField
        id="plan-month"
        name="month"
        month={month}
        onChange={setMonth}
        courses={courses}
        selected={selected}
        today={today}
      />
    </ActionDialog>
  );
}
