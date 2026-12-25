// Copied from Litmus (ui/ladder.js). The cutoff range comes from Open303, copyright 2009 Robin Schmidt,
// under the MIT licence (https://github.com/RobinSchmidt/Open303).
//
// The same small-signal maths as the synth's filter, so the drawn edge is the real one.

const FEEDBACK_HIGHPASS_HZ = 150;
const LOWEST_HZ = 313.8152786059267;
const HIGHEST_HZ = 2394.411986817546;

export const cutoffToHz = (knob) => LOWEST_HZ * (HIGHEST_HZ / LOWEST_HZ) ** knob;

export function feedbackFor(resonance, cutoffHz) {
  const curve = (1 - Math.exp(-3 * resonance)) / (1 - Math.exp(-3));
  return 0.975 * 17 * (1 + (1.09 * FEEDBACK_HIGHPASS_HZ) / cutoffHz) * curve;
}

export function magnitudeDb(hz, cutoffHz, resonance) {
  const k = feedbackFor(resonance, cutoffHz);
  const w = hz / (cutoffHz * Math.SQRT2);

  // Open-loop ladder: a quartic in jw, split into real and imaginary parts.
  // v3 = 2 + jB, v2 = (2 + jB) v3 - 1, v1 = (2 + jB) v2 - v3, with B = 2w.
  const B = 2 * w;
  const v2r = 3 - B * B, v2i = 4 * B;
  const v1r = 2 * v2r - B * v2i - 2, v1i = 2 * v2i + B * v2r - B;
  const dr = v1r - w * v1i - v2r, di = v1i + w * v1r - v2i;

  // Closed loop is 1 / (open + k * highpass).
  const h = hz * hz + FEEDBACK_HIGHPASS_HZ * FEEDBACK_HIGHPASS_HZ;
  const hr = (hz * hz) / h, hi = (hz * FEEDBACK_HIGHPASS_HZ) / h;

  return -10 * Math.log10((dr + k * hr) ** 2 + (di + k * hi) ** 2);
}
