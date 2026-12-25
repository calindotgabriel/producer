// Copied from Soundings (ui/chart.js and ui/units.js), with one change: a chart can have any width,
// and there can be more than one of them.
//
// The echo sounder chart. A chord marks the surface, and its echoes show up below it one by one,
// at the depth their delay puts them: further down is later. Reverb is the haze that sinks from
// them. Nothing here touches the page.

// The same formulas as the plug-in's own.
const envToOctaves = (k) => 6 * k;
const attackToMs = (k) => 400 ** k;
const decayToMs = (k) => 40 * 100 ** k;
const toneToHz = (k) => 400 * 22.5 ** k;
const toneToLowHz = (k) => 50 * 6 ** k;
const sizeToSeconds = (k) => 0.8 * 12.5 ** k;

const HIGHEST_FEEDBACK = 0.99;

function passAt(hz, bottom, top) {
  const r = hz / top, h = hz / bottom;
  return h / Math.sqrt((1 + h * h) * (1 + r ** 4));
}

/** How much of a small sound at this pitch survives the echo's filters, once. */
function keptAt(hz, tone, wear) {
  const bottom = toneToLowHz(tone), top = toneToHz(tone) * (1 - 0.55 * wear);
  return passAt(hz, bottom, top) / passAt(Math.cbrt((bottom * top * top) / Math.SQRT2), bottom, top);
}

/** What one repeat keeps of the one before it. */
const gainPerRepeat = (hz, feedback, tone, wear) => HIGHEST_FEEDBACK * feedback * keptAt(hz, tone, wear);

const WATER = '#12474B';
const RETURNS = ['#2B7B77', '#5AA893', '#B9CF86', '#F7DC62'];   // weak to strong

export const ROWS = 140;
export const COLUMNS_PER_SECOND = 48;
const SECONDS_DOWN = 2.4;             // from the surface to the bottom
const SURFACE_ROW = 13;
const ROWS_PER_SECOND = (ROWS - SURFACE_ROW) / SECONDS_DOWN;
const RANGE_DB = 44;                         // from the strongest colour down to bare water

const rowOf = (seconds) => SURFACE_ROW + seconds * ROWS_PER_SECOND;
const columnAt = (seconds) => Math.floor(seconds * COLUMNS_PER_SECOND);

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const strengthOf = (gain) => clamp(1 + (20 * Math.log10(Math.max(1e-6, gain))) / RANGE_DB);

/** A chord as it lands. What it was sent with stays with it, so an echo thrown on one chord
    leaves the others alone. */
export function ping({ at, notes, level, hz }, settings) {
  const mean = notes.reduce((a, b) => a + b, 0) / notes.length;
  const lowest = 440 * 2 ** ((mean - 69) / 12);

  // The echo's filters wear away the edges first, so the sound is followed in octaves: each has
  // half the power of the one below, up to where the chord's own filter closes.
  const octaves = Array.from({ length: 7 }, (_, i) => lowest * 2 ** i).map((f) => ({ hz: f, power: lowest / f / (1 + (f / hz) ** 8) }));
  const total = octaves.reduce((sum, o) => sum + o.power, 0);
  octaves.forEach((o) => { o.power *= level ** 2 / total; });

  return { at, notes, level, hz, mean, octaves, settings, marks: [{ seconds: 0, gain: level }] };
}

/** Adds the echoes that have sounded by now. Those already on the chart never change. */
function sink(chord, now, settings, echoSeconds) {
  const age = Math.min(now - chord.at, SECONDS_DOWN + 0.2);
  for (;;) {
    const last = chord.marks[chord.marks.length - 1], seconds = last.seconds + echoSeconds;
    if (seconds > age || last.gain < 1e-4) return;
    let power = 0;
    for (const octave of chord.octaves) {
      const kept = chord.marks.length === 1
        ? chord.settings.echo * keptAt(octave.hz, settings.tone, settings.wear)
        : gainPerRepeat(octave.hz, settings.feedback, settings.tone, settings.wear);
      power += octave.power *= kept ** 2;
    }
    chord.marks.push({ seconds, gain: Math.sqrt(power), room: echoSeconds * ROWS_PER_SECOND, dull: 1 - settings.tone });
  }
}

/** The paper's grain, 0..1. It is fixed, so it scrolls with the chart instead of fizzing. */
const GRAIN_COLUMNS = 512;
const specks = Float32Array.from({ length: GRAIN_COLUMNS * ROWS }, (_, i) => {
  let h = Math.imul(i, 374761393);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
});

