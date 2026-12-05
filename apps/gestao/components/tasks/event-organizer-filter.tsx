"use client";

import { Field, FieldLabel } from "@geas/ui/components/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@geas/ui/components/select";
import type { Organizer } from "@/lib/tasks/model";

export function EventOrganizerFilter({
  organizers,
  selected,
}: {
  organizers: Pick<Organizer, "id" | "name">[];
  selected: string[];
}) {
  return (
    <Field className="w-48 gap-1.5">
      <FieldLabel htmlFor="event-filter-organizer">Órgãos</FieldLabel>
      <Select multiple name="orgao" defaultValue={selected}>
        <SelectTrigger id="event-filter-organizer" className="w-full">
          <SelectValue>
            {(values: string[]) => {
              const label =
                values.length > 1
                  ? `${values.length} órgãos`
                  : (organizers.find((organizer) => organizer.id === values[0])?.name ?? "Todos os órgãos");
              return <span className="truncate">{label}</span>;
            }}
          </SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false} className="w-max max-w-(--available-width)">
          <SelectGroup>
            {organizers.map((organizer) => (
              <SelectItem key={organizer.id} value={organizer.id} className="pr-8">
                {organizer.name}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}
