// Baize's cloth, the one wrapping here that isn't paper. It hangs in folds, and a fold is one wave of the
// note: the lower the note, the broader the folds. A loud note hangs deep, and the kick pulls it all flat.
//
// The springs, the shape of a fold and its light are copied from Baize (ui/cloth.js), with changes: the
// cloth can have any size, it moves with a clip's notes, and what lies behind it shows below its hem.

const TAU = 2 * Math.PI, PHASES = 512, WINDOW = 860;
const REST = 0.34, IDLE = 0.72;         // how deep it hangs between notes, and while nothing plays
const IDLE_HZ = 49;
const SHADE = [14, 30, 92], CLOTH = [41, 84, 196], LIGHT = [128, 160, 246], EDGE = '#3f6bdc';

/** A weight on a spring: follows where it is pulled, and swings past it. */
class Spring {
  constructor(at, perSecond, damping) { Object.assign(this, { at, speed: 0, w: TAU * perSecond, damping }); }
  tick(dt, target) {
    for (let left = dt; left > 1e-6;) {
      const step = Math.min(left, 0.004);
      this.speed += step * (this.w * this.w * (target - this.at) - 2 * this.damping * this.w * this.speed);
      this.at += step * this.speed;
      left -= step;
    }
  }
  isStill(target) { return Math.abs(this.at - target) < 0.002 && Math.abs(this.speed) < 0.01; }
}

const hzOf = (key) => 440 * 2 ** ((key - 69) / 12);

/** One fold, all the way round: how far it stands out, and how steeply it goes there. */
function foldShape(hz, warmth, toneHz) {
  const out = new Float32Array(PHASES), slope = new Float32Array(PHASES), weights = [];
  let sum = 0;
  for (let k = 2; k <= 14 && k * hz < 1200; k++) {
    const away = Math.log2((k * hz) / toneHz), w = Math.exp(-0.5 * (away / (away < 0 ? 0.9 : 0.6)) ** 2);
    weights.push([k, w]);
    sum += (k * w) ** 2;
  }
  const pressed = 1.25 * warmth ** 1.2 / Math.sqrt(sum || 1);
  for (let i = 0; i < PHASES; i++) {
    const a = (TAU * i) / PHASES;
    let o = Math.sin(a), s = Math.cos(a);
    for (const [k, w] of weights) { o += pressed * w * Math.sin(k * a); s += pressed * k * w * Math.cos(k * a); }
    out[i] = o; slope[i] = s;
  }
  return { out, slope };
}

/** 256 blues, from the bottom of a fold to where it catches the light. */
const colours = Uint32Array.from({ length: 256 }, (_, i) => {
  const v = i / 255, [a, from, b, to] = v < 0.56 ? [0, SHADE, 0.56, CLOTH] : [0.56, CLOTH, 1, LIGHT], t = (v - a) / (b - a);
  const [r, g, bl] = from.map((c, j) => Math.round(c + t * (to[j] - c)));
  return (255 << 24) | (bl << 16) | (g << 8) | r;
});

/** The fuzz of the wool. It also hides the steps between shades. */
let napTile = null;
function nap() {
  if (napTile) return napTile;
  const size = 256, ctx = (napTile = Object.assign(document.createElement('canvas'), { width: size, height: size })).getContext('2d');
  const image = ctx.createImageData(size, size), pixels = new Uint32Array(image.data.buffer);
  let seed = 7;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    const v = (seed >>> 16) & 255;
    pixels[i] = ((v >> 4) << 24) | (v & 1 ? 0xffc8a0 : 0x300a04);
  }
  ctx.putImageData(image, 0, 0);
  return napTile;
}

