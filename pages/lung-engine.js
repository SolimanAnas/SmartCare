/**
 * SmartCare Lung Sound Engine
 * Builds auscultation audio for teaching, from one-breath audio clips where
 * there is one and by synthesis elsewhere. Knows nothing about the DOM,
 * Web Audio or clinical text: give it a recipe, get back PCM samples plus the
 * list of sound events in them. The page plays and draws those same samples,
 * so the trace is always exactly what is heard.
 *
 * Acoustic targets for the synthesised sounds (Sarkar et al., Ann Thorac Med 2015;10:158-168, which cites
 * the ATS and CORSA definitions):
 *   wheeze          continuous, dominant frequency >= 400 Hz
 *   rhonchus        continuous, dominant frequency <= 200 Hz, typically ~150 Hz
 *   squawk          inspiratory, < 200 ms, fundamental 200-300 Hz
 *   fine crackle    initial deflection 0.7 ms, two-cycle duration 5 ms
 *   coarse crackle  initial deflection 1.5 ms, two-cycle duration 10 ms
 *   vesicular       energy falls steeply above 100-200 Hz
 *   tracheal        broad, 100-1500 Hz, falling above ~800 Hz
 *
 * Loudness is calibrated, never normalised per sound: a diminished breath
 * sound has to come out quieter than a normal one.
 */
