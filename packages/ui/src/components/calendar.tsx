"use client";

import * as React from "react";
import { IconChevronDown, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { DayPicker, getDefaultClassNames, type ChevronProps, type DayButton, type RootProps } from "react-day-picker";
import { ptBR } from "react-day-picker/locale";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { cn } from "@geas/ui/lib/utils";

// Fora do Calendar (o original do shadcn os cria no render): componente novo a cada render remonta o calendário, e o
// foco do teclado se perde.
function Root({ className, rootRef, ...props }: RootProps) {
  return <div data-slot="calendar" ref={rootRef} className={cn(className)} {...props} />;
}

function Chevron({ className, orientation }: ChevronProps) {
  const Icon = orientation === "left" ? IconChevronLeft : orientation === "right" ? IconChevronRight : IconChevronDown;
  return <Icon className={cn("size-4", className)} aria-hidden />;
}

// `day` é da biblioteca, não do botão
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function CalendarDayButton({ className, day, modifiers, ...props }: React.ComponentProps<typeof DayButton>) {
  const ref = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);

  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      data-selected-single={
        modifiers.selected && !modifiers.range_start && !modifiers.range_end && !modifiers.range_middle
      }
      data-range-start={modifiers.range_start}
      data-range-end={modifiers.range_end}
      data-range-middle={modifiers.range_middle}
      className={cn(
        "relative isolate z-10 size-(--cell-size) num leading-none font-normal data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:text-foreground data-[range-middle=true]:hover:bg-primary/15 data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground pointer-coarse:size-(--cell-size)",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Calendário do shadcn (`base-mira`, sobre react-day-picker), em português. Nas telas, use `DateInput` ou
 * `DateRangeInput`. `today` é obrigatório: sem ele a biblioteca usaria o fuso do aparelho.
 */
function Calendar({
  className,
  classNames,
  components,
  showOutsideDays = true,
  captionLayout = "label",
  ...props
}: React.ComponentProps<typeof DayPicker> & { today: Date }) {
  const defaults = getDefaultClassNames();
  return (
    <DayPicker
      locale={ptBR}
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      className={cn("group/calendar p-3 [--cell-size:--spacing(7)]", className)}
      classNames={{
        root: cn("w-fit", defaults.root),
        months: cn("relative flex flex-col gap-4 md:flex-row", defaults.months),
        month: cn("flex w-full flex-col gap-3", defaults.month),
        nav: cn("absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1", defaults.nav),
        button_previous: cn(
          buttonVariants({ variant: "ghost" }),
          "z-10 size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
          defaults.button_previous,
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost" }),
          "z-10 size-(--cell-size) p-0 select-none aria-disabled:opacity-50",
          defaults.button_next,
        ),
        month_caption: cn(
          "flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)",
          defaults.month_caption,
        ),
        dropdowns: cn(
          "flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium",
          defaults.dropdowns,
        ),
        dropdown_root: cn(
          "relative rounded-md px-1 hover:bg-muted has-focus-visible:ring-1 has-focus-visible:ring-ring",
          defaults.dropdown_root,
        ),
        dropdown: cn("absolute inset-0 z-10 cursor-pointer bg-popover opacity-0", defaults.dropdown),
        caption_label: cn(
          "text-sm font-medium select-none",
          captionLayout !== "label" && "flex items-center gap-1 [&>svg]:size-3.5 [&>svg]:text-muted-foreground",
          defaults.caption_label,
        ),
        // largura, fundo, borda e espaços repetidos aqui desfazem o estilo global de tabela (theme.css, camada legacy)
        month_grid: cn("w-auto min-w-0 border-collapse", defaults.month_grid),
        weekdays: cn("flex", defaults.weekdays),
        weekday: cn(
          "w-(--cell-size) bg-transparent p-0 text-center text-xs font-normal tracking-normal text-muted-foreground normal-case select-none",
          defaults.weekday,
        ),
        week: cn("mt-1 flex w-full", defaults.week),
        day: cn("group/day relative size-(--cell-size) border-0 p-0 text-center select-none", defaults.day),
        range_start: cn("rounded-l-full bg-primary/20", defaults.range_start),
        range_middle: cn("bg-primary/20", defaults.range_middle),
        range_end: cn("rounded-r-full bg-primary/20", defaults.range_end),
        today: cn("font-semibold [&>button]:ring-1 [&>button]:ring-input", defaults.today),
        outside: cn("text-muted-foreground", defaults.outside),
        disabled: cn("text-muted-foreground opacity-50", defaults.disabled),
        hidden: cn("invisible", defaults.hidden),
        ...classNames,
      }}
      components={{ Root, Chevron, DayButton: CalendarDayButton, ...components }}
      {...props}
    />
  );
}

export { Calendar, CalendarDayButton };
