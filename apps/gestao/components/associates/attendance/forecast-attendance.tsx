"use client";

import { useMemo, useRef, useState } from "react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, FilterToggle, SearchField } from "@geas/ui/components/filter-bar";
import { SectionCard } from "@geas/ui/components/section-card";
import { AttendanceGrid, type ForecastMode } from "./attendance-grid";
import { forecastKey, useForecastAnswers } from "./use-forecast-answers";
import type { GridColumn, GridGroup } from "@/lib/associates/attendance-grid";
import type { ForecastResponse } from "@/lib/server/associates/attendance-forecast";

function searchable(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR");
}

export function ForecastAttendance({
  columns,
  groups,
  responses,
  mode,
  year,
  startWithOwn,
  editableEventSessions,
  canChangeDates,
}: {
  columns: GridColumn[];
  /** Voluntários por seção ou área; as células vêm de `responses`. */
  groups: GridGroup[];
  responses: ForecastResponse[];
  mode: ForecastMode;
  year: number;
  startWithOwn: boolean;
  /** Atividades cujo evento este acesso pode editar no Ações (botão "Editar evento…"). */
  editableEventSessions: string[];
  /** Editor do Associados: muda a data das atividades avulsas. */
  canChangeDates: boolean;
}) {
  const { answers, save, status } = useForecastAnswers(responses);
  const [query, setQuery] = useState("");
  const [own, setOwn] = useState(startWithOwn && !!mode.ownId);
  // quem tinha algo para revisar ao ligar o filtro: confirmar uma resposta não some com a coluna no meio do trabalho
  const [reviewing, setReviewing] = useState<ReadonlySet<string> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const words = useMemo(() => searchable(query).split(/\s+/).filter(Boolean), [query]);

  const filled = useMemo(
    () =>
      groups.map((group) => ({
        ...group,
        rows: group.rows.map((row) => ({
          ...row,
          cells: columns.map((column) => {
            const answer = answers.get(forecastKey(column.key, row.associateId));
            return {
              mark: answer?.mark ?? null,
              review: answer?.review_status === "para_revisar",
              note: answer?.note,
              off: false,
              derived: false,
            };
          }),
        })),
      })),
    [groups, columns, answers],
  );
  const toReview = filled.flatMap((group) => group.rows).filter((row) => row.cells.some((cell) => cell.review));
  const reviewCount = toReview.reduce((sum, row) => sum + row.cells.filter((cell) => cell.review).length, 0);
  const filtered = useMemo(
    () =>
      filled
        .map((group) => ({
          ...group,
          rows: group.rows.filter(
            (row) =>
              (!own || row.associateId === mode.ownId) &&
              (!reviewing || reviewing.has(row.associateId)) &&
              // `name` é o que a coluna mostra: o apelido, quando tem
              words.every((word) => searchable(`${row.fullName} ${row.name}`).includes(word)),
          ),
        }))
        .filter((group) => group.rows.length > 0),
    [filled, words, mode.ownId, own, reviewing],
  );

  return (
    <SectionCard className="min-w-0">
      <div ref={box}>
        <FilterBar className="border-b px-3 py-2">
          <SearchField
            label="Buscar voluntário"
            placeholder="Buscar voluntário"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              // da busca direto para a grade, já na pessoa encontrada
              if (event.key !== "Enter" && event.key !== "ArrowDown") return;
              event.preventDefault();
              box.current?.querySelector<HTMLElement>("[role=grid]")?.focus({ preventScroll: true });
            }}
          />
          {mode.ownId && (
            <FilterToggle pressed={own} onPressedChange={setOwn}>
              Só a minha coluna
            </FilterToggle>
          )}
          {(reviewCount > 0 || reviewing) && (
            <FilterToggle
              pressed={!!reviewing}
              count={reviewCount}
              tone="caution"
              onPressedChange={(on) => setReviewing(on ? new Set(toReview.map((row) => row.associateId)) : null)}
            >
              Para revisar
            </FilterToggle>
          )}
        </FilterBar>
        {filtered.length > 0 ? (
          <AttendanceGrid
            kind="adultos"
            columns={columns}
            groups={filtered}
            canEdit={mode.canAdmin || !!mode.ownId}
            caption={`Previsão de presença em ${year}`}
            forecast={{ ...mode, save, status }}
            editableEventSessions={editableEventSessions}
            canChangeDates={canChangeDates}
          />
        ) : (
          <EmptyState title="Nenhum voluntário encontrado." description="Mude a busca ou desligue os filtros." />
        )}
      </div>
    </SectionCard>
  );
}
