import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { LINE } from "@/components/reports/blocks";
import { CONTENT_WIDTH, MM, ReportDocument } from "@/components/reports/report-document";
import { taskEventContext } from "@/lib/tasks/labels";
import { taskPendingFields } from "@/lib/tasks/model";
import type { MonthBlock, MonthCard } from "@/lib/tasks/monthly";

// Documento do mês (planilha "Programa de Grupo 2027 – Maio"): blocos por tipo, um cartão por ação com RESPONSÁVEL
// (colorido), título, DATA e INDICADOR; embaixo, a grade do acompanhamento (períodos × grupo, seções ou pessoas), com
// as caixas em branco para anotar à mão quando ainda não têm marca.

const GRAY = "#8C8C8C";
const BLUE = "#1A1AB8";
const GRID = "#000";
const RED = "#E00000";

const styles = StyleSheet.create({
  blockTitle: { fontSize: 12, fontWeight: 700, textTransform: "uppercase", marginTop: 3 * MM, marginBottom: 2 * MM },
  card: { marginBottom: 3.5 * MM },
  row: { flexDirection: "row", minHeight: 5.4 * MM },
  head: {
    backgroundColor: GRAY,
    borderWidth: LINE,
    borderColor: GRID,
    justifyContent: "center",
    paddingHorizontal: 1.5 * MM,
  },
  headText: { fontSize: 8.5, textTransform: "uppercase", color: "#000" },
  who: {
    borderTopWidth: LINE,
    borderBottomWidth: LINE,
    borderRightWidth: LINE,
    borderColor: GRID,
    justifyContent: "center",
    paddingHorizontal: 1.5 * MM,
  },
  whoText: { fontSize: 9.5, fontWeight: 700 },
  title: {
    borderLeftWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: GRID,
    justifyContent: "center",
    paddingHorizontal: 1.5 * MM,
    paddingVertical: 0.8 * MM,
  },
  titleText: { fontSize: 10, fontWeight: 700, color: BLUE },
  value: {
    borderBottomWidth: LINE,
    borderRightWidth: LINE,
    borderColor: GRID,
    justifyContent: "center",
    paddingHorizontal: 1 * MM,
  },
  valueText: { fontSize: 9, fontWeight: 700, color: BLUE, textAlign: "center" },
  line: { flexDirection: "row", minHeight: 6.4 * MM },
  monthText: { fontSize: 8.5, textTransform: "uppercase" },
  mark: {
    borderBottomWidth: LINE,
    borderRightWidth: LINE,
    borderColor: GRID,
    justifyContent: "center",
    alignItems: "center",
  },
  markText: { fontSize: 9.5, fontWeight: 700 },
  right: { justifyContent: "flex-end" },
  rowLabel: { justifyContent: "center", alignItems: "flex-end", paddingRight: 1.5 * MM },
  matrixHead: { justifyContent: "center", alignItems: "center", paddingVertical: 0.5 * MM },
  noteText: { fontSize: 8.5 },
  empty: { fontSize: 9, color: "#5F6170", marginBottom: 3 * MM },
});

const W = {
  headLabel: 26 * MM,
  who: 52 * MM,
  date: 32 * MM,
  origin: 30 * MM,
  rowLabel: 34 * MM,
  rowLabelMax: 70 * MM,
  column: 21 * MM,
};

const titleWidth = CONTENT_WIDTH - W.date - W.origin;

function Card({ card, blockLabel, byResponsible }: { card: MonthCard; blockLabel?: string; byResponsible?: boolean }) {
  const pending = taskPendingFields(card.task);
  const eventContext = taskEventContext(card.task);
  return (
    <View style={styles.card} wrap={false}>
      {blockLabel && (
        <Text style={[styles.blockTitle, byResponsible ? { textTransform: "none" } : {}]}>{blockLabel}</Text>
      )}
      <View>
        <View style={styles.row}>
          <View style={[styles.head, { width: W.headLabel }]}>
            <Text style={styles.headText}>Responsável</Text>
          </View>
          <View style={[styles.who, { width: W.who, backgroundColor: card.fill }]}>
            <Text style={[styles.whoText, pending.has("responsavel") ? { color: RED } : {}]}>{card.responsible}</Text>
          </View>
          <View style={{ width: titleWidth - W.headLabel - W.who, borderBottomWidth: LINE, borderColor: GRID }} />
          <View style={[styles.head, { width: W.date, alignItems: "center" }]}>
            <Text style={styles.headText}>Data</Text>
          </View>
          <View style={[styles.head, { width: W.origin, alignItems: "center", borderLeftWidth: 0 }]}>
            <Text style={styles.headText}>Indicador</Text>
          </View>
        </View>
        <View style={styles.row}>
          <View style={[styles.title, { width: titleWidth }]}>
            <Text style={styles.titleText}>{card.task.title}</Text>
            {eventContext && <Text style={styles.valueText}>{eventContext}</Text>}
          </View>
          <View style={[styles.value, { width: W.date, borderLeftWidth: LINE }]}>
            <Text style={[styles.valueText, pending.has("data") ? { color: RED } : {}]}>{card.date || "—"}</Text>
          </View>
          <View style={[styles.value, { width: W.origin }]}>
            <Text style={[styles.valueText, { fontWeight: 400 }]}>{card.origin || "—"}</Text>
          </View>
        </View>
      </View>
      <Grid card={card} />
    </View>
  );
}

