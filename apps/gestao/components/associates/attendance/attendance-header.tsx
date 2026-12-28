import { PageHeader, SectionTabs } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconAlertTriangle, IconCalendarQuestion, IconFlag } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { ReportsDialog } from "@/components/associates/reports-dialog";
import { YearSelect } from "@/components/shell/year-select";
import { permittedReports } from "@/lib/associates/reports";
import type { AssociatesViewer } from "@/lib/associates/access";
import { attendanceYearOf, attendanceYears } from "@/lib/associates/attendance";

/** `revisar`, `alerta` e `confirmar` são os avisos que filtram (um por vez, `1` = ligado). */
export type AttendanceSearch = { ano?: string; revisar?: string; alerta?: string; confirmar?: string };

type Special = "revisar" | "alerta" | "confirmar";

/** Ano da grade: `?ano=` (de 2026 em diante), senão o ano de hoje. */
export const attendanceYear = (search: AttendanceSearch, today: string) => attendanceYearOf(search.ano, today);

const query = (search: AttendanceSearch, changes: Partial<AttendanceSearch>) => {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...search, ...changes })) if (value) next.set(key, value);
  const text = next.toString();
  return text ? `?${text}` : "";
};

/** Cabeçalho comum: abas Jovens | Adultos (mantêm o ano), seletor de ano e relatórios. Os avisos que filtram ficam na barra da grade (`AttendanceSpecials`). */
export function AttendanceHeader({
  current,
  member,
  search,
  year,
  today,
  actions,
  children,
}: {
  current: "jovens" | "adultos";
  member: AssociatesViewer;
  search: AttendanceSearch;
  year: number;
  today: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const years = attendanceYears(today, [year]);
  const base = `/associados/frequencia/${current}`;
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
            reports={permittedReports(member)}
            context={{
              "frequencia-jovens": {
                query: `ano=${year}`,
                note: `Nesta tela: ${year}.`,
              },
              "frequencia-adultos": { query: `ano=${year}`, note: `Nesta tela: ${year}.` },
            }}
          />
        </>
      }
    >
      {children}
    </PageHeader>
  );
}

/**
 * Avisos que filtram a grade, na barra de cima dela (onde aparecem o nome, a data e o resumo): "N para revisar" e,
 * conforme a tela, "N com alerta de faltas" (jovens) ou "N lançamentos a confirmar" (adultos). Um por vez; ligado,
 * mostra ×. Com 0 e desligado, some.
 */
export function AttendanceSpecials({
  current,
  search,
  counts,
}: {
  current: "jovens" | "adultos";
  search: AttendanceSearch;
  counts: { revisar: number; alerta?: number; confirmar?: number };
}) {
  const base = `/associados/frequencia/${current}`;
  const href = (key: Special) =>
    `${base}${query(search, { revisar: undefined, alerta: undefined, confirmar: undefined, [key]: search[key] === "1" ? undefined : "1" })}`;
  const items = [
    {
      key: "revisar" as const,
      count: counts.revisar,
      icon: <IconFlag />,
      text: `${counts.revisar} para revisar`,
      title: "Só quem tem marca para revisar",
    },
    counts.alerta === undefined
      ? null
      : {
          key: "alerta" as const,
          count: counts.alerta,
          icon: <IconAlertTriangle />,
          text: `${counts.alerta} com alerta de faltas`,
          title: "Só os jovens com 3 faltas seguidas ou 5 no ano",
        },
    counts.confirmar === undefined
      ? null
      : {
          key: "confirmar" as const,
          count: counts.confirmar,
          icon: <IconCalendarQuestion />,
          text: `${counts.confirmar} ${counts.confirmar === 1 ? "lançamento" : "lançamentos"} a confirmar`,
          title: "Só os lançamentos passados com alguém ainda sem marca",
        },
  ];
  return (
    <>
      {items.map((item) =>
        item && (item.count > 0 || search[item.key] === "1") ? (
          <AttentionLink
            key={item.key}
            href={href(item.key)}
            icon={item.icon}
            active={search[item.key] === "1"}
            title={search[item.key] === "1" ? "Mostrar todos" : item.title}
          >
            {item.text}
          </AttentionLink>
        ) : null,
      )}
    </>
  );
}
