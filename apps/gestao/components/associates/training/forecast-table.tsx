"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { upperCaseName } from "@geas/ui/lib/text";
import type {
  ForecastGroup,
  ForecastGrouping,
  PlanRow,
  TrainingAdult,
  TrainingCourse,
} from "@/lib/associates/training";
import { AdultDialog } from "./adult-dialog";
import { PlanDialog } from "./plan-dialog";
import { CourseDates, PlanTable } from "./plan-table";
import { NotDoneDialog } from "./status-dialogs";

type Open =
  | { type: "planejar"; row: PlanRow }
  | { type: "nao_realizado"; row: PlanRow }
  | { type: "atualizar"; adult: TrainingAdult; needIds: string[] };

/** Previsão do ano em faixas (mês, pessoa ou curso), com os diálogos de quem muda a formação. */
export function ForecastTable({
  groups,
  by,
  adults,
  courses,
  canEdit,
  canOpenEvent,
  userId,
  today,
  year,
}: {
  groups: ForecastGroup[];
  by: ForecastGrouping;
  adults: TrainingAdult[];
  courses: TrainingCourse[];
  canEdit: boolean;
  canOpenEvent: boolean;
  userId: string;
  today: string;
  year: number;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const close = (next: boolean) => !next && setOpen(null);
  return (
    <>
      <PlanTable
        caption={`Previsão de ${year}`}
        year={year}
        hideName={by === "pessoa"}
        canMark={canEdit}
        canOpenEvent={canOpenEvent}
        userId={userId}
        groups={groups.map((group) => ({
          key: group.key,
          title: by === "pessoa" ? upperCaseName(group.title) : group.title,
          rows: group.rows,
          detail: (
            <span className="flex flex-wrap gap-x-2 text-xs font-normal text-muted-foreground">
              {group.course && <CourseDates course={group.course} year={year} />}
              {group.course?.location && <span>{group.course.location}</span>}
              <span>
                {group.rows.length} {group.rows.length === 1 ? "linha" : "linhas"}
              </span>
            </span>
          ),
        }))}
        onPlan={(row) => setOpen({ type: "planejar", row })}
        onUpdate={(row) => {
          const adult = adults.find((a) => a.id === row.associateId);
          if (adult) setOpen({ type: "atualizar", adult, needIds: row.needs.map((n) => n.id) });
        }}
        menu={(row) => [
          canEdit &&
            row.course &&
            !row.course.canceled && {
              label: "Não realizado…",
              onSelect: () => setOpen({ type: "nao_realizado", row }),
            },
          { label: "Abrir ficha", href: `/associados/${row.associateId}` },
        ]}
      />
      {open?.type === "planejar" && <PlanDialog row={open.row} courses={courses} today={today} onOpenChange={close} />}
      {open?.type === "nao_realizado" && <NotDoneDialog row={open.row} onOpenChange={close} />}
      {open?.type === "atualizar" && (
        <AdultDialog
          adult={open.adult}
          adults={adults}
          courses={courses}
          today={today}
          courseNeeds={open.needIds}
          open
          onOpenChange={close}
        />
      )}
    </>
  );
}

/** Diálogo aberto pelo endereço (`?planejar=<linha>` ou `?atualizar=<adulto>`), vindo do cartão do mês das Ações. */
export function LinkedDialog({
  row,
  adult,
  adults,
  courses,
  today,
}: {
  row: PlanRow | null;
  adult: TrainingAdult | null;
  adults: TrainingAdult[];
  courses: TrainingCourse[];
  today: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const close = (open: boolean) => {
    if (open) return;
    const next = new URLSearchParams(params);
    next.delete("planejar");
    next.delete("atualizar");
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  };
  if (row) return <PlanDialog row={row} courses={courses} today={today} onOpenChange={close} />;
  if (adult)
    return <AdultDialog adult={adult} adults={adults} courses={courses} today={today} open onOpenChange={close} />;
  return null;
}
