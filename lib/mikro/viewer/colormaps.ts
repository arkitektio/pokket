import {ColorMap} from '@/lib/mikro/api/graphql';

/**
 * orkestrator's colormaps (`core/data/scene/gpu/colormaps.tsx`), baked on the
 * CPU: the phone colours a tile once when it arrives instead of in a shader.
 */

type Rgb = [number, number, number];

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);
const clampRgb = (c: number[]): Rgb => [clamp01(c[0]), clamp01(c[1]), clamp01(c[2])];
const ramp = (color: readonly number[], t: number): Rgb => [color[0] * t, color[1] * t, color[2] * t];

const poly = (coefficients: number[][], t: number): Rgb =>
  clampRgb(
    [0, 1, 2].map(channel => coefficients.reduceRight((acc, c) => acc * t + c[channel], 0)),
  );

const POLYNOMIALS: Partial<Record<ColorMap, number[][]>> = {
  [ColorMap.Plasma]: [
    [0.050383, 0.029803, 0.527975],
    [0.063536, 0.28201, 1.28706],
    [0.047002, -0.027879, -0.376627],
    [0.081427, -1.81901, 1.43231],
    [0.105724, 8.46568, -3.89642],
  ],
  [ColorMap.Inferno]: [
    [0.0014615, 0.000466, 0.013866],
    [0.120565, 0.675951, 0.669823],
    [-0.0041943, -0.411412, -0.0498334],
    [0.0411583, 1.0048, 0.728707],
    [0.0745821, -3.65852, -1.35202],
  ],
  [ColorMap.Magma]: [
    [0.001462, 0.000466, 0.013866],
    [0.078815, 0.674501, 0.973988],
    [0.138051, -0.411412, -0.814952],
    [-0.126219, 1.0048, 1.66697],
    [0.0582235, -3.65852, -2.87069],
  ],
  [ColorMap.Viridis]: [
    [0.277727, 0.005407, 0.3341],
    [0.105093, 1.40461, 1.38459],
    [-0.330861, 0.214847, 0.095095],
    [-4.63423, -5.7991, -19.3324],
    [6.22827, 14.1799, 56.6906],
    [4.77638, -13.7451, -65.353],
    [-5.43546, 4.64585, 26.3124],
  ],
};

const STOPS: Partial<Record<ColorMap, Rgb[]>> = {
  [ColorMap.Cool]: [
    [0, 1, 1],
    [1, 0, 1],
  ],
  [ColorMap.Warm]: [
    [0.35, 0, 0],
    [0.85, 0.2, 0],
    [1, 0.85, 0.1],
  ],
  [ColorMap.Spectral]: [
    [0.62, 0.0, 0.26],
    [0.84, 0.19, 0.15],
    [0.96, 0.43, 0.26],
    [0.99, 0.68, 0.38],
    [1.0, 0.88, 0.55],
    [1.0, 1.0, 0.75],
    [0.9, 0.96, 0.6],
    [0.67, 0.87, 0.64],
    [0.4, 0.76, 0.65],
    [0.2, 0.53, 0.74],
    [0.37, 0.31, 0.64],
  ],
};

const MONOCHROME: Partial<Record<ColorMap, Rgb>> = {
  [ColorMap.Black]: [0, 0, 0],
  [ColorMap.Blue]: [0, 0, 1],
  [ColorMap.Brown]: [0.62, 0.4, 0.2],
  [ColorMap.Cyan]: [0, 1, 1],
  [ColorMap.Green]: [0, 1, 0],
  [ColorMap.Grey]: [1, 1, 1],
  [ColorMap.Magenta]: [1, 0, 1],
  [ColorMap.Orange]: [1, 0.55, 0],
  [ColorMap.Pink]: [1, 0.55, 0.75],
  [ColorMap.Purple]: [0.58, 0.25, 0.9],
  [ColorMap.Red]: [1, 0, 0],
  [ColorMap.White]: [1, 1, 1],
  [ColorMap.Yellow]: [1, 1, 0],
};

const interpolate = (stops: Rgb[], t: number): Rgb => {
  const scaled = clamp01(t) * (stops.length - 1);
  const index = Math.floor(scaled);
  const f = scaled - index;
  const a = stops[index] ?? stops[stops.length - 1];
  const b = stops[Math.min(index + 1, stops.length - 1)] ?? a;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
};