const bits = (hex) => (0xff000000 | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0;
const WATER_BITS = bits(WATER), RETURN_BITS = RETURNS.map(bits);
const STEPS = [0.1, 0.3, 0.54, 0.78];

const bell = Float32Array.from({ length: 256 }, (_, i) => Math.exp(-((i / 100) ** 2)));   // e^-x² for x up to 2.55

function drawChord(ink, COLUMNS, chord, first, age) {
  const { attack, decay, env, reverb, size } = chord.settings;
  const rise = (attackToMs(attack) / 1000) * COLUMNS_PER_SECOND;
  const fall = clamp((decayToMs(decay) / 1000) * COLUMNS_PER_SECOND, 2.5, 42);
  const reach = Math.ceil(rise + fall * 2.2);
  if (first + reach < 0) return;

  const spread = Math.max(...chord.notes) - Math.min(...chord.notes);
  const lift = clamp((52 - chord.mean) * 0.25, -5, 5);
  const softness = 0.5 + 1.6 * clamp(Math.log2(5000 / chord.hz) / 6);
  const from = Math.max(0, -first), to = Math.min(reach, COLUMNS - first);

  // Haze: every sound so far keeps ringing, falling 60 dB over the reverb's size.
  if (reverb > 0.01) {
    const amount = 0.3 * reverb * Math.sqrt(reverb), perRow = 10 ** (-3 / (sizeToSeconds(size) * ROWS_PER_SECOND));
    const last = Math.min(ROWS - 1, Math.floor(rowOf(age) + lift));
    let ringing = 0, next = 0;
    for (let y = Math.round(SURFACE_ROW + lift); y <= last; y++) {
      while (next < chord.marks.length && rowOf(chord.marks[next].seconds) + lift <= y) ringing += chord.marks[next++].gain;
      const strength = strengthOf(ringing * amount) * 0.85;
      ringing *= perRow;
      if (strength < 0.03) continue;
      const wide = 100 / (fall * 0.9 + (y - SURFACE_ROW) * 0.09 + rise * 0.5);
      for (let i = from; i < to; i++) {
        const v = bell[Math.min(255, (Math.abs(i - rise * 0.6) * wide) | 0)];
        if (v < 0.03) continue;
        const at = y * COLUMNS + first + i;
        ink[at] += strength * v * (1 - ink[at]);
      }
    }
  }

  // Marks: as tall as the chord is wide, swelling as the filter opens and thinning as it closes.
  chord.marks.forEach((mark, k) => {
    const strength = strengthOf(mark.gain);
    if (strength < 0.05) return;

    const shown = k === 0 ? 1 : clamp((age - mark.seconds) / 0.09);
    const middle = rowOf(mark.seconds) + lift, room = (mark.room ?? 20) * 0.4;
    const blur = Math.min(softness + (0.12 + 0.4 * (mark.dull ?? 0)) * Math.min(k, 8), room * 0.8);
    const tallest = Math.min(1 + spread * 0.17, room);

    for (let i = from; i < to; i++) {
      const open = i < rise ? (i + 1) / (rise + 1) : Math.exp(-(i - rise) / fall);
      const loud = i < rise ? open : bell[Math.min(255, ((i - rise) / fall) * 74 | 0)];
      const half = tallest * (0.35 + (0.35 + 0.12 * envToOctaves(env)) * open);
      const v = strength * shown * loud;
      if (v < 0.02) continue;

      const top = Math.max(0, Math.ceil(middle - half - blur * 2)), bottom = Math.min(ROWS - 1, Math.floor(middle + half + blur * 2));
      for (let y = top; y <= bottom; y++) {
        const outside = Math.abs(y - middle) - half;
        const at = y * COLUMNS + first + i;
        ink[at] += (outside <= 0 ? v : v * bell[Math.min(255, (outside / blur) * 100 | 0)]) * (1 - ink[at]);
      }
    }
  });
}

export class Chart {
  constructor(image) {
    this.pixels = new Uint32Array(image.data.buffer);
    this.columns = image.width;
    this.strengths = new Float32Array(image.width * ROWS);
    this.paper = new Float32Array(image.width * ROWS);   // chords whose echoes have all arrived
    this.head = null;
    this.placed = new Set();
  }

  scroll(head) {
    const { paper, columns } = this, by = head - (this.head ?? head);
    this.head = head;
    if (by === 0) return;
    if (by < 0 || by >= columns) { paper.fill(0); return; }
    paper.copyWithin(0, by);
    for (let end = columns; end <= paper.length; end += columns) paper.fill(0, end - by, end);
  }

  /** @param chords from ping, each with its echo time; one that is whole has all its echoes already
      @param now   the time at the right-hand edge
      @param wear  0..1, how speckled the paper is
      @param end   the last row that shows: the ink thins out just above it */
  draw(chords, now, wear, end = ROWS) {
    const { pixels, strengths, paper, columns } = this, head = columnAt(now);
    const ageOf = (chord) => (chord.whole ? SECONDS_DOWN + 1 : now - chord.at);
    const place = (ink, chord, age) => drawChord(ink, columns, chord, columns - 1 - head + columnAt(chord.at), age);

    // Once its last echo is in, a chord never changes: it goes onto the paper, and is left alone.
    this.scroll(head);
    for (const chord of chords) {
      if (this.placed.has(chord)) continue;
      const age = ageOf(chord);
      sink(chord, chord.at + age, chord.settings, chord.echo);
      if (now - chord.at > SECONDS_DOWN + 0.2) { place(paper, chord, age); this.placed.add(chord); }
    }
    strengths.set(paper);
    for (const chord of chords) if (!this.placed.has(chord)) place(strengths, chord, ageOf(chord));
    for (const chord of this.placed) if (!chords.includes(chord)) this.placed.delete(chord);

    const grain = 0.1 + 0.24 * wear, dust = 1 - 0.012 * wear;
    for (let y = 0, at = 0; y < ROWS; y++) {
      const left = clamp((end - y) / 30);
      for (let x = 0; x < columns; x++, at++) {
        const s = specks[y * GRAIN_COLUMNS + ((head + x) & (GRAIN_COLUMNS - 1))];
        let v = strengths[at] * left;
        if (v > 0.03) v += (s - 0.5) * grain;
        if (s > dust && v < 0.12) v = 0.12;
        pixels[at] = v < STEPS[0] ? WATER_BITS : RETURN_BITS[v < STEPS[1] ? 0 : v < STEPS[2] ? 1 : v < STEPS[3] ? 2 : 3];
      }
    }
  }
}
