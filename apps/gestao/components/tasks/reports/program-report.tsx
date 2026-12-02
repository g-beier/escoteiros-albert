import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { ColorLegend, LINE, THICK } from "@/components/reports/blocks";
import { contentWidth, MM, ReportDocument } from "@/components/reports/report-document";
import { monthName } from "@/lib/tasks/dates";
import { AREA_COLOR_FILL, type PlanMonth } from "@/lib/tasks/model";
import {
  monthBands,
  monthSpans,
  monthStruck,
  type MonthNote,
  type TimelineColumn,
  type TimelineRow,
} from "@/lib/tasks/timeline";

// Linha do tempo do Programa de Grupo em PDF (aba Datas): A3 paisagem, uma página por semestre; colunas = sábados,
// faixa de seção de serviço/tema, um bloco por órgão com os eventos em faixas e a preparação antes deles (tracejada).

const LABEL_W = 34 * MM;
const LANE_H = 6 * MM;
const HEAD_H = 5 * MM;

const styles = StyleSheet.create({
  grid: { borderTopWidth: LINE, borderLeftWidth: LINE, borderColor: "#000" },
  row: { flexDirection: "row" },
  label: {
    width: LABEL_W,
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: "#000",
    paddingHorizontal: 1.2 * MM,
    justifyContent: "center",
  },
  labelText: { fontSize: 8, fontWeight: 700, textTransform: "uppercase" },
  cell: {
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  headText: { fontSize: 7.5, fontWeight: 700, textTransform: "uppercase" },
  dayText: { fontSize: 7 },
  lanes: { position: "relative", borderRightWidth: LINE, borderBottomWidth: LINE, borderColor: "#000" },
  bar: {
    position: "absolute",
    height: LANE_H - 1.2 * MM,
    borderRadius: 1.2,
    justifyContent: "center",
    paddingHorizontal: 0.8 * MM,
  },
  barText: { fontSize: 6.8, fontWeight: 700 },
  prepText: { fontSize: 6.3 },
  noteText: { fontSize: 6.5, marginBottom: 0.6 * MM },
  mark: { position: "absolute", fontSize: 8, fontWeight: 700, color: "#E00000" },
});

export type ProgramPage = {
  label: string;
  columns: TimelineColumn[];
  rows: TimelineRow[];
  notes: Map<string, MonthNote[]>;
};

function Page({
  page,
  months,
  width,
  sectionFill,
  sectionName,
  today,
}: {
  page: ProgramPage;
  months: PlanMonth[];
  width: number;
  today: string;
  sectionFill: (id: string) => string;
  sectionName: (id: string) => string;
}) {
  const colW = (width - LABEL_W - LINE) / page.columns.length;
  const spans = monthSpans(page.columns);
  const bands = monthBands(page.columns, months);
  return (
    <View style={styles.grid}>
      <View style={[styles.row, { height: HEAD_H }]}>
        <View style={styles.label}>
          <Text style={styles.labelText}>{page.label}</Text>
        </View>
        {spans.map((s) => (
          <View key={s.month} style={[styles.cell, { width: colW * s.span, backgroundColor: "#BFBFBF" }]}>
            <Text style={[styles.headText, monthStruck(s.month, today) ? { textDecoration: "line-through" } : {}]}>
              {monthName(s.month)}
            </Text>
          </View>
        ))}
      </View>
      <View style={[styles.row, { height: HEAD_H - 1 * MM }]}>
        <View style={styles.label}>
          <Text style={styles.labelText}>Sábados</Text>
        </View>
        {page.columns.map((c) => (
          <View key={c.saturday} style={[styles.cell, { width: colW }]}>
            <Text style={styles.dayText}>{Number(c.saturday.slice(8, 10))}</Text>
          </View>
        ))}
      </View>
      <View style={[styles.row, { minHeight: HEAD_H + 1 * MM }]}>
        <View style={styles.label}>
          <Text style={styles.labelText}>Seção de serviço · tema</Text>
        </View>
        {bands.map((b) => (
          <View
            key={b.month}
            style={[
              styles.cell,
              {
                width: colW * b.span,
                paddingHorizontal: 0.5 * MM,
                backgroundColor: b.value?.serviceSectionId ? sectionFill(b.value.serviceSectionId) : undefined,
              },
            ]}
          >
            <Text style={styles.dayText}>
              {[b.value?.serviceSectionId ? sectionName(b.value.serviceSectionId) : null, b.value?.theme]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
        ))}
      </View>
      {page.rows.map((row) => {
        const lanes = Math.max(1, row.lanes.length);
        return (
          <View key={row.organizer.id} style={styles.row} wrap={false}>
            <View style={[styles.label, { height: lanes * LANE_H }]}>
              <Text style={styles.labelText}>{row.organizer.name}</Text>
            </View>
            <View style={[styles.lanes, { width: colW * page.columns.length, height: lanes * LANE_H }]}>
              {row.lanes.flatMap((lane, li) =>
                lane.flatMap((item) => {
                  const fill = item.sectionIds.length ? sectionFill(item.sectionIds[0]) : AREA_COLOR_FILL.azul;
                  const top = li * LANE_H + 0.6 * MM;
                  const parts = [];
                  // barra clara da preparação (quem prepara) com o bloco do evento sobreposto no fim (só as semanas do
                  // evento)
                  // não pintado (Datas especiais; outro órgão sem inscritos): só o texto na data
                  const hasPrep = item.painted && item.prepLabel !== null && item.prepStartsOn !== null;
                  if (hasPrep)
                    parts.push(
                      <View
                        key={`${item.id}-p`}
                        style={[
                          styles.bar,
                          {
                            top,
                            left: item.from * colW + 0.4,
                            width: (item.end - item.from + 1) * colW - 0.8,
                            backgroundColor: `${fill}66`,
                            borderRadius: 2,
                          },
                        ]}
                      >
                        {item.blockStart > item.from ? (
                          <Text style={styles.prepText}>{item.prepLabel ?? ""}</Text>
                        ) : null}
                      </View>,
                    );
                  const inset = hasPrep ? 0.6 : 0;
                  if (item.painted)
                    parts.push(
                      <View
                        key={`${item.id}-e`}
                        style={[
                          styles.bar,
                          {
                            top: top + inset,
                            height: LANE_H - 1.2 * MM - 2 * inset,
                            left: item.start * colW + 0.4,
                            width: (item.end - item.start + 1) * colW - 0.8 - inset,
                            backgroundColor: fill,
                            borderRadius: 1.6,
                            borderWidth: item.highlight ? 1.2 : 0,
                            borderColor: "#000",
                            alignItems: "flex-end",
                          },
                        ]}
                      ></View>,
                    );
                  // nome alinhado na data; se não cabe no bloco, avança para a esquerda por cima da preparação
                  parts.push(
                    <View
                      key={`${item.id}-n`}
                      style={[
                        styles.bar,
                        {
                          top,
                          left: item.blockStart * colW + 0.4,
                          width: (item.end - item.blockStart + 1) * colW - 0.8 - inset,
                          alignItems: "flex-end",
                        },
                      ]}
                    >
                      <Text
                        style={[styles.barText, item.struck ? { textDecoration: "line-through", opacity: 0.6 } : {}]}
                      >
                        {item.label}
                        {item.mark ? ` ${item.mark}` : ""}
                      </Text>
                    </View>,
                  );
                  if (item.registration !== null)
                    parts.push(
                      <Text
                        key={`${item.id}-r`}
                        style={[styles.mark, { top: li * LANE_H, left: item.registration * colW + colW - 2.2 * MM }]}
                      >
                        !
                      </Text>,
                    );
                  return parts;
                }),
              )}
            </View>
          </View>
        );
      })}
      {[...page.notes.values()].some((n) => n.length) && (
        <View style={styles.row} wrap={false}>
          <View style={[styles.label, { borderTopWidth: THICK }]}>
            <Text style={styles.labelText}>Ações do mês</Text>
          </View>
          {spans.map((s) => (
            <View
              key={s.month}
              style={[
                styles.cell,
                { width: colW * s.span, borderTopWidth: THICK, alignItems: "flex-start", padding: 1 * MM },
              ]}
            >
              {(page.notes.get(s.month) ?? []).map((n, i) => (
                <Text
                  key={i}
                  style={[styles.noteText, n.struck ? { textDecoration: "line-through", color: "#5F6170" } : {}]}
                >
                  {n.mark ? `${n.mark} ` : ""}
                  {n.title}
                  {n.origin ? ` ${n.origin}` : ""}
                  {n.responsible ? ` Resp.: ${n.responsible}` : ""}
                </Text>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function ProgramReport({
  title,
  footerName,
  issuedOn,
  pages,
  months,
  sectionFill,
  sectionName,
  legend,
  today,
}: {
  today: string;
  title: string;
  footerName: string;
  issuedOn: string;
  pages: ProgramPage[];
  months: PlanMonth[];
  sectionFill: (id: string) => string;
  sectionName: (id: string) => string;
  legend: { label: string; color: string }[];
}) {
  const width = contentWidth("A3", "landscape");
  return (
    <ReportDocument
      title={title}
      footerName={footerName}
      issuedOn={issuedOn}
      size="A3"
      orientation="landscape"
      parts={pages.map((page) => (
        <View key={page.label}>
          <ColorLegend items={legend} />
          <Page
            page={page}
            months={months}
            width={width}
            sectionFill={sectionFill}
            sectionName={sectionName}
            today={today}
          />
          <Text style={{ fontSize: 8, marginTop: 2 * MM, color: "#5F6170" }}>
            Barra clara = preparação (quem prepara), com o evento no fim · ! = fim das inscrições · contorno =
            supersábado · uma coluna por semana (sábado no topo)
          </Text>
        </View>
      ))}
    />
  );
}