export class BaizePaper {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.small = document.createElement('canvas');
    this.row = new Uint32Array(PHASES);
    this.hz = IDLE_HZ; this.level = 0;
    this.depth = new Spring(IDLE, 4.2, 0.36);
    this.sway = new Spring(0, 0.9, 0.22);
    this.side = 1; this.note = null;
    this.warmth = 0.5; this.toneHz = 200;
  }

  resize(width, height, density) {
    const scale = Math.min(2, density || 1);
    Object.assign(this, { width, height, scale });
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    // Folds run downwards, so it takes far fewer rows than columns.
    this.small.width = Math.max(2, width);
    this.small.height = Math.max(2, Math.round(height / 4));
    this.image = this.small.getContext('2d').createImageData(this.small.width, this.small.height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.nap = this.ctx.createPattern(nap(), 'repeat');
    this.below = getComputedStyle(this.canvas).getPropertyValue('--below').trim();
    // A fold is about 105 pixels wide at the low G, and narrower on a narrow sheet so that a few still fit.
    this.seconds = width / (IDLE_HZ * (width > 600 ? 105 : Math.max(40, Math.min(92, width / 3.2))));
    this.draw();
  }

  /** Each time in a clip is how long it takes to come within 5% of where it is going, as on the knobs. */
  play(clip, seconds, dt) {
    const beat = (seconds * clip.bpm) / 60, beatLength = 60 / clip.bpm, plays = beat < clip.until;
    const at = beat % clip.beats, turn = beat - at;
    const note = plays ? clip.notes.findLast(([from, , length]) => at >= from && at < from + length) ?? null : null;
    const start = note && turn + note[0], since = note ? (beat - start) * beatLength : 0;

    // A note that starts while the last one still sounds slides there. Any other starts on its own pitch.
    if (note && start !== this.note) {
      if (this.note === null) { this.hz = hzOf(note[1]); this.sway.speed += 1.5 * this.side; this.side = -this.side; this.began = start; }
      this.note = start;
    } else if (!note) this.note = null;
    if (note) this.hz *= (hzOf(note[1]) / this.hz) ** (1 - Math.exp((-3 * dt) / clip.slide));

    const held = note ? (beat - this.began) * beatLength : 0;
    const wanted = note ? clip.sustain + (1 - clip.sustain) * Math.exp((-3 * held) / clip.decay) : 0;
    this.level += (1 - Math.exp((-3 * dt) / (note ? 0.05 : clip.release))) * (wanted - this.level);

    // It lets go for the first third of the duck, then comes back as smoothly as the sound does.
    let ducked = 0;
    const kick = plays ? clip.kicks?.findLast((k) => k <= beat % clip.kickBeats) : undefined;
    if (kick !== undefined) {
      const back = (((beat % clip.kickBeats) - kick) * beatLength) / clip.duckLength;
      ducked = back < 0.3 ? 1 : back < 1 ? 0.5 + 0.5 * Math.cos((Math.PI * (back - 0.3)) / 0.7) : 0;
    }

    this.warmth = clip.warmth; this.toneHz = clip.toneHz;
    this.idle = false;
    this.depth.tick(dt, (REST + 0.76 * this.level) * (1 - 0.9 * ducked));
    this.sway.tick(dt, 0);
    this.draw();
  }

  /** Swings back to how it hangs while nothing plays. @returns whether there is more to do */
  rest(dt) {
    if (this.idle !== false) return false;
    this.level = 0; this.note = null;
    this.depth.tick(dt, IDLE);
    this.sway.tick(dt, 0);
    this.hz += (IDLE_HZ - this.hz) * Math.min(1, dt / 0.25);
    this.idle = this.depth.isStill(IDLE) && this.sway.isStill(0) && Math.abs(this.hz - IDLE_HZ) < 0.02;
    this.draw();
    return !this.idle;
  }

  /** Where in its fold the cloth is: x across in pixels, y down from 0 to 1. */
  phase(x, y) {
    const u = x / WINDOW, loose = 0.2 + 0.8 * y ** 1.4;
    return this.folds * (x / this.width - 0.5) + 0.25 + loose * (0.075 * Math.sin(TAU * (0.9 * u + 0.13)) + 0.045 * Math.sin(TAU * (2.3 * u + 0.4) + 1.6 * y) + 0.10 * y * this.sway.at);
  }

  draw() {
    const { canvas, ctx, small, pixels, row, height, width } = this, W = small.width, H = small.height;
    const { out, slope } = foldShape(this.hz, this.warmth, this.toneHz), deep = Math.max(0, this.depth.at);
    this.folds = this.hz * this.seconds;

    // Light comes from the upper left. Baize is matt, so it only gets lighter as it turns that way.
    const lx = -0.62, ly = -0.2, lz = 0.76;
    for (let j = 0, i = 0; j < H; j++) {
      const y = j / (H - 1), d = deep * (0.62 + 0.38 * y ** 0.8), steep = 1.25 * d, hollow = 0.10 * d;
      const fall = 0.05 - 0.08 * y - 0.22 * Math.exp(-(y * height) / 11);         // what it hangs from throws a little shade

      // All the folds in a row look alike, so one is shaded and the rest are copies.
      for (let at = 0; at < PHASES; at++) {
        const s = steep * slope[at], lit = (-s * lx + -0.12 * ly + lz) / Math.sqrt(1.0144 + s * s);
        const v = 0.13 + 0.58 * lit + hollow * out[at] + fall;
        row[at] = colours[v <= 0 ? 0 : v >= 1 ? 255 : (v * 255) | 0];
      }
      // Eight columns at a time: between them the phase runs straight, as near as can be seen.
      let from = this.phase(0, y) + 64;
      for (let c = 0; c < W; c += 8) {
        const to = this.phase(((c + 8) / W) * width, y) + 64, each = ((to - from) / 8) * PHASES;
        for (let p = from * PHASES, end = Math.min(W, c + 8), x = c; x < end; x++, p += each) pixels[i++] = row[p & (PHASES - 1)];
        from = to;
      }
    }
    small.getContext('2d').putImageData(this.image, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
    ctx.fillStyle = this.nap;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // The hem. What stands out towards us hangs a little lower to the eye, and its cut edge catches the light.
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    const most = width > 300 ? 15 : 8, base = height - 1.35 * most - 2, reach = most * Math.min(1.25, deep), hem = new Path2D();
    for (let x = -2; x <= width + 2; x += 2) {
      const p = this.phase(x, 1);
      hem.lineTo(x, base + reach * out[((p - Math.floor(p)) * PHASES) | 0]);
    }
    const below = new Path2D(hem);
    below.lineTo(width + 2, height + 9);
    below.lineTo(-2, height + 9);
    ctx.fillStyle = this.below;
    ctx.fill(below);
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke(hem);
  }
}
