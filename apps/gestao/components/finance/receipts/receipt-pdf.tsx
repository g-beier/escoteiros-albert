import { upperCaseName } from "@geas/ui/lib/text";
import fs from "node:fs";
import type { ComponentProps } from "react";
import path from "node:path";
import { Document, Image, Line, Page, Rect, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { REPORT_FONT } from "@/components/reports/fonts";
import { DOCUMENT_FONT, registerDocumentFonts } from "@/components/reports/document-fonts";
import { MM } from "@/components/reports/report-document";
import { centsToInput } from "@/lib/format";
import {
  documentKind,
  formatCpf,
  formatDocument,
  GROUP_INFO,
  longDate,
  moneyInWords,
  PAYMENT_KIND_LABELS,
  PAYMENT_KINDS,
  paymentReference,
  RECEIPT_KIND_TITLES,
  receiptNumber,
  type DonationReceipt,
} from "@/lib/finance/receipts";

// Recibos em PDF, no layout dos modelos de documento do GEAS ("Recibo de pagamento.docx"): A4, logo do grupo no alto
// à esquerda, rodapé cinza com os dados do grupo e o logo da UEB, corpo em serifada (Caladea no lugar da Cambria).
// Doação: o grupo declara que recebeu, com a assinatura do presidente (PNG) sobre o nome, sem linha (a imagem nunca
// cai certo sobre ela). Pagamento: quem recebeu declara, e assina à mão na linha "Assinatura de quem recebeu".

const FOOTER_GRAY = "#63626B";
const NBSP = "\u00a0";

/**
 * Cada texto vai numa string só: o react-pdf trata a divisa entre dois pedaços de JSX sem espaço (`{cnpj}` e `", …"`)
 * como ponto de hifenização e pode quebrar ali com "-". Só o nome do doador (negrito) é outro trecho, e leva a vírgula.
 *
 * Text sem hifenização: sem o callback global registrado no processo, o react-pdf hifeniza em inglês e parte
 * "64.376.475/0001-60" no hífen. Aqui cada palavra (separada por espaço) fica inteira.
 */
const whole = (word: string) => [word];
const T = (props: ComponentProps<typeof Text>) => <Text hyphenationCallback={whole} {...props} />;

const image = (name: string) => ({
  data: fs.readFileSync(path.join(process.cwd(), "public", "images", "report", name)),
  format: "png" as const,
});
let logos: { geas: ReturnType<typeof image>; ueb: ReturnType<typeof image> } | null = null;
const loadLogos = () => (logos ??= { geas: image("geas-cinza.png"), ueb: image("ueb.png") });

const styles = StyleSheet.create({
  page: {
    fontFamily: DOCUMENT_FONT,
    fontSize: 12,
    lineHeight: 1.15,
    color: "#000",
    paddingTop: 50 * MM,
    paddingBottom: 32 * MM,
    paddingLeft: 22.5 * MM,
    paddingRight: 25.4 * MM,
  },
  geas: { position: "absolute", top: 12 * MM, left: 22.5 * MM, width: 74.5 * MM, height: 23.5 * MM },
  title: { fontWeight: 700, fontSize: 14, textAlign: "center", marginBottom: 12 * MM },
  paragraph: { textAlign: "justify", marginBottom: 6 * MM },
  label: { fontWeight: 700, marginBottom: 2 * MM },
  options: { flexDirection: "row", flexWrap: "wrap", marginBottom: 6 * MM },
  option: { flexDirection: "row", alignItems: "center", marginRight: 6 * MM },
  box: {
    width: 3.6 * MM,
    height: 3.6 * MM,
    borderWidth: 0.75,
    borderColor: "#000",
    marginRight: 1.5 * MM,
  },
  place: { marginTop: 4 * MM, marginBottom: 6 * MM },
  signature: { alignItems: "center", marginTop: 2 * MM },
  signatureImage: { height: 20 * MM, maxWidth: 70 * MM, objectFit: "contain", marginBottom: 1.5 * MM },
  signer: { textAlign: "center" },
  signLine: { alignItems: "center", marginTop: 12 * MM },
  signLineRule: { width: 95 * MM, borderBottomWidth: 0.75, borderColor: "#000", marginBottom: 1.5 * MM },
  payee: { alignItems: "center", marginTop: 3 * MM },
  internal: {
    marginTop: 14 * MM,
    borderTopWidth: 0.5,
    borderColor: FOOTER_GRAY,
    paddingTop: 3 * MM,
    fontSize: 9,
    flexDirection: "row",
    alignItems: "center",
  },
  qr: { width: 24 * MM, height: 24 * MM, marginRight: 4 * MM },
  internalText: { flex: 1, color: FOOTER_GRAY },
  internalTitle: { fontWeight: 700, marginBottom: 1 * MM },
  canceled: {
    position: "absolute",
    top: 120 * MM,
    left: 0,
    right: 0,
    textAlign: "center",
    fontFamily: REPORT_FONT,
    fontSize: 72,
    fontWeight: 700,
    color: "#C62828",
    opacity: 0.25,
    transform: "rotate(-30deg)",
  },
  canceledNote: { color: "#C62828", fontWeight: 700, marginTop: 1.5 * MM },
  footer: {
    position: "absolute",
    left: 22.5 * MM,
    right: 18 * MM,
    bottom: 10 * MM,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  footerText: { fontFamily: REPORT_FONT, fontSize: 8, lineHeight: 1.3, color: FOOTER_GRAY },
  footerName: { fontWeight: 600 },
  ueb: { width: 60 * MM, height: 16.7 * MM, objectFit: "contain" },
});

/** Data de hoje em Porto Alegre, `AAAA-MM-DD`, a partir de um instante ISO. */
const localDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));

