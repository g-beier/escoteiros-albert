import { upperCaseName } from "@geas/ui/lib/text";
import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { fitSize, LINE, PENDING_RED } from "@/components/reports/blocks";
import { contentWidth, MM, ReportDocument } from "@/components/reports/report-document";
import type {
  AdultReportPart,
  AttendanceReport,
  AttendanceReportPart,
  ReportBand,
  ReportCell,
} from "@/lib/associates/attendance-report";
import { BAND_GRAY } from "@/lib/associates/reports";

// Docs 12 e 45 – Frequência em PDF (conteúdo em lib/associates/attendance-report.ts): A4 paisagem, como diário de
// classe. Jovens: sábados nas colunas; adultos: lançamentos nas linhas (rótulo em maiúsculas) e adultos nas colunas
// (nome na horizontal quando todos cabem, senão na vertical; % do ano numa linha própria), como a tela. Cabeçalho repetido em toda página; cada linha não se parte. Célula vazia =
// ponto no centro, como na tela.

const WIDTH = contentWidth("A4", "landscape");
const NAME = 54 * MM;
const TOTAL = 7 * MM;
/** Coluna de data no máximo assim (semestre curto não estica a folha inteira). */
const MAX_COLUMN = 12 * MM;
const ROW = 4.6 * MM;
const MONTH_ROW = 4.2 * MM;
const DAY_ROW = 4.2 * MM;
const BLACK = "#000";
const OFF_FILL = "#E4E4E4";
const DOT = "#D3D4DA";
const MUTED_TEXT = "#5F6170";
const MARK_COLORS: Record<string, string> = {
  OK: "#1B7A2E",
  SIM: "#1B7A2E",
  F: "#C40000",
  NÃO: "#C40000",
  FJ: "#9A5B00",
};

const FRAME = { borderTopWidth: LINE, borderLeftWidth: LINE, borderColor: BLACK, marginTop: -LINE };

const styles = StyleSheet.create({
  partTitle: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 2 * MM },
  partName: { fontSize: 11, fontWeight: 700, textTransform: "uppercase" },
  partInfo: { fontSize: 9, color: MUTED_TEXT },
  row: { flexDirection: "row", height: ROW },
  cell: {
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: BLACK,
    justifyContent: "center",
    alignItems: "center",
  },
  name: { width: NAME, paddingHorizontal: 1.2 * MM, alignItems: "flex-start" },
  nameText: { fontSize: 7.5, fontWeight: 500 },
  tag: { fontSize: 5.5, color: MUTED_TEXT },
  value: { fontSize: 6.5, fontWeight: 700 },
  total: { fontSize: 6.5, fontWeight: 500 },
  headText: { fontSize: 7, fontWeight: 700 },
  month: { fontSize: 6.5, fontWeight: 700, textTransform: "uppercase" },
  day: { fontSize: 6.5, fontWeight: 500 },
  rotated: { position: "absolute", justifyContent: "center", transform: "rotate(-90deg)" },
  personText: { fontSize: 7, fontWeight: 500 },
  percent: { fontSize: 6.5, fontWeight: 700 },
  upper: { textTransform: "uppercase" },
  labelCell: { width: 36 * MM, paddingHorizontal: 1.2 * MM, alignItems: "flex-start" },
  band: {
    height: ROW,
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: BLACK,
    justifyContent: "center",
  },
  bandText: { fontSize: 7.5, fontWeight: 700, textTransform: "uppercase", textAlign: "center" },
  dot: { width: 1.1 * MM, height: 1.1 * MM, borderRadius: 0.55 * MM, backgroundColor: DOT },
  legend: { marginTop: 2.5 * MM, fontSize: 7, color: MUTED_TEXT },
});

// Jovens: sábados nas colunas, jovens nas linhas --------------------------------------------------------------------

const YOUTH_TOTALS = [
  { label: "OK", width: TOTAL },
  { label: "F", width: TOTAL },
  { label: "FJ", width: TOTAL },
  { label: "%", width: TOTAL + 1 * MM },
];

