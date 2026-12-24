// Contas de cor da bancada da paleta: distância percebida (OKLab × 100) e simulação aproximada de daltonismo.

type Triple = [number, number, number];

const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Triple;

const GRAY: Triple = [0.2126, 0.7152, 0.0722];
export const VISIONS = {
  comum: { label: "Visão comum", matrix: null },
  deuteranopia: {
    label: "Deuteranopia",
    matrix: [
      [0.367322, 0.860646, -0.227968],
      [0.280085, 0.672501, 0.047413],
      [-0.01182, 0.04294, 0.968881],
    ],
  },
  protanopia: {
    label: "Protanopia",
    matrix: [
      [0.152286, 1.052583, -0.204868],
      [0.114503, 0.786281, 0.099216],
      [-0.003882, -0.048116, 1.051998],
    ],
  },
  cinza: { label: "Tons de cinza", matrix: [GRAY, GRAY, GRAY] },
} as const satisfies Record<string, { label: string; matrix: readonly (readonly [number, number, number])[] | null }>;
export type Vision = keyof typeof VISIONS;

function seenLinear(hex: string, vision: Vision): Triple {
  const [r, g, b] = linear(hex);
  const { matrix } = VISIONS[vision];
  if (!matrix) return [r, g, b];
  return matrix.map((m) => Math.min(1, Math.max(0, m[0] * r + m[1] * g + m[2] * b))) as Triple;
}

/** A cor como aparece nessa visão. */
export const seen = (hex: string, vision: Vision) =>
  `#${seenLinear(hex, vision)
    .map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;

function oklab([r, g, b]: Triple): Triple {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function distance(a: string, b: string, vision: Vision) {
  const [x, y] = [oklab(seenLinear(a, vision)), oklab(seenLinear(b, vision))];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
