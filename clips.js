// What is played in each clip, taken from the code that rendered it. The papers follow these
// notes and the audio's own position, so nothing has to listen to the sound.

import { FLIGHTS } from './flights.js';

const beatsOf = (bpm, beats) => (beats * 60) / bpm;

// Litmus: one 16-step line, eight bars at 126 bpm, while the knobs move steadily.
const REST = null;
const plain = {}, accent = { accent: true }, slide = { slide: true };
const LINE = [
  plain, accent, slide, plain, REST, plain, { accent: true, slide: true }, plain,
  plain, REST, accent, slide, plain, accent, slide, accent,
];
const acid = (extra = {}) => ({
  step: beatsOf(126, 0.25), steps: 128, line: LINE,
  from: { cutoff: 0.05, resonance: 0.75, envMod: 0.45, decay: 0.35, accent: 0.7 },
  to: { cutoff: 0.75, resonance: 0.92, envMod: 0.6, decay: 0.35, accent: 0.7, ...extra },
});

// Drumlin: the beats each drum is hit on, over four bars that come round again. Drum 0 is the kick.

const TECHNO = { bpm: 125, beats: 16, loops: 4, hits: {
  0: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  1: [6.75, 13.5, 14.5],
  4: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.25, 7.5, 8.5, 9.5, 10.5, 11.5, 12.5, 13.5, 14.5, 15.25, 15.5],
  6: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75, 4, 4.25, 4.5, 4.75, 5, 5.25, 5.5, 5.75, 6, 6.25, 6.5, 6.75, 7, 7.25, 7.5, 7.75, 8, 8.25, 8.5, 8.75, 9, 9.25, 9.5, 9.75, 10, 10.25, 10.5, 10.75, 11, 11.25, 11.5, 11.75, 12, 12.25, 12.5, 12.75, 13, 13.25, 13.5, 13.75, 14, 14.25, 14.5, 14.75, 15, 15.25, 15.5, 15.75],
  8: [3.25, 11.25],
} };
const DUB = { bpm: 124, beats: 16, loops: 4, hits: {
  0: [0, 2, 4, 6, 7.5, 8, 10, 12, 14, 15.5],
  1: [2.75],
  3: [9],
  4: [0.5, 2.5, 4.5, 6.5, 7.25, 8.5, 10.5, 12.5, 14.5, 15.25],
  7: [7.25],
  8: [13.5],
} };
const HALF = { bpm: 78, beats: 16, loops: 3, hits: {
  0: [2, 6, 10, 14, 15.5],
  1: [2, 6, 7.5, 10, 11.79, 14],
  4: [0, 0.5, 1, 1.5, 1.79, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 5.79, 6, 6.5, 7, 8, 8.5, 9, 9.5, 9.79, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 13.79, 14, 14.5, 15],
  5: [7.5, 15.5],
  7: [14.79, 15.29],
} };

// Soundings: chords as [beat, root, velocity], and the sound they are played with.
const MINOR_9 = [0, 3, 7, 10, 14], MINOR_7 = [0, 3, 7, 10];
const stabs = (bpm, cycle, bars, echoBeats, shape, chords, settings, move = () => ({})) => ({
  chords: Array.from({ length: (bars * 4) / cycle }, (_, i) => chords.map(([beat, root, velocity]) => ({
    at: beatsOf(bpm, i * cycle + beat), notes: shape.map((n) => root + n), level: (velocity / 100) ** 1.25,
    settings: { ...settings, ...move((i * cycle + beat) / (bars * 4)) },
  }))).flat(),
  echo: beatsOf(bpm, echoBeats),
});
const SLACK_WATER = { cutoff: 0.4, env: 0.34, attack: 0.42, decay: 0.44, wear: 0.25, echo: 0.62, feedback: 0.66, tone: 0.48, reverb: 0.38, size: 0.55 };
const WHITECAPS = { cutoff: 0.52, env: 0.36, attack: 0.14, decay: 0.32, wear: 0.15, echo: 0.6, feedback: 0.64, tone: 0.66, reverb: 0.4, size: 0.6 };
const SILT = { cutoff: 0.24, env: 0.3, attack: 0.62, decay: 0.62, wear: 0.55, echo: 0.6, feedback: 0.68, tone: 0.24, reverb: 0.52, size: 0.76 };
const HARBOUR_ORGAN = { cutoff: 0.46, env: 0.18, attack: 0.08, decay: 0.36, wear: 0.45, echo: 0.52, feedback: 0.6, tone: 0.34, reverb: 0.36, size: 0.52 };

// Baize: a bass line as [beat, key, length], the sound it is played with, and the kicks it ducks for.
const cloth = (bpm, loops, notes, sound, drums) => ({
  bpm, beats: 8, until: 8 * loops, notes, ...sound,
  ...(drums && { kicks: drums.hits[0], kickBeats: drums.beats }),
});
const OFFBEAT = [[0.5, 31, 0.36], [1.5, 31, 0.36], [2.5, 31, 0.36], [3.25, 31, 0.18], [3.5, 34, 0.36], [4.5, 31, 0.36], [5.5, 31, 0.36], [6.5, 29, 0.36], [7.25, 29, 0.32], [7.5, 34, 0.4]];
const ONE_DROP = [[0, 29, 0.7], [1, 29, 0.3], [1.5, 32, 0.55], [2, 36, 0.8], [3, 34, 0.4], [3.5, 32, 0.4], [4.5, 27, 0.65], [5, 34, 0.45], [5.5, 31, 0.4], [6, 27, 1.05], [7, 34, 0.6], [7.5, 28, 0.4]];
const BROADCLOTH = { warmth: 0.55, toneHz: 176, slide: 0.06, decay: 0.38, sustain: 0.7, release: 0.09, duckLength: 0.23 };
const FUSTIAN = { warmth: 0.58, toneHz: 169, slide: 0.08, decay: 0.72, sustain: 0.55, release: 0.14, duckLength: 0.2 };
// The walk down to the low E, twice, one note every three quarters of a second.
const WALK = { bpm: 80, beats: 100, until: 18, warmth: 0.6, toneHz: 176, slide: 0.06, decay: 1, sustain: 1, release: 0.06,
  notes: [0.5, 7].flatMap((from) => [40, 38, 36, 35, 33, 31, 29, 28].map((key, i) => [(from + 0.75 * i) * 80 / 60, key, 0.55 * 80 / 60])) };

