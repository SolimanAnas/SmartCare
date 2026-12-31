#!/usr/bin/env python3
"""Generate the simulated stridor, squawk and pleural rub teaching sounds.

Usage: python3 scripts/generate_lung_sounds.py [output_dir]   (needs numpy, scipy)

Each file is one breath, 24 kHz mono 16-bit PCM. Output levels are fixed per
sound and deliberately not normalised, because relative loudness matters.
Event times are printed for CLIPS in pages/lung-library.js; run
scripts/build_precache.py after changing any file.
"""
import sys
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.io import wavfile
from scipy.signal import butter, lfilter, sosfilt

RATE = 24000


def clock(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def curve(t, points):
    x, y = zip(*points)
    return PchipInterpolator(x, y)(np.clip(t, x[0], x[-1]))


def wander(rng, t, hz):
    """Smooth random curve, about unit variance, moving at roughly `hz`."""
    knots = np.arange(-2 / hz, t[-1] + 3 / hz, 1 / hz)
    return PchipInterpolator(knots, rng.standard_normal(len(knots)))(t)


def band(x, lo, hi, order=2):
    sos = butter(order, [lo, hi], "bandpass", fs=RATE, output="sos")
    return sosfilt(sos, x)


def resonate(x, hz, width):
    r = np.exp(-np.pi * width / RATE)
    w = 2 * np.pi * hz / RATE
    gain = (1 - r) * np.sqrt(1 - 2 * r * np.cos(2 * w) + r * r)
    return lfilter([gain], [1, -2 * r * np.cos(w), r * r], x)


def rms(x):
    return np.sqrt(np.mean(x**2))


def breath(rng, t, ti, end, exp_level):
    """Soft vesicular-type airflow, inspiration dominant."""
    n = rng.standard_normal(len(t))
    x = band(n, 90, 260, 1) + 0.35 * band(n, 200, 600, 1)
    x = sosfilt(butter(3, 480, "lowpass", fs=RATE, output="sos"), x)
    x /= rms(x)
    insp = curve(t, [(0, 0), (0.25 * ti, 0.6), (0.62 * ti, 1), (0.9 * ti, 0.5), (ti, 0.05), (end, 0.05)])
    te = end - ti
    exp = curve(
        t, [(0, 0), (ti, 0), (ti + 0.18 * te, 1), (ti + 0.5 * te, 0.55), (ti + 0.85 * te, 0.15), (end, 0)]
    )
    flow = np.where(t < ti, insp, np.maximum(exp * exp_level, 0.05 * (end - t) / te))
    return x * flow * (1 + 0.12 * wander(rng, t, 9))


def stridor(rng):
    """Turbulent jet through a narrowed upper airway whose walls flutter.

    The note is a set of harmonics of one unstable pitch. Period doubling and
    noise break it up, and the jet noise is gated by the same wall motion.
    """
    ti, end = 1.62, 3.58
    t = clock(3.6)
    pitch = curve(
        t,
        [(0, 430), (0.25, 510), (0.7, 590), (1.15, 640), (1.5, 540), (ti, 470)]
        + [(1.85, 400), (2.4, 430), (3.0, 385), (3.6, 350)],
    )
    pitch = pitch * (1 + 0.025 * wander(rng, t, 6) + 0.014 * wander(rng, t, 28) + 0.012 * wander(rng, t, 170))
    phase = 2 * np.pi * np.cumsum(pitch) / RATE

    note = np.zeros(len(t))
    for k in range(1, 13):
        level = k**-0.75 * np.exp(0.38 * wander(rng, t, 11))
        note += level * np.sin(k * phase + 0.5 * wander(rng, t, 40) + k * k * 0.6)
    # Irregular wall closure: alternate cycles differ, and the depth drifts.
    double = np.clip(0.3 + 0.28 * wander(rng, t, 5), 0, 0.75)
    rough = np.exp(0.33 * wander(rng, t, 75) + 0.17 * wander(rng, t, 34))
    note *= (1 + double * np.sin(phase / 2 + 0.7)) * rough
    note /= rms(note)

    jet = band(rng.standard_normal(len(t)), 450, 4200, 1)
    jet *= 0.45 + 0.55 * np.clip(0.5 + 0.5 * np.sin(phase), 0, 1) ** 2
    jet /= rms(jet)

    te = end - ti
    insp = curve(
        t, [(0, 0), (0.08, 0.05), (0.24, 0.42), (0.5, 0.8), (0.95, 1), (1.3, 0.86), (1.5, 0.36), (ti, 0.05), (end, 0.05)]
    )
    exp = curve(
        t, [(0, 0), (ti, 0.05), (ti + 0.2, 0.55), (ti + 0.5, 1), (ti + 1.0, 0.7), (ti + 1.5, 0.28), (end, 0)]
    )
    flow = np.where(t < ti, insp, 0.32 * exp) * np.exp(0.16 * wander(rng, t, 7))
    # The walls flutter only once flow is high enough; before that it is a rush.
    voiced = np.where(t < ti, np.clip((insp - 0.12) / 0.45, 0, 1), 0.7 * np.clip((exp - 0.3) / 0.5, 0, 1))
    source = flow * (voiced * note + (1.05 - 0.45 * voiced) * jet)
    x = 0.4 * source + 1.5 * resonate(source, 720, 260) + 1.4 * resonate(source, 1500, 380)
    x += 0.9 * resonate(source, 2650, 600)
    sos = butter(2, [180, 4500], "bandpass", fs=RATE, output="sos")
    x = sosfilt(sos, x)
    # Wall contact limits how far each swing can go, so round off the extremes.
    x *= 0.35 / rms(x[(t > 0.25) & (t < 1.45)])
    x = 0.85 * np.tanh(x / 0.85)
    return x, ti, end, [("stridor", 0.2, 1.33), ("stridor", ti + 0.16, 1.1)]


def crackle(length, first):
    """Fine crackle: fast first deflection, then widening, dying swings."""
    u = clock(length)
    return np.sin(np.pi * (u / first) ** 0.72) * np.exp(-u / (1.9 * first))


def squawk(rng):
    """Small airways pop open late in inspiration; the last one also sings."""
    ti, end = 1.64, 3.82
    t = clock(3.85)
    x = 0.075 * breath(rng, t, ti, end, 0.32)
    events = []
    for at, level in [(1.02, 0.1), (1.09, 0.075), (1.135, 0.13), (1.205, 0.09), (1.262, 0.12)]:
        c = crackle(0.007, 0.0007) * level
        i = round(at * RATE)
        x[i : i + len(c)] += c
        events.append(("fine", at, 0.005))

    start, length = 1.325, 0.165
    u = clock(length)
    pitch = curve(u, [(0, 218), (0.018, 246), (0.05, 272), (0.09, 262), (0.165, 226)])
    pitch = pitch * (1 + 0.012 * wander(rng, u, 45) + 0.01 * wander(rng, u, 150))
    phase = 2 * np.pi * np.cumsum(pitch) / RATE
    tone = np.sin(phase)
    for k, a, fade in [(2, 0.42, 0.045), (3, 0.26, 0.03), (4, 0.13, 0.022), (5, 0.07, 0.018)]:
        tone += a * np.exp(-u / fade) * np.exp(0.3 * wander(rng, u, 40)) * np.sin(k * phase + 0.8 * k)
    # Catches, hesitates, then opens; decays fast instead of holding.
    env = curve(u, [(0, 0), (0.005, 0.22), (0.011, 0.14), (0.026, 0.85), (0.036, 0.72), (0.05, 1)]
                + [(0.075, 0.62), (0.1, 0.3), (0.13, 0.1), (0.165, 0)])
    env = env * np.exp(0.16 * wander(rng, u, 60))
    air = band(rng.standard_normal(len(u)), 180, 1100, 1)
    voice = env * (tone + 0.3 * air / rms(air)) * 0.21
    pop = crackle(0.008, 0.0011) * 0.1
    voice[: len(pop)] += pop
    i = round(start * RATE)
    x[i : i + len(voice)] += voice
    events.insert(0, ("squawk", start, 0.14))
    return x, ti, end, events


def rub(rng):
    """Two rough surfaces catching and slipping.

    Rough patches have fixed places along the pleura. Inspiration crosses them
    in one direction and expiration in the other, so the phases correspond.
    """
    ti, end = 1.6, 3.58
    t = clock(3.6)
    te = end - ti
    place = np.where(
        t < ti,
        0.5 - 0.5 * np.cos(np.pi * np.clip(t / ti, 0, 1)),
        0.5 + 0.5 * np.cos(np.pi * np.clip((t - ti) / te, 0, 1) ** 0.8),
    )
    speed = np.abs(np.gradient(place)) * RATE
    speed /= speed.max()
    x = np.zeros(len(t))
    scrape = np.zeros(len(t))
    # centre, half-width, loudness, slips, evenness (even slips creak like
    # leather, uneven ones grate)
    patches = [
        (0.12, 0.05, 0.5, 8, 3),
        (0.26, 0.06, 0.85, 11, 12),
        (0.41, 0.05, 0.6, 7, 2.5),
        (0.56, 0.08, 1.0, 16, 9),
        (0.73, 0.06, 0.8, 10, 2.5),
        (0.88, 0.045, 0.6, 9, 12),
    ]
    events = []
    split = round(ti * RATE)
    for phase, (lo, hi) in enumerate([(0, split), (split, round(end * RATE))]):
        path = place[lo:hi] if phase == 0 else -place[lo:hi]
        found = []
        for centre, half, loud, slips, even in patches:
            centre = centre + rng.normal(0, 0.008)
            loud = loud * np.exp(rng.normal(0, 0.12)) * (1 if phase == 0 else 0.68)
            # Uneven steps: the surfaces creep, stick, then let go.
            steps = np.cumsum(rng.gamma(even, 1, slips + 1))
            spots = centre - half + 2 * half * steps[:-1] / steps[-1]
            times = []
            for spot in spots:
                i = lo + int(np.searchsorted(path, spot if phase == 0 else -(2 * centre - spot)))
                if i >= hi - 1200:
                    continue
                times.append(i)
                n = round(rng.uniform(0.012, 0.034) * RATE)
                u = np.arange(n) / RATE
                grit = rng.standard_normal(n) * np.exp(-u / rng.uniform(0.003, 0.008))
                grit *= 1 - np.exp(-u / 0.0006)
                slip = 0.5 * band(grit, 260, 1900, 1)
                for _ in range(3):
                    slip += resonate(grit, rng.uniform(230, 1050), rng.uniform(130, 330)) * rng.uniform(1.2, 3)
                slip *= np.minimum(1, (n - np.arange(n)) / 100)
                level = loud * np.exp(rng.normal(0, 0.42)) * (0.45 + 0.55 * speed[i])
                m = min(n, len(x) - i)
                x[i : i + m] += level * slip[:m] / rms(slip)
            if len(times) > 1:
                a, b = times[0], times[-1]
                found.append((a / RATE, (b - a) / RATE + 0.03))
                n = min(b - a + 1000, len(x) - a)
                fade = np.minimum(1, np.minimum(np.arange(n) / 250, (n - np.arange(n)) / 900))
                scrape[a : a + n] = np.maximum(scrape[a : a + n], loud * fade)
        events += [("rub", *f) for f in sorted(found)]
    grain = band(rng.standard_normal(len(t)), 260, 1100, 1)
    grain *= np.exp(0.75 * wander(rng, t, 95) + 0.35 * wander(rng, t, 38))
    # The surfaces keep dragging between patches, only more quietly.
    drag = np.maximum(scrape, 0.42) * speed**0.7 * np.where(t < ti, 1, 0.75)
    x = 0.074 * x + 0.05 * drag * grain / rms(grain)
    sos = butter(1, 1700, "lowpass", fs=RATE, output="sos")
    x = 0.85 * np.tanh(1.9 * sosfilt(sos, x) / 0.85)
    x += 0.02 * breath(rng, t, ti, end, 0.4)
    return x, ti, end, events


SOUNDS = {"stridor": (stridor, 11), "squawk": (squawk, 5), "pleural-rub": (rub, 23)}


def main():
    root = Path(__file__).resolve().parent.parent
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "sounds" / "lung"
    for name, (make, seed) in SOUNDS.items():
        x, ti, end, events = make(np.random.default_rng(seed))
        fade = round(0.012 * RATE)
        x[:fade] *= np.linspace(0, 1, fade)
        last = round(end * RATE)
        x[last - 4 * fade : last] *= np.linspace(1, 0, 4 * fade)
        x[last:] = 0
        peak = np.abs(x).max()
        if peak > 0.95:
            raise SystemExit(f"{name}: peak {peak:.2f} would clip")
        wavfile.write(out / f"{name}.wav", RATE, np.round(x * 32767).astype("<i2"))
        print(f"{name}: ti {ti}, end {end}, peak {peak:.2f}, rms {rms(x):.3f}")
        for kind, at, length in events:
            print(f'  ["{kind}", {at:.3f}, {length:.3f}],')


if __name__ == "__main__":
    main()
