import { PageHeader, SectionTabs } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconFlag } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { YearSelect } from "@/components/shell/year-select";

export type AttendanceSearch = { ano?: string; ocultar?: string; revisar?: string };

/** Ano da grade: `?ano=` (2000–2100), senão o ano de hoje. */
export function attendanceYear(search: AttendanceSearch, today: string) {
  const year = Number(search.ano);
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : Number(today.slice(0, 4));
}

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
  const thisYear = Number(today.slice(0, 4));
  const years = [...new Set([thisYear - 2, thisYear - 1, thisYear, thisYear + 1, year])].sort();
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
        <>
          {actions}
          <YearSelect
            year={year}
            links={years.map((y) => ({ year: y, href: `${base}${query(search, { ano: String(y) })}` }))}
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
