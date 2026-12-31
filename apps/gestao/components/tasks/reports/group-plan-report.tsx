import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { Cell, LINE, PENDING_RED, Row, Table } from "@/components/reports/blocks";
import { contentWidth, MM, ReportDocument } from "@/components/reports/report-document";
import {
  DOC_AREA_FILL,
  type DocAction,
  type DocGoal,
  type DocIndicator,
  type GroupPlanDoc,
} from "@/lib/tasks/group-plan-report";
import type { StatementPart } from "@/lib/tasks/group-plan";

// Documento 2 em PDF: A4 paisagem, na ordem e no desenho do documento do grupo.

const WIDTH = contentWidth("A4", "landscape") - LINE;
const DUE_W = 50 * MM;
const WHO_W = 55 * MM;
const ACTION_W = WIDTH - DUE_W - WHO_W;
const AREA_W = 55 * MM;
const GRAY = "#E4E4E8";
const SOFT = "#55555F";

const styles = StyleSheet.create({
  heading: { fontSize: 12, fontWeight: 700, marginBottom: 3 * MM },
  areas: { flexDirection: "row", flexWrap: "wrap", gap: 5 * MM },
  area: { width: (WIDTH - 10 * MM) / 3, borderWidth: LINE, borderColor: "#000" },
  areaName: {
    paddingVertical: 2 * MM,
    fontSize: 11.5,
    fontWeight: 700,
    textAlign: "center",
    textTransform: "uppercase",
  },
  areaCodes: { padding: 2.5 * MM, fontSize: 10.5, lineHeight: 1.4, textAlign: "center" },
  notes: { marginTop: 7 * MM, gap: 1.5 * MM },
  note: { fontSize: 10, lineHeight: 1.35 },
  piece: { borderTopWidth: LINE, borderLeftWidth: LINE, borderColor: "#000", marginTop: -LINE },
  indicator: { marginBottom: 6 * MM },
  cell: {
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: "#000",
    paddingHorizontal: 2 * MM,
    paddingVertical: 1.4 * MM,
  },
  question: { fontSize: 11.5, fontWeight: 700, lineHeight: 1.25 },
  areaCell: { alignItems: "center", justifyContent: "center" },
  areaCellText: { fontSize: 10.5, fontWeight: 700, textAlign: "center", textTransform: "uppercase" },
  body: { fontSize: 10, lineHeight: 1.35 },
  goals: { gap: 1.2 * MM },
  goal: { flexDirection: "row", gap: 1.5 * MM },
  goalText: { flex: 1 },
  small: { fontSize: 8.5, lineHeight: 1.3, color: SOFT },
  strong: { fontWeight: 700 },
  measure: { fontWeight: 600, textDecoration: "underline" },
});

const Statement = ({ parts }: { parts: StatementPart[] }) => (
  <Text style={styles.body}>
    {parts.map((part, index) => (
      <Text key={index} style={part.mark === "alvo" ? styles.strong : part.mark === "medida" ? styles.measure : {}}>
        {part.text}
      </Text>
    ))}
  </Text>
);

