import fs from "node:fs";
import path from "node:path";
import { isValidElement, type ReactNode } from "react";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { RULE_PURPLE, updatedLabel } from "@/lib/associates/reports";
import { REPORT_FONT, registerReportFonts } from "./fonts";

// Página comum de todos os relatórios: A4 retrato (ou outro tamanho/orientação, como a linha do tempo em A3 paisagem), mesmas margens, cabeçalho (logos, UEB/região, nome do grupo e o
// título entre duas linhas roxas) só no começo de cada parte (a primeira página, ou cada `parts`), e rodapé (nome
// do documento e data da emissão) em toda página.

/** 1 mm em pontos (unidade do PDF). */
export const MM = 72 / 25.4;
/** Margens da página: laterais e topo iguais; o rodapé fica dentro da margem de baixo. */
export const MARGIN = { x: 15 * MM, top: 12 * MM, bottom: 18 * MM };
/** Largura útil (A4 = 210 mm). */
export const CONTENT_WIDTH = 210 * MM - 2 * MARGIN.x;
/** Altura útil de uma página sem cabeçalho (A4 = 297 mm menos as margens), com folga para o rodapé. */
export const PAGE_BODY_HEIGHT = 262 * MM;
/** Altura do cabeçalho (logos, nome do grupo e título), só na primeira página de cada parte. */
export const HEADER_HEIGHT = 40 * MM;
/** Altura útil na página com cabeçalho. */
export const CONTENT_HEIGHT = PAGE_BODY_HEIGHT - HEADER_HEIGHT;

const image = (name: string) => ({
  data: fs.readFileSync(path.join(process.cwd(), "public", "images", "report", name)),
  format: "png" as const,
});
let logos: { face: ReturnType<typeof image>; wosm: ReturnType<typeof image> } | null = null;
const loadLogos = () => (logos ??= { face: image("rosto.png"), wosm: image("wosm.png") });

const styles = StyleSheet.create({
  page: {
    fontFamily: REPORT_FONT,
    fontSize: 10,
    color: "#000",
    paddingTop: MARGIN.top,
    paddingBottom: MARGIN.bottom,
    paddingHorizontal: MARGIN.x,
  },
  header: { marginBottom: 6 * MM },
  brand: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 * MM },
  face: { width: 17 * MM, height: 23 * MM, objectFit: "contain" },
  wosm: { width: 21 * MM, height: 21 * MM, objectFit: "contain" },
  org: { flex: 1, alignItems: "center", paddingHorizontal: 4 * MM },
  region: { fontSize: 11, fontWeight: 400 },
  group: { fontSize: 15, fontWeight: 700, marginTop: 1 },
  title: {
    borderTopWidth: 2,
    borderBottomWidth: 2,
    borderColor: RULE_PURPLE,
    paddingVertical: 1.2 * MM,
    textAlign: "center",
    fontSize: 15,
    fontWeight: 700,
    textTransform: "uppercase",
  },
  footer: {
    position: "absolute",
    left: MARGIN.x,
    right: MARGIN.x,
    bottom: 8 * MM,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8.5,
    color: "#5F6170",
  },
});

/** Largura útil de uma página (mm do papel menos as margens), para relatórios fora do A4 retrato. */
export function contentWidth(size: "A4" | "A3", orientation: "portrait" | "landscape") {
  const [short, long] = size === "A3" ? [297, 420] : [210, 297];
  return (orientation === "portrait" ? short : long) * MM - 2 * MARGIN.x;
}

/**
 * Página de continuação de uma parte: começa em página nova, sem o cabeçalho (logos e título). Para relatórios longos
 * que dividem o conteúdo em páginas por conta própria: o react-pdf refaz o layout de todo o resto a cada quebra de
 * página, então uma `<Page>` com dezenas de páginas custa o quadrado delas (Pendências: −40% dividindo por seção).
 */
export type ContinuedPart = { continued: ReactNode };

const isContinued = (part: ReactNode | ContinuedPart): part is ContinuedPart =>
  typeof part === "object" && part !== null && !isValidElement(part) && "continued" in part;

export function ReportDocument({
  title,
  footerName,
  issuedOn,
  children,
  parts,
  size = "A4",
  orientation = "portrait",
}: {
  /** Título no cabeçalho (fica em maiúsculas). */
  title: string;
  /** Nome no rodapé ("Documento 10 - Lista simples de efetivo"). */
  footerName: string;
  /** Data da emissão, `AAAA-MM-DD`. */
  issuedOn: string;
  /** Conteúdo de um relatório de uma parte só. */
  children?: ReactNode;
  /**
   * Partes que começam em página nova, cada uma com o cabeçalho (ex.: Doc 10: contagem e responsáveis);
   * `{ continued }` começa em página nova sem o cabeçalho.
   */
  parts?: (ReactNode | ContinuedPart)[];
  size?: "A4" | "A3";
  orientation?: "portrait" | "landscape";
}) {
  registerReportFonts();
  const { face, wosm } = loadLogos();
  const sections = parts ?? [children];
  return (
    <Document
      title={`${footerName} (${issuedOn})`}
      author="Grupo Escoteiro Albert Schweitzer - 38º/RS"
      language="pt-BR"
    >
      {sections.map((section, index) => {
        const continued = isContinued(section);
        const content = continued ? section.continued : section;
        return (
          <Page key={index} size={size} orientation={orientation} style={styles.page}>
            {continued ? null : (
              <View style={styles.header}>
                <View style={styles.brand}>
                  {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não <img> */}
                  <Image src={face} style={styles.face} />
                  <View style={styles.org}>
                    <Text style={styles.region}>União dos Escoteiros do Brasil - Região do Rio Grande do Sul</Text>
                    <Text style={styles.group}>Grupo Escoteiro Albert Schweitzer - 38º/RS</Text>
                  </View>
                  {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não <img> */}
                  <Image src={wosm} style={styles.wosm} />
                </View>
                <Text style={styles.title}>{title}</Text>
              </View>
            )}
            {content}
            <View style={styles.footer} fixed>
              <Text>{footerName}</Text>
              <Text>Atualizado em: {updatedLabel(issuedOn)}</Text>
            </View>
          </Page>
        );
      })}
    </Document>
  );
}
