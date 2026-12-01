import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { LINE } from "@/components/reports/blocks";
import { MM, ReportDocument } from "@/components/reports/report-document";
import type { MonthBlock, MonthCard } from "@/lib/tasks/monthly";
import { CHECK_LABELS } from "@/lib/tasks/model";

// Documento do mês (planilha "Programa de Grupo 2027 – Maio"): blocos por tipo, um cartão por ação com RESPONSÁVEL
// (colorido), título, DATA e INDICADOR; embaixo, uma linha por mês acompanhado, os anteriores em cinza, com a marca e
// a observação; a linha do mês fica em branco para anotar à mão quando ainda não tem marca.

const GRAY = "#8C8C8C";
const LIGHT = "#E8EEF8";
const BLUE = "#1A1AB8";
const GRID = "#000";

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
    flex: 1,
    borderLeftWidth: LINE,
    borderBottomWidth: LINE,
    borderRightWidth: LINE,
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
    alignItems: "center",
    paddingHorizontal: 1 * MM,
  },
  valueText: { fontSize: 9, fontWeight: 700, color: BLUE, textAlign: "center" },
  line: { flexDirection: "row", minHeight: 6.4 * MM },
  monthLabel: {
    borderWidth: LINE,
    borderTopWidth: 0,
    borderColor: GRID,
    justifyContent: "center",
    alignItems: "center",
  },
  monthText: { fontSize: 8.5, textTransform: "uppercase" },
  mark: {
    borderBottomWidth: LINE,
    borderRightWidth: LINE,
    borderColor: GRID,
    justifyContent: "center",
    alignItems: "center",
  },
  markText: { fontSize: 9.5, fontWeight: 700 },
  note: {
    flex: 1,
    borderBottomWidth: LINE,
    borderRightWidth: LINE,
    borderColor: GRID,
    justifyContent: "center",
    paddingHorizontal: 1.5 * MM,
  },
  noteText: { fontSize: 8.5 },
  empty: { fontSize: 9, color: "#5F6170", marginBottom: 3 * MM },
});

const W = {
  headLabel: 26 * MM,
  who: 52 * MM,
  date: 24 * MM,
  origin: 30 * MM,
  indent: 40 * MM,
  month: 22 * MM,
  mark: 16 * MM,
};

function Card({ card }: { card: MonthCard }) {
  return (
    <View style={styles.card} wrap={false}>
      <View style={styles.row}>
        <View style={[styles.head, { width: W.headLabel }]}>
          <Text style={styles.headText}>Responsável</Text>
        </View>
        <View style={[styles.who, { width: W.who, backgroundColor: card.fill }]}>
          <Text style={styles.whoText}>{card.responsible}</Text>
        </View>
        <View style={{ flex: 1 }} />
        <View style={[styles.head, { width: W.date, alignItems: "center" }]}>
          <Text style={styles.headText}>Data</Text>
        </View>
        <View style={[styles.head, { width: W.origin, alignItems: "center", borderLeftWidth: 0 }]}>
          <Text style={styles.headText}>Indicador</Text>
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.title}>
          <Text style={styles.titleText}>{card.task.title}</Text>
        </View>
        <View style={[styles.value, { width: W.date }]}>
          <Text style={styles.valueText}>{card.date || "—"}</Text>
        </View>
        <View style={[styles.value, { width: W.origin }]}>
          <Text style={[styles.valueText, { fontWeight: 400 }]}>{card.origin || "—"}</Text>
        </View>
      </View>
      {card.rows.map((row, index) => {
        const shade = row.current ? undefined : LIGHT;
        const done = row.check?.value === "ok" || row.check?.doneOn;
        const markText = row.check?.value
          ? CHECK_LABELS[row.check.value]
          : row.check?.doneOn
            ? `${row.check.doneOn.slice(8, 10)}/${row.check.doneOn.slice(5, 7)}`
            : "";
        return (
          <View key={row.key} style={styles.line}>
            <View style={{ width: W.indent }} />
            <View style={[styles.monthLabel, { width: W.month, borderTopWidth: index === 0 ? LINE : 0 }]}>
              <Text style={styles.monthText}>{row.label}</Text>
            </View>
            <View
              style={[
                styles.mark,
                { width: W.mark, borderTopWidth: index === 0 ? LINE : 0, backgroundColor: done ? card.fill : shade },
              ]}
            >
              <Text style={styles.markText}>{markText}</Text>
            </View>
            <View style={[styles.note, { borderTopWidth: index === 0 ? LINE : 0, backgroundColor: shade }]}>
              <Text style={styles.noteText}>{row.check?.note ?? ""}</Text>
            </View>
          </View>
        );
      })}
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
          <Text style={styles.blockTitle} minPresenceAhead={30 * MM}>
            {block.label}
          </Text>
          {block.cards.length === 0 ? (
            <Text style={styles.empty}>Nenhuma ação neste mês.</Text>
          ) : (
            block.cards.map((card) => <Card key={card.task.id} card={card} />)
          )}
        </View>
      ))}
    </ReportDocument>
  );
}
