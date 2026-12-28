import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { expect, test as base, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import type { HelpImages } from "@/lib/pops";
import { loginAs } from "../e2e/support/login";

const CONTENT = resolve(__dirname, "../content/ajuda");
const CATALOG = resolve(CONTENT, "imagens.json");

/** Página já logada, com o relógio do navegador no mesmo dia do servidor. Pessoas: ver seed.sql. */
export const test = base.extend<{ signIn: (person: "editora" | "chefe") => Promise<Page> }>({
  signIn: async ({ page }, provide) => {
    await page.clock.setSystemTime(new Date(`${process.env.HELP_IMAGES_TODAY}T10:00:00-03:00`));
    await provide(async (person) => {
      await loginAs(page, `${person}@example.org`);
      return page;
    });
  },
});

type Box = { x: number; y: number; width: number; height: number };
type Mark = {
  at: Locator;
  /** Onde fica o número: fora, à esquerda ou à direita, ou dentro, no começo ou no fim. Nunca sobre um texto. */
  side?: "left" | "right" | "start" | "end";
};
/** Distância do centro do número à borda do elemento. */
const OFFSET = 15;

/**
 * Fotografa só o trecho que envolve `around`, com os números 1, 2, 3… sobre os elementos de `marks` (os mesmos do texto
 * do guia), e grava em `content/ajuda/<name>.webp`. Imagem sem diferença visível não é regravada.
 */
export async function shoot(
  page: Page,
  name: `${string}/${string}`,
  options: { around: Locator[]; marks?: Mark[]; sources: string[]; padding?: number },
) {
  const boxOf = async (locator: Locator): Promise<Box> => {
    // fora da tela, sairia uma imagem em branco
    await expect(locator).toBeInViewport();
    return (await locator.boundingBox())!;
  };
  await page.evaluate(() => document.fonts.ready);
  // cartões e balões abrem com animação: medir antes do fim corta a imagem
  await options.around.at(-1)!.waitFor();
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length))
    .toBe(0);
  await page.addStyleTag({ content: "nextjs-portal, [data-sonner-toaster] { display: none !important; }" });

  const marks = await Promise.all(
    (options.marks ?? []).map(async ({ at, side = "left" }) => {
      const b = await boxOf(at);
      const x = { left: b.x - OFFSET, start: b.x + OFFSET, end: b.x + b.width - OFFSET, right: b.x + b.width + OFFSET };
      return { x: x[side], y: b.y + b.height / 2 };
    }),
  );
  await page.evaluate((points) => {
    for (const [i, { x, y }] of points.entries()) {
      const mark = document.createElement("span");
      mark.dataset.helpMark = "";
      mark.textContent = String(i + 1);
      mark.style.cssText = `position:fixed;left:${x}px;top:${y}px;translate:-50% -50%;z-index:2147483647;display:grid;
        place-items:center;width:22px;height:22px;border-radius:50%;background:var(--primary);color:#fff;pointer-events:none;
        font:700 13px/1 Outfit,sans-serif;box-shadow:0 0 0 2px #fff,0 1px 4px 2px rgb(0 0 0/.25)`;
      document.body.append(mark);
    }
  }, marks);

  const boxes = await Promise.all(options.around.map(boxOf));
  const view = page.viewportSize()!;
  const pad = options.padding ?? 12;
  const left = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const top = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const clip = {
    x: left,
    y: top,
    width: Math.min(view.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad) - left,
    height: Math.min(view.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad) - top,
  };
  const png = await page.screenshot({ clip, animations: "disabled", caret: "hide" });
  await page.evaluate(() => document.querySelectorAll("[data-help-mark]").forEach((mark) => mark.remove()));
  await save(name, png, options.sources);
}

/** Alto da primeira página de um PDF, sem o branco em volta. Usa o `pdftoppm` (`brew install poppler`). */
export async function savePdfTop(pdf: Buffer, name: `${string}/${string}`, sources: string[]) {
  const page = execFileSync("pdftoppm", ["-png", "-r", "170", "-f", "1", "-l", "1", "-"], { input: pdf });
  const { width, height } = await sharp(page).metadata();
  const top = await sharp(page)
    .extract({ left: 0, top: 0, width, height: Math.round(height * 0.45) })
    .toBuffer();
  await save(name, top, sources);
}

async function save(name: string, png: Buffer, sources: string[]) {
  const [section, file] = name.split("/");
  const path = resolve(CONTENT, section, "imagens", `${file}.webp`);
  const image = await sharp(png).webp({ quality: 82 }).toBuffer();
  mkdirSync(dirname(path), { recursive: true });
  const changed = !existsSync(path) || (await differs(readFileSync(path), image));
  if (changed) writeFileSync(path, image);
  const kept = changed ? image : readFileSync(path);
  const { width, height } = await sharp(kept).metadata();

  const catalog: HelpImages = JSON.parse(readFileSync(CATALOG, "utf8"));
  catalog[`${name}.webp`] = {
    width: Math.round(width / 2),
    height: Math.round(height / 2),
    hash: createHash("sha256").update(kept).digest("hex").slice(0, 10),
    sources,
  };
  const sorted = Object.fromEntries(Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(CATALOG, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`   ${name}.webp ${Math.round(kept.length / 1024)} KB${changed ? "" : " (sem mudança)"}`);
}

/** Mudança visível: outro tamanho, ou mais de 1 em cada 2.000 pontos com diferença clara. */
async function differs(before: Buffer, after: Buffer): Promise<boolean> {
  const [a, b] = await Promise.all(
    [before, after].map((image) => sharp(image).greyscale().raw().toBuffer({ resolveWithObject: true })),
  );
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) return true;
  let count = 0;
  for (let i = 0; i < a.data.length; i++) if (Math.abs(a.data[i] - b.data[i]) > 32) count++;
  return count > a.data.length / 2000;
}
