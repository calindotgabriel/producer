// Drumlin's paper: the hills from its window, nine rows to a sheet, one row for each drum. While a
// clip plays, a drum's row comes up when it is hit and wears down again until the next one.
// The hills and their light are drawn as in Drumlin's ui/relief.js. Because a hill's slope grows in
// step with its height, the slopes are worked out once and only scaled after that.

const LAND = [138, 99, 153], LIT = [236, 233, 191], SHADE = [56, 32, 74];

const COLUMNS = 624, ROW = 48, DRUMS = 9, ROWS = DRUMS * ROW;
const APART = 208, DROP = APART / 2;     // columns from hill to hill, and from one row to the next
const RADIUS = 20, TAIL = 104, ROUGH = 0.3;
const QUIETEST = 0.34, WEARS = 1.5;      // height left while a drum waits, and seconds to get there
const LEAST = 0.36;                      // seconds between two jumps of a row, so nothing ever flickers

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (t) => { const k = clamp(t); return k * k * (3 - 2 * k); };
const wrap = (v, by) => ((v % by) + by) % by;

const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Smooth bumps of about this size, -1..1. They repeat across, and half a repeat along going down. */
function lumps(sizeX, sizeY, seed) {
  const out = new Float32Array(COLUMNS * ROWS), across = Math.round(COLUMNS / sizeX), down = Math.round(ROWS / sizeY);
  const line = (x, j) => {
    if (j === down) { j = 0; x += DROP; }
    const u = (x / COLUMNS) * across + 7 * hash(j, seed * 31 + 5), i = Math.floor(u), t = ease(u - i);
    const at = (m) => hash((m % across) + seed * 977, j + seed * 131);
    return at(i) * (1 - t) + at(i + 1) * t;
  };
  for (let y = 0; y < ROWS; y++) {
    const v = (y / ROWS) * down, j = Math.floor(v), t = ease(v - j);
    for (let x = 0; x < COLUMNS; x++) out[y * COLUMNS + x] = 2 * (line(x, j) * (1 - t) + line(x, j + 1) * t) - 1;
  }
  return out;
}

/** The slope of a height map towards the sun, which is low and to the upper left. */
function slopes(height, acrossBy, downBy) {
  const out = new Float32Array(COLUMNS * ROWS);
  const at = (x, y) => {
    if (y < 0) { y += ROWS; x -= DROP; } else if (y >= ROWS) { y -= ROWS; x += DROP; }
    return height[y * COLUMNS + wrap(x, COLUMNS)];
  };
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLUMNS; x++)
      out[y * COLUMNS + x] = acrossBy * (at(x + 1, y) - at(x - 1, y)) + downBy * (at(x, y + 1) - at(x, y - 1));
  return out;
}

let shared;
function prepare() {
  if (shared) return shared;

  const swell = slopes(lumps(208, 58, 1), 10.35, 2.4), grit = 0.35 + 2.6 * ROUGH;
  const long = lumps(70, 5, 2), short = lumps(13, 2.2, 3);
  const grain = slopes(long.map((v, i) => 0.6 * v + 0.42 * short[i]), 0.575 * grit, 0.088 * grit);
  const ground = swell.map((v, i) => v + grain[i]);

  // One hill at full height: a blunt front and a long tail.
  const height = new Float32Array(COLUMNS * ROWS), front = RADIUS * 0.8;
  for (let row = 0; row < DRUMS; row++)
    for (let hill = 0; hill < COLUMNS / APART; hill++)
      for (let u = 0.5; u < front + TAIL; u++) {
        const rising = u < front, t = rising ? 1 - u / front : (u - front) / TAIL;
        const ridge = 0.78 * RADIUS * Math.cos(0.5 * Math.PI * t) ** (rising ? 1.15 : 1.7);
        const half = RADIUS * (rising ? Math.sqrt(1 - t * t) : 1 - 0.88 * t ** 1.45);
        for (let j = -ROW / 2; j < ROW / 2; j++) {
          const v = (j + 0.5) / half, side = 1 - v * v;
          if (side > 0) height[((row + 0.5) * ROW + j) * COLUMNS + wrap(Math.floor(u) + 40 + hill * APART + (row % 2) * DROP, COLUMNS)] = ridge * side;
        }
      }

  // The colour of every slope, from deepest shade through level ground to full sun.
  const colours = Uint32Array.from({ length: 4000 }, (_, i) => {
    const slope = (i + 0.5) / 400 - 5, light = slope / Math.sqrt(0.55 + slope * slope), to = light < 0 ? SHADE : LIT;
    const [r, g, b] = LAND.map((v, c) => Math.round(v + (to[c] - v) * Math.abs(light)));
    return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  });
  return (shared = { ground, hills: slopes(height, 0.575, 0.4), colours });
}

