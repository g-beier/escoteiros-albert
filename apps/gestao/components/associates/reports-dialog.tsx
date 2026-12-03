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
import { REPORTS, reportFooterName } from "@/lib/associates/reports";

/**
 * Relatórios em PDF do Associados (layout comum), num diálogo: abrir no navegador ou baixar. Os PDFs saem de
 * /associados/relatorios/<slug>. `toReview`: cadastros para revisar, que saem em vermelho. `slugs`: só estes
 * relatórios (padrão: todos); `query`: levada a cada PDF (ex.: `?ocultar=` do controle de dados), com `note` dizendo
 * o que ela faz.
 */
export function ReportsDialog({
  toReview = 0,
  slugs,
  query = "",
  note,
}: {
  toReview?: number;
  slugs?: string[];
  query?: string;
  note?: string;
}) {
  const reports = slugs ? REPORTS.filter((report) => slugs.includes(report.slug)) : REPORTS;
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="lg" />}>
        <IconReport data-icon="inline-start" /> Relatórios
      </DialogTrigger>
      <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>Relatórios</DialogTitle>
          <DialogDescription>
            Documentos do grupo em PDF (A4), gerados com os dados de hoje.{note ? ` ${note}` : ""}
          </DialogDescription>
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
        <ul className="m-0 list-none surface p-0">
          {reports.map((report) => {
            const href = `/associados/relatorios/${report.slug}`;
            const params = new URLSearchParams(query);
            const name = reportFooterName(report);
            return (
              <li key={report.slug} className="flex flex-wrap items-center gap-3 border-t px-3 py-2.5 first:border-t-0">
                <IconFileTypePdf className="size-5 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-medium">{name}</p>
                  <p className="m-0 text-xs text-muted-foreground">{report.description}</p>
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
      </DialogContent>
    </Dialog>
  );
}
