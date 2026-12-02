import path from "node:path";
import { Font } from "@react-pdf/renderer";
import { registerReportFonts } from "./fonts";

// Caladea (OFL, assets/fonts/caladea/OFL.txt): serifada livre com as métricas da Cambria, a fonte dos modelos de
// documento do GEAS (recibos).
export const DOCUMENT_FONT = "Caladea";
let documentRegistered = false;

export function registerDocumentFonts() {
  registerReportFonts();
  if (documentRegistered) return;
  const dir = path.join(process.cwd(), "assets", "fonts", "caladea");
  Font.register({
    family: DOCUMENT_FONT,
    fonts: [
      { src: path.join(dir, "Caladea-Regular.ttf"), fontWeight: 400 },
      { src: path.join(dir, "Caladea-Italic.ttf"), fontWeight: 400, fontStyle: "italic" },
      { src: path.join(dir, "Caladea-Bold.ttf"), fontWeight: 700 },
    ],
  });
  documentRegistered = true;
}
