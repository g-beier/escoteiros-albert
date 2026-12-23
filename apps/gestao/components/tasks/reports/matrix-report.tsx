import { Text, View } from "@react-pdf/renderer";
import { Cell, LINE, Row, Table } from "@/components/reports/blocks";
import { contentWidth, MM, ReportDocument } from "@/components/reports/report-document";

// Matriz em PDF das ações contínuas × meses (OK/NÃO), A4 paisagem.

export type MatrixColumn = { key: string; label: string; fill?: string };
export type MatrixLine = {
  key: string;
  label: string;
  detail?: string;
  fill?: string;
  cells: Record<string, { text: string; fill?: string }>;
};

export function MatrixReport({
  title,
  footerName,
  issuedOn,
  heading,
  columns,
  lines,
  note,
}: {
  title: string;
  footerName: string;
  issuedOn: string;
  heading: string;
  columns: MatrixColumn[];
  lines: MatrixLine[];
  note?: string;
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
          {columns.map((c) => (
            <Cell key={c.key} width={colW} fill={c.fill} bold fit={colW / MM}>
              {c.label}
            </Cell>
          ))}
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