function Goals({ goals, goalYear }: { goals: DocGoal[]; goalYear: number }) {
  return (
    <View style={[styles.cell, styles.goals, { width: WIDTH }]}>
      <Text style={[styles.body, styles.strong]}>
        {goals.length === 1 ? "Meta" : "Metas"} para {goalYear}:{goals.length === 0 ? " nenhuma." : ""}
      </Text>
      {goals.map((goal) => (
        <View key={goal.id} style={styles.goal}>
          <Text style={styles.body}>•</Text>
          <View style={styles.goalText}>
            <Statement parts={goal.parts} />
            {goal.notes.length > 0 ? <Text style={styles.small}>{goal.notes.join(" · ")}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Pedaço da tabela que não se parte, com a própria moldura (a linha de cima sobre a de baixo do anterior): a de `Table`
 * ficaria vazia no fim da página quando o pedaço passa para a seguinte.
 */
const Piece = ({ children }: { children: ReactNode }) => (
  <View style={styles.piece} wrap={false}>
    {children}
  </View>
);

function Action({ action }: { action: DocAction }) {
  const red = (pending: boolean) => (pending ? { color: PENDING_RED } : {});
  return (
    <Row>
      <View style={[styles.cell, { width: ACTION_W }]}>
        <Text style={styles.body}>{action.title}</Text>
        {action.steps.map((step) => (
          <Text key={step} style={styles.body}>
            {step}
          </Text>
        ))}
      </View>
      <View style={[styles.cell, { width: WHO_W }]}>
        <Text style={[styles.body, red(action.pending.responsibles)]}>{action.responsibles}</Text>
      </View>
      <View style={[styles.cell, { width: DUE_W }]}>
        {action.due ? <Text style={[styles.body, red(action.pending.due)]}>{action.due}</Text> : null}
        {action.dueSteps.map((step) => (
          <Text key={step} style={[styles.body, red(action.pending.due)]}>
            {step}
          </Text>
        ))}
        {action.state ? <Text style={[styles.body, styles.strong]}>{action.state}</Text> : null}
      </View>
    </Row>
  );
}

function Indicator({ item, year, goalYear }: { item: DocIndicator; year: number; goalYear: number }) {
  const { fill, color } = DOC_AREA_FILL[item.area];
  const [first, ...rest] = item.actions;
  return (
    <View style={styles.indicator}>
      {/* pergunta, diagnóstico, metas e a primeira ação ficam juntos na página */}
      <Piece>
        <Row>
          <View style={[styles.cell, { width: WIDTH - AREA_W }]}>
            <Text style={styles.question}>
              ({item.codeLines.join("-")}) {item.text}
            </Text>
          </View>
          <View style={[styles.cell, styles.areaCell, { width: AREA_W, backgroundColor: fill }]}>
            <Text style={[styles.areaCellText, { color }]}>{item.area}</Text>
          </View>
        </Row>
        <View style={[styles.cell, { width: WIDTH }]}>
          <Text style={styles.body}>
            <Text style={styles.strong}>{item.answer.toLocaleUpperCase("pt-BR")}.</Text>
            {item.situation ? ` ${item.situation}` : ""}
          </Text>
        </View>
        <Goals goals={item.goals} goalYear={goalYear} />
        <Row>
          <Cell width={ACTION_W} fill={GRAY} bold>{`Ações de ${year}`}</Cell>
          <Cell width={WHO_W} fill={GRAY} bold>
            Responsáveis
          </Cell>
          <Cell width={DUE_W} fill={GRAY} bold>
            Prazo
          </Cell>
        </Row>
        {first ? (
          <Action action={first} />
        ) : (
          <View style={[styles.cell, { width: WIDTH }]}>
            <Text style={[styles.body, { color: SOFT }]}>Nenhuma ação ligada a este indicador.</Text>
          </View>
        )}
      </Piece>
      {rest.map((action) => (
        <Piece key={action.id}>
          <Action action={action} />
        </Piece>
      ))}
    </View>
  );
}

export function GroupPlanReport({
  doc,
  footerName,
  issuedOn,
}: {
  doc: GroupPlanDoc;
  footerName: string;
  issuedOn: string;
}) {
  const cover = (
    <View>
      <Text style={styles.heading}>Indicadores de desenvolvimento avaliados</Text>
      <View style={styles.areas}>
        {doc.areas.map(({ name, codes }) => (
          <View key={name} style={styles.area}>
            <Text
              style={[styles.areaName, { backgroundColor: DOC_AREA_FILL[name].fill, color: DOC_AREA_FILL[name].color }]}
            >
              {name}
            </Text>
            <Text style={styles.areaCodes}>{codes.join(", ")}</Text>
          </View>
        ))}
      </View>
      <View style={styles.notes}>
        {doc.notes.map((note) => (
          <Text key={note} style={styles.note}>
            {note}
          </Text>
        ))}
      </View>
    </View>
  );
  return (
    <ReportDocument title={doc.title} footerName={footerName} issuedOn={issuedOn} orientation="landscape">
      {cover}
      <View break>
        {doc.indicators.map((item) => (
          <Indicator key={item.code} item={item} year={doc.year} goalYear={doc.goalYear} />
        ))}
      </View>
      {doc.legend.length > 0 ? (
        <View break>
          <Text style={styles.heading}>Legenda de siglas</Text>
          <Table>
            {doc.legend.map(({ short, name }) => (
              <Row key={short}>
                <Cell width={35 * MM} bold uppercase={false}>
                  {short}
                </Cell>
                <Cell width={WIDTH - 35 * MM} align="left" uppercase={false}>
                  {name}
                </Cell>
              </Row>
            ))}
          </Table>
        </View>
      ) : null}
    </ReportDocument>
  );
}
