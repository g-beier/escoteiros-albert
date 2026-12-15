import { upperCaseName } from "@geas/ui/lib/text";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { LINE, PENDING_RED, THICK } from "@/components/reports/blocks";
import {
  CONTENT_HEIGHT,
  type ContinuedPart,
  MM,
  PAGE_BODY_HEIGHT,
  ReportDocument,
} from "@/components/reports/report-document";
import type { PendingBlock, PendingPart, PendingPerson, PendingReport } from "@/lib/associates/control-reports";
import { BAND_GRAY, BRANCH_COLORS } from "@/lib/associates/reports";

// Relatório de pendências do controle de dados em PDF (conteúdo em lib/associates/control-reports.ts): A4 retrato,
// uma parte por público; por seção (jovens, com os familiares logo abaixo) ou por função (adultos), o nome da pessoa
// ao lado das suas pendências, uma por linha, cada uma com a situação e uma célula em branco para marcar OK à mão
// quando for resolvida (como a coluna de conferência do Doc 10). No fim de cada parte, os desligados com itens a
// remover. Uma família nunca se parte entre páginas; uma linha grossa separa um associado (e os seus familiares)
// do seguinte. As seções (ou funções) são agrupadas em páginas pela altura estimada, e cada grupo é uma página própria
// (ContinuedPart): o react-pdf refaz o layout de todo o resto a cada quebra, então uma parte longa numa página só
// custava o quadrado das páginas. Uma seção maior que uma página quebra sozinha, como antes.

const NAME = 58 * MM;
const STATUS = 26 * MM;
/** Célula em branco para o OK à mão. */
const CHECK = 14 * MM;
const NO_CHECK = "#E6E6E6";
const BLACK = "#000";
const MUTED_TEXT = "#5F6170";
const FRAME = { borderTopWidth: LINE, borderLeftWidth: LINE, borderColor: BLACK, marginTop: -LINE };
/** Cada associado (com os seus familiares) começa com uma linha grossa, por cima da fina do vizinho. */
const FAMILY_FRAME = { ...FRAME, borderTopWidth: 1.5 * THICK };

const styles = StyleSheet.create({
  partTitle: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 * MM },
  partName: { fontSize: 11, fontWeight: 700, textTransform: "uppercase" },
  partInfo: { fontSize: 8.5, color: MUTED_TEXT },
  empty: { fontSize: 9.5, marginTop: 2 * MM },
  row: { flexDirection: "row", minHeight: 5 * MM },
  cell: {
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: BLACK,
    justifyContent: "center",
    paddingHorizontal: 1.5 * MM,
    paddingVertical: 0.6 * MM,
  },
  name: { width: NAME },
  nameText: { fontSize: 8.5, fontWeight: 500 },
  detail: { fontSize: 6.5, color: MUTED_TEXT, marginTop: 0.3 * MM },
  items: { flex: 1 },
  person: { flexDirection: "row" },
  itemText: { fontSize: 8 },
  status: { width: STATUS },
  check: { width: CHECK },
  center: { textAlign: "center" },
  none: { fontSize: 8, color: MUTED_TEXT },
  head: { fontSize: 8.5, fontWeight: 700, textTransform: "uppercase" },
  band: {
    minHeight: 5 * MM,
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: BLACK,
    justifyContent: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 2 * MM,
  },
  bandText: { fontSize: 9, fontWeight: 700, textTransform: "uppercase" },
  bandInfo: { fontSize: 7.5, fontWeight: 400 },
});

// Combinações prontas (um objeto por célula, não um array novo a cada linha): o react-pdf funde o estilo de cada nó.
const cells = StyleSheet.create({
  name: { ...styles.cell, ...styles.name },
  relativeName: { ...styles.cell, ...styles.name, paddingLeft: 5 * MM },
  items: { ...styles.cell, ...styles.items },
  status: { ...styles.cell, ...styles.status },
  check: { ...styles.cell, ...styles.check },
  noCheck: { ...styles.cell, ...styles.check, backgroundColor: NO_CHECK },
  nameRed: { ...styles.nameText, color: PENDING_RED },
  headCenter: { ...styles.head, ...styles.center },
});

const peopleText = (people: number, pending: number) =>
  `${people} ${people === 1 ? "pessoa" : "pessoas"} · ${pending} ${pending === 1 ? "pendência" : "pendências"}`;

function PartTitle({ part, info }: { part: PendingPart; info: boolean }) {
  return (
    <View style={styles.partTitle}>
      <Text style={styles.partName}>{part.title}</Text>
      {info && <Text style={styles.partInfo}>{peopleText(part.people, part.pending)}</Text>}
    </View>
  );
}

/** Cabeçalho da tabela, repetido em toda página da seção (`fixed`). */
function ColumnsHeader() {
  return (
    <View style={[FRAME, { marginTop: 0 }]} fixed>
      <View style={styles.row}>
        <View style={cells.name}>
          <Text style={styles.head}>Nome</Text>
        </View>
        <View style={cells.items}>
          <Text style={styles.head}>Pendência</Text>
        </View>
        <View style={cells.status}>
          <Text style={styles.head}>Situação</Text>
        </View>
        <View style={cells.check}>
          <Text style={cells.headCenter}>OK</Text>
        </View>
      </View>
    </View>
  );
}

