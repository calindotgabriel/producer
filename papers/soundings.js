// Soundings's paper: the echo sounder chart from its window. A chord marks the surface and its
// echoes sink below it, further down for later. At rest the chords are evenly spaced. While a clip
// plays, the paper runs and prints that clip's own chords; it keeps what was printed afterwards.

import { Chart, ping, ROWS, COLUMNS_PER_SECOND } from './chart.js';

const DROP = 24;                        // columns between one strip and the next, for a half-drop repeat
const STRIP = 126, TOP = 8;             // rows of the chart that one strip shows
const EVERY = 1;                        // seconds between chords at rest
const EVEN = { cutoff: 0.4, env: 0.34, attack: 0.42, decay: 0.44, wear: 0.24, echo: 0.62, feedback: 0.66, tone: 0.48, reverb: 0.42, size: 0.6 };

const hzOf = ({ cutoff, env }) => Math.min(18000, Math.max(25, 60 * 200 ** cutoff * 2 ** (6 * env)));

export class SoundingsPaper {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sheet = document.createElement('canvas');
    this.now = 0;                       // the paper's own clock, which only runs while something plays
    this.chords = [];
    this.wear = EVEN.wear;
  }

  resize(width, height) {
    const dot = width > 300 ? 3 : 2;
    this.canvas.width = Math.ceil(width / dot);
    this.canvas.height = Math.ceil(height / dot);
    this.canvas.style.width = `${this.canvas.width * dot}px`;
    this.canvas.style.height = `${this.canvas.height * dot}px`;

    const columns = this.canvas.width + DROP;
    this.sheet.width = columns; this.sheet.height = ROWS;
    this.image = this.sheet.getContext('2d').createImageData(columns, ROWS);
    this.chart = new Chart(this.image);

    // Evenly spaced chords, as far back as the sheet now goes.
    this.back = columns / COLUMNS_PER_SECOND + 1;
    for (let at = (this.chords[0]?.at ?? this.now + 0.45 * EVERY) - EVERY; at > this.now - this.back; at -= EVERY)
      this.chords.unshift({ ...ping({ at, notes: [48, 55, 58, 62, 65], level: 1, hz: 900 }, EVEN), echo: 0.42, whole: true });
    this.draw();
  }

  play(clip, seconds, dt) {
    if (clip !== this.clip || seconds < this.seconds) {
      this.clip = clip; this.seconds = seconds;
      this.next = clip.chords.filter((c) => c.at < seconds).length;
    }
    this.now += Math.min(0.25, Math.max(0, seconds - this.seconds));
    this.seconds = seconds;
    for (; clip.chords[this.next]?.at <= seconds; this.next++) {
      const { at, notes, level, settings } = clip.chords[this.next];
      this.chords.push({ ...ping({ at: this.now - (seconds - at), notes, level, hz: hzOf(settings) }, settings), echo: clip.echo });
      this.wear = settings.wear;
    }
    this.chords = this.chords.filter((c) => c.at > this.now - this.back - 2);
    this.draw();
  }

  rest() { return false; }

  draw() {
    const { ctx, canvas, sheet } = this;
    this.chart.draw(this.chords, this.now, this.wear, TOP + STRIP);
    sheet.getContext('2d').putImageData(this.image, 0, 0);
    for (let y = 0, strip = 0; y < canvas.height; y += STRIP, strip++)
      ctx.drawImage(sheet, strip % 2 ? 0 : DROP, TOP, canvas.width, STRIP, 0, y, canvas.width, STRIP);
  }
}
