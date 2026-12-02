"use client";

import { useId, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconSelector } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { selectTriggerClassName } from "@geas/ui/components/select";
import { cn } from "@geas/ui/lib/utils";
import { monthName, monthRange, monthSlug, monthTitle } from "@/lib/tasks/dates";

export function MonthPicker({ month, months, query }: { month: string; months: string[]; query: string }) {
  const id = useId();
  const selectedMonth = useRef<HTMLAnchorElement>(null);
  const currentYear = month.slice(0, 4);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(currentYear);
  const available = new Set([...months, month]);
  const years = [...new Set(Array.from(available, (value) => value.slice(0, 4)))].sort();
  const yearIndex = years.indexOf(year);
  const previous = years[yearIndex - 1];
  const next = years[yearIndex + 1];

  return (
    <div className="mr-2 flex items-center gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        Mês
      </Label>
      <Popover
        open={open}
        onOpenChange={(value) => {
          if (value) setYear(currentYear);
          setOpen(value);
        }}
      >
        <PopoverTrigger
          id={id}
          data-size="default"
          className={cn(selectTriggerClassName, "w-36 hover:bg-muted")}
          aria-label={`Mês de acompanhamento: ${monthTitle(month)}`}
        >
          <span className="flex-1 text-left">{monthTitle(month)}</span>
          <IconSelector className="text-muted-foreground" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 gap-2" initialFocus={selectedMonth}>
          <PopoverTitle className="sr-only">Escolher mês de acompanhamento</PopoverTitle>
          <div className="grid grid-cols-[auto_1fr_auto] items-center">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Ano anterior"
              disabled={!previous}
              onClick={() => setYear(previous)}
            >
              <IconChevronLeft aria-hidden />
            </Button>
            <span className="text-center num text-sm font-medium" aria-live="polite">
              {year}
            </span>
            <Button variant="ghost" size="icon" aria-label="Próximo ano" disabled={!next} onClick={() => setYear(next)}>
              <IconChevronRight aria-hidden />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {monthRange(`${year}-01-01`, `${year}-12-01`).map((value) => {
              const label = monthName(value).slice(0, 3);
              return available.has(value) ? (
                <Link
                  key={value}
                  ref={value === month ? selectedMonth : undefined}
                  href={`/acoes/mes/${monthSlug(value)}${query}`}
                  scroll={false}
                  aria-label={monthTitle(value)}
                  aria-current={value === month ? "date" : undefined}
                  className={buttonVariants({ variant: value === month ? "default" : "ghost", size: "lg" })}
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              ) : (
                <Button
                  key={value}
                  variant="ghost"
                  size="lg"
                  className="text-muted-foreground disabled:opacity-100"
                  aria-label={`${monthTitle(value)}, sem ações`}
                  disabled
                >
                  {label}
                </Button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
