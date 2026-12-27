"use client";

import { useState, useTransition, type ReactNode } from "react";
import { IconCalendarEvent } from "@tabler/icons-react";
import { toast } from "sonner";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@geas/ui/components/context-menu";
import { setPlanSaturdayPlace, setPlanServiceSection, setPlanSuperSaturday } from "@/app/(acoes)/acoes/actions";
import { monthName, monthOf } from "@/lib/tasks/dates";
import {
  SATURDAY_PLACES,
  SATURDAY_PLACE_LABELS,
  isSaturdayPlace,
  type PlanMonth,
  type SaturdayPlace,
  type SectionInfo,
} from "@/lib/tasks/model";

/** Campo ou link: o clique direito ali fica com o navegador. */
const NATIVE_MENU = "input, textarea, select, a[href]";
/** Título do menu: faixa neutra encostada no topo, como o cabeçalho das tabelas. */
const TITLE =
  "-mx-1 -mt-1 mb-1 flex items-center gap-2 rounded-t-lg border-b bg-muted px-3 py-2 font-semibold text-foreground";
const PLAN_CELL = "[data-plan-day], [data-plan-place], [data-plan-month]";

/**
 * Cabeçalho do Calendário com o menu do Editor das Ações: no número do sábado (`data-plan-day="aaaa-mm-dd"`), marcar o
 * supersábado do mês e trocar o local do dia e a seção de serviço; no local (`data-plan-place`, o sábado), só o local; na
 * seção de serviço (`data-plan-month`, o 1º dia do mês), só a seção. Todos são botões: clique, toque e Enter abrem o
 * mesmo menu do clique direito.
 */
export function TimelineDayMenu({
  planId,
  months,
  places,
  sections,
  className,
  children,
}: {
  planId: string;
  months: PlanMonth[];
  /** Local de cada sábado que tem um. */
  places: Record<string, SaturdayPlace>;
  sections: SectionInfo[];
  className?: string;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<{ kind: "day" | "place" | "month"; date: string } | null>(null);
  const [, start] = useTransition();
  const day = target?.kind === "day" ? target.date : null;
  const saturday = target && target.kind !== "month" ? target.date : null;
  const month = target ? monthOf(target.date) : null;
  const current = month ? months.find((m) => m.month === month) : undefined;
  const sectionId = current?.serviceSectionId ?? "";
  // a seção já escolhida aparece mesmo se ficou inativa
  const options = sections.filter((s) => s.active || s.id === sectionId);
  const run = (work: () => Promise<{ error?: string; success?: string }>) =>
    start(async () => {
      const result = await work();
      if (result.error) toast.error(result.error);
      else if (result.success) toast.success(result.success);
    });

  const sectionItems = month && (
    <ContextMenuRadioGroup
      value={sectionId}
      onValueChange={(value: string) =>
        value !== sectionId && run(() => setPlanServiceSection(planId, month, value || null))
      }
    >
      <ContextMenuRadioItem value="" closeOnClick>
        Nenhuma
      </ContextMenuRadioItem>
      {options.map((s) => (
        <ContextMenuRadioItem key={s.id} value={s.id} closeOnClick>
          {s.name}
        </ContextMenuRadioItem>
      ))}
    </ContextMenuRadioGroup>
  );

  const place = saturday ? (places[saturday] ?? "") : "";
  const placeItems = saturday && (
    <ContextMenuRadioGroup
      value={place}
      onValueChange={(value: string) =>
        value !== place && run(() => setPlanSaturdayPlace(planId, saturday, isSaturdayPlace(value) ? value : null))
      }
    >
      <ContextMenuRadioItem value="" closeOnClick>
        Nenhum
      </ContextMenuRadioItem>
      {SATURDAY_PLACES.map((value) => (
        <ContextMenuRadioItem key={value} value={value} closeOnClick>
          {SATURDAY_PLACE_LABELS[value]}
        </ContextMenuRadioItem>
      ))}
    </ContextMenuRadioGroup>
  );
  const dayTitle = saturday && `${Number(saturday.slice(8, 10))} de ${monthName(saturday).toLowerCase()}`;

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={<div className={className} />}
        onClick={(event) => {
          // o clique abre o menu do clique direito, encostado no botão
          const cell = (event.target as Element).closest(PLAN_CELL);
          if (!cell) return;
          const { left, bottom } = cell.getBoundingClientRect();
          const clientX = event.detail === 0 ? left : event.clientX;
          cell.dispatchEvent(
            new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX, clientY: bottom }),
          );
        }}
        onContextMenu={(event) => {
          const element = event.target as Element;
          const cell = element.closest(NATIVE_MENU) ? null : element.closest(PLAN_CELL);
          if (!cell) {
            event.preventBaseUIHandler();
            return;
          }
          for (const kind of ["day", "place", "month"] as const) {
            const date = cell.getAttribute(`data-plan-${kind}`);
            if (date) setTarget({ kind, date });
          }
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-56">
        {day && month && (
          <>
            <ContextMenuGroup>
              <ContextMenuLabel className={TITLE}>
                <IconCalendarEvent aria-hidden className="size-3.5 text-muted-foreground" />
                Sábado, {dayTitle}
              </ContextMenuLabel>
              <ContextMenuCheckboxItem
                closeOnClick
                checked={current?.superSaturday === day}
                onCheckedChange={(on) => run(() => setPlanSuperSaturday(planId, day, on))}
              >
                Supersábado
              </ContextMenuCheckboxItem>
            </ContextMenuGroup>
            <ContextMenuSeparator />
            <ContextMenuSub>
              <ContextMenuSubTrigger>Local</ContextMenuSubTrigger>
              <ContextMenuSubContent className="min-w-36">{placeItems}</ContextMenuSubContent>
            </ContextMenuSub>
            <ContextMenuSub>
              <ContextMenuSubTrigger>Seção de serviço de {monthName(month).toLowerCase()}</ContextMenuSubTrigger>
              <ContextMenuSubContent className="min-w-44">{sectionItems}</ContextMenuSubContent>
            </ContextMenuSub>
          </>
        )}
        {target?.kind === "place" && (
          <ContextMenuGroup>
            <ContextMenuLabel className={TITLE}>Local do sábado, {dayTitle}</ContextMenuLabel>
            {placeItems}
          </ContextMenuGroup>
        )}
        {target?.kind === "month" && month && (
          <ContextMenuGroup>
            <ContextMenuLabel className={TITLE}>Seção de serviço de {monthName(month).toLowerCase()}</ContextMenuLabel>
            {sectionItems}
          </ContextMenuGroup>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
