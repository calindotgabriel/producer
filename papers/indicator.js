// The indicator scale, from alkaline to acid. Blended in OKLab so in-between colours stay clean.

export const INK = '#1B1230';
export const DRY = '#E9EAF4';
export const SCALE = ['#9D87DB', '#6DA6E0', '#86C56B', '#F3D23B', '#F7953B', '#F2563F'];

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function hexToLab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function labToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.round(255 * Math.min(1, Math.max(0, toGamma(Math.max(0, c))))));
}

// One step past red, only ever used for the leading edge.
const STOPS = [...SCALE, '#BC2440'].map(hexToLab);

/** @param acidity 0 is alkaline violet, 1 is acid red. Up to 1.2 gives the deeper red of a leading edge. */
export function indicator(acidity) {
  const at = Math.min(1.2, Math.max(0, acidity)) * (SCALE.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(at));
  return labToRgb(STOPS[i].map((v, c) => v + (at - i) * (STOPS[i + 1][c] - v)));
}

export const css = ([r, g, b], alpha = 1) => `rgb(${r} ${g} ${b} / ${alpha})`;

export const acidityOf = (cutoff, resonance) => Math.min(1, Math.max(0, 0.6 * cutoff + 0.45 * resonance - 0.05));