const LungEngine = (() => {
  "use strict";

  const RATE = 24000;
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  // Small seeded PRNG (mulberry32): the same recipe always sounds the same.
  function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++)
      h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  // ── FILTERS (RBJ biquads, applied in place) ─────────────────
  function biquad(data, type, freq, q, gainDb) {
    const w = (TAU * freq) / RATE;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === "lowpass") {
      b1 = 1 - cos;
      b0 = b2 = b1 / 2;
      a0 = 1 + alpha;
      a1 = -2 * cos;
      a2 = 1 - alpha;
    } else if (type === "highpass") {
      b1 = -(1 + cos);
      b0 = b2 = -b1 / 2;
      a0 = 1 + alpha;
      a1 = -2 * cos;
      a2 = 1 - alpha;
    } else {
      const A = Math.pow(10, (gainDb || 0) / 40); // peaking
      b0 = 1 + alpha * A;
      b1 = a1 = -2 * cos;
      b2 = 1 - alpha * A;
      a0 = 1 + alpha / A;
      a2 = 1 - alpha / A;
    }
    b0 /= a0;
    b1 /= a0;
    b2 /= a0;
    a1 /= a0;
    a2 /= a0;
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0;
    for (let i = 0; i < data.length; i++) {
      const x = data[i];
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      data[i] = y;
    }
    return data;
  }

  // White noise through a filter chain, scaled to unit RMS.
  function shapedNoise(rng, n, chain) {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = 2 * rng() - 1;
    chain.forEach((f) => biquad(out, f[0], f[1], f[2], f[3]));
    let sum = 0;
    for (let i = 0; i < n; i++) sum += out[i] * out[i];
    const k = 1 / Math.sqrt(sum / n || 1);
    for (let i = 0; i < n; i++) out[i] *= k;
    return out;
  }

  // Slowly wandering value, roughly -1..1, for natural pitch and level drift.
  function drift(rng, n, hz) {
    const step = Math.max(1, Math.round(RATE / hz));
    const out = new Float32Array(n);
    let a = 2 * rng() - 1,
      b = 2 * rng() - 1;
    for (let i = 0; i < n; i++) {
      const p = i % step;
      if (i && p === 0) {
        a = b;
        b = 2 * rng() - 1;
      }
      const u = p / step;
      out[i] = a + (b - a) * u * u * (3 - 2 * u);
    }
    return out;
  }

  // ── BREATH SOUNDS ───────────────────────────────────────────
  // insp / exp: spectra of each phase. e: expiratory level relative to
  // inspiration. aud: audible fraction of expiration. gap: silence between
  // phases as a fraction of expiration.
  const BREATHS = {
    vesicular: {
      level: 0.1,
      i: 1,
      e: 0.42,
      aud: 0.42,
      gap: 0,
      insp: [
        ["highpass", 70, 0.7],
        ["lowpass", 170, 0.6],
        ["lowpass", 420, 0.6],
      ],
      exp: [
        ["highpass", 60, 0.7],
        ["lowpass", 130, 0.6],
        ["lowpass", 320, 0.6],
      ],
    },
    bronchovesicular: {
      level: 0.11,
      i: 1,
      e: 0.9,
      aud: 0.82,
      gap: 0.02,
      insp: [
        ["highpass", 90, 0.7],
        ["lowpass", 330, 0.6],
        ["lowpass", 700, 0.6],
      ],
      exp: [
        ["highpass", 90, 0.7],
        ["lowpass", 300, 0.6],
        ["lowpass", 650, 0.6],
      ],
    },
    bronchial: {
      level: 0.12,
      i: 0.75,
      e: 1,
      aud: 1,
      gap: 0.09,
      insp: [
        ["highpass", 160, 0.8],
        ["peak", 420, 1.6, 9],
        ["peak", 900, 2, 7],
        ["lowpass", 950, 0.7],
      ],
      exp: [
        ["highpass", 150, 0.8],
        ["peak", 380, 1.6, 10],
        ["peak", 820, 2, 8],
        ["lowpass", 900, 0.7],
      ],
    },
    tracheal: {
      level: 0.14,
      i: 1,
      e: 1,
      aud: 0.92,
      gap: 0.08,
      insp: [
        ["highpass", 110, 0.7],
        ["peak", 600, 1.4, 5],
        ["peak", 1150, 2, 5],
        ["lowpass", 1000, 0.7],
        ["lowpass", 1800, 0.7],
      ],
      exp: [
        ["highpass", 110, 0.7],
        ["peak", 560, 1.4, 6],
        ["lowpass", 900, 0.7],
        ["lowpass", 1700, 0.7],
      ],
    },
  };

  // Airflow within a phase, peak 1. Inspiration is a rounded arch; expiration
  // peaks early and tails off.
  const flowIn = (u) =>
    u <= 0 || u >= 1 ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(u, 0.9)), 1.3);
  const EXP_PEAK = Math.pow(0.32, 0.7) * Math.pow(0.68, 1.5);
  const flowOut = (u) =>
    u <= 0 || u >= 1 ? 0 : (Math.pow(u, 0.7) * Math.pow(1 - u, 1.5)) / EXP_PEAK;

  // Fade in over `a` and out over `r` (fractions of the event).
  function fade(u, a, r) {
    if (u <= 0 || u >= 1) return 0;
    const s = Math.min(1, u / a, (1 - u) / r);
    return s * s * (3 - 2 * s);
  }

  function addBreath(out, rng, tm, recipe) {
    const spec = BREATHS[recipe.breath];
    if (!spec) return;
    const level = spec.level * (recipe.level == null ? 1 : recipe.level);
    if (!level) return;
    const n = out.length;
    const insp = shapedNoise(rng, n, spec.insp);
    const exp = shapedNoise(rng, n, spec.exp);
    const wob = drift(rng, n, 9);
    const aud = recipe.aud == null ? spec.aud : recipe.aud;
    const e = recipe.exp == null ? spec.e : recipe.exp;
    const te = tm.te * (1 - spec.gap);
    for (let b = 0; b < tm.breaths; b++) {
      const vary = 0.93 + 0.14 * rng();
      const i0 = Math.round(b * tm.T * RATE);
      const nIn = Math.round(tm.ti * RATE);
      for (let i = 0; i < nIn; i++) {
        const j = i0 + i;
        out[j] +=
          insp[j] *
          level *
          spec.i *
          vary *
          flowIn(i / nIn) *
          (1 + 0.12 * wob[j]);
      }
      const e0 = i0 + Math.round((tm.ti + tm.te * spec.gap) * RATE);
      const nEx = Math.round(te * aud * RATE);
      for (let i = 0; i < nEx && e0 + i < n; i++) {
        const j = e0 + i;
        out[j] +=
          exp[j] * level * e * vary * flowOut(i / nEx) * (1 + 0.12 * wob[j]);
      }
    }
  }

  // ── CONTINUOUS ADDED SOUNDS ─────────────────────────────────
  // One oscillating airway: a drifting tone with a few harmonics.
  function tone(out, rng, t0, dur, o) {
    const start = Math.round(t0 * RATE);
    const n = Math.min(Math.round(dur * RATE), out.length - start);
    if (n <= 0) return;
    const slow = drift(rng, n, 3.5);
    const fast = drift(rng, n, 45);
    const amp = drift(rng, n, 7);
    const h = o.harm;
    let ph = rng() * TAU;
    let norm = 0;
    h.forEach((v) => (norm += v));
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const f =
        o.f *
        (1 +
          o.glide * Math.sin(Math.PI * u) +
          o.bend * (u - 0.5) +
          o.wobble * slow[i] +
          o.rough * 0.08 * fast[i]);
      ph += (TAU * f) / RATE;
      let v = 0;
      for (let k = 0; k < h.length; k++) v += h[k] * Math.sin((k + 1) * ph);
      let a = fade(u, o.attack, o.release) * (1 + 0.22 * amp[i]);
      if (o.rough) a *= 1 - o.rough * 0.5 * (1 + fast[i]);
      out[start + i] += (v / norm) * a * o.amp;
    }
  }

  function phaseSpan(tm, b, phase, from, to) {
    const base = b * tm.T + (phase === "I" ? 0 : tm.ti);
    const len = phase === "I" ? tm.ti : tm.te;
    return [base + from * len, (to - from) * len];
  }

  const ADDERS = {
    // voices: [phase, frequency, start, end, relative level]
    wheeze(out, rng, tm, a, ev) {
      for (let b = 0; b < tm.breaths; b++) {
        a.voices.forEach((v) => {
          const from = clamp(v[2] + 0.03 * (rng() - 0.5), 0, 0.95);
          const span = phaseSpan(tm, b, v[0], from, v[3]);
          tone(out, rng, span[0], span[1], {
            f: v[1] * (0.985 + 0.03 * rng()),
            glide: 0.05,
            bend: v[0] === "E" ? -0.1 : 0.08,
            wobble: 0.016,
            rough: 0,
            harm: [1, 0.2, 0.07],
            attack: 0.14,
            release: 0.24,
            amp: a.amp * v[4],
          });
          ev.push({ type: "wheeze", t: span[0], d: span[1], b });
        });
      }
    },
    rhonchus(out, rng, tm, a, ev) {
      for (let b = 0; b < tm.breaths; b++) {
        a.voices.forEach((v) => {
          const span = phaseSpan(tm, b, v[0], v[2], v[3]);
          tone(out, rng, span[0], span[1], {
            f: v[1] * (0.96 + 0.08 * rng()),
            glide: 0.06,
            bend: -0.08,
            wobble: 0.05,
            rough: 0.75,
            harm: [1, 0.62, 0.4, 0.27, 0.16, 0.08],
            attack: 0.12,
            release: 0.2,
            amp: a.amp * v[4],
          });
          ev.push({ type: "rhonchus", t: span[0], d: span[1], b });
        });
      }
    },
    stridor(out, rng, tm, a, ev) {
      const hiss = shapedNoise(rng, out.length, [
        ["highpass", 600, 0.8],
        ["peak", 1300, 2, 8],
        ["lowpass", 2000, 0.7],
      ]);
      for (let b = 0; b < tm.breaths; b++) {
        a.voices.forEach((v) => {
          const span = phaseSpan(tm, b, v[0], v[2], v[3]);
          tone(out, rng, span[0], span[1], {
            f: v[1] * (0.98 + 0.04 * rng()),
            glide: 0.18,
            bend: 0.06,
            wobble: 0.03,
            rough: 0.3,
            harm: [1, 0.42, 0.3, 0.12],
            attack: 0.16,
            release: 0.2,
            amp: a.amp * v[4],
          });
          const s = Math.round(span[0] * RATE);
          const n = Math.round(span[1] * RATE);
          for (let i = 0; i < n && s + i < out.length; i++)
            out[s + i] +=
              hiss[s + i] * a.amp * v[4] * 0.13 * fade(i / n, 0.2, 0.25);
          ev.push({ type: "stridor", t: span[0], d: span[1], b });
        });
      }
    },
    squawk(out, rng, tm, a, ev) {
      for (let b = 0; b < tm.breaths; b++) {
        const t = b * tm.T + tm.ti * (0.7 + 0.03 * rng());
        const d = 0.15 + 0.03 * rng();
        tone(out, rng, t, d, {
          f: 262 + 14 * rng(),
          glide: 0.08,
          bend: 0.05,
          wobble: 0.01,
          rough: 0,
          harm: [1, 0.35, 0.16],
          attack: 0.2,
          release: 0.4,
          amp: a.amp,
        });
        ev.push({ type: "squawk", t, d, b });
      }
    },

    // ── DISCONTINUOUS ADDED SOUNDS ────────────────────────────
    // zones: [phase, from, to, count]. Airways re-open at a similar lung
    // volume each breath, so times are drawn once and only jittered.
    crackles(out, rng, tm, a, ev) {
      const list = [];
      a.zones.forEach((z) => {
        const count = Math.max(1, Math.round(z[3] * a.count));
        for (let i = 0; i < count; i++) {
          // Fine crackles crowd toward the end of inspiration.
          const r = a.fine ? Math.pow(rng(), 0.7) : rng();
          list.push({
            phase: z[0],
            u: z[1] + (z[2] - z[1]) * r,
            cd: a.fine ? 0.0043 + 0.0014 * rng() : 0.009 + 0.003 * rng(),
            amp: 0.45 + 0.55 * rng(),
            sign: rng() < 0.85 ? -1 : 1,
            repeat: a.fine || rng() < 0.6 ? 1 : 2 + Math.floor(rng() * 2),
          });
        }
      });
      for (let b = 0; b < tm.breaths; b++) {
        list.forEach((c) => {
          let t = phaseSpan(
            tm,
            b,
            c.phase,
            clamp(c.u + 0.02 * (rng() - 0.5), 0, 0.99),
            1,
          )[0];
          for (let r = 0; r < c.repeat; r++) {
            const amp = a.amp * c.amp * (0.8 + 0.4 * rng()) * (r ? 0.7 : 1);
            crackle(out, t, c.cd, a.fine ? 0.14 : 0.15, amp * c.sign);
            ev.push({ type: a.fine ? "fine" : "coarse", t, d: c.cd, b });
            t += 0.014 + 0.014 * rng();
          }
        });
      }
    },
    // Stick-slip friction: short bursts, mirrored in expiration as the
    // pleural surfaces slide back over the same rough patch.
    rub(out, rng, tm, a, ev) {
      const grit = shapedNoise(rng, out.length, [
        ["highpass", 110, 0.8],
        ["peak", 240, 1.5, 9],
        ["lowpass", 520, 0.7],
      ]);
      const marks = [];
      const count = Math.max(4, Math.round(9 * a.count));
      for (let i = 0; i < count; i++)
        marks.push({
          u: 0.12 + (0.74 * (i + 0.7 * rng())) / count,
          d: 0.022 + 0.03 * rng(),
          amp: 0.55 + 0.45 * rng(),
        });
      for (let b = 0; b < tm.breaths; b++) {
        ["I", "E"].forEach((phase) => {
          marks.forEach((m) => {
            const u = phase === "I" ? m.u : (1 - m.u) * 0.72;
            const t = phaseSpan(tm, b, phase, u + 0.008 * rng(), 1)[0];
            const s = Math.round(t * RATE);
            const n = Math.round(m.d * RATE);
            const k = a.amp * m.amp * (phase === "I" ? 1 : 0.8) * 0.45;
            for (let i = 0; i < n && s + i < out.length; i++) {
              const v = i / n;
              out[s + i] +=
                grit[s + i] * k * Math.min(1, v / 0.08) * Math.pow(1 - v, 1.2);
            }
            ev.push({ type: "rub", t, d: m.d, b });
          });
        });
      }
    },
  };

  // Crackle waveform: two cycles whose width grows with time under a smooth
  // window. `t0` is the first zero crossing as a fraction of the two-cycle
  // duration, which fixes the initial deflection width.
  function crackle(out, at, cd, t0, amp) {
    const start = Math.round(at * RATE);
    const n = Math.round(cd * RATE);
    const alpha = Math.log(0.25) / Math.log(t0);
    for (let i = 0; i < n && start + i < out.length; i++) {
      const t = i / n;
      out[start + i] +=
        amp *
        Math.sin(2 * TAU * Math.pow(t, alpha)) *
        0.5 *
        (1 + Math.cos(TAU * (Math.sqrt(t) - 0.5)));
    }
  }

  // ── AUDIO CLIPS ─────────────────────────────────────────────
  // One-breath audio files. `ti` and `end` are where inspiration and
  // expiration finish in the file; `events` mark its added sounds as
  // [type, start, duration]. At the clip's own timing it plays untouched.
  // At any other rate each phase is stretched without changing its pitch.
  const clips = {};
  function addClip(name, data, meta) {
    clips[name] = Object.assign({ data }, meta);
  }

  // 16-bit mono PCM only, which is how the clips are stored. Parsed by hand
  // so every browser gets the same samples, with no codec padding.
  function parseWav(buffer) {
    const v = new DataView(buffer);
    const tag = (o) => v.getUint32(o, false);
    if (tag(0) !== 0x52494646 || tag(8) !== 0x57415645)
      throw new Error("Not a WAV file");
    let fmt = null;
    for (let o = 12; o + 8 <= v.byteLength;) {
      const size = v.getUint32(o + 4, true);
      if (tag(o) === 0x666d7420) fmt = o + 8;
      if (tag(o) === 0x64617461) {
        if (
          fmt === null ||
          v.getUint16(fmt + 2, true) !== 1 ||
          v.getUint32(fmt + 4, true) !== RATE ||
          v.getUint16(fmt + 14, true) !== 16
        )
          break;
        const n = Math.min(size, v.byteLength - o - 8) >> 1;
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++)
          out[i] = v.getInt16(o + 8 + 2 * i, true) / 32768;
        return out;
      }
      o += 8 + size + (size & 1);
    }
    throw new Error("Expected 16-bit mono PCM at " + RATE + " Hz");
  }

  // Overlap-add of 40 ms grains, each nudged to line up with the last so a
  // steady note stays smooth. Returns `n` samples covering src[from, to).
  function stretch(src, from, to, n) {
    const out = new Float32Array(n);
    const at = (i) => (i >= 0 && i < src.length ? src[i] : 0);
    const m = to - from;
    if (Math.abs(m - n) <= 0.005 * n) {
      for (let i = 0; i < n; i++) out[i] = at(from + i);
      return out;
    }
    const hop = Math.round(0.02 * RATE);
    const reach = Math.round(0.006 * RATE);
    let prev = from;
    for (let k = 0; k * hop < n; k++) {
      let pos = from + Math.round((k * hop * m) / n);
      if (k) {
        const want = prev + hop;
        let best = -Infinity,
          shift = 0;
        for (let d = -reach; d <= reach; d += 4) {
          let sum = 0;
          for (let i = 0; i < hop; i += 4)
            sum += at(want + i) * at(pos + d + i);
          if (sum > best) {
            best = sum;
            shift = d;
          }
        }
        pos += shift;
      }
      for (let i = 0; i < 2 * hop && k * hop + i < n; i++) {
        const w = !k && i < hop ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * i) / hop);
        out[k * hop + i] += w * at(pos + i);
      }
      prev = pos;
    }
    return out;
  }

  ADDERS.clip = (out, rng, tm, a, ev) => {
    const c = clips[a.name];
    if (!c) return; // not loaded yet
    const nIn = Math.round(tm.ti * RATE),
      nEx = Math.round(tm.te * RATE);
    const cIn = Math.round(c.ti * RATE),
      cEnd = Math.round(c.end * RATE);
    const one = new Float32Array(nIn + nEx);
    one.set(stretch(c.data, 0, cIn, nIn), 0);
    one.set(stretch(c.data, cIn, cEnd, nEx), nIn);
    // Short fade so a sound still tailing off at the end does not click.
    const tail = Math.min(Math.round(0.03 * RATE), nEx);
    for (let i = 0; i < tail; i++) one[one.length - 1 - i] *= i / tail;
    const time = (t) =>
      t < c.ti
        ? (t / c.ti) * tm.ti
        : tm.ti + ((t - c.ti) / (c.end - c.ti)) * tm.te;
    for (let b = 0; b < tm.breaths; b++) {
      const start = Math.round(b * tm.T * RATE);
      for (let i = 0; i < one.length && start + i < out.length; i++)
        out[start + i] += one[i] * a.amp;
      c.events.forEach((e) => {
        const t = time(e[1]);
        // Crackles keep their length; held sounds stretch with the breath.
        const d = e[2] < 0.06 ? e[2] : time(e[1] + e[2]) - t;
        ev.push({ type: e[0], t: b * tm.T + t, d, b });
      });
    }
  };

  // ── HEART SOUNDS ────────────────────────────────────────────
  function addHeart(out, amp, bpm) {
    const len = out.length / RATE;
    const beats = Math.max(1, Math.round((len * bpm) / 60)); // whole beats loop
    const rr = len / beats;
    const thump = (t, f, d, a) => {
      const s = Math.round(t * RATE);
      const n = Math.round(d * RATE);
      for (let i = 0; i < n && s + i < out.length; i++) {
        const u = i / n;
        const w = Math.sin(Math.PI * Math.sqrt(u));
        out[s + i] +=
          a *
          w *
          w *
          (Math.sin((TAU * f * i) / RATE) +
            0.35 * Math.sin((TAU * 2.3 * f * i) / RATE));
      }
    };
    for (let k = 0; k < beats; k++) {
      thump(k * rr + 0.04, 48, 0.11, amp);
      thump(k * rr + 0.04 + 0.32 * Math.min(1, rr / 0.8), 62, 0.08, amp * 0.75);
    }
  }

  // ── CHEST PIECE ─────────────────────────────────────────────
  // Approximate emphasis of each side of the stethoscope head.
  const CHESTPIECES = {
    diaphragm: [
      ["highpass", 110, 0.7],
      ["peak", 450, 0.6, 5],
    ],
    bell: [
      ["peak", 110, 0.6, 5],
      ["lowpass", 380, 0.6],
    ],
    wide: [],
  };

  // ── RENDER ──────────────────────────────────────────────────
  // recipe: { breath, level, exp, aud, add: [{ type, ... }] }
  // opts:   { rr, ie, breaths, severity, chestpiece, heart, hr, seed }
  function timing(opts) {
    const rr = clamp(opts.rr || 15, 6, 60);
    const T = 60 / rr;
    const ie = clamp(opts.ie || 2, 0.5, 5); // expiration : inspiration
    const pause = 0.1 * T;
    const ti = Math.min((T - pause) / (1 + ie), 2.2);
    return {
      rr,
      T,
      ie,
      ti,
      te: Math.min(T - pause - ti, ti * ie),
      breaths: opts.breaths || 4,
    };
  }

  function render(recipe, options) {
    const opts = options || {};
    const tm = timing(opts);
    const sev = opts.severity == null ? 1 : opts.severity;
    const n = Math.round(tm.T * tm.breaths * RATE);
    const data = new Float32Array(n);
    const key = JSON.stringify(recipe);
    const seed = (opts.seed || 1) ^ hashString(key);
    const events = [];
    addBreath(data, makeRng(seed), tm, recipe);
    (recipe.add || []).forEach((a, i) => {
      const layer = new Float32Array(n);
      const scaled = Object.assign({}, a, {
        amp: a.amp * (0.45 + 0.55 * sev),
        count: (a.count || 1) * sev,
      });
      ADDERS[a.type](
        layer,
        makeRng(seed + 977 * (i + 1)),
        tm,
        scaled,
        a.quiet ? [] : events,
      );
      // `muffle`: heard through more tissue than usual.
      if (a.muffle) biquad(layer, "lowpass", a.muffle, 0.6);
      for (let j = 0; j < n; j++) data[j] += layer[j];
    });
    if (opts.heart) addHeart(data, opts.heart, opts.hr || 78);
    (CHESTPIECES[opts.chestpiece] || []).forEach((f) =>
      biquad(data, f[0], f[1], f[2], f[3]),
    );
    for (let j = 0; j < n; j++) data[j] = 0.92 * Math.tanh(data[j] / 0.92);
    events.sort((x, y) => x.t - y.t);
    return Object.assign({ data, rate: RATE, loop: n / RATE, events }, tm);
  }

  // ── ANALYSIS ────────────────────────────────────────────────
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const r = re[i];
        re[i] = re[j];
        re[j] = r;
        const m = im[i];
        im[i] = im[j];
        im[j] = m;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const wr = Math.cos(TAU / len),
        wi = -Math.sin(TAU / len);
      for (let i = 0; i < n; i += len) {
        let cr = 1,
          ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k,
            b = a + len / 2;
          const xr = re[b] * cr - im[b] * ci,
            xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
          const t = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = t;
        }
      }
    }
  }

  // Power spectrum (dB) in `cols` columns between t0 and t1.
  function spectrogram(data, t0, t1, cols, size) {
    const N = size || 1024;
    const bins = N / 2;
    const out = new Float32Array(cols * bins);
    const re = new Float64Array(N),
      im = new Float64Array(N);
    for (let c = 0; c < cols; c++) {
      const mid = Math.round((t0 + ((t1 - t0) * (c + 0.5)) / cols) * RATE);
      for (let i = 0; i < N; i++) {
        const j = mid - N / 2 + i;
        re[i] =
          (j >= 0 && j < data.length ? data[j] : 0) *
          (0.5 - 0.5 * Math.cos((TAU * i) / N));
        im[i] = 0;
      }
      fft(re, im);
      for (let k = 0; k < bins; k++)
        out[c * bins + k] =
          10 * Math.log10((re[k] * re[k] + im[k] * im[k]) / (N * N) + 1e-12);
    }
    return { db: out, cols, bins, hzPerBin: RATE / N };
  }

  // Frequency carrying the most energy between two times.
  function dominantHz(data, t0, t1) {
    const N = 4096;
    const sum = new Float64Array(N / 2);
    const re = new Float64Array(N),
      im = new Float64Array(N);
    const from = Math.round((t0 || 0) * RATE);
    const to = Math.min(data.length, Math.round((t1 || Infinity) * RATE));
    for (let s = from; s < to; s += N / 2) {
      for (let i = 0; i < N; i++) {
        const j = s + i;
        re[i] = (j < to ? data[j] : 0) * (0.5 - 0.5 * Math.cos((TAU * i) / N));
        im[i] = 0;
      }
      fft(re, im);
      for (let k = 0; k < N / 2; k++) sum[k] += re[k] * re[k] + im[k] * im[k];
    }
    let best = 0;
    for (let k = 5; k < N / 2; k++) if (sum[k] > sum[best]) best = k;
    return (best * RATE) / N;
  }

  return {
    RATE,
    BREATHS,
    CHESTPIECES,
    ADDERS: Object.keys(ADDERS),
    addClip,
    parseWav,
    timing,
    render,
    spectrogram,
    dominantHz,
  };
})();

if (typeof module !== "undefined" && module.exports)
  module.exports = LungEngine;