/** "inscrito(a) no CPF sob o nº 529.982.247-25" / "inscrita no CNPJ sob o nº …" */
const registered = (document: string) =>
  `${documentKind(document) === "CNPJ" ? "inscrita" : "inscrito(a)"} no ${documentKind(document)} sob o nº${NBSP}${formatDocument(document)}`;

/**
 * QR code em vetor: cada sequência de módulos escuros de uma linha vira um retângulo (nítido em qualquer impressão).
 * Margem de 2 módulos (a borda branca do papel completa a zona de silêncio).
 */
function QrCode({ value, style }: { value: string; style: ComponentProps<typeof Svg>["style"] }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
  const quiet = 2;
  const runs: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size;) {
      if (!modules.get(y, x)) {
        x++;
        continue;
      }
      const start = x;
      while (x < modules.size && modules.get(y, x)) x++;
      runs.push({ x: start, y, w: x - start });
    }
  }
  const side = modules.size + quiet * 2;
  return (
    <Svg viewBox={`0 0 ${side} ${side}`} style={style}>
      {runs.map((run) => (
        <Rect key={`${run.y}-${run.x}`} x={run.x + quiet} y={run.y + quiet} width={run.w} height={1.02} fill="#000" />
      ))}
    </Svg>
  );
}

export function ReceiptPdf({
  receipt,
  president,
  entryUrl,
}: {
  receipt: DonationReceipt;
  /** Assinatura usada na emissão (só recibo de doação). */
  president: { name: string; cpf: string; signature: Buffer } | null;
  /** Endereço do lançamento no Gestão (o QR code do bloco interno); vale mesmo com o lançamento excluído. */
  entryUrl: string | null;
}) {
  registerDocumentFonts();
  const { geas, ueb } = loadLogos();
  const number = receiptNumber(receipt.number, receipt.year);
  const payment = receipt.kind === "pagamento";
  const title = RECEIPT_KIND_TITLES[receipt.kind];
  const amount = `a importância de R$${NBSP}${centsToInput(receipt.amountCents)} (${moneyInWords(receipt.amountCents)})`;

  return (
    <Document title={`${title} nº ${number}`} author={GROUP_INFO.name} language="pt-BR">
      <Page size="A4" style={styles.page}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não <img> */}
        <Image src={geas} style={styles.geas} fixed />

        <T style={styles.title}>{`${title.toUpperCase()} Nº ${number}`}</T>

        {payment ? (
          <T style={styles.paragraph}>
            {"Eu, "}
            <T style={{ fontWeight: 700 }}>{`${upperCaseName(receipt.donorName)},`}</T>
            {` ${registered(receipt.donorDocument)}, declaro que recebi, em ${longDate(receipt.receivedOn)}, ` +
              `do ${GROUP_INFO.name}, inscrito no CNPJ sob o nº${NBSP}${GROUP_INFO.cnpj}, ${amount}, ` +
              `referente a ${paymentReference(receipt.description ?? "")}.`}
          </T>
        ) : (
          <T style={styles.paragraph}>
            {`O ${GROUP_INFO.name}, inscrito no CNPJ sob o nº${NBSP}${GROUP_INFO.cnpj}, declara que recebeu de `}
            <T style={{ fontWeight: 700 }}>{`${upperCaseName(receipt.donorName)},`}</T>
            {` ${registered(receipt.donorDocument)}, em ${longDate(receipt.receivedOn)}, ${amount}, a título de doação.`}
          </T>
        )}

        <T style={styles.label}>Forma de pagamento:</T>
        <View style={styles.options}>
          {PAYMENT_KINDS.map((kind) => (
            <View key={kind} style={styles.option}>
              <View style={styles.box}>
                {receipt.paymentKind === kind && (
                  <Svg viewBox="0 0 10 10" style={{ width: "100%", height: "100%" }}>
                    <Line x1="1.5" y1="1.5" x2="8.5" y2="8.5" stroke="#000" strokeWidth={1.4} />
                    <Line x1="8.5" y1="1.5" x2="1.5" y2="8.5" stroke="#000" strokeWidth={1.4} />
                  </Svg>
                )}
              </View>
              <T>
                {kind === "outra"
                  ? `${PAYMENT_KIND_LABELS[kind]}: ${receipt.paymentOther ?? "______________"}`
                  : PAYMENT_KIND_LABELS[kind]}
              </T>
            </View>
          ))}
        </View>

        <T style={styles.paragraph}>
          {payment
            ? "Dou quitação exclusivamente do valor recebido e do pagamento acima descrito."
            : "Damos quitação exclusivamente do valor recebido e da doação acima descrita."}
        </T>

        {/* pagamento: quem recebe assina no dia do recebimento; doação: o presidente, na emissão */}
        <T style={styles.place}>
          {`${GROUP_INFO.city}, ${longDate(payment ? receipt.receivedOn : localDate(receipt.issuedAt))}.`}
        </T>

        {payment ? (
          <View wrap={false}>
            <View style={styles.signLine}>
              <View style={styles.signLineRule} />
              <T style={styles.signer}>Assinatura de quem recebeu</T>
            </View>
            <View style={styles.payee}>
              <T style={styles.signer}>{upperCaseName(receipt.donorName)}</T>
              <T style={styles.signer}>
                {`${documentKind(receipt.donorDocument)} nº${NBSP}${formatDocument(receipt.donorDocument)}`}
              </T>
            </View>
          </View>
        ) : (
          president && (
            <View style={styles.signature} wrap={false}>
              {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não <img> */}
              <Image src={{ data: president.signature, format: "png" }} style={styles.signatureImage} />
              <T style={styles.signer}>{upperCaseName(president.name)}</T>
              <T style={styles.signer}>Diretor-Presidente</T>
              <T style={styles.signer}>{`CPF nº${NBSP}${formatCpf(president.cpf)}`}</T>
            </View>
          )
        )}

        {/* uso interno: o QR code abre o lançamento no Gestão (pede login), mesmo depois de excluído (063) */}
        <View style={styles.internal} wrap={false}>
          {entryUrl && <QrCode value={entryUrl} style={styles.qr} />}
          <View style={styles.internalText}>
            <T style={styles.internalTitle}>USO INTERNO DO GEAS</T>
            {receipt.canceledAt && (
              <T style={styles.canceledNote}>
                {`Recibo cancelado em ${longDate(localDate(receipt.canceledAt))}: ${receipt.cancelReason}`}
              </T>
            )}
          </View>
        </View>

        {receipt.canceledAt && (
          <T style={styles.canceled} fixed>
            CANCELADO
          </T>
        )}

        <View style={styles.footer} fixed>
          <View style={styles.footerText}>
            <T style={styles.footerName}>{GROUP_INFO.name}</T>
            <T>{`CNPJ: ${GROUP_INFO.cnpj}`}</T>
            <T>{GROUP_INFO.address}</T>
            <T>{`${GROUP_INFO.zip} - ${GROUP_INFO.phone}`}</T>
            <T>{GROUP_INFO.site}</T>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não <img> */}
          <Image src={ueb} style={styles.ueb} />
        </View>
      </Page>
    </Document>
  );
}
