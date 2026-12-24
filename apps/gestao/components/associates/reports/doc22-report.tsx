import { upperCaseName } from "@geas/ui/lib/text";
import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { fitSize, LINE, PENDING_RED } from "@/components/reports/blocks";
import { contentWidth, MM, ReportDocument } from "@/components/reports/report-document";
import type { StatusTone } from "@/lib/associates/controls";
import type { Doc22, Doc22Block, Doc22Part, Doc22Row } from "@/lib/associates/control-reports";
import { BAND_GRAY, BRANCH_COLORS } from "@/lib/associates/reports";

// Doc 22 – Controle de dados em PDF (conteúdo em lib/associates/control-reports.ts): A4 paisagem, uma parte por
// público (Jovens e familiares; Adultos), a matriz pessoa × item com as diretorias em sequência. Cabeçalho das
// colunas com o nome do item girado (cabem ~25 colunas) e repetido em toda página; cada família (jovem e
// familiares) não se parte entre páginas; última linha = OK / a quem se aplica.

const WIDTH = contentWidth("A4", "landscape");
const NAME = 58 * MM;
const ROW = 4.3 * MM;
const BAND_ROW = 4.6 * MM;
const HEAD = 28 * MM;
const BLACK = "#000";
const NOT_APPLICABLE = "#C8C8C8";
const MUTED_TEXT = "#5F6170";

/** Faixa de cada diretoria (tons claros, como a tela). */
const DIRECTORATE_FILLS: Record<string, string> = {
  metodos_educativos: "#DCD5F3",
  administrativa: "#F6D2D2",
  financeira: "#D2ECD3",
  comunicacao: "#FFE0C0",
};
/** Fundo da célula pela situação (o texto também diz a situação: legível em preto e branco). */
const TONE_FILLS: Record<StatusTone, string> = {
  ok: "#DDF2DD",
  danger: "#F8D3D3",
  warn: "#FFE7C9",
  info: "#E6E1F7",
  muted: "#EFEFEF",
  empty: "#FFFFFF",
};

/** Contorno: esquerda e cima (as células fecham direita e baixo); sobe uma linha sobre o vizinho. */
const FRAME = { borderTopWidth: LINE, borderLeftWidth: LINE, borderColor: BLACK, marginTop: -LINE };

const styles = StyleSheet.create({
  partTitle: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 * MM },
  partName: { fontSize: 11, fontWeight: 700, textTransform: "uppercase" },
  partInfo: { fontSize: 8.5, color: MUTED_TEXT },
  row: { flexDirection: "row", height: ROW },
  cell: {
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: BLACK,
    justifyContent: "center",
    alignItems: "center",
  },
  name: { width: NAME, paddingHorizontal: 1.2 * MM, alignItems: "flex-start" },
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 1.4 * MM },
  nameText: { fontSize: 7, fontWeight: 500 },
  detail: { fontSize: 5.5, color: MUTED_TEXT },
  value: { fontSize: 6, fontWeight: 500 },
  band: {
    height: BAND_ROW,
    borderRightWidth: LINE,
    borderBottomWidth: LINE,
    borderColor: BLACK,
    justifyContent: "center",
  },
  bandText: { fontSize: 7.5, fontWeight: 700, textTransform: "uppercase", textAlign: "center" },
  directorate: { fontSize: 6.5, fontWeight: 700, textTransform: "uppercase", textAlign: "center" },
  headName: { justifyContent: "flex-end", paddingBottom: 1 * MM },
  headText: { fontSize: 7.5, fontWeight: 700 },
  rotated: { position: "absolute", justifyContent: "center", transform: "rotate(-90deg)" },
  itemName: { fontSize: 6.5, fontWeight: 500 },
  legend: { marginTop: 2.5 * MM, fontSize: 6.5, color: MUTED_TEXT },
});