// Roost: its sound was cut from longer renders, so its beats start part of the way in.
const flight = (name, from, settings) => ({ flight: FLIGHTS[name], rows: 5, bpm: 125, from: (from * 125) / 60, hiss: 0, duck: 0, duckLength: 0.315, ...settings });
const LAST_LIGHT = { focus: 0.5, motion: 0.55, distance: 0.42 }, REED_BED = { focus: 0.82, motion: 0.62, distance: 0.5, hiss: 0.029 };
const EMPTY_PIER = { focus: 0.66, motion: 0.58, distance: 0.34, hiss: 0.51 };
const NINETEEN = (19 * 125) / 60;       // the beat of the song at which the two clips with drums start
const later = (drums) => ({ ...drums, loops: 6, hits: Object.fromEntries(Object.entries(drums.hits).map(([drum, beats]) => [drum, beats.map((b) => (b - NINETEEN + 48) % 16).sort((x, y) => x - y)])) });
const laterChords = ({ chords, echo }) => ({ chords: chords.map((c) => ({ ...c, at: c.at - 19 })).filter((c) => c.at < 39.5), echo });
const THE_OTHERS = () => ({
  drumlin: later(TECHNO),
  soundings: laterChords(stabs(125, 8, 32, 0.75, MINOR_9, [[0.5, 43, 100], [1.75, 43, 92], [3.5, 43, 104], [4.5, 43, 100], [5.75, 43, 88], [7.25, 41, 104]], SLACK_WATER)),
});

export const CLIPS = {
  'litmus-saw': { litmus: acid() },
  'litmus-square': { litmus: acid() },
  'litmus-drive': { litmus: acid({ decay: 0.6 }) },

  'drumlin-techno': { drumlin: TECHNO },
  'drumlin-dub': { drumlin: DUB },
  'drumlin-half': { drumlin: HALF },
  'drumlin-together': {
    drumlin: TECHNO,
    soundings: stabs(125, 8, 16, 0.75, MINOR_9, [[0.5, 43, 100], [1.75, 43, 92], [3.5, 43, 104], [4.5, 43, 100], [5.75, 43, 88], [7.25, 41, 104]], SLACK_WATER),
  },

  'soundings-techno': { soundings: stabs(125, 8, 16, 0.75, MINOR_9, [[0.5, 45, 100], [1.75, 45, 92], [3.5, 45, 104], [4.5, 45, 100], [5.75, 45, 88], [7.25, 43, 104]], SLACK_WATER,
    (t) => ({ cutoff: 0.4 + 0.16 * (t < 0.7 ? t / 0.7 : (1 - t) / 0.3), feedback: 0.66 + 0.14 * t })) },
  'soundings-phased': { soundings: stabs(128, 8, 16, 0.75, MINOR_9, [[0.75, 50, 100], [2.25, 50, 104], [3, 50, 86], [4.75, 50, 100], [6.25, 48, 104]], WHITECAPS) },
  'soundings-deep': { soundings: stabs(100, 16, 12, 1, MINOR_9, [[1, 41, 100], [5, 41, 96], [9, 44, 100], [13, 39, 96]], SILT) },
  'soundings-organ': { soundings: stabs(76, 8, 8, 0.75, MINOR_7, [[1, 52, 100], [1.5, 52, 72], [3, 52, 104], [5, 50, 100], [5.5, 50, 72], [7, 50, 104]], HARBOUR_ORGAN) },

  'baize-alone': { baize: cloth(125, 4, OFFBEAT, BROADCLOTH) },
  'baize-techno': {
    baize: cloth(125, 4, OFFBEAT, BROADCLOTH, TECHNO),
    drumlin: { ...TECHNO, loops: 2 },
    soundings: stabs(125, 8, 8, 0.75, MINOR_9, [[0.5, 43, 100], [1.75, 43, 92], [3.5, 43, 104], [4.5, 43, 100], [5.75, 43, 88], [7.25, 41, 104]], SLACK_WATER),
  },
  'baize-dub': {
    baize: cloth(78, 3, ONE_DROP, FUSTIAN, HALF),
    drumlin: { ...HALF, loops: 1.5 },
    soundings: stabs(78, 8, 6, 0.75, MINOR_7, [[1, 53, 100], [1.5, 53, 72], [3, 53, 104], [5, 51, 100], [5.5, 51, 72], [7, 51, 104]], HARBOUR_ORGAN),
  },
  'baize-small': { baize: WALK },

  'roost-alone': { roost: flight('alone', 40, LAST_LIGHT) },
  'roost-held': { roost: flight('held', 38, REED_BED) },
  'roost-techno': { roost: flight('techno', 19, { ...LAST_LIGHT, duck: 0.28 }), ...THE_OTHERS() },
  'roost-hiss': { roost: flight('hiss', 19, { ...EMPTY_PIER, duck: 0.28, duckLength: 0.302 }), ...THE_OTHERS() },
};
