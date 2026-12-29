import { StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { LINE, PENDING_RED } from "@/components/reports/blocks";
import { MM, ReportDocument } from "@/components/reports/report-document";
import { BAND_GRAY } from "@/lib/associates/reports";
import type { TrainingReport } from "@/lib/associates/training-report";

// Doc 19 em PDF (conteúdo em lib/associates/training-report.ts): A4 paisagem, três partes: necessidades (por APF, com
// as realizadas riscadas), previsão do ano (por mês) e investimento (por categoria, custeados em negrito).

const BLACK = "#000";
const MUTED_TEXT = "#5F6170";
const styles = StyleSheet.create({
  partTitle: { fontSize: 11, fontWeight: 700, textTransform: "uppercase", marginBottom: 2 * MM },
  note: { fontSize: 8, color: MUTED_TEXT, marginTop: 1.5 * MM },
  empty: { fontSize: 9.5 },
  /** Cada linha tem a sua moldura, por cima da borda da anterior: a tabela fica fechada ao mudar de página. */
  row: {
    flexDirection: "row",
    minHeight: 5.5 * MM,
    borderTopWidth: LINE,
    borderLeftWidth: LINE,
    borderColor: BLACK,
    marginTop: -LINE,
  },
  cell: {
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: BLACK,
    justifyContent: "center",
    paddingHorizontal: 1.5 * MM,
    paddingVertical: 0.6 * MM,
  },
  text: { fontSize: 8 },
  strong: { fontSize: 8, fontWeight: 700 },
  small: { fontSize: 6.5, color: MUTED_TEXT },
  head: { fontSize: 8, fontWeight: 700, textTransform: "uppercase" },
  done: { fontSize: 8, color: MUTED_TEXT, textDecoration: "line-through" },
  right: { textAlign: "right" },
  center: { textAlign: "center" },
});

type Column = { width?: number; flex?: number; center?: boolean };
const box = (column: Column) => (column.width ? { width: column.width } : { flex: column.flex ?? 1 });

function PdfCell({ column, fill, children }: { column: Column; fill?: string; children?: ReactNode }) {
  return <View style={[styles.cell, box(column), fill ? { backgroundColor: fill } : {}]}>{children}</View>;
}
function Head({ columns }: { columns: (Column & { label: string })[] }) {
  return (
    <View style={[styles.row, { marginTop: 0 }]} fixed>
      {columns.map((column) => (
        <PdfCell key={column.label} column={column}>
          <Text style={[styles.head, column.center ? styles.center : {}]}>{column.label}</Text>
        </PdfCell>
      ))}
    </View>
  );
}
function BandRow({ title, info }: { title: string; info?: string | null }) {
  return (
    <View style={styles.row} wrap={false} minPresenceAhead={12 * MM}>
      <View
        style={[
          styles.cell,
          { flex: 1, flexDirection: "row", justifyContent: "flex-start", alignItems: "center", gap: 2 * MM },
          { backgroundColor: BAND_GRAY },
        ]}
      >
        <Text style={styles.strong}>{title}</Text>
        {info && <Text style={{ fontSize: 7.5 }}>{info}</Text>}
      </View>
    </View>
  );
}

// Larguras fixas (267 mm no total): com flex, o cabeçalho e as linhas não se alinham quando o conteúdo difere.
const ADULT_COLUMNS = [
  { label: "Adulto", width: 78 * MM },
  { label: "Linha/ramo e situação", width: 63 * MM },
  { label: "Preliminar", width: 28 * MM, center: true },
  { label: "Intermediário", width: 28 * MM, center: true },
  { label: "Avançado", width: 28 * MM, center: true },
  { label: "Outros", width: 42 * MM, center: true },
];
function AdultsPart({ doc }: { doc: TrainingReport }) {
  return (
    <View>
      <Text style={styles.partTitle}>Necessidades</Text>
      {doc.advisors.length === 0 ? (
        <Text style={styles.empty}>Nenhum adulto no plano.</Text>
      ) : (
        <>
          <Head columns={ADULT_COLUMNS} />
          {doc.advisors.flatMap((group) => [
            // faixa e adultos são irmãos, e o APF costuma ser também um dos adultos: sem o prefixo, o id se repete
            <BandRow key={`apf:${group.key}`} title={group.title} info={group.note} />,
            ...group.adults.map((adult) => (
              <View key={adult.id} style={styles.row} wrap={false}>
                <PdfCell column={ADULT_COLUMNS[0]}>
                  <Text style={styles.strong}>{adult.name}</Text>
                  {adult.issues.map((issue) => (
                    <Text key={issue} style={[styles.small, { color: PENDING_RED }]}>
                      {issue}
                    </Text>
                  ))}
                </PdfCell>
                <View style={[box(ADULT_COLUMNS[1])]}>
                  {(adult.lines.length ? adult.lines : [{ label: "", situation: "Sem registro", color: "" }]).map(
                    (line, index) => (
                      <View
                        key={index}
                        style={[styles.cell, { flexGrow: 1 }, line.color ? { backgroundColor: line.color } : {}]}
                      >
                        {line.label !== "" && <Text style={styles.text}>{line.label}</Text>}
                        <Text style={line.label ? styles.strong : styles.small}>{line.situation}</Text>
                      </View>
                    ),
                  )}
                </View>
                {adult.needs.map((needs, index) => (
                  <PdfCell key={index} column={ADULT_COLUMNS[index + 2]}>
                    {needs.map((need, position) => (
                      <Text key={position} style={[need.done ? styles.done : styles.text, styles.center]}>
                        {need.text}
                      </Text>
                    ))}
                  </PdfCell>
                ))}
              </View>
            )),
          ])}
          <Text style={styles.note}>Riscado: já realizado.</Text>
        </>
      )}
    </View>
  );
}

const FORECAST_COLUMNS = [
  { label: "Data", width: 32 * MM },
  { label: "Adulto", width: 78 * MM },
  { label: "O que fazer", width: 109 * MM },
  { label: "Inscrito", width: 24 * MM },
  { label: "Realizado", width: 24 * MM },
];
/** Caixa da planilha: OK, em branco para anotar à mão, ou cinza quando não se aplica. */
function BoxCell({ column, value }: { column: Column; value: boolean | null }) {
  return (
    <PdfCell column={column} fill={value === null ? BAND_GRAY : undefined}>
      <Text style={[styles.strong, { textAlign: "center" }]}>{value ? "OK" : ""}</Text>
    </PdfCell>
  );
}
function ForecastPart({ doc }: { doc: TrainingReport }) {
  return (
    <View>
      <Text style={styles.partTitle}>Previsão - {doc.year}</Text>
      {doc.forecast.length === 0 ? (
        <Text style={styles.empty}>Nada previsto no ano.</Text>
      ) : (
        <>
          <Head columns={FORECAST_COLUMNS} />
          {doc.forecast.flatMap((group) => [
            <BandRow key={`grupo:${group.key}`} title={group.title.toLocaleUpperCase("pt-BR")} />,
            ...group.rows.map((row) => (
              <View key={row.key} style={styles.row} wrap={false}>
                <PdfCell column={FORECAST_COLUMNS[0]}>
                  <Text style={[styles.text, row.pending ? { color: PENDING_RED } : {}]}>{row.when}</Text>
                </PdfCell>
                <PdfCell column={FORECAST_COLUMNS[1]}>
                  <Text style={styles.strong}>{row.name}</Text>
                </PdfCell>
                <PdfCell column={FORECAST_COLUMNS[2]}>
                  <Text style={styles.text}>{row.what}</Text>
                  {row.note && <Text style={styles.small}>{row.note}</Text>}
                </PdfCell>
                <BoxCell column={FORECAST_COLUMNS[3]} value={row.enrolled} />
                <BoxCell column={FORECAST_COLUMNS[4]} value={row.done} />
              </View>
            )),
          ])}
        </>
      )}
    </View>
  );
}

const MONEY_COLUMNS = [
  { label: "Curso", width: 80 * MM },
  { label: "Participantes previstos", flex: 1 },
  { label: "Valor", width: 26 * MM },
  { label: "Custeados", width: 24 * MM },
  { label: "Total", width: 28 * MM },
];
function MoneyRow({
  title,
  detail,
  people,
  price,
  funded,
  total,
  fill,
}: {
  title: string;
  detail?: string;
  people?: TrainingReport["investment"]["courses"][number]["people"];
  price?: string;
  funded: number;
  total: string;
  /** Total: em negrito, com fundo. */
  fill?: string;
}) {
  const text = [fill ? styles.strong : styles.text, styles.right];
  return (
    <View style={styles.row} wrap={false} minPresenceAhead={fill && !people ? 6 * MM : undefined}>
      <PdfCell column={MONEY_COLUMNS[0]} fill={fill}>
        <Text style={fill ? styles.strong : styles.text}>{title}</Text>
        {detail && <Text style={styles.small}>{detail}</Text>}
      </PdfCell>
      <PdfCell column={MONEY_COLUMNS[1]} fill={fill}>
        {people && (
          <Text style={styles.text}>
            {people.map((person, index) => (
              <Text key={index} style={person.funded ? { fontWeight: 700 } : {}}>
                {index > 0 ? ", " : ""}
                {person.name}
              </Text>
            ))}
          </Text>
        )}
      </PdfCell>
      <PdfCell column={MONEY_COLUMNS[2]} fill={fill}>
        {price && <Text style={text}>{price}</Text>}
      </PdfCell>
      <PdfCell column={MONEY_COLUMNS[3]} fill={fill}>
        <Text style={text}>{String(funded)}</Text>
      </PdfCell>
      <PdfCell column={MONEY_COLUMNS[4]} fill={fill}>
        <Text style={text}>{total}</Text>
      </PdfCell>
    </View>
  );
}
function InvestmentPart({ doc }: { doc: TrainingReport }) {
  const { courses, funded, total, missingPrice } = doc.investment;
  return (
    <View>
      <Text style={styles.partTitle}>Investimento - {doc.year}</Text>
      {courses.length === 0 ? (
        <Text style={styles.empty}>Nenhum curso no ano.</Text>
      ) : (
        <>
          <Head columns={MONEY_COLUMNS} />
          {courses.map((course) => (
            <MoneyRow
              key={course.id}
              title={course.title}
              detail={course.dates}
              people={course.people}
              price={course.price}
              funded={course.funded}
              total={course.total}
            />
          ))}
          <MoneyRow title="Total" funded={funded} total={total} fill={BAND_GRAY} />
          <Text style={styles.note}>
            Em negrito: custeados pelo grupo.
            {missingPrice > 0 ? ` Cursos com custeio e sem valor, fora do total: ${missingPrice}.` : ""}
          </Text>
        </>
      )}
    </View>
  );
}

export function TrainingReportDocument({
  doc,
  title,
  footerName,
  issuedOn,
}: {
  doc: TrainingReport;
  title: string;
  footerName: string;
  issuedOn: string;
}) {
  return (
    <ReportDocument
      title={title}
      footerName={footerName}
      issuedOn={issuedOn}
      orientation="landscape"
      parts={[
        <AdultsPart key="adultos" doc={doc} />,
        <ForecastPart key="previsao" doc={doc} />,
        <InvestmentPart key="investimento" doc={doc} />,
      ]}
    />
  );
}