/** How high a row stands this long after its drum was hit. It overshoots a little as it comes up. */
function standing(age, from) {
  if (age < 0.085) return from + (1.3 - from) * ease(age / 0.085);
  const settled = 1 + 0.3 * (1 - ease((age - 0.085) / 0.18));
  return settled - (1 - QUIETEST) * ease((age - 0.2) / WEARS);
}

export class DrumlinPaper {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sheet = document.createElement('canvas');
    this.sheet.width = COLUMNS; this.sheet.height = ROWS;
    this.sheetInk = this.sheet.getContext('2d', { alpha: false });
    this.image = this.sheetInk.createImageData(COLUMNS, ROWS);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.drums = Array.from({ length: DRUMS }, () => ({ height: 1, shown: -1, from: 1, hit: null }));
  }

  resize(width, height) {
    const scale = width > 300 ? 1 : 0.62;
    this.canvas.width = Math.ceil(width / scale);
    this.canvas.height = Math.ceil(height / scale);
    this.canvas.style.width = `${this.canvas.width * scale}px`;
    this.canvas.style.height = `${this.canvas.height * scale}px`;
    this.draw(true);
  }

  play(clip, seconds, dt) {
    const beat = 60 / clip.bpm, now = seconds / beat, last = clip.beats * clip.loops;
    this.drums.forEach((drum, i) => {
      const beats = clip.hits[i];
      const hit = beats && now < last + 4 ? latest(beats, Math.min(now, last - 1e-6), clip.beats) : null;
      if (hit !== null) {
        if (hit !== drum.hit && (drum.hit === null || hit < drum.hit || (hit - drum.hit) * beat >= LEAST)) { drum.hit = hit; drum.from = drum.height; }
        drum.height = standing((now - drum.hit) * beat, drum.from);
      } else {
        drum.height += (QUIETEST - drum.height) * Math.min(1, dt / 0.35);
      }
    });
    this.resting = 0;
    this.draw();
  }

  /** Every row comes back up to where it stands at rest. @returns whether there is more to do */
  rest(dt) {
    const from = this.drums.some((d) => d.height !== 1);
    if (!from) return false;
    for (const drum of this.drums) {
      drum.hit = null;
      drum.height += (1 - drum.height) * Math.min(1, dt / 0.25);
      if (Math.abs(drum.height - 1) < 0.004) drum.height = 1;
    }
    this.draw();
    return true;
  }

  draw(everything = false) {
    const { ground, hills, colours } = prepare(), { pixels, canvas, ctx, sheet } = this;
    let changed = everything;
    this.drums.forEach((drum, row) => {
      if (Math.abs(drum.height - drum.shown) < 0.006) return;
      drum.shown = drum.height; changed = true;
      for (let i = row * ROW * COLUMNS, end = i + ROW * COLUMNS; i < end; i++) {
        const at = ((ground[i] + drum.height * hills[i] + 5) * 400) | 0;
        pixels[i] = colours[at < 0 ? 0 : at > 3999 ? 3999 : at];
      }
    });
    if (!changed) return;
    this.sheetInk.putImageData(this.image, 0, 0);
    for (let y = 0, sheets = 0; y < canvas.height; y += ROWS, sheets++)
      for (let x = -((sheets * DROP) % COLUMNS); x < canvas.width; x += COLUMNS) ctx.drawImage(sheet, x, y);
  }
}

/** The beat of a drum's last hit up to now, counting on through the loops. */
function latest(beats, now, length) {
  for (let loop = Math.floor(now / length); loop >= 0; loop--)
    for (let i = beats.length - 1; i >= 0; i--) if (loop * length + beats[i] <= now) return loop * length + beats[i];
  return null;
}
