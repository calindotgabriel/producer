// Litmus's paper: row upon row of soaked edges. Each edge is the synth's filter curve, and its
// colour is the filter's reading, from violet when it is closed to red when it is wide open.
// At rest the sheet runs through the whole scale. While a clip plays, every row shows the real
// filter, each row one note later than the one above, so the line runs down the paper.

import { indicator, acidityOf } from './indicator.js';
import { cutoffToHz, magnitudeDb } from './ladder.js';

const TILE = 268, STEP = 78, SOAK = 26, REACH = 118;
const REST = { cutoff: 0.5, resonance: 0.82 };
const LEFT = 30, RIGHT = 16000;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (t) => t * t * (3 - 2 * t);
const bits = ([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
const between = (r, g, b, to, t) => ((255 << 24) | ((b + (to[2] - b) * t + 0.5) << 16) | ((g + (to[1] - g) * t + 0.5) << 8) | (r + (to[0] - r) * t + 0.5)) >>> 0;

/** The filter's curve from 0 to 1, for u across the tile. Its two ends are made to meet. */
function curve(hz, resonance) {
  const height = (x) => {
    const t = (8 - Math.min(8, magnitudeDb(LEFT * (RIGHT / LEFT) ** x, hz, resonance))) / 42;
    return 1 - (t < 0.8 ? t : 1 - 0.2 * Math.exp((0.8 - t) / 0.2));
  };
  const start = height(0.07);
  return (u) => {
    const k = ease(clamp((u - 0.72) / 0.28));
    return lerp(height(u * 0.86 + 0.07), start, k);
  };
}

// The paper's fibres, repeating with the tile.
const TURN = 2 * Math.PI;
const fibre = (u) => 0.06 * Math.sin(3 * TURN * u + 2) + 0.05 * Math.sin(8 * TURN * u) + 0.03 * Math.sin(16 * TURN * u + 1);

/** The knobs and the filter's frequency at one moment of a clip. */
export function filterAt(clip, seconds) {
  const through = clamp(seconds / (clip.step * clip.steps));
  const knob = (name) => lerp(clip.from[name], clip.to[name], through);
  const cutoff = knob('cutoff'), resonance = knob('resonance'), envMod = knob('envMod');

  // Back to the note that is sounding: a note after a slide carries on from the one before.
  const at = Math.min(Math.floor(seconds / clip.step), clip.steps - 1), note = (i) => clip.line[i % clip.line.length];
  let start = at;
  while (start > 0 && (!note(start) || (note(start - 1)?.slide))) start--;
  const accent = !!note(start)?.accent, since = seconds - start * clip.step;
  const envelope = seconds < 0 ? 0 : Math.exp(-since / (accent ? 0.2 : 0.2 * 10 ** knob('decay')));

  const octaves = lerp(3.774 * envMod + 0.737, 4.1945 * envMod + 0.8643, cutoff), offset = 0.0483 * cutoff + 0.2944;
  const push = accent ? 1.3 * knob('accent') * envelope : 0;
  return { hz: clamp(cutoffToHz(cutoff) * 2 ** (octaves * (envelope - offset) + push), 20, 18000), resonance, acidity: acidityOf(cutoff, resonance) };
}

const FINE = 4;                         // shades for each pixel of depth, so the soak has no steps

export class LitmusPaper {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.tile = document.createElement('canvas');
    this.live = 0;                      // 0 at rest, 1 while it follows a clip
  }

  resize(width, height, density) {
    const scale = width > 700 ? 1.15 : clamp(width / 420, 0.5, 1);
    density = Math.min(2, density);
    this.canvas.width = Math.round(width * density);
    this.canvas.height = Math.round(height * density);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    this.unit = scale * density;
    this.across = Math.round(TILE * this.unit);
    this.rows = Math.ceil(this.canvas.height / (STEP * this.unit)) + 2;

    // One repeat of the paper, kept on its side: the colour under an edge runs straight down, so
    // this way each run is one stretch of memory. It is turned upright when it is drawn.
    this.tile.width = this.canvas.height; this.tile.height = this.across;
    this.image = this.tile.getContext('2d').createImageData(this.tile.width, this.tile.height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.edges = Array.from({ length: this.rows + 1 }, () => new Float32Array(this.across));
    this.still = null;
    this.draw();
  }

  /** @param clip the clip to follow @param seconds how far into it @param dt since the last frame */
  play(clip, seconds, dt) {
    this.clip = clip; this.seconds = seconds;
    this.live = Math.min(1, this.live + dt / 0.5);
    this.draw();
  }

  /** Eases back to the sheet at rest. @returns whether there is more to do */
  rest(dt) {
    if (!this.live) return false;
    this.live = Math.max(0, this.live - dt / 0.8);
    this.draw();
    return this.live > 0;
  }

  /** The height of an edge at evenly spaced points across the tile. */
  points(hz, resonance) {
    const height = curve(hz, resonance), count = Math.ceil(TILE / 1.5);
    return Float32Array.from({ length: count + 1 }, (_, i) => height((i % count) / count));
  }

  draw() {
    const { across, unit, edges, pixels, canvas, ctx } = this, tall = canvas.height, live = ease(this.live);
    this.still ??= this.points(cutoffToHz(REST.cutoff), REST.resonance);
    const soak = SOAK * unit, inks = [], solid = [], deep = Math.ceil(soak * FINE);

    for (let i = 0; i <= this.rows; i++) {
      const row = i - 1;                // the first one starts above the sheet
      let heights = this.still, acidity = Math.max(0, row / (this.rows - 3));
      if (live) {
        const now = filterAt(this.clip, this.seconds - i * this.clip.step), moving = this.points(now.hz, now.resonance);
        heights = live === 1 ? moving : moving.map((v, k) => lerp(this.still[k], v, live));
        acidity = lerp(acidity, now.acidity, live);
      }
      const wet = indicator(Math.min(1, acidity)), front = indicator(Math.min(1.2, acidity + 0.2));
      solid.push(wet);
      const ink = new Uint32Array(deep);
      for (let d = 0; d < deep; d++) ink[d] = between(...front, wet, (d / FINE / soak) ** (1 / 1.6));
      inks.push(ink);

      const edge = edges[i], count = heights.length - 1, shift = i % 2 ? 0 : across >> 1;
      for (let x = 0; x < across; x++) {
        const u = ((x + shift) % across) / across, at = u * count, k = Math.floor(at);
        edge[x] = (row * STEP + 66 - REACH * lerp(heights[k], heights[k + 1], at - k) - 20 * fibre(u)) * unit;
      }
    }

    const last = solid.map(bits);
    for (let x = 0; x < across; x++) {
      const line = x * tall;
      for (let i = 0; i <= this.rows; i++) {
        const edge = edges[i], next = i < this.rows ? edges[i + 1][x] : tall, top = edge[x];
        if (next <= 0 || top >= tall) continue;

        // On a steep slope the edge crosses several pixels of a column, so it is softened over as many.
        const slope = (edge[(x + 1) % across] - edge[(x + across - 1) % across]) / 2, soft = Math.sqrt(1 + slope * slope);
        const first = Math.max(0, Math.ceil(top - soft / 2)), end = Math.min(tall, Math.ceil(next) + 1), ink = inks[i];
        let y = first;
        for (const until = Math.min(end, top + soft / 2); y < until; y++) {
          const over = ink[Math.max(0, Math.min(deep - 1, ((y - top) * FINE) | 0))];
          pixels[line + y] = i ? between(over & 255, (over >> 8) & 255, (over >> 16) & 255, solid[i - 1], clamp(0.5 - (y - top) / soft)) : over;
        }
        for (const until = Math.min(end, Math.floor(top + soak)); y < until; y++) pixels[line + y] = ink[((y - top) * FINE) | 0];
        if (y < end) pixels.fill(last[i], line + y, line + end);
      }
    }

    this.tile.getContext('2d').putImageData(this.image, 0, 0);
    ctx.imageSmoothingEnabled = false;
    for (let x = 0; x < canvas.width; x += across) { ctx.setTransform(0, 1, 1, 0, x, 0); ctx.drawImage(this.tile, 0, 0); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
