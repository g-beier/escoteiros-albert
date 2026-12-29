"use client";

import { useState } from "react";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { Toggle } from "@geas/ui/components/toggle";
import { dateBR, money, timeBR } from "@/lib/format";
import type { ParsedStatement } from "@/lib/finance/statement-import";
import type { PreviewLine } from "@/lib/finance/import-schema";
import { Checkbox } from "@geas/ui/components/checkbox";
import { cn } from "@geas/ui/lib/utils";

const MAX_ROWS = 1000;
const brl = (cents: number) => money(cents / 100);

const STATUS_LABEL = { nova: "Nova", importada: "Já importada", suspeita: "Possível repetida" } as const;

/**
 * Linhas do arquivo antes de gravar. `statuses[i]` é a situação da linha i na pré-conferência; as possíveis repetidas
 * têm caixa para incluir e mostram a linha parecida já importada. Colunas vazias em todas as linhas somem; os dados
 * técnicos do OFX (número da linha no arquivo, TRNTYPE, ID) ficam atrás de "Dados do arquivo".
 */
export function ImportReview({
  statement,
  statuses,
  includedSuspects,
  onToggleSuspect,
}: {
  statement: ParsedStatement;
  statuses?: PreviewLine[];
  includedSuspects?: Set<number>;
  onToggleSuspect?: (index: number) => void;
}) {
  const { lines, errors, ignored } = statement;
  const [technical, setTechnical] = useState(false);
  const hasBalance = lines.some((line) => line.balanceCents !== undefined);
  const hasKind = lines.some((line) => line.kind);
  const hasCounterparty = lines.some((line) => line.counterparty);
  const hasId = lines.some((line) => line.externalId);
  const hasType = lines.some((line) => line.trnType);

  return (
    <div className="grid gap-3">
      {errors.length > 0 && (
        <details open className="text-xs">
          <summary className="cursor-pointer font-semibold text-destructive">
            {errors.length} {errors.length === 1 ? "linha não pôde ser lida" : "linhas não puderam ser lidas"} e não
            {errors.length === 1 ? " será importada" : " serão importadas"}
          </summary>
          <ul className="m-0 mt-2 grid gap-1 pl-4">
            {errors.map((error, i) => (
              <li key={i}>
                <span className="num">Linha {error.sourceRow} do arquivo:</span> {error.message}
              </li>
            ))}
          </ul>
        </details>
      )}

      {ignored.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer font-semibold">
            {ignored.length} {ignored.length === 1 ? "linha deixada de fora" : "linhas deixadas de fora"} pelos ajustes
            de leitura
          </summary>
          <ul className="m-0 mt-2 grid gap-1 pl-4">
            {ignored.map((row, i) => (
              <li key={i}>
                <span className="num">Linha {row.sourceRow} do arquivo:</span> {row.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      {lines.length > 0 && (
        <>
          {(hasId || hasType) && (
            <Toggle
              variant="outline"
              size="sm"
              className="justify-self-end"
              pressed={technical}
              onPressedChange={setTechnical}
            >
              Dados do arquivo
            </Toggle>
          )}
          <Table containerClassName="max-h-[28rem] overflow-y-auto rounded-md border" className="min-w-0">
            <TableCaption className="sr-only">Linhas que serão importadas</TableCaption>
            <TableHeader className="sticky top-0 z-10">
              <TableRow>
                {technical && <TableHead className="px-2 text-right">Linha</TableHead>}
                {statuses && <TableHead className="px-2">Situação</TableHead>}
                <TableHead className="px-2">Data</TableHead>
                {hasKind && <TableHead className="px-2">Tipo</TableHead>}
                {technical && hasType && <TableHead className="px-2">TRNTYPE</TableHead>}
                {hasCounterparty && <TableHead className="px-2">Contraparte</TableHead>}
                <TableHead className="px-2">Descrição</TableHead>
                <TableHead className="px-2 text-right">Valor</TableHead>
                {hasBalance && <TableHead className="px-2 text-right">Saldo</TableHead>}
                {technical && hasId && <TableHead className="px-2">ID OFX</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.slice(0, MAX_ROWS).map((line, index) => {
                const preview = statuses?.[index];
                const suspect = preview?.status === "suspeita";
                const skipped = preview?.status === "importada" || (suspect && !includedSuspects?.has(index));
                return (
                  <TableRow
                    // não a linha do arquivo: num OFX sem quebras de linha, todas as transações estão na mesma
                    key={index}
                    className={cn(skipped && "text-muted-foreground")}
                  >
                    {technical && (
                      <TableCell className="px-2 py-1 text-right num text-muted-foreground">{line.sourceRow}</TableCell>
                    )}
                    {statuses && (
                      <TableCell className="px-2 py-1 whitespace-nowrap">
                        {suspect ? (
                          <label className="inline-flex items-center gap-1.5 font-medium text-warning">
                            <Checkbox
                              checked={includedSuspects?.has(index) ?? false}
                              onCheckedChange={() => onToggleSuspect?.(index)}
                              aria-label={`Importar mesmo assim a linha de ${dateBR(line.date)}, ${brl(line.amountCents)}`}
                            />
                            {STATUS_LABEL.suspeita}
                          </label>
                        ) : preview ? (
                          <span className={cn(preview.status === "importada" && "italic")}>
                            {STATUS_LABEL[preview.status]}
                            {preview.status === "importada" && <span className="sr-only"> (será pulada)</span>}
                          </span>
                        ) : (
                          "…"
                        )}
                      </TableCell>
                    )}
                    <TableCell className="px-2 py-1 num whitespace-nowrap">
                      {dateBR(line.date)}
                      {line.time && <span className="ml-1 text-muted-foreground">{timeBR(line.time)}</span>}
                    </TableCell>
                    {hasKind && (
                      <TableCell className="max-w-40 truncate px-2 py-1" title={line.kind} data-copy>
                        {line.kind}
                      </TableCell>
                    )}
                    {technical && hasType && (
                      <TableCell className="px-2 py-1 text-muted-foreground">{line.trnType}</TableCell>
                    )}
                    {hasCounterparty && (
                      <TableCell className="max-w-48 truncate px-2 py-1" title={line.counterparty} data-copy>
                        {line.counterparty}
                      </TableCell>
                    )}
                    <TableCell className="max-w-72 px-2 py-1">
                      <span className="block truncate" title={line.description} data-copy>
                        {line.description}
                      </span>
                      {suspect && preview?.matchDescription && (
                        <span className="block text-xs text-muted-foreground">
                          Parecida com a já importada: {preview.matchDescription}
                        </span>
                      )}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "px-2 py-1 text-right num font-medium",
                        skipped ? "" : line.amountCents < 0 ? "text-destructive" : "text-success",
                      )}
                    >
                      {brl(line.amountCents)}
                    </TableCell>
                    {hasBalance && (
                      <TableCell className="px-2 py-1 text-right num">
                        {line.balanceCents === undefined ? "" : brl(line.balanceCents)}
                      </TableCell>
                    )}
                    {technical && hasId && (
                      <TableCell
                        className="max-w-40 truncate px-2 py-1 num text-muted-foreground"
                        title={line.externalId}
                      >
                        {line.externalId}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </>
      )}
      {lines.length > MAX_ROWS && (
        <p className="m-0 text-xs text-muted-foreground">
          Mostrando {MAX_ROWS} de {lines.length} linhas; todas entram na importação.
        </p>
      )}
    </div>
  );
}
