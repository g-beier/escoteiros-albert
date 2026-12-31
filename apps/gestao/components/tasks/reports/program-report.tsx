import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { ColorLegend, LINE, PENDING_RED as PENDING, THICK } from "@/components/reports/blocks";
import { contentWidth, MM, ReportDocument } from "@/components/reports/report-document";
import { monthName } from "@/lib/tasks/dates";
import { AREA_COLOR_FILL, SATURDAY_PLACE_LABELS, type PlanMonth, type SaturdayPlace } from "@/lib/tasks/model";
import {
  monthBands,
  monthSpans,
  monthStruck,
  type MonthNote,
  type TimelineColumn,
  type TimelineRow,
  superSaturdays,
} from "@/lib/tasks/timeline";

// Linha do tempo do Programa de Grupo em PDF (aba Datas): A3 paisagem, uma página por semestre; colunas = sábados,
// local e seção de serviço em cima, um bloco por órgão com os eventos em linhas e a preparação desbotada antes deles.

const LABEL_W = 34 * MM;
const LANE_H = 6 * MM;
const HEAD_H = 5 * MM;

/** Sábado perto de feriado, como na tela (`--holiday` e `--holiday-bridge`). */
const HOLIDAY = "#C6C6CB";
const HOLIDAY_BRIDGE = "#E7E7EA";

/** Grade suave sob os eventos, como a de uma planilha: semanas e linhas claras, divisa de mês mais forte. */
const GRID = "#D4D4DA";
const GRID_MONTH = "#8A8A94";
const GRID_W = 0.5;

