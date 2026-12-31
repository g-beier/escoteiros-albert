"use client";

import { useState } from "react";
import { IconCalendarPlus, IconCalendarRepeat, IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { cn } from "@geas/ui/lib/utils";
import { duplicateEvent } from "@/app/(acoes)/acoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { PendingToggle } from "@/components/tasks/fields";
import { longDates } from "@/lib/tasks/dates";
import { copyEnd, MAX_COPIES, monthlyDates } from "@/lib/tasks/duplicate";
import type { EventRow, TaskPlan } from "@/lib/tasks/model";
import { duplicateIssues } from "@/lib/tasks/validation";

type Copy = { key: string; day: string; pending: boolean };

/** Uma ou várias cópias de um evento no mesmo ano; as datas ficam à vista, por extenso, antes de criar. */
export function DuplicateEventDialog({
  event,
  plan,
  events,
  followed,
  onClose,
}: {
  event: EventRow;
  plan: Pick<TaskPlan, "year" | "startsOn">;
  /** Os do ano: as datas em que o evento já existe não se repetem. */
  events: readonly Pick<EventRow, "title" | "startsOn">[];
  /** Tem ação de acompanhamento, que vai junto. */
  followed: boolean;
  onClose: () => void;
}) {
  const same = event.title.toLowerCase();
  const taken = events.filter(({ title }) => title.toLowerCase() === same).map(({ startsOn }) => startsOn);
  const uncertain = event.pendingFields.includes("data");
  const copy = (day: string): Copy => ({ key: crypto.randomUUID(), day, pending: uncertain });
  const [copies, setCopies] = useState(() => [copy(monthlyDates(event.startsOn, plan.year, taken)[0] ?? "")]);
  const update = (key: string, changes: Partial<Copy>) =>
    setCopies((current) => current.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  const days = copies.map(({ day }) => day).filter(Boolean);
  // os meses que ainda não têm o evento nem uma cópia na lista
  const months = monthlyDates(event.startsOn, plan.year, [...taken, ...days]);
  const addMonthly = () =>
    setCopies((current) =>
      [...current.filter(({ day }) => day), ...months.map(copy)]
        .sort((a, b) => a.day.localeCompare(b.day))
        .slice(0, MAX_COPIES),
    );

  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Duplicar “${event.title}”`}
      description={`Vão junto órgão, horário, local e seções${
        followed ? ", e o acompanhamento, com responsáveis e origem" : ""
      }. Tema, inscrições, link e observação ficam em branco.`}
      action={duplicateEvent}
      submitLabel={copies.length === 1 ? "Criar cópia" : `Criar ${copies.length} cópias`}
      submitDisabled={copies.length === 0}
      hidden={{ eventId: event.id }}
      validate={(data) => duplicateIssues(data, { from: plan.startsOn, year: plan.year, taken })}
    >
      <div className="grid gap-3 sm:col-span-2" data-field="copyStartsOn">
        <ul className="m-0 grid list-none divide-y p-0">
          {copies.map(({ key, day, pending }, index) => (
            <li
              key={key}
              data-issue-row=""
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0 sm:grid-cols-[10rem_minmax(0,1fr)_auto_auto]"
            >
              <Label htmlFor={`copy-${key}`} className="sr-only">
                Data da cópia {index + 1}
              </Label>
              <Input
                id={`copy-${key}`}
                name="copyStartsOn"
                type="date"
                value={day}
                onChange={(e) => update(key, { day: e.target.value })}
                className="num"
                required
                data-autofocus={index === 0 || undefined}
              />
              <span
                className={cn(
                  "text-sm max-sm:order-last max-sm:col-span-3",
                  pending ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {/^[12]\d{3}-/.test(day) && longDates([{ startsOn: day, endsOn: copyEnd(event, day) }], plan.year)}
              </span>
              <input type="hidden" name="copyPending" value={pending ? "on" : ""} />
              <PendingToggle
                id={`copy-${key}-pending`}
                name=""
                field="data"
                label={`Data da cópia ${index + 1}`}
                checked={pending}
                onCheckedChange={(value) => update(key, { pending: value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="touch-target"
                disabled={copies.length === 1}
                aria-label={`Remover a cópia ${index + 1}`}
                onClick={() => setCopies((current) => current.filter((item) => item.key !== key))}
              >
                <IconX aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={copies.length >= MAX_COPIES}
            onClick={() =>
              setCopies((current) => [...current, copy(months.find((m) => m > (days.at(-1) ?? "")) ?? "")])
            }
          >
            <IconCalendarPlus data-icon="inline-start" /> Outra data
          </Button>
          {months.length > 1 && (
            <Button type="button" variant="outline" onClick={addMonthly}>
              <IconCalendarRepeat data-icon="inline-start" /> Todo mês até dezembro
            </Button>
          )}
        </div>
      </div>
    </ActionDialog>
  );
}
