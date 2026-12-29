import type { ReactNode } from "react";
import { PageHeader, SectionTabs } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { IconBook } from "@tabler/icons-react";
import { permittedReports } from "@/lib/associates/reports";
import type { AssociatesViewer } from "@/lib/associates/access";
import { ReportsDialog } from "@/components/associates/reports-dialog";
import { YearSelect } from "@/components/shell/year-select";
import { trainingYears } from "@/lib/associates/training";

const TABS = { adultos: "Adultos", rede: "Rede de APFs", previsao: "Previsão", investimento: "Investimento" } as const;
type Tab = keyof typeof TABS;

/** Cabeçalho da Formação: abas (o ano passa entre as duas que o têm), ano, critérios (Ajuda) e relatórios. */
export function TrainingHeader({
  current,
  member,
  year,
  today,
  search = {},
  actions,
  description,
  children,
}: {
  current: Tab;
  member: AssociatesViewer;
  /** Só nas telas com ano. */
  year?: number;
  today?: string;
  search?: Record<string, string | undefined>;
  actions?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  const yearHref = (value: number) => {
    const next = new URLSearchParams(Object.entries(search).filter((e): e is [string, string] => Boolean(e[1])));
    next.set("ano", String(value));
    return `/associados/formacao/${current}?${next}`;
  };
  return (
    <PageHeader
      title="Formação"
      crumbs={[{ label: "Associados", href: "/associados" }, { label: "Formação" }]}
      description={description}
      tabs={
        <SectionTabs
          label="Formação"
          tabs={(Object.keys(TABS) as Tab[]).map((tab) => ({
            href: `/associados/formacao/${tab}${year && (tab === "previsao" || tab === "investimento") ? `?ano=${year}` : ""}`,
            label: TABS[tab],
            active: tab === current,
          }))}
        />
      }
      actions={
        <>
          {year && today && (
            <YearSelect year={year} links={trainingYears(today, year).map((y) => ({ year: y, href: yearHref(y) }))} />
          )}
          <Link
            href="/ajuda/associados/plano-de-formacao"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            <IconBook data-icon="inline-start" /> Critérios
          </Link>
          <ReportsDialog
            reports={permittedReports(member)}
            context={year ? { "doc-19": { query: `ano=${year}`, note: `Nesta tela: ${year}.` } } : undefined}
          />
          {actions}
        </>
      }
    >
      {children}
    </PageHeader>
  );
}