type Holidays = Map<string, { bridge: boolean; names: string[] }>;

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
  placeText: { fontSize: 5.8 },
  lanes: { position: "relative", borderRightWidth: LINE, borderBottomWidth: LINE, borderColor: "#000" },
  gridWeek: { position: "absolute", top: 0, bottom: 0, width: GRID_W, backgroundColor: GRID },
  gridMonth: { position: "absolute", top: 0, bottom: 0, width: LINE, backgroundColor: GRID_MONTH },
  gridLane: { position: "absolute", left: 0, right: 0, height: GRID_W, backgroundColor: GRID },
  bar: {
    position: "absolute",
    height: LANE_H - 1.2 * MM,
    borderRadius: 1.2,
    justifyContent: "center",
    paddingHorizontal: 0.8 * MM,
  },
  barText: { fontSize: 6.8, fontWeight: 700 },
  prepText: { fontSize: 6.3 },
  // data a definir: vermelho numa etiqueta branca
  undecided: { color: PENDING, backgroundColor: "#FFFFFF" },
  // ação do mês: célula na cor de quem responde, como na tela
  note: { alignSelf: "stretch", borderRadius: 1.2, marginBottom: 0.6 * MM, padding: 0.6 * MM },
  noteText: { fontSize: 6.5 },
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
  places,
  holidays,
  width,
  sectionFill,
  sectionName,
  today,
}: {
  page: ProgramPage;
  months: PlanMonth[];
  places: Record<string, SaturdayPlace>;
  holidays: Holidays;
  width: number;
  today: string;
  sectionFill: (id: string) => string;
  sectionName: (id: string) => string;
}) {
  const colW = (width - LABEL_W - LINE) / page.columns.length;
  const spans = monthSpans(page.columns);
  const monthStarts = new Set(spans.map((s) => s.start));
  const bands = monthBands(page.columns, months);
  const supers = superSaturdays(page.rows, months, page.columns);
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
        {page.columns.map((c, i) => {
          const near = holidays.get(c.saturday);
          return (
            <View
              key={c.saturday}
              style={[
                styles.cell,
                { width: colW },
                near ? { backgroundColor: near.bridge ? HOLIDAY_BRIDGE : HOLIDAY } : {},
              ]}
            >
              <Text style={[styles.dayText, supers.has(i) ? { fontWeight: 700 } : {}]}>
                {Number(c.saturday.slice(8, 10))}
                {supers.has(i) ? "*" : ""}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={[styles.row, { height: HEAD_H - 1 * MM }]}>
        <View style={styles.label}>
          <Text style={styles.labelText}>Local</Text>
        </View>
        {page.columns.map((c) => (
          <View key={c.saturday} style={[styles.cell, { width: colW }]}>
            {places[c.saturday] ? (
              <Text style={styles.placeText}>{SATURDAY_PLACE_LABELS[places[c.saturday]]}</Text>
            ) : null}
          </View>
        ))}
      </View>
      <View style={[styles.row, { minHeight: HEAD_H + 1 * MM }]}>
        <View style={styles.label}>
          <Text style={styles.labelText}>Seção de serviço</Text>
        </View>
        {bands.map((b) => (
          <View
            key={b.month}
            style={[
              styles.cell,
              {
                width: colW * b.span,
                paddingHorizontal: 0.5 * MM,
                backgroundColor: b.serviceSectionId ? sectionFill(b.serviceSectionId) : undefined,
              },
            ]}
          >
            <Text style={styles.dayText}>{b.serviceSectionId ? sectionName(b.serviceSectionId) : ""}</Text>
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
              {/* antes dos eventos: a faixa da preparação é translúcida e deixa a grade aparecer */}
              {Array.from({ length: lanes - 1 }, (_, i) => (
                <View key={`l${i}`} style={[styles.gridLane, { top: (i + 1) * LANE_H - GRID_W / 2 }]} />
              ))}
              {page.columns.slice(1).map((c, i) => {
                // alinhada com a borda direita da célula do cabeçalho
                const x = (i + 1) * colW - LINE;
                return monthStarts.has(i + 1) ? (
                  <View key={c.saturday} style={[styles.gridMonth, { left: x }]} />
                ) : (
                  <View key={c.saturday} style={[styles.gridWeek, { left: x + (LINE - GRID_W) / 2 }]} />
                );
              })}
              {row.lanes.flatMap((lane, li) =>
                lane.flatMap((item) => {
                  const top = li * LANE_H + 0.6 * MM;
                  // a definir: só o campo em vermelho (a data numa etiqueta branca; o responsável no texto da faixa)
                  const undecided = item.pending.includes("data") ? styles.undecided : {};
                  const box = (from: number, to: number) => ({
                    top,
                    left: from * colW + 0.4,
                    width: (to - from + 1) * colW - 0.8,
                  });
                  const parts = [];
                  // faixa clara da preparação, até o evento (o bloco vai por cima no fim)
                  if (item.hasPrep)
                    parts.push(
                      <View
                        key={`${item.id}-p`}
                        style={[styles.bar, box(item.from, item.start), { backgroundColor: `${item.fill}5C` }]}
                      >
                        {item.blockStart > item.from ? (
                          <Text
                            style={[
                              styles.prepText,
                              item.pending.includes("responsavel") ? { color: PENDING, fontWeight: 700 } : {},
                            ]}
                          >
                            {item.prepLabel ?? ""}
                          </Text>
                        ) : null}
                      </View>,
                    );
                  // não pintado (Datas especiais; outro órgão sem inscritos): só o texto na data
                  if (item.painted)
                    for (const start of [item.start, ...item.partSpans.map((part) => part.start)])
                      parts.push(
                        <View
                          key={`${item.id}-e${start}`}
                          style={[styles.bar, box(start, start), { backgroundColor: item.fill }]}
                        />,
                      );
                  // o nome fica alinhado na data; se não cabe na semana, avança para a esquerda por cima da preparação
                  const struck = item.struck ? { textDecoration: "line-through" as const, opacity: 0.6 } : {};
                  parts.push(
                    <View
                      key={`${item.id}-n`}
                      style={[styles.bar, box(item.blockStart, item.start), { alignItems: "flex-end" }]}
                    >
                      <Text style={[styles.barText, struck]}>
                        {item.registrationLabel ? (
                          <Text style={{ fontWeight: 400 }}>{item.registrationLabel} · </Text>
                        ) : null}
                        <Text style={undecided}>{item.days}</Text> – {item.name}
                      </Text>
                    </View>,
                    ...item.partSpans.map((part) => (
                      <View
                        key={`${item.id}-t${part.start}`}
                        style={[styles.bar, box(part.textStart, part.start), { alignItems: "flex-end" }]}
                      >
                        <Text style={[styles.barText, struck]}>
                          <Text style={undecided}>{part.days}</Text> – {item.name}
                        </Text>
                      </View>
                    )),
                    ...item.alternativeSpans.map((alt) => (
                      <View
                        key={`${item.id}-a${alt.start}`}
                        style={[
                          styles.bar,
                          box(alt.start, alt.start),
                          { alignItems: "flex-end", backgroundColor: item.painted ? `${item.fill}5C` : undefined },
                        ]}
                      >
                        <Text style={[styles.barText, styles.undecided]}>{alt.days}</Text>
                      </View>
                    )),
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
                <View
                  key={i}
                  style={[styles.note, { backgroundColor: n.struck && !n.closed ? `${n.fill}5C` : n.fill }]}
                >
                  <Text
                    style={[
                      styles.noteText,
                      n.struck || n.closed ? { textDecoration: "line-through", color: "#5F6170" } : {},
                    ]}
                  >
                    <Text style={{ fontWeight: 700 }}>
                      {n.eventDays ? `${n.eventDays} – ` : ""}
                      {n.title}
                    </Text>
                    {n.closed ? <Text style={{ fontWeight: 700 }}> {n.closed}. </Text> : null}
                    {n.late ? <Text style={[styles.undecided, { fontWeight: 700 }]}> Atrasada </Text> : null}
                    {n.origin ? ` ${n.origin}` : ""}
                    {n.responsible ? " Resp.: " : ""}
                    {n.responsible ? (
                      <Text style={n.pending.includes("responsavel") ? [styles.undecided, { fontWeight: 700 }] : {}}>
                        {n.responsible}
                      </Text>
                    ) : null}
                  </Text>
                </View>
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
  places,
  holidays,
  sectionFills,
  sectionNames,
  legend,
  today,
}: {
  today: string;
  title: string;
  footerName: string;
  issuedOn: string;
  pages: ProgramPage[];
  months: PlanMonth[];
  places: Record<string, SaturdayPlace>;
  holidays: Holidays;
  /** Cor e nome por id de seção: mapas (não funções), para o PDF poder ser gerado na worker (lib/server/reports.ts). */
  sectionFills: Record<string, string>;
  sectionNames: Record<string, string>;
  legend: { label: string; color: string }[];
}) {
  const width = contentWidth("A3", "landscape");
  const sectionFill = (id: string) => sectionFills[id] ?? AREA_COLOR_FILL.azul;
  const sectionName = (id: string) => sectionNames[id] ?? "";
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
            places={places}
            holidays={holidays}
            width={width}
            sectionFill={sectionFill}
            sectionName={sectionName}
            today={today}
          />
          <Text style={{ fontSize: 8, marginTop: 2 * MM, color: "#5F6170" }}>
            Uma coluna por semana, com o sábado no topo · faixa clara = preparação e responsáveis, com o evento no fim ·
            o evento fica na semana em que começa · curso com partes = um bloco por parte · 20* = supersábado · sábado
            em cinza = feriado próximo · evento ou ação em cinza e riscado = cancelado · vermelho = a definir · ações do
            mês na cor do responsável, riscadas quando feitas
          </Text>
        </View>
      ))}
    />
  );
}
