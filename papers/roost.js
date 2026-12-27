// Roost's sky. While its clip plays a flock flies there, shaped by the drone's own spectrum: where a part of
// the sound is loud the flock swells and darkens, and where it is quiet it thins to a neck. Otherwise the
// birds roost on the page itself, along the parcel's folded flap. On the hanging sheet, which has nothing to
// roost on but a play button, most of them stay up instead, as still as a print.
//
// How the birds fly, turn and flinch is copied from Roost (ui/flock.js), with changes: the flock follows a
// line of any shape, it has as many birds as the sheet has room for, and there are ledges to sit on.

const TAU = 2 * Math.PI, BIRD = '#1d1512';
const PARTS = 10, STEPS = 160;          // how finely the shape is worked out along its length
const MOST = 6800, LOOSE = 0.13;        // birds, and how many more fly by themselves when there is hiss
const FADES = 0.7, SLOWS = 0.45;        // seconds, once the clip stops: to come down, and to come to a stop
const PRINT = [0.42, 0.75, 0.3, 0.12, 0.5, 0.8, 0.55, 0.2, 0.34, 0.1];     // the flock's shape on the hanging sheet

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); };

/** Sines from a table, near enough for a bird and several times as fast. */
const WAVE = 4096, wave = Float32Array.from({ length: WAVE }, (_, i) => Math.sin((TAU * i) / WAVE)), PER_TURN = WAVE / TAU;
const sin = (a) => wave[(a * PER_TURN) & (WAVE - 1)];
const cos = (a) => wave[(a * PER_TURN + WAVE / 4) & (WAVE - 1)];

