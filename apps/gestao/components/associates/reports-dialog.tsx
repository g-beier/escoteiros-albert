"use client";

import { Link } from "@geas/ui/components/link";
import { IconAlertTriangle, IconDownload, IconFileTypePdf, IconReport } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@geas/ui/components/dialog";
import { REPORT_GROUPS, REPORTS, reportFooterName } from "@/lib/associates/reports";

/** Contexto da tela levado a um relatório: a query do PDF e o que ela faz (ex.: o ano e as seções ocultas). */
export type ReportContext = { query: string; note: string };

/**
 * Relatórios em PDF do Associados (layout comum), num diálogo só: todos os do catálogo, em blocos, menos os que a
 * pessoa não pode gerar (`reports`; a mesma lista em qualquer tela). A tela só acrescenta o próprio contexto aos relatórios dela
 * (`context`, por slug: o ano e as seções da Frequência, as diretorias ocultas do Controle de dados). Os PDFs saem
 * de /associados/relatorios/<slug>. `toReview`: cadastros para revisar, que saem em vermelho.
 */
export function ReportsDialog({
  reports,
  toReview = 0,
  context = {},
}: {
  /** Slugs permitidos (`permittedReports`). */
  reports: string[];
  toReview?: number;
  context?: Partial<Record<string, ReportContext>>;
}) {
  if (!reports.length) return null;
  const listed = REPORTS.filter((report) => reports.includes(report.slug));
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="lg" />}>
        <IconReport data-icon="inline-start" /> Relatórios
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100%-2rem))] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Relatórios</DialogTitle>
          <DialogDescription>Gerados na hora, com os dados atuais do grupo.</DialogDescription>
        </DialogHeader>
        {toReview > 0 && (
          <p
            role="note"
            className="m-0 flex items-center gap-2 rounded-lg border border-caution/40 bg-caution-soft px-3 py-2 text-xs"
          >
            <IconAlertTriangle className="size-4 shrink-0 text-caution" aria-hidden />
            <span>
              <strong className="num">{toReview}</strong> {toReview === 1 ? "cadastro está" : "cadastros estão"} para
              revisar e {toReview === 1 ? "sai" : "saem"} em vermelho.{" "}
              <Link href="/associados?revisao=para_revisar" className="font-medium text-primary hover:underline">
                Revisar
              </Link>
            </span>
          </p>
        )}
        {REPORT_GROUPS.filter((group) => listed.some((report) => report.group === group)).map((group) => (
          <section key={group} aria-labelledby={`relatorios-${group}`} className="flex flex-col gap-1.5">
            <h3 id={`relatorios-${group}`} className="m-0 text-xs font-semibold text-muted-foreground">
              {group}
            </h3>
            <ul className="m-0 list-none surface p-0">
              {listed
                .filter((report) => report.group === group)
                .map((report) => {
                  const href = `/associados/relatorios/${report.slug}`;
                  const here = context[report.slug];
                  const params = new URLSearchParams(here?.query ?? "");
                  const name = reportFooterName(report);
                  return (
                    <li
                      key={report.slug}
                      className="flex flex-wrap items-center gap-3 border-t px-3 py-2.5 first:border-t-0"
                    >
                      <IconFileTypePdf className="size-5 shrink-0 text-primary" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-sm font-medium">{name}</p>
                        <p className="m-0 text-xs text-muted-foreground">{report.description}</p>
                        {here?.note && <p className="m-0 mt-0.5 text-xs font-medium text-primary">{here.note}</p>}
                      </div>
                      <div className="flex gap-1.5">
                        <a
                          href={params.size ? `${href}?${params}` : href}
                          target="_blank"
                          rel="noopener"
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                          aria-label={`Abrir ${name}`}
                        >
                          Abrir PDF
                        </a>
                        <a
                          href={`${href}?${new URLSearchParams([...params, ["baixar", "1"]])}`}
                          className={buttonVariants({ variant: "ghost", size: "sm" })}
                          aria-label={`Baixar ${name}`}
                        >
                          <IconDownload data-icon="inline-start" /> Baixar
                        </a>
                      </div>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