/**
 * Grade do acompanhamento como na tela: colunas da mesma largura, alinhadas à direita; as caixas na cor da seção (ou
 * do responsável), o nome da linha sem fundo; só "NÃO" em vermelho. As observações vão numa lista embaixo.
 */
function Grid({ card }: { card: MonthCard }) {
  const hasRowLabels = card.rows.some((r) => r.label);
  const columnsPerBand = Math.floor((CONTENT_WIDTH - (hasRowLabels ? W.rowLabel : 0)) / W.column);
  const bands = Array.from({ length: Math.ceil(card.columns.length / columnsPerBand) }, (_, band) => {
    const start = band * columnsPerBand;
    return { start, columns: card.columns.slice(start, start + columnsPerBand) };
  });
  const notes = card.rows.flatMap((row, r) =>
    card.columns.flatMap((col, i) => {
      const note = card.cells[r][i].check?.note;
      return note
        ? [{ key: `${row.key}-${col.key}`, where: [row.label, col.label].filter(Boolean).join(", "), note }]
        : [];
    }),
  );
  return (
    <View>
      {bands.map(({ start, columns }) => {
        const labelW = Math.min(W.rowLabelMax, CONTENT_WIDTH - columns.length * W.column);
        const hasHeading = columns.some((col) => col.label || col.sub);
        const sharesCardBorder = start === 0 && !hasHeading;
        return (
          <View key={start} style={{ marginTop: start === 0 ? 0 : 2 * MM }}>
            {hasHeading && (
              <View style={[styles.line, styles.right, { minHeight: 0 }]}>
                {columns.map((col) => (
                  <View key={col.key} style={[styles.matrixHead, { width: W.column }]}>
                    <Text style={styles.monthText}>{col.label}</Text>
                    {col.sub ? <Text style={[styles.monthText, { fontSize: 6 }]}>{col.sub}</Text> : null}
                  </View>
                ))}
              </View>
            )}
            {card.rows.map((row, r) => (
              <View key={row.key} style={[styles.line, styles.right]}>
                {hasRowLabels && (
                  <View style={[styles.rowLabel, { width: labelW }]}>
                    <Text
                      style={[
                        styles.monthText,
                        { fontWeight: 700, textTransform: row.associateId ? "none" : "uppercase" },
                      ]}
                    >
                      {row.label}
                    </Text>
                  </View>
                )}
                {columns.map((col, i) => {
                  const cell = card.cells[r][start + i];
                  return (
                    <View
                      key={col.key}
                      style={[
                        styles.mark,
                        {
                          width: W.column,
                          borderTopWidth: sharesCardBorder && r === 0 ? 0 : LINE,
                          borderBottomWidth: r === card.rows.length - 1 ? LINE : 0,
                          borderLeftWidth: i === 0 ? LINE : 0,
                          backgroundColor: row.fill ?? col.fill ?? card.fill,
                        },
                      ]}
                    >
                      <Text style={[styles.markText, cell.check?.value === "nao" ? { color: RED } : {}]}>
                        {cell.text}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        );
      })}
      {notes.map((n) => (
        <Text key={n.key} style={[styles.noteText, { textAlign: "right", marginTop: 0.8 * MM }]}>
          {n.where ? `${n.where}: ` : ""}
          {n.note}
        </Text>
      ))}
    </View>
  );
}

export function MonthReport({
  title,
  footerName,
  issuedOn,
  blocks,
}: {
  title: string;
  footerName: string;
  issuedOn: string;
  blocks: MonthBlock[];
}) {
  return (
    <ReportDocument title={title} footerName={footerName} issuedOn={issuedOn}>
      {blocks.map((block) => (
        <View key={block.label}>
          {block.cards.length === 0 ? (
            <View wrap={false}>
              <Text style={styles.blockTitle}>{block.label}</Text>
              <Text style={styles.empty}>Nenhuma ação neste mês.</Text>
            </View>
          ) : (
            block.cards.map((card, index) => (
              <Card
                key={card.task.id}
                card={card}
                blockLabel={index === 0 ? block.label : undefined}
                byResponsible={block.byResponsible}
              />
            ))
          )}
        </View>
      ))}
    </ReportDocument>
  );
}