/** The same birds every time. */
function dice(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** They sit in crowds, with thinner places in between. */
const packed = (at) => 0.16 + 0.84 * (0.5 + 0.28 * Math.sin(9.1 * at + 0.6) + 0.22 * Math.sin(23.7 * at + 2.1)) ** 2;

/** A letter of the clip's flight, as steps from 0 to 51. */
const steps = (code) => (code > 96 ? code - 71 : code - 65);

export class RoostPaper {
  constructor(canvas) {
    this.canvas = canvas;
    this.pen = canvas.getContext('2d');
    this.time = 104;                    // a pose with a good sweep to it
    this.crowds = new Float32Array(PARTS);
    this.level = this.hiss = this.ducked = 0;
    this.settings = { focus: 0.5, motion: 0.55, distance: 0.42 };
    this.flinches = [];
    this.pace = 0;                      // how fast time goes by, from still to 1
    this.table = new Float32Array(513);
    for (const name of ['dense', 'upTo', 'thick', 'high', 'rolled', 'banked', 'lineX', 'lineY', 'outX', 'outY']) this[name] = new Float32Array(STEPS + 1);
    document.fonts?.ready.then(() => { if (this.width) this.resize(this.width, this.height, this.density); });    // the ledges move with the lettering
  }

  resize(width, height, density) {
    const scale = Math.min(2, density || 1);
    Object.assign(this, { width, height, density, scale });
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.lay();
    this.hatch();
    if (this.hangs && this.level === 0) { this.crowds.set(PRINT); this.level = 1; }
    // Twice, so that each faces the way it was going.
    this.time -= 0.05;
    this.place(-1);
    this.time += 0.05;
    this.place(1);
    this.draw();
  }

  /** The line the flock flies along, from its lowest part to its highest, and what there is to sit on. */
  lay() {
    const { width: w, height: h } = this, sheet = this.canvas.parentElement, origin = sheet.getBoundingClientRect();
    const boxOf = (element) => { const b = element.getBoundingClientRect(); return { left: b.left - origin.left, right: b.right - origin.left, top: b.top - origin.top, bottom: b.bottom - origin.top }; };
    const parcel = sheet.querySelector('.parcel'), button = sheet.querySelector(':scope > .play');
    this.ledges = [{ from: [0, h], to: [w, h], deep: w > 300 ? 15 : 9 }];
    this.behind = null;
    this.hangs = !parcel;
    this.upright = false;
    let points;

    if (parcel) {
      const box = boxOf(parcel), flap = parseFloat(getComputedStyle(parcel, '::before').height), middle = (box.left + box.right) / 2, ridge = box.top - flap;
      this.ledges.push({ from: [box.left, box.top], to: [middle, ridge], deep: 0 }, { from: [middle, ridge], to: [box.right, box.top], deep: 0 });
      this.behind = box;
      this.size = 1.45;
      if (box.left > 50) {
        // Round the parcel: up one side, over the flap and down the other.
        const reach = middle - 0.3 * box.left, low = mix(box.top, box.bottom, 0.52), rise = low - 0.42 * ridge;
        const corner = (v) => Math.sign(v) * Math.abs(v) ** 0.45;
        points = Array.from({ length: 400 }, (_, i) => { const a = Math.PI * (i / 399); return [middle - reach * corner(Math.cos(a)), low - rise * corner(Math.sin(a))]; });
        this.across = Math.min(330, 2.3 * box.left);
      } else {
        // On a phone there is only room below it.
        const top = box.bottom + 0.35 * flap;
        points = [[0.035 * w, mix(top, h, 0.5)], [0.965 * w, mix(top, h, 0.5)]];
        this.across = h - top;
        this.size = 1.1;
      }
    } else {
      this.size = 1.1;
      if (button) { const box = boxOf(button); this.ledges.push({ from: [box.left, box.top], to: [box.right, box.top], deep: 0 }); }
      const seen = parseFloat(getComputedStyle(sheet).getPropertyValue('--covered')) || 0, upright = h > w && !seen;   // on a phone the other sheets hang in front
      points = upright ? [[0.5 * w, 0.95 * h], [0.5 * w, 0.05 * h]] : [[0.035 * w, h * (seen + 0.5 * (1 - seen))], [0.965 * w, h * (seen + 0.5 * (1 - seen))]];
      this.upright = upright;
      this.across = upright ? 1.3 * w : 1.15 * h * (1 - seen);
    }

    // Even steps along the line, each with the way out from it.
    const far = [0];
    for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    this.long = far.at(-1);
    for (let step = 0, i = 1; step <= STEPS; step++) {
      const at = (step / STEPS) * this.long;
      while (i < points.length - 1 && far[i] < at) i++;
      const [a, b] = [points[i - 1], points[i]], k = (at - far[i - 1]) / (far[i] - far[i - 1] || 1);
      this.lineX[step] = mix(a[0], b[0], k);
      this.lineY[step] = mix(a[1], b[1], k);
    }
    for (let step = 0; step <= STEPS; step++) {
      const a = Math.max(0, step - 5), b = Math.min(STEPS, step + 5), x = this.lineX[b] - this.lineX[a], y = this.lineY[b] - this.lineY[a], length = Math.hypot(x, y) || 1;
      this.outX[step] = -y / length;
      this.outY[step] = x / length;
    }
  }

  /** Every bird: its place in the flock, and its place on a ledge. */
  hatch() {
    const flock = Math.round(Math.min(MOST, ((this.hangs ? 0.028 : 0.021) * this.long * this.across) / this.size ** 1.5)), count = Math.round(flock * (1 + LOOSE)), roll = dice(7);
    this.flock = flock;
    this.count = count;
    for (const name of ['along', 'angle', 'radius', 'own', 'rate', 'perch', 'seatX', 'seatY', 'x', 'y', 'ahead', 'aside', 'up', 'near']) this[name] = new Float32Array(count);
    this.shown = new Uint8Array(count);

    // Seats that can be seen, shoulder to shoulder where it is crowded. Everyone else is out of sight behind.
    const seats = [], apart = 3.6 * this.size;
    for (const { from, to, deep } of this.ledges) {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]), row = Math.floor((length - 6) / apart);
      for (let i = 0; i < row; i++) {
        const k = (4 + (i + 0.3 * roll()) * apart) / length, crowded = packed((from[0] + k * (to[0] - from[0])) / this.width + 0.7 * seats.length / 4000);
        if (roll() > 0.25 + 0.9 * crowded) continue;
        const x = mix(from[0], to[0], k), y = mix(from[1], to[1], k);
        seats.push([x, y]);
        for (let more = deep * crowded; more > 3 && roll() < 0.75; more -= 3) seats.push([x + 3 * (roll() - 0.5), y - more * roll()]);
      }
    }
    for (let i = seats.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]]; }

    for (let i = 0; i < count; i++) {
      this.along[i] = i < flock ? (i + roll()) / flock : roll();
      // Half of them fly close together in a ribbon that winds through the others, over and under. The
      // ribbon is what darkens. The others are the pale cloud round it.
      const ribbon = i < flock && roll() < 0.56, spread = roll() + roll() + roll() - 1.5;
      this.angle[i] = ribbon ? 0.62 * spread : roll() * TAU;
      this.radius[i] = ribbon ? 0.5 + 0.34 * (roll() + roll() - 1) : Math.sqrt(roll()) * (0.86 + 0.42 * roll() ** 4);
      this.own[i] = roll() * TAU;
      this.rate[i] = 0.7 + 0.9 * roll();
      this.perch[i] = roll();
      this.ahead[i] = 1;
      const { from, to } = this.ledges[Math.floor(roll() * this.ledges.length)], k = roll();
      this.seatX[i] = mix(from[0], to[0], k);
      this.seatY[i] = mix(from[1], to[1], k) + 12;
    }
    // A few seats go to birds that only fly when there is hiss, so the ledges are never quite empty.
    seats.forEach(([x, y], i) => {
      const bird = roll() < 0.16 ? flock + Math.floor(roll() * (count - flock)) : Math.floor(roll() * flock);
      if (i < count) { this.seatX[bird] = x; this.seatY[bird] = y; this.shown[bird] = 1; }
    });
  }

  play(clip, seconds, dt) {
    this.pace = 1;
    const at = clamp(seconds * clip.rows, 0, clip.flight.length / (PARTS + 1) - 1.001), row = Math.floor(at), k = at - row;
    const read = (i) => mix(steps(clip.flight.charCodeAt(row * (PARTS + 1) + i)), steps(clip.flight.charCodeAt((row + 1) * (PARTS + 1) + i)), k);
    const near = this.level < 0.01 ? 1 : 1 - Math.exp(-dt / 0.35), level = read(PARTS) / 51;
    for (let i = 0; i < PARTS; i++) this.crowds[i] += near * (clamp((read(i) - 1) / 50) ** 2 - this.crowds[i]);
    this.level += (1 - Math.exp(-dt / 0.5)) * (level - this.level);
    this.hiss += (1 - Math.exp(-dt / 0.35)) * (level * clip.hiss - this.hiss);
    this.settings = clip;

    // On every beat, as in the clip: it comes down at once, and lets go slowly.
    const beat = clip.from + (seconds * clip.bpm) / 60, since = ((beat - Math.floor(beat)) * 60) / clip.bpm / clip.duckLength;
    const ducked = level > 0 && clip.duck > 0 ? (since < 0.3 ? 1 : since < 1 ? 0.5 + 0.5 * Math.cos((Math.PI * (since - 0.3)) / 0.7) : 0) : 0;
    if (ducked > this.ducked + 0.12) this.flinches.push({ at: this.time, size: Math.min(1, 2.5 * clip.duck) });
    this.ducked = ducked;
    this.move(dt);
  }

  /** Brings them all down to roost, or to a stop. @returns whether there is more to do */
  rest(dt) {
    if (this.pace === 0) return false;
    if (this.hangs) {
      this.pace = this.pace < 0.02 ? 0 : this.pace * Math.exp(-dt / SLOWS);
      this.level += (1 - Math.exp(-dt / FADES)) * (1 - this.level);
      this.hiss *= Math.exp(-dt / FADES);
      this.move(dt * this.pace);
      return true;
    }
    if (this.level === 0 && this.hiss === 0 && this.aloft === 0) { this.pace = 0; return false; }
    for (const name of ['level', 'hiss']) { this[name] *= Math.exp(-dt / FADES); if (this[name] < 0.003) this[name] = 0; }
    this.ducked = 0;
    this.move(dt);
    return true;
  }

  move(dt) {
    this.time += dt;
    this.flinches = this.flinches.filter(({ at }) => this.time - at < 1.6);
    this.place(dt);
    this.draw();
  }

  /** The flock's own drifting: how far the stream has carried a bird by now. It turns back now and then. */
  carried(t) { return 0.2 * sin(0.19 * t) + 0.12 * sin(0.117 * t + 1.3) + 0.05 * sin(0.43 * t + 4.0); }

  /** Works out where every bird is. */
  place(dt = 0) {
    const { width: w, height: h, time: t, settings: k, across, crowds, dense, upTo, thick, high, rolled, lineX, lineY, outX, outY, flock, count } = this;

    // Where along its length the flock is: a hump for each part, narrower with more focus.
    const narrow = mix(0.92, 0.4, k.focus);
    let most = 1e-6;
    for (let step = 0; step <= STEPS; step++) {
      const at = (step / STEPS) * (PARTS + 1) - 1;
      let d = 0;
      for (let i = 0; i < PARTS; i++) d += crowds[i] * Math.exp(-0.5 * ((at - i) / narrow) ** 2);
      dense[step] = d;
      upTo[step] = step === 0 ? 0 : upTo[step - 1] + 0.5 * (dense[step - 1] + d) + 1e-6;
      most = Math.max(most, d);
    }
    // Where along it each next share of the birds is.
    for (let q = 0, step = 0; q <= 512; q++) {
      const wanted = (q / 512) * upTo[STEPS];
      while (step < STEPS - 1 && upTo[step + 1] < wanted) step++;
      this.table[q] = step + clamp((wanted - upTo[step]) / Math.max(1e-9, upTo[step + 1] - upTo[step]));
    }
    // How thick the flock is at each place, how far off its line, and how far it has rolled.
    const sway = 0.25 + 0.95 * k.motion;
    for (let step = 0; step <= STEPS; step++) {
      const x = step / STEPS;
      thick[step] = across * (0.03 + 0.34 * (dense[step] / most) ** 0.62) * (1 - 0.16 * this.ducked);
      high[step] = across * sway * (0.11 * sin(3.1 * x + 0.23 * t) + 0.075 * sin(5.3 * x - 0.171 * t + 2.0) + 0.04 * sin(9.7 * x + 0.31 * t));
      rolled[step] = 0.21 * t + 7.5 * x + 1.4 * sin(0.13 * t + 4 * x);
    }

    const turns = dt > 0 ? 1 - Math.exp(-dt / 0.11) : 0, takesOff = dt < 0 ? 1 : 1 - Math.exp(-dt / 0.6);
    this.aloft = 0;
    for (let i = 0; i < count; i++) {
      const wanted = i < flock ? this.level : this.hiss > this.perch[i] * 0.55 + 0.004 ? 1 : 0;
      if (wanted < 0.002 && this.up[i] < 0.004) {
        this.up[i] = 0;
        this.x[i] = this.seatX[i];
        this.y[i] = this.seatY[i];
        continue;
      }
      const own = this.own[i], rate = this.rate[i];
      let x, y, near;
      if (i < flock) {
        const drift = this.carried(t - 2.6 * this.along[i]);
        let q = this.along[i] + drift + 0.012 * sin(0.5 * rate * t + own);
        q -= Math.floor(q);
        const entry = q * 512, next = entry | 0, at = mix(this.table[next], this.table[next + 1], entry - next);
        const step = Math.min(STEPS - 1, at | 0), part = at - step;
        const angle = this.angle[i] + mix(rolled[step], rolled[step + 1], part), wobble = 0.05 * sin(1.3 * rate * t + 3 * own);
        near = cos(angle);
        const off = mix(high[step], high[step + 1], part) + mix(thick[step], thick[step + 1], part) * (this.radius[i] * sin(angle) + wobble);
        const ox = mix(outX[step], outX[step + 1], part), oy = mix(outY[step], outY[step + 1], part), on = 0.1 * across * near * this.radius[i] + 1.6 * sin(rate * t * 1.7 + own);
        x = mix(lineX[step], lineX[step + 1], part) + ox * off + oy * on;
        y = mix(lineY[step], lineY[step + 1], part) + oy * off - ox * on;
      } else {
        const swim = t * 0.045 * rate, a = this.along[i] + 0.18 * sin(TAU * 0.35 * swim + own) + 0.09 * sin(3.1 * swim + 2 * own);
        near = sin(own + 0.12 * t);
        x = w * (0.5 + 0.56 * sin(Math.PI * (a - 0.5)));
        y = h * (0.5 + 0.44 * this.radius[i] * sin(this.angle[i] + 0.33 * swim * TAU));
      }

      // On its ledge until there is something to fly to. They go up one after another.
      const up = smooth(wanted * 1.6 - this.perch[i] * 0.6), flying = (this.up[i] += (i < flock ? 1 : takesOff) * (up - this.up[i]));
      x = mix(this.seatX[i], x, flying);
      y = mix(this.seatY[i], y, flying);

      // It turns towards where it is going.
      const dx = x - this.x[i], dy = y - this.y[i], moved = Math.sqrt(dx * dx + dy * dy);
      if (turns > 0 && moved > 0.003) {
        const ax = this.ahead[i] + turns * (dx / moved - this.ahead[i]), ay = this.aside[i] + turns * (dy / moved - this.aside[i]), length = Math.sqrt(ax * ax + ay * ay) || 1;
        this.ahead[i] = ax / length;
        this.aside[i] = ay / length;
      }
      this.x[i] = x;
      this.y[i] = y;
      this.near[i] = near;
      this.aloft++;
    }
  }

  draw() {
    const { pen, scale, width: w, height: h, time: t, banked, behind, upright } = this;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.clearRect(0, 0, w, h);
    pen.strokeStyle = BIRD;
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    const size = this.size * mix(1.16, 0.84, this.settings.distance);

    // A wave of birds showing their whole wings crosses the flock and darkens it. A flinch does so from the middle out.
    for (let step = 0; step <= STEPS; step++) {
      const across = step / STEPS, wave = sin(9 * across - 0.9 * t + 1.4 * sin(3 * across + 0.21 * t));
      let bank = 0.5 + 0.5 * wave * wave * wave;
      for (const { at, size: much } of this.flinches) {
        const since = t - at, off = Math.abs(across - 0.5) - 0.55 * since;
        bank += 0.9 * much * Math.exp(-1.8 * since) * Math.exp(-(off * off) / 0.006);
      }
      banked[step] = 0.6 + 0.75 * Math.min(bank, 1.7);
    }

    // Three depths: the far ones thin and pale, the near ones full.
    const depths = [new Path2D(), new Path2D(), new Path2D()], sitting = new Path2D();
    for (let i = 0; i < this.count; i++) {
      const x = this.x[i], y = this.y[i];
      if (this.up[i] < 0.004) {
        // Sitting: a body, and no wings.
        if (!this.shown[i]) continue;
        const lean = this.own[i] < Math.PI ? 1 : -1;
        sitting.moveTo(x - 0.5 * lean * size, y - 0.9 * size);
        sitting.lineTo(x + 0.5 * lean * size, y - 2.7 * size);
        continue;
      }
      if (behind && x > behind.left + 4 && x < behind.right - 4 && y > behind.top + 4 && y < behind.bottom - 4) continue;
      const near = this.near[i], reach = size * (1.35 + 0.5 * near) * banked[clamp((upright ? 1 - y / h : x / w) * STEPS, 0, STEPS) | 0];
      const flap = 0.42 + 0.34 * sin(9 * this.rate[i] * t + this.own[i]);
      const c = this.ahead[i], n = this.aside[i];
      // Two wings, swept back from the way it is going.
      const back = -reach * 0.55 * flap, out = reach * (0.5 + 0.5 * (1 - flap));
      const path = depths[near < -0.35 ? 0 : near < 0.35 ? 1 : 2];
      path.moveTo(x + c * back - n * out, y + n * back + c * out);
      path.lineTo(x + c * reach * 0.35, y + n * reach * 0.35);
      path.lineTo(x + c * back + n * out, y + n * back - c * out);
    }
    [[0.5, 0.7], [0.75, 0.9], [1, 1.1]].forEach(([alpha, thick], i) => {
      pen.globalAlpha = alpha;
      pen.lineWidth = thick * size;
      pen.stroke(depths[i]);
    });
    pen.lineWidth = 1.9 * size;
    pen.stroke(sitting);
  }
}