function PartView({ part }: { part: Doc22Part }) {
  const count = part.groups.reduce((sum, g) => sum + g.items.length, 0);
  const item = count > 0 ? (WIDTH - NAME) / count : 0;
  if (count === 0)
    return (
      <View>
        <Text style={styles.partName}>{part.title}</Text>
        <Text style={styles.partInfo}>Nenhum item ativo para este público nas diretorias mostradas.</Text>
      </View>
    );
  return (
    <View>
      <View style={styles.partTitle}>
        <Text style={styles.partName}>{part.title}</Text>
        <Text style={styles.partInfo}>
          {part.pending} {part.pending === 1 ? "pendência" : "pendências"}
        </Text>
      </View>
      <Header part={part} item={item} />
      {part.blocks.map((block) => (
        <BlockView key={block.key} block={block} item={item} />
      ))}
      <View style={FRAME} wrap={false}>
        <View style={styles.row}>
          <View style={[styles.cell, styles.name]}>
            <Text style={styles.nameText}>OK / a quem se aplica</Text>
          </View>
          {part.totals.map((total, index) => (
            <View key={index} style={[styles.cell, { width: item, backgroundColor: BAND_GRAY }]}>
              <Text style={styles.value}>{total.total ? `${total.ok}/${total.total}` : ""}</Text>
            </View>
          ))}
        </View>
      </View>
      <Text style={styles.legend}>
        OK = em dia · Pend. = pendente · Desat. = desatualizado · Verif. = a verificar · Conv. = convidado · N/A = não
        se aplica · Rem. = a remover · Remov. = removido · — = sem registro · cinza = o item não vale para a pessoa ·
        negrito em vermelho = pendência · nome em vermelho = cadastro para revisar.
      </Text>
    </View>
  );
}

/** Diretorias e itens (girados); repetido no topo de toda página da parte. */
function Header({ part, item }: { part: Doc22Part; item: number }) {
  const label = HEAD - 2 * MM;
  return (
    <View fixed>
      <View style={[FRAME, { marginTop: 0 }]}>
        <View style={styles.row}>
          <View style={[styles.cell, { width: NAME }]} />
          {part.groups.map((group) => {
            const width = item * group.items.length;
            return (
              <View
                key={group.directorate}
                style={[styles.cell, { width, backgroundColor: DIRECTORATE_FILLS[group.directorate] }]}
              >
                <Text style={[styles.directorate, { fontSize: fitSize(group.label, Math.floor(width / 4.2), 6.5) }]}>
                  {group.label}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={[styles.row, { height: HEAD }]}>
          <View style={[styles.cell, styles.name, styles.headName]}>
            <Text style={styles.headText}>Nome</Text>
          </View>
          {part.groups.flatMap((group) =>
            group.items.map((it) => (
              <View key={it.id} style={[styles.cell, { width: item }]}>
                <View
                  style={[
                    styles.rotated,
                    { width: label, height: item, left: (item - label) / 2, top: (HEAD - item) / 2 },
                  ]}
                >
                  <Text style={styles.itemName}>{it.name}</Text>
                </View>
              </View>
            )),
          )}
        </View>
      </View>
    </View>
  );
}

function BlockView({ block, item }: { block: Doc22Block; item: number }) {
  return (
    <>
      <View style={FRAME} wrap={false} minPresenceAhead={BAND_ROW + ROW}>
        <View style={[styles.band, { backgroundColor: block.branch ? BRANCH_COLORS[block.branch] : BAND_GRAY }]}>
          <Text style={styles.bandText}>{block.title}</Text>
        </View>
      </View>
      {block.families.map((family) => (
        <View key={family[0].id} style={FRAME} wrap={false}>
          {family.map((row) => (
            <RowView key={`${row.relative ? "r" : "a"}${row.id}`} row={row} item={item} />
          ))}
        </View>
      ))}
    </>
  );
}

function RowView({ row, item }: { row: Doc22Row; item: number }) {
  const name = row.relative ? `${row.detail ?? "Familiar"}: ${upperCaseName(row.name)}` : upperCaseName(row.name);
  // adulto: as funções ao lado do nome, menores
  const detail = !row.relative && row.detail ? row.detail : null;
  const fit = detail ? 26 : 40;
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.cell,
          styles.name,
          row.relative ? { paddingLeft: 4 * MM } : row.color ? { paddingLeft: 2.4 * MM } : {},
        ]}
      >
        {row.color && <View style={[styles.bar, { backgroundColor: row.color }]} />}
        <Text
          style={[
            styles.nameText,
            { fontSize: fitSize(name, fit, row.relative ? 6.5 : 7) },
            row.red ? { color: PENDING_RED } : {},
          ]}
        >
          {name}
          {detail && <Text style={styles.detail}>{`  ${detail}`}</Text>}
        </Text>
      </View>
      {row.cells.map((cell, index) => (
        <View
          key={index}
          style={[styles.cell, { width: item, backgroundColor: cell.applies ? TONE_FILLS[cell.tone] : NOT_APPLICABLE }]}
        >
          <Text
            style={[
              styles.value,
              { fontSize: fitSize(cell.text, Math.max(3, Math.floor(item / 2.2)), 6) },
              cell.pending ? { fontWeight: 700, color: PENDING_RED } : {},
            ]}
          >
            {cell.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function Doc22Report({
  doc,
  title,
  footerName,
  issuedOn,
}: {
  doc: Doc22;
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
      parts={doc.parts.map((part) => (
        <PartView key={part.audience} part={part} />
      ))}
    />
  );
}
