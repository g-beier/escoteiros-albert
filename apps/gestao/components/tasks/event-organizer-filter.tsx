"use client";

import { FilterField } from "@geas/ui/components/filter-bar";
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
    <FilterField label="Órgãos" htmlFor="event-filter-organizer">
      <Select multiple name="orgao" defaultValue={selected}>
        <SelectTrigger id="event-filter-organizer" className="w-44">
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
    </FilterField>
  );
}
