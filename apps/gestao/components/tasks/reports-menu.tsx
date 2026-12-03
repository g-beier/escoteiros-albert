"use client";

import { IconChevronDown, IconFileTypePdf } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { TASK_REPORTS } from "@/lib/tasks/reports";

/** Relatórios em PDF das Ações (abrem em outra aba). `query`: parâmetros de cada um (mês, ano, agrupamento). */
export function ReportsMenu({ query }: { query: Partial<Record<(typeof TASK_REPORTS)[number]["slug"], string>> }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="lg">
            <IconFileTypePdf data-icon="inline-start" aria-hidden /> Relatórios{" "}
            <IconChevronDown data-icon="inline-end" aria-hidden />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuGroup>
          {TASK_REPORTS.filter((report) => report.slug !== "presenca").map((r) => (
            <DropdownMenuItem
              key={r.slug}
              onClick={() =>
                window.open(
                  `/acoes/relatorios/${r.slug}${query[r.slug] ? `?${query[r.slug]}` : ""}`,
                  "_blank",
                  "noopener",
                )
              }
            >
              <span className="grid">
                <span className="font-medium">{r.title}</span>
                <span className="text-muted-foreground">{r.description}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