const rainbow = (t: number): Rgb => {
  const hue = t * 300;
  const x = 1 - Math.abs(((hue / 60) % 2) - 1);
  if (hue < 60) return [1, x, 0];
  if (hue < 120) return [x, 1, 0];
  if (hue < 180) return [0, 1, x];
  if (hue < 240) return [0, x, 1];
  if (hue < 300) return [x, 0, 1];
  return [1, 0, x];
};

/** `colormap` at `t`, 0..1 rgb; `color` (0-255) tints INTENSITY. */
export const sampleColorMap = (colormap: ColorMap, t: number, color?: readonly number[] | null): Rgb => {
  const x = clamp01(t);
  if (colormap === ColorMap.Intensity) {
    const base = color ? [color[0] ?? 255, color[1] ?? 255, color[2] ?? 255].map(c => clamp01(c / 255)) : [1, 1, 1];
    return ramp(base, x);
  }
  if (colormap === ColorMap.Rainbow) return rainbow(x);
  const polynomial = POLYNOMIALS[colormap];
  if (polynomial) return poly(polynomial, x);
  const stops = STOPS[colormap];
  if (stops) return clampRgb(interpolate(stops, x));
  const target = MONOCHROME[colormap];
  if (target) return ramp(target, x);
  return poly(POLYNOMIALS[ColorMap.Viridis]!, x);
};

export const LUT_SIZE = 1024;

/**
 * Packed RGBA (little-endian) per window position, gamma applied. The colour
 * is the ramp × intensity, orkestrator's intensity² response.
 */
/**
 * `colormap` null is a render node's: with a colour it is a plain tint, drawn
 * linearly (colour·t), and without one Viridis, as orkestrator's atlas.
 */
export const buildLut = (
  colormap: ColorMap | null,
  color: readonly number[] | null | undefined,
  gamma: number | null | undefined,
  invert = false,
): Uint32Array => {
  const lut = new Uint32Array(LUT_SIZE);
  const g = gamma && gamma > 0 ? gamma : 1;
  const tint = colormap === null && color?.length ? color.map(c => c / 255) : null;
  for (let k = 0; k < LUT_SIZE; k++) {
    const u = k / (LUT_SIZE - 1);
    const t = Math.pow(invert ? 1 - u : u, g);
    if (tint) {
      const byte = (v: number) => Math.round(clamp01(v * t) * 255);
      lut[k] = (byte(tint[0]) | (byte(tint[1]) << 8) | (byte(tint[2]) << 16) | (255 << 24)) >>> 0;
      continue;
    }
    const [r, gr, b] = sampleColorMap(colormap ?? ColorMap.Viridis, t, color);
    const byte = (v: number) => Math.round(clamp01(v * t) * 255);
    lut[k] = (byte(r) | (byte(gr) << 8) | (byte(b) << 16) | (255 << 24)) >>> 0;
  }
  return lut;
};

const GOLDEN_RATIO_CONJUGATE = 0.6180339887498949;
/** orkestrator's default instance palette, "hues". */
const LABEL_SATURATION = 0.62;
const LABEL_VALUE = 0.95;

/**
 * An object id's colour as orkestrator's label shader computes it, in float32
 * like the GPU so large ids land on the same hue: packed little-endian RGBA.
 */
export const labelRgba = (id: number, seed: number): number => {
  const f = Math.fround;
  const scaled = f(f(f(id) + f(seed)) * f(GOLDEN_RATIO_CONJUGATE));
  const hue = f(scaled - Math.floor(scaled));
  const h = f(hue * 6);
  const c = f(LABEL_VALUE * LABEL_SATURATION);
  const x = f(c * (1 - Math.abs((h % 2) - 1)));
  const m = f(LABEL_VALUE - c);
  const sector = Math.floor(h);
  const [r, g, b] =
    sector < 1 ? [c, x, 0] : sector < 2 ? [x, c, 0] : sector < 3 ? [0, c, x] : sector < 4 ? [0, x, c] : sector < 5 ? [x, 0, c] : [c, 0, x];
  const byte = (v: number) => Math.round(clamp01(v + m) * 255);
  return (byte(r) | (byte(g) << 8) | (byte(b) << 16) | (255 << 24)) >>> 0;
};