const youthColumn = (part: AttendanceReportPart) => {
  const free = WIDTH - NAME - YOUTH_TOTALS.reduce((sum, e) => sum + e.width, 0);
  return Math.min(MAX_COLUMN, free / Math.max(1, part.columns.length));
};

function YouthHeader({ part, column }: { part: AttendanceReportPart; column: number }) {
  const height = MONTH_ROW + DAY_ROW;
  return (
    <View fixed style={[FRAME, { marginTop: 0, flexDirection: "row" }]}>
      <View style={[styles.cell, styles.name, { height, justifyContent: "flex-end", paddingBottom: 1 * MM }]}>
        <Text style={styles.headText}>Nome</Text>
      </View>
      <View>
        <View style={{ flexDirection: "row", height: MONTH_ROW }}>
          {part.months.map((m, i) => (
            <View key={i} style={[styles.cell, { width: column * m.span, backgroundColor: BAND_GRAY }]}>
              <Text style={styles.month}>{m.span * column < 7 * MM ? m.label.slice(0, 1) : m.label}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", height: DAY_ROW }}>
          {part.columns.map((c) => (
            <View key={c.key} style={[styles.cell, { width: column }]}>
              <Text style={styles.day}>{c.dayText}</Text>
            </View>
          ))}
        </View>
      </View>
      {YOUTH_TOTALS.map((e) => (
        <View
          key={e.label}
          style={[styles.cell, { width: e.width, height, justifyContent: "flex-end", paddingBottom: 1 * MM }]}
        >
          <Text style={styles.headText}>{e.label}</Text>
        </View>
      ))}
    </View>
  );
}

function CellView({ cell, width }: { cell: ReportCell; width: number }) {
  return (
    <View style={[styles.cell, { width, backgroundColor: cell.off ? OFF_FILL : (cell.fill ?? "#FFF") }]}>
      {cell.text ? (
        <Text
          style={[
            styles.value,
            { color: cell.review ? PENDING_RED : (MARK_COLORS[cell.text] ?? BLACK) },
            { fontSize: fitSize(cell.text, Math.max(2, Math.floor(width / 3)), 6.5) },
          ]}
        >
          {cell.text}
        </Text>
      ) : (
        cell.dot && !cell.off && <View style={styles.dot} />
      )}
    </View>
  );
}

function YouthBand({ band, part, column }: { band: ReportBand; part: AttendanceReportPart; column: number }) {
  return (
    <>
      <View style={FRAME} wrap={false} minPresenceAhead={2 * ROW}>
        <View style={[styles.band, { backgroundColor: band.fill }]}>
          <Text style={styles.bandText}>{band.title}</Text>
        </View>
      </View>
      {band.rows.map((row) => {
        const name = upperCaseName(row.name);
        const totals = [
          row.totals.ok,
          row.totals.f,
          row.totals.fj,
          row.totals.percent === null ? "" : `${row.totals.percent}%`,
        ];
        return (
          <View key={row.key} style={[FRAME, styles.row]} wrap={false}>
            <View style={[styles.cell, styles.name]}>
              <Text style={[styles.nameText, { fontSize: fitSize(row.tag ? `${name}    ${row.tag}` : name, 40, 7.5) }]}>
                {name}
                {row.tag && <Text style={styles.tag}>{`  ${row.tag}`}</Text>}
              </Text>
            </View>
            {row.cells.map((cell, i) => (
              <CellView key={i} cell={cell} width={column} />
            ))}
            {totals.map((value, i) => (
              <View key={i} style={[styles.cell, { width: YOUTH_TOTALS[i].width }]}>
                <Text style={styles.total}>{value}</Text>
              </View>
            ))}
          </View>
        );
      })}
      {Array.from({ length: band.blank }, (_, b) => (
        <View key={`blank${b}`} style={[FRAME, styles.row]} wrap={false}>
          <View style={[styles.cell, styles.name]} />
          {part.columns.map((c) => (
            <View key={c.key} style={[styles.cell, { width: column }]} />
          ))}
          {YOUTH_TOTALS.map((e) => (
            <View key={e.label} style={[styles.cell, { width: e.width }]} />
          ))}
        </View>
      ))}
    </>
  );
}

function YouthPart({ part }: { part: AttendanceReportPart }) {
  const column = youthColumn(part);
  return (
    <View>
      <View style={styles.partTitle}>
        <Text style={styles.partName}>{part.title}</Text>
        <Text style={styles.partInfo}>{part.period}</Text>
      </View>
      <YouthHeader part={part} column={column} />
      {part.bands.map((band) => (
        <YouthBand key={band.key} band={band} part={part} column={column} />
      ))}
      <Text style={styles.legend}>
        OK = presente · F = falta · FJ = falta justificada · ? = averiguar · – = não estava (não conta falta) · ponto =
        sem marca · cinza = sábado sem atividade na seção · célula colorida = marca na seção anterior (passagem) ·
        vermelho = marca para revisar · % = OK / (OK + F) no semestre.
      </Text>
    </View>
  );
}

// Adultos: lançamentos nas linhas, adultos nas colunas (como a tela) --------------------------------------------------

const DAY = 7 * MM;
const LABEL = 36 * MM;
/** Coluna de um adulto no máximo assim: com poucos adultos, o nome cabe na horizontal. */
const MAX_PERSON = 16 * MM;
const NAME_VERTICAL = 22 * MM;
const NAME_HORIZONTAL = 5 * MM;
const PERCENT_ROW = 4.2 * MM;
const NAME_FONT = 7;

const personColumn = (part: AdultReportPart) =>
  Math.min(MAX_PERSON, (WIDTH - DAY - LABEL) / Math.max(1, part.people.length));

/** Largura aproximada do texto na fonte do relatório (Outfit: ~0,56 em por caractere). */
const textWidth = (text: string, size: number) => text.length * size * 0.56;

/** Nomes na horizontal quando todos cabem na coluna (fonte até 6 pt); senão, na vertical. */
export const namesFitHorizontally = (names: string[], column: number) =>
  names.every((name) => textWidth(name, 6) <= column - 1.2 * MM);

function AdultHeader({ part, column }: { part: AdultReportPart; column: number }) {
  const horizontal = namesFitHorizontally(
    part.people.map((p) => p.name),
    column,
  );
  const nameRow = horizontal ? NAME_HORIZONTAL : NAME_VERTICAL;
  const label = NAME_VERTICAL - 2 * MM;
  const top = MONTH_ROW + nameRow;
  return (
    <View fixed style={[FRAME, { marginTop: 0, flexDirection: "row" }]}>
      <View>
        <View style={{ flexDirection: "row", height: top }}>
          <View style={[styles.cell, { width: DAY, justifyContent: "flex-end", paddingBottom: 1 * MM }]}>
            <Text style={styles.headText}>Dia</Text>
          </View>
          <View
            style={[
              styles.cell,
              { width: LABEL, alignItems: "flex-start", justifyContent: "flex-end", padding: 1 * MM },
            ]}
          >
            <Text style={styles.headText}>Lançamento</Text>
          </View>
        </View>
        <View
          style={[
            styles.cell,
            { width: DAY + LABEL, height: PERCENT_ROW, alignItems: "flex-end", paddingRight: 1.2 * MM },
          ]}
        >
          <Text style={styles.headText}>% de presença no ano</Text>
        </View>
      </View>
      <View>
        <View style={{ flexDirection: "row", height: MONTH_ROW }}>
          {part.groups.map((g) => (
            <View key={g.key} style={[styles.cell, { width: column * g.span, backgroundColor: g.fill }]}>
              <Text style={[styles.month, { fontSize: fitSize(g.title, Math.floor((column * g.span) / 3.6), 6.5) }]}>
                {g.title}
              </Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: "row", height: nameRow }}>
          {part.people.map((person) =>
            horizontal ? (
              <View key={person.key} style={[styles.cell, { width: column }]}>
                <Text
                  style={[
                    styles.personText,
                    {
                      fontSize: Math.min(
                        NAME_FONT,
                        (NAME_FONT * (column - 1.2 * MM)) / textWidth(person.name, NAME_FONT),
                      ),
                    },
                  ]}
                >
                  {person.name}
                </Text>
              </View>
            ) : (
              <View key={person.key} style={[styles.cell, { width: column }]}>
                <View
                  style={[
                    styles.rotated,
                    { width: label, height: column, left: (column - label) / 2, top: (NAME_VERTICAL - column) / 2 },
                  ]}
                >
                  <Text style={[styles.personText, { fontSize: fitSize(person.name, 18, NAME_FONT) }]}>
                    {person.name}
                  </Text>
                </View>
              </View>
            ),
          )}
        </View>
        <View style={{ flexDirection: "row", height: PERCENT_ROW }}>
          {part.people.map((person) => (
            <View key={person.key} style={[styles.cell, { width: column }]}>
              <Text style={[styles.percent, person.low ? { color: PENDING_RED } : {}]}>
                {person.percent === null ? "–" : `${person.percent}%`}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function AdultPart({ part }: { part: AdultReportPart }) {
  const column = personColumn(part);
  const width = DAY + LABEL + column * part.people.length;
  return (
    <View>
      <View style={styles.partTitle}>
        <Text style={styles.partName}>Adultos</Text>
        {part.range && <Text style={styles.partInfo}>{part.range}</Text>}
      </View>
      {/* largura da tabela: o contorno de cima não passa da última coluna */}
      <View style={{ width: width + LINE }}>
        <AdultHeader part={part} column={column} />
        {part.months.map((month) => (
          <View key={month.key}>
            <View style={FRAME} wrap={false} minPresenceAhead={2 * ROW}>
              <View
                style={[styles.band, { backgroundColor: BAND_GRAY, alignItems: "flex-start", paddingLeft: 1.2 * MM }]}
              >
                <Text style={styles.bandText}>{month.label}</Text>
              </View>
            </View>
            {month.sessions.map((session) => (
              <View key={session.key} style={[FRAME, styles.row]} wrap={false}>
                <View style={[styles.cell, { width: DAY }]}>
                  <Text style={styles.total}>{session.dayText}</Text>
                </View>
                <View style={[styles.cell, styles.labelCell]}>
                  <Text style={[styles.nameText, styles.upper, { fontSize: fitSize(session.label, 22, 7) }]}>
                    {session.label ?? ""}
                  </Text>
                </View>
                {session.cells.map((cell, i) => (
                  <CellView key={i} cell={cell} width={column} />
                ))}
              </View>
            ))}
          </View>
        ))}
      </View>
      <Text style={styles.legend}>
        SIM = presente · NÃO = ausente · – = não estava (não conta) · ponto = a confirmar · vermelho = marca para
        revisar · % = SIM / (SIM + NÃO) no ano; em vermelho, abaixo do destaque.
      </Text>
    </View>
  );
}

export function AttendanceReportDocument({
  doc,
  title,
  footerName,
  issuedOn,
}: {
  doc: AttendanceReport;
  title: string;
  footerName: string;
  issuedOn: string;
}) {
  const fullTitle = `${title} - ${doc.year}`;
  return (
    <ReportDocument
      title={fullTitle}
      footerName={footerName}
      issuedOn={issuedOn}
      orientation="landscape"
      parts={
        doc.parts.length
          ? doc.kind === "jovens"
            ? doc.parts.map((part) => <YouthPart key={part.key} part={part} />)
            : doc.parts.map((part) => <AdultPart key={part.key} part={part} />)
          : [
              <Text key="vazio" style={styles.partInfo}>
                {doc.kind === "jovens"
                  ? `Nenhum jovem nas seções escolhidas em ${doc.year}.`
                  : `Nenhum lançamento de adultos em ${doc.year}.`}
              </Text>,
            ]
      }
    />
  );
}
