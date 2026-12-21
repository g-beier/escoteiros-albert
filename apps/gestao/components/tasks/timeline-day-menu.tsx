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
import { setPlanServiceSection, setPlanSuperSaturday } from "@/app/(acoes)/acoes/actions";
import { monthName, monthOf } from "@/lib/tasks/dates";
import type { PlanMonth, SectionInfo } from "@/lib/tasks/model";

/** Campo ou link: o clique direito ali fica com o navegador. */
const NATIVE_MENU = "input, textarea, select, a[href]";

/**
 * Cabeçalho do Calendário com o menu de contexto do número do sábado (Editor das Ações): marcar ou desmarcar o
 * supersábado do mês nesse dia e trocar a seção de serviço do mês. Atalho no computador; o caminho de sempre (toque,
 * teclado) continua em Configurações › Plano do ano. Cada sábado do plano leva `data-plan-day="aaaa-mm-dd"`.
 */
export function TimelineDayMenu({
  planId,
  months,
  sections,
  className,
  children,
}: {
  planId: string;
  months: PlanMonth[];
  sections: SectionInfo[];
  className?: string;
  children: ReactNode;
}) {
  const [day, setDay] = useState<string | null>(null);
  const [, start] = useTransition();
  const month = day ? monthOf(day) : null;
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

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={<div className={className} />}
        onContextMenu={(event) => {
          const target = event.target as Element;
          const cell = target.closest(NATIVE_MENU) ? null : target.closest("[data-plan-day]");
          if (!cell) {
            event.preventBaseUIHandler();
            return;
          }
          setDay(cell.getAttribute("data-plan-day"));
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-56">
        {day && month && (
          <>
            <ContextMenuGroup>
              {/* título do menu, não uma ação: faixa neutra encostada no topo, como o cabeçalho das tabelas */}
              <ContextMenuLabel className="-mx-1 -mt-1 mb-1 flex items-center gap-2 rounded-t-lg border-b bg-muted px-3 py-2 font-semibold text-foreground">
                <IconCalendarEvent aria-hidden className="size-3.5 text-muted-foreground" />
                Sábado, {Number(day.slice(8, 10))} de {monthName(month).toLowerCase()}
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
              <ContextMenuSubTrigger>Seção de serviço de {monthName(month).toLowerCase()}</ContextMenuSubTrigger>
              <ContextMenuSubContent className="min-w-44">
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
              </ContextMenuSubContent>
            </ContextMenuSub>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
