import { PageHeader, SectionTabs } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconFlag } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { ReportsDialog } from "@/components/associates/reports-dialog";
import { YearSelect } from "@/components/shell/year-select";
import { attendanceYearOf, attendanceYears } from "@/lib/associates/attendance";

export type AttendanceSearch = { ano?: string; ocultar?: string; revisar?: string };

/** Ano da grade: `?ano=` (de 2026 em diante), senão o ano de hoje. */
export const attendanceYear = (search: AttendanceSearch, today: string) => attendanceYearOf(search.ano, today);

const query = (search: AttendanceSearch, changes: Partial<AttendanceSearch>) => {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...search, ...changes })) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `?${text}` : "";
};

/** Cabeçalho comum: abas Jovens | Adultos (mantêm o ano), seletor de ano e o aviso "para revisar". */
export function AttendanceHeader({
  current,
  search,
  year,
  today,
  review,
  actions,
  children,
}: {
  current: "jovens" | "adultos";
  search: AttendanceSearch;
  year: number;
  today: string;
  review: number;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const years = attendanceYears(today, [year]);
  const base = `/associados/frequencia/${current}`;
  const reviewing = search.revisar === "1";
  return (
    <PageHeader
      title="Frequência"
      crumbs={[{ label: "Associados", href: "/associados" }, { label: "Frequência" }]}
      tabs={
        <SectionTabs
          label="Público"
          tabs={(["jovens", "adultos"] as const).map((tab) => ({
            href: `/associados/frequencia/${tab}${query({ ano: search.ano }, {})}`,
            label: tab === "jovens" ? "Jovens" : "Adultos",
            active: tab === current,
          }))}
        />
      }
      actions={
        // período primeiro, depois as secundárias: a mesma ordem das outras telas com ano
        <>
          <YearSelect
            year={year}
            links={years.map((y) => ({ year: y, href: `${base}${query(search, { ano: String(y) })}` }))}
          />
          {actions}
          <ReportsDialog
            context={{
              "frequencia-jovens": {
                query: new URLSearchParams({
                  ano: String(year),
                  ...(current === "jovens" && search.ocultar ? { ocultar: search.ocultar } : {}),
                }).toString(),
                note:
                  current === "jovens" && search.ocultar
                    ? `Nesta tela: ${year}, sem as seções ocultas.`
                    : `Nesta tela: ${year}.`,
              },
              "frequencia-adultos": { query: `ano=${year}`, note: `Nesta tela: ${year}.` },
            }}
          />
        </>
      }
      notices={
        review > 0 || reviewing ? (
          <AttentionLink
            href={`${base}${query(search, { revisar: reviewing ? undefined : "1" })}`}
            icon={<IconFlag aria-hidden />}
            active={reviewing}
            title={reviewing ? "Mostrar todos" : "Mostrar só quem tem marca para revisar"}
          >
            {review} para revisar{reviewing ? " ×" : ""}
          </AttentionLink>
        ) : undefined
      }
    >
      {children}
    </PageHeader>
  );
}
