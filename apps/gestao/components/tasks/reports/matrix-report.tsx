import { Text, View } from "@react-pdf/renderer";
import { Cell, fitSize, LINE, Row, Table } from "@/components/reports/blocks";
import { contentWidth, MM, ReportDocument } from "@/components/reports/report-document";

// Matrizes em PDF: ações contínuas × meses (OK/NÃO) e previsão de presença (eventos × adultos), A4 paisagem.

export type MatrixColumn = { key: string; label: string; fill?: string };
export type MatrixLine = {
  key: string;
  label: string;
  detail?: string;
  fill?: string;
  cells: Record<string, { text: string; fill?: string }>;
};

const NAME_HEIGHT = 38 * MM;
const NAME_WIDTH = NAME_HEIGHT - 4 * MM;

function VerticalHeading({ column, width }: { column: MatrixColumn; width: number }) {
  const fontSize = Math.min(fitSize(column.label, 17, 8), width - 2 * LINE);
  const lineHeight = fontSize * 2;
  return (
    <View
      style={{
        width,
        height: NAME_HEIGHT,
        backgroundColor: column.fill,
        borderRightWidth: LINE,
        borderBottomWidth: LINE,
      }}
    >
      <View
        style={{
          position: "absolute",
          width: NAME_WIDTH,
          height: lineHeight,
          top: (NAME_HEIGHT - LINE - lineHeight) / 2,
          left: (width - LINE - NAME_WIDTH) / 2,
          transform: "rotate(-90deg)",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize, fontWeight: 700 }}>{column.label}</Text>
      </View>
    </View>
  );
}

export function MatrixReport({
  title,
  footerName,
  issuedOn,
  heading,
  columns,
  lines,
  note,
  verticalHeadings = false,
}: {
  title: string;
  footerName: string;
  issuedOn: string;
  heading: string;
  columns: MatrixColumn[];
  lines: MatrixLine[];
  note?: string;
  verticalHeadings?: boolean;
}) {
  const width = contentWidth("A4", "landscape") - LINE;
  const labelW = 70 * MM;
  const colW = Math.min(18 * MM, (width - labelW) / Math.max(1, columns.length));
  return (
    <ReportDocument title={title} footerName={footerName} issuedOn={issuedOn} orientation="landscape">
      <Table>
        <Row>
          <Cell width={labelW} bold>
            {heading}
          </Cell>
          {columns.map((c) =>
            verticalHeadings ? (
              <VerticalHeading key={c.key} column={c} width={colW} />
            ) : (
              <Cell key={c.key} width={colW} fill={c.fill} bold fit={colW / MM}>
                {c.label}
              </Cell>
            ),
          )}
        </Row>
        {lines.map((line) => (
          <Row key={line.key}>
            <Cell width={labelW} fill={line.fill} align="left" uppercase={false}>
              {line.detail
                ? `${line.label.toLocaleUpperCase("pt-BR")} · ${line.detail}`
                : line.label.toLocaleUpperCase("pt-BR")}
            </Cell>
            {columns.map((c) => (
              <Cell key={c.key} width={colW} fill={line.cells[c.key]?.fill}>
                {line.cells[c.key]?.text ?? ""}
              </Cell>
            ))}
          </Row>
        ))}
      </Table>
      {note ? (
        <View style={{ marginTop: 3 * MM }}>
          <Text style={{ fontSize: 8.5 }}>{note}</Text>
        </View>
      ) : null}
    </ReportDocument>
  );
}