/** As páginas de uma parte: uma por seção/função (e os desligados), a primeira com o título da parte. */
function partPages(part: PendingPart): (ReactNode | ContinuedPart)[] {
  const removals: PendingBlock[] =
    part.removals.length > 0
      ? [
          {
            key: "desligados",
            title: "Desligados: itens a remover",
            branch: null,
            families: part.removals,
            people: part.removals.flat().filter((p) => p.items.length > 0).length,
            pending: part.removals.flat().reduce((sum, p) => sum + p.items.length, 0),
          },
        ]
      : [];
  const blocks = [...part.blocks, ...removals];
  if (blocks.length === 0) {
    return [
      <View key={part.audience}>
        <PartTitle part={part} info={false} />
        <Text style={styles.empty}>Nenhuma pendência.</Text>
      </View>,
    ];
  }
  const pages = packBlocks(blocks);
  return pages.map((page, index) => {
    const content = (
      <View key={`${part.audience}-${page[0].key}`}>
        {index === 0 && <PartTitle part={part} info />}
        <ColumnsHeader />
        {page.map((block) => (
          <BlockView key={block.key} block={block} />
        ))}
      </View>
    );
    return index === 0 ? content : { continued: content };
  });
}

/** Altura de uma linha com folga (nomes e pendências que quebram em duas linhas). */
const ESTIMATED_ROW = 5 * MM * 1.35;
const blockHeight = (block: PendingBlock) =>
  ESTIMATED_ROW * (1 + block.families.flat().reduce((sum, person) => sum + Math.max(1, person.items.length), 0));

/**
 * Agrupa as seções em páginas pela altura estimada (generosa: errar para mais só deixa espaço no pé da página). A
 * primeira página tem o cabeçalho do relatório; as outras, a página inteira menos o cabeçalho da tabela.
 */
function packBlocks(blocks: PendingBlock[]): PendingBlock[][] {
  const pages: PendingBlock[][] = [];
  let current: PendingBlock[] = [];
  let used = 0;
  for (const block of blocks) {
    const room = (pages.length === 0 ? CONTENT_HEIGHT - 8 * MM : PAGE_BODY_HEIGHT) - ESTIMATED_ROW;
    const height = blockHeight(block);
    if (current.length > 0 && used + height > room) {
      pages.push(current);
      current = [];
      used = 0;
    }
    current.push(block);
    used += height;
  }
  if (current.length > 0) pages.push(current);
  return pages;
}

function BlockView({ block }: { block: PendingBlock }) {
  return (
    <>
      <View style={FRAME} wrap={false} minPresenceAhead={10 * MM}>
        <View style={[styles.band, { backgroundColor: block.branch ? BRANCH_COLORS[block.branch] : BAND_GRAY }]}>
          <Text style={styles.bandText}>{block.title}</Text>
          <Text style={styles.bandInfo}>{peopleText(block.people, block.pending)}</Text>
        </View>
      </View>
      {block.families.map((family) => (
        <View key={family[0].id} style={FAMILY_FRAME} wrap={false}>
          {family.map((person) => (
            <PersonRow key={`${person.relative ? "r" : "a"}${person.id}`} person={person} />
          ))}
        </View>
      ))}
    </>
  );
}

function PersonRow({ person }: { person: PendingPerson }) {
  const name = person.relative
    ? `${person.detail ?? "Familiar"}: ${upperCaseName(person.name)}`
    : upperCaseName(person.name);
  const detail = !person.relative && person.detail ? person.detail : null;
  return (
    <View style={styles.person}>
      <View style={person.relative ? cells.relativeName : cells.name}>
        <Text style={person.red ? cells.nameRed : styles.nameText}>{name}</Text>
        {detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      <View style={styles.items}>
        {person.items.length > 0 ? (
          person.items.map((item, index) => (
            <View key={index} style={styles.row}>
              <View style={cells.items}>
                <Text style={styles.itemText}>{item.item}</Text>
              </View>
              <View style={cells.status}>
                <Text style={styles.itemText}>{item.status}</Text>
              </View>
              <View style={cells.check} />
            </View>
          ))
        ) : (
          <View style={styles.row}>
            <View style={cells.items}>
              <Text style={styles.none}>Em dia (pendências dos familiares abaixo)</Text>
            </View>
            <View style={cells.status} />
            <View style={cells.noCheck} />
          </View>
        )}
      </View>
    </View>
  );
}

export function PendingReportDocument({
  doc,
  title,
  footerName,
  issuedOn,
}: {
  doc: PendingReport;
  title: string;
  footerName: string;
  issuedOn: string;
}) {
  return (
    <ReportDocument title={title} footerName={footerName} issuedOn={issuedOn} parts={doc.parts.flatMap(partPages)} />
  );
}
