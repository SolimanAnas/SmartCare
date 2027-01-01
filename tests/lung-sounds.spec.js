// Lung Sounds (pages/lung-sounds.html + lung-engine.js + lung-library.js).
// Guards the acoustic definitions each sound must meet, the left/right logic
// of the patients, and the page's playback, deep links and quizzes.
const { test, expect } = require("@playwright/test");
const E = require("../pages/lung-engine.js");
const L = require("../pages/lung-library.js");
const fs = require("fs");
const path = require("path");

for (const [k, c] of Object.entries(L.CLIPS)) {
  const b = fs.readFileSync(path.join(__dirname, "../sounds/lung", c.file));
  E.addClip(
    k,
    E.parseWav(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)),
    c,
  );
}

const render = (key, opts) => {
  const s = L.SOUNDS[key];
  return E.render(s.recipe, { rr: s.rr, ie: s.ie, ...opts });
};
const rms = (d) => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
const heard = (patient, site) => {
  const p = L.PATIENTS[patient];
  return E.render(L.recipeAt(patient, site), { rr: p.rr, ie: p.ie });
};
const inspiratory = (r, e) => (e.t % r.T) / r.ti < 1;

function trackErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

test("engine: every sound and patient site is finite and never clips", () => {
  const recipes = Object.values(L.SOUNDS).map((s) => [s.recipe, s]);
  for (const k of Object.keys(L.PATIENTS))
    for (const site of Object.keys(L.SITES))
      recipes.push([L.recipeAt(k, site), L.PATIENTS[k]]);
  for (const [recipe, s] of recipes) {
    const r = E.render(recipe, {
      rr: s.rr,
      ie: s.ie,
      breaths: 1,
      severity: 1.6,
      chestpiece: "diaphragm",
    });
    let peak = 0;
    for (const v of r.data) peak = Math.max(peak, Math.abs(v));
    expect(Number.isFinite(rms(r.data))).toBe(true);
    expect(peak).toBeLessThan(0.93);
  }
});

test("library: sounds match the pitch and timing in their notes", () => {
  const hz = (k) => E.dominantHz(render(k).data);
  expect(hz("vesicular")).toBeLessThan(200);
  expect(hz("bronchial")).toBeGreaterThan(hz("vesicular") + 100);
  expect(hz("tracheal")).toBeGreaterThan(hz("bronchial"));
  expect(hz("wheezeMono")).toBeGreaterThanOrEqual(400);
  expect(hz("wheezeInsp")).toBeGreaterThanOrEqual(400);

  const during = (r, a, b) =>
    rms(r.data.slice(Math.round(a * E.RATE), Math.round(b * E.RATE)));
  // Bronchial has a silent gap between phases; vesicular fades out early.
  const br = render("bronchial");
  expect(during(br, 1.42, 1.54)).toBeLessThan(0.01);
  const ve = render("vesicular");
  expect(during(ve, 2.6, 3.8)).toBeLessThan(0.001);
  expect(during(ve, 1.7, 2.3)).toBeLessThan(0.6 * during(ve, 0.3, 1.3));

  const sq = render("squawk");
  const e = sq.events[0];
  expect(e.d).toBeLessThan(0.2);
  expect(e.t / sq.ti).toBeGreaterThan(0.6);
  expect(E.dominantHz(sq.data, e.t, e.t + e.d)).toBeGreaterThanOrEqual(200);
  expect(E.dominantHz(sq.data, e.t, e.t + e.d)).toBeLessThanOrEqual(300);
  const inWheeze = render("wheezeInsp");
  expect(inWheeze.events.every((v) => inspiratory(inWheeze, v))).toBe(true);
});

test("engine: clips play untouched at their own rate and keep pitch at others", () => {
  for (const [k, c] of Object.entries(L.CLIPS)) {
    const recipe = { add: [{ type: "clip", name: k, amp: 0.1 }] };
    const ie = c.end / c.ti - 1;
    const own = E.render(recipe, { rr: 60 / c.period, ie });
    expect(own.ti).toBeCloseTo(c.ti, 3);
    const file = fs.readFileSync(
      path.join(__dirname, "../sounds/lung", c.file),
    );
    const pcm = E.parseWav(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
    );
    let worst = 0;
    for (let i = 0; i < (c.end - 0.031) * E.RATE; i++)
      worst = Math.max(worst, Math.abs(own.data[i] - 0.1 * (pcm[i] || 0)));
    expect(worst).toBeLessThan(0.001);
  }
  const wheeze = { add: [{ type: "clip", name: "wheeze", amp: 0.8 }] };
  for (const rr of [10, 16, 24, 32]) {
    const r = E.render(wheeze, { rr, ie: 2.2 });
    const e = r.events[0];
    expect(Math.abs(E.dominantHz(r.data, e.t, e.t + e.d) - 268)).toBeLessThan(
      15,
    );
    // No holes or doubled level where grains join.
    const mid = r.data.slice(
      Math.round((e.t + 0.25 * e.d) * E.RATE),
      Math.round((e.t + 0.75 * e.d) * E.RATE),
    );
    expect(rms(mid)).toBeGreaterThan(0.13);
    expect(rms(mid)).toBeLessThan(0.19);
  }
});

test("library: added sounds fall in the phases the notes describe", () => {
  const fine = render("fine");
  const coarse = render("coarse");
  const stridor = render("stridor");
  expect(
    fine.events.every((e) => {
      const u = (e.t % fine.T) / fine.ti;
      return u > 0.45 && u < 1;
    }),
  ).toBe(true);
  expect(coarse.events.some((e) => !inspiratory(coarse, e))).toBe(true);
  for (const r of [stridor, render("rub"), render("rhonchi")]) {
    expect(r.events.some((e) => inspiratory(r, e))).toBe(true);
    expect(r.events.some((e) => !inspiratory(r, e))).toBe(true);
  }
  const w = render("wheeze");
  expect(w.events.every((e) => !inspiratory(w, e))).toBe(true);
});

test("engine: loudness carries meaning and renders repeat exactly", () => {
  expect(rms(render("diminished").data)).toBeLessThan(
    0.4 * rms(render("vesicular").data),
  );
  expect(rms(heard("pneumothorax", "aLM").data)).toBeLessThan(
    0.1 * rms(heard("pneumothorax", "aRM").data),
  );
  expect(rms(heard("mainstem", "aLU").data)).toBeLessThan(
    0.1 * rms(heard("mainstem", "aRU").data),
  );
  expect(rms(heard("effusion", "pRL").data)).toBeLessThan(
    0.1 * rms(heard("effusion", "pLL").data),
  );
  expect(heard("copd", "pRL").data).toEqual(heard("copd", "pRL").data);
});

test("library: rub stays local and is matched in both phases at every rate", () => {
  for (const id of Object.keys(L.SITES)) {
    const rubs = heard("pleurisy", id).events.some((e) => e.type === "rub");
    expect(rubs).toBe(id === "aLL" || id === "pLL");
  }
  for (const rr of [10, 16, 24, 32]) {
    const r = render("rub", { rr });
    const one = r.events.filter((e) => e.b === 0);
    const inward = one.filter((e) => inspiratory(r, e));
    expect(inward.length).toBe(one.length / 2);
    // Every marked burst is really there, and the loop joins without a click.
    for (const e of one) {
      const burst = r.data.slice(
        Math.round(e.t * E.RATE),
        Math.round((e.t + e.d) * E.RATE),
      );
      expect(rms(burst)).toBeGreaterThan(0.04);
    }
    const end = Math.round(r.loop * E.RATE) - 1;
    expect(Math.abs(r.data[end] - r.data[0])).toBeLessThan(0.005);
  }
});

test("library: references resolve", () => {
  for (const s of Object.values(L.SOUNDS)) {
    s.alike.forEach((a) => expect(L.SOUNDS[a[0]]).toBeTruthy());
    s.sites.forEach((id) => expect(L.SITES[id]).toBeTruthy());
  }
  for (const p of Object.values(L.PATIENTS)) {
    p.alike.forEach((k) => expect(L.PATIENTS[k]).toBeTruthy());
    Object.keys(p.map).forEach((id) => expect(L.SITES[id]).toBeTruthy());
  }
  L.QUIZ_SOUNDS.forEach((k) => expect(L.SOUNDS[k]).toBeTruthy());
});

test("page: every sound opens, and play / pause works", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/pages/lung-sounds.html");
  await expect(page.locator("html")).toHaveAttribute("data-clips", "ready");
  await expect(page.locator("#audioError")).toBeHidden();
  for (const k of Object.keys(L.SOUNDS)) {
    await page.click(`#choices [data-key="${k}"]`);
    await expect(page.locator("#monName")).toHaveText(L.SOUNDS[k].name);
  }
  await page.click("#playBtn");
  await expect(page.locator("#playLbl")).toHaveText("Pause");
  await expect(page.locator("#phase")).toHaveText(/Breathing|Pause/);
  await page.click("#playBtn");
  await expect(page.locator("#playLbl")).toHaveText("Listen");
  expect(errors).toEqual([]);
});

test("page: deep link opens a patient and moving the stethoscope plays", async ({
  page,
}) => {
  const errors = trackErrors(page);
  await page.goto("/pages/lung-sounds.html?patient=pneumonia&site=pRL");
  await expect(page.locator("#monName")).toHaveText(
    "Right lower lobe pneumonia",
  );
  await expect(page.locator('[data-site="pRL"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("html")).toHaveAttribute("data-clips", "ready");
  await page.click('[data-site="pLL"]');
  await expect(page.locator("#siteName")).toHaveText("Left base, back");
  await expect(page.locator("#playLbl")).toHaveText("Pause");
  await expect(page).toHaveURL(/site=pLL/);
  await page.goto("/pages/lung-sounds.html?sound=constructor");
  await expect(page.locator("#monName")).toHaveText("Vesicular");
  expect(errors).toEqual([]);
});

test("quiz: sound is hidden until answered, then scored", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/pages/lung-sounds.html?quiz=sound");
  await expect(page.locator("#monName")).toHaveText("Unknown sound");
  await expect(page.locator("#details")).toBeHidden();
  await expect(page.locator("#screen")).toBeHidden();
  await expect(page.locator("#qOpts button").first()).toBeDisabled();
  await page.click("#playBtn");
  await page.locator("#qOpts button").first().click();
  await expect(page.locator("#qOpts .right")).toHaveCount(1);
  await expect(page.locator("#qScore")).toContainText("of 1 correct");
  await expect(page.locator("#screen")).toBeVisible();
  await page.click("#qNext");
  await expect(page.locator("#monName")).toHaveText("Unknown sound");
  await page.click('#modes [data-v="sounds"]');
  await expect(page.locator("#chest")).toBeVisible();
  expect(errors).toEqual([]);
});

test("quiz: a patient needs two sites before answering", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/pages/lung-sounds.html?quiz=patient");
  await page.click('[data-site="aRU"]');
  await expect(page.locator("#qOpts button").first()).toBeDisabled();
  await page.click('[data-site="aLU"]');
  await page.locator("#qOpts button").first().click();
  await expect(page.locator("#details")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
test("quiz: missing clips block playback and scoring, but unaffected sounds remain usable", async ({
  page,
}) => {
  await page.route("**/sounds/lung/*.wav", (route) => route.abort());
  await page.goto("/pages/lung-sounds.html?quiz=sound");
  await expect(page.locator("html")).toHaveAttribute("data-clips", "failed");
  await expect(page.locator("#audioError")).toContainText("could not load");
  await expect(page.locator("#playBtn")).toBeDisabled();
  await expect(page.locator("#qOpts button").first()).toBeDisabled();
  await expect(page.locator("#qScore")).toHaveText("No answers yet");
  await page.click('#qKinds [data-v="patient"]');
  await page.click('[data-site="aRU"]');
  await page.click('[data-site="aLU"]');
  await expect(page.locator("#qOpts button").first()).toBeDisabled();
  await expect(page.locator("#chestHint")).toContainText("0 of 14");
  await page.click('#modes [data-v="sounds"]');
  await page.click('#choices [data-key="wheeze"]');
  await expect(page.locator("#playBtn")).toBeDisabled();
  await page.click('#choices [data-key="vesicular"]');
  await expect(page.locator("#playBtn")).toBeDisabled();
  await page.click('#choices [data-key="absent"]');
  await expect(page.locator("#playBtn")).toBeEnabled();
  await page.click("#playBtn");
  await expect(page.locator("#playLbl")).toHaveText("Pause");
});

test("quiz: pending audio cannot be counted as listening", async ({ page }) => {
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/sounds/lung/*.wav", async (route) => {
    await wait;
    await route.continue();
  });
  await page.goto("/pages/lung-sounds.html?quiz=sound");
  await expect(page.locator("#audioError")).toContainText("Loading");
  await expect(page.locator("#playBtn")).toBeDisabled();
  await expect(page.locator("#qOpts button").first()).toBeDisabled();
  release();
  await expect(page.locator("html")).toHaveAttribute("data-clips", "ready");
  await expect(page.locator("#playBtn")).toBeEnabled();
  await expect(page.locator("#qOpts button").first()).toBeDisabled();
  await page.click("#playBtn");
  await expect(page.locator("#qOpts button").first()).toBeEnabled();
});

test("absent breath sound has true silence with heart off", async ({
  page,
}) => {
  expect(E.dominantHz(render("absent").data)).toBe(0);
  await page.goto("/pages/lung-sounds.html?sound=absent");
  await expect(page.locator("#nHz")).toHaveText("None");
  await page.click("#ctlBtn");
  await page.click('#hearts [data-v="on"]');
  await expect(page.locator("#nHz")).not.toHaveText("None");
  await page.click('#hearts [data-v="off"]');
  await expect(page.locator("#nHz")).toHaveText("None");
});

test("a truncated WAV cannot masquerade as a valid teaching sound", async ({
  page,
}) => {
  const wav = fs.readFileSync(
    path.join(__dirname, "../sounds/lung/wheeze.wav"),
  );
  await page.route("**/sounds/lung/wheeze.wav", (route) =>
    route.fulfill({
      contentType: "audio/wav",
      body: wav.subarray(0, 46),
    }),
  );
  await page.goto("/pages/lung-sounds.html?sound=wheeze");
  await expect(page.locator("html")).toHaveAttribute("data-clips", "failed");
  await expect(page.locator("#playBtn")).toBeDisabled();
  await expect(page.locator("#audioError")).toContainText("could not load");
  await page.click('#choices [data-key="fine"]');
  await expect(page.locator("#playBtn")).toBeEnabled();
});

// ── ANATOMY-LED VIEW ────────────────────────────────────────────
const openSimulator = async (page, query = "") => {
  await page.goto("/pages/lung-sounds.html" + query);
  await expect(page.locator("html")).toHaveAttribute("data-clips", "ready");
};
const seek = (page, frac) =>
  page.locator("#seek").evaluate(
    (n, v) => {
      n.value = v;
      n.dispatchEvent(new Event("input"));
      n.dispatchEvent(new Event("change"));
    },
    Math.round(1000 * frac),
  );
const lungScale = (page) =>
  page
    .locator("#body .lungs")
    .evaluate((n) => new DOMMatrix(getComputedStyle(n).transform).d);

test("picker: arrows step through every sound and wrap round", async ({
  page,
}) => {
  await openSimulator(page);
  const keys = Object.keys(L.SOUNDS);
  await expect(page.locator("#choices button")).toHaveCount(keys.length);
  await page.click("#prevBtn");
  await expect(page.locator('#choices [aria-current="true"]')).toHaveAttribute(
    "data-key",
    keys[keys.length - 1],
  );
  for (const k of keys) {
    await page.click("#nextBtn");
    await expect(
      page.locator('#choices [aria-current="true"]'),
    ).toHaveAttribute("data-key", k);
  }
  await page.click('#modes [data-v="patients"]');
  await expect(page.locator("#choices button")).toHaveCount(
    Object.keys(L.PATIENTS).length,
  );
  await page.click("#nextBtn");
  await expect(page.locator("#monName")).toHaveText(
    Object.values(L.PATIENTS)[1].name,
  );
});

test("anatomy: each sound marks its own source and explains it", async ({
  page,
}) => {
  await openSimulator(page);
  const body = page.locator("#body");
  for (const [k, s] of Object.entries(L.SOUNDS)) {
    await page.click(`#choices [data-key="${k}"]`);
    await expect(body).toHaveAttribute("data-scene", k);
    await expect(body.locator(".callout text")).toHaveText(
      s.source.label.join(""),
    );
    await expect(page.locator("#hearTitle")).toHaveText(s.source.title);
    await expect(page.locator("#brief")).toHaveText(s.brief);
  }
  await page.click('#choices [data-key="stridor"]');
  const ring = await body.locator(".ring").boundingBox();
  const lungs = await body.locator(".lungs image").boundingBox();
  expect(ring.y + ring.height).toBeLessThan(lungs.y + 0.3 * lungs.height);
  await page.click('#choices [data-key="rub"]');
  await expect(body.locator(".pleura")).toHaveCount(2);
  // The patient's right is on the left of the picture, and swaps from behind.
  const side = (t) => body.locator(".side", { hasText: t }).boundingBox();
  expect((await side("R")).x).toBeLessThan((await side("L")).x);
  await page.click("#whereBtn");
  await expect(page.locator('[data-site="aLL"]')).toBeVisible();
  await page.click('#views [data-v="back"]');
  expect((await side("R")).x).toBeGreaterThan((await side("L")).x);
});

test("anatomy: lungs fill to the end of inspiration, at any rate", async ({
  page,
}) => {
  await openSimulator(page, "?sound=vesicular");
  await page.locator("#ctlBtn").evaluate((b) => {
    if (b.getAttribute("aria-expanded") === "false") b.click();
  });
  const s = L.SOUNDS.vesicular;
  for (const rr of [10, 16, 30]) {
    await page.locator("#rate").fill(String(rr));
    await page.locator("#rate").dispatchEvent("change");
    const r = E.render(s.recipe, { rr, ie: s.ie });
    const total = r.T.toFixed(1);
    await expect(page.locator("#time")).toContainText(`/ ${total} s`);
    const at = async (t) => {
      await seek(page, t / r.T);
      return lungScale(page);
    };
    expect(await at(0)).toBeCloseTo(1, 2);
    const half = await at(r.ti / 2);
    const full = await at(r.ti);
    const out = await at(r.ti + r.te / 2);
    expect(full).toBeGreaterThan(1.035);
    expect(half).toBeLessThan(full);
    expect(out).toBeLessThan(full);
    expect(await at(r.ti + r.te)).toBeCloseTo(1, 2);
  }
});

test("transport: playhead, slider and clock follow the audio together", async ({
  page,
}) => {
  await openSimulator(page, "?sound=stridor");
  await page.click("#playBtn");
  await expect.poll(() => page.locator("#seek").inputValue()).not.toBe("0");
  await page.click("#playBtn");
  await seek(page, 0.5);
  await expect(page.locator("#time")).toHaveText("1.9 / 3.8 s");
  const left = await page.locator("#cursor").evaluate((n) => n.style.left);
  expect(parseFloat(left)).toBeCloseTo(50, 0);
  await page.click("#muteBtn");
  await expect(page.locator("#muteBtn")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("spectrogram and measurements stay folded until asked for", async ({
  page,
}) => {
  await openSimulator(page, "?sound=wheeze");
  await expect(page.locator("#tech")).toBeHidden();
  await page.click("#techBtn");
  await expect(page.locator("#spec")).toBeVisible();
  await expect(page.locator("#nHz")).toContainText("Hz");
  const painted = await page.locator("#spec").evaluate((c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    return new Set(d).size;
  });
  expect(painted).toBeGreaterThan(20);
});

test("quiz: nothing on the page points to the answer beforehand", async ({
  page,
}) => {
  for (const kind of ["sound", "patient"]) {
    await openSimulator(page, "?quiz=" + kind);
    const clean = async () => {
      await expect(page.locator("#body")).not.toHaveAttribute("data-scene");
      await expect(page.locator("#body .callout > *")).toHaveCount(0);
      for (const id of ["hearing", "details", "picker", "techBtn"])
        await expect(page.locator("#" + id)).toBeHidden();
      await expect(page.locator("#brief")).toHaveText("");
      await expect(page.locator(".site.best")).toHaveCount(0);
    };
    await clean();
    if (kind === "sound") {
      await page.click("#playBtn");
      await page.click("#hintBtn");
      await expect(page.locator("#chest")).toBeHidden();
    } else {
      await page.click('[data-site="aRU"]');
      await page.click('[data-site="aLU"]');
    }
    await expect(page.locator("#body")).not.toHaveAttribute("data-scene");
    await expect(page.locator("#hearing")).toBeHidden();
    await expect(page.locator("#brief")).toHaveText("");
    await page.locator("#qOpts button").first().click();
    await expect(page.locator("#hearing")).toBeVisible();
    if (kind === "sound") {
      await expect(page.locator("#body")).toHaveAttribute("data-scene", /.+/);
      await page.click("#qNext");
      await clean();
    }
  }
});

test("reduced motion: the source is marked but nothing moves", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSimulator(page, "?sound=fine");
  const still = () =>
    page
      .locator("#body")
      .evaluate((b) =>
        [...b.querySelectorAll("*")].map((n) => n.style.cssText).join(),
      );
  const before = await still();
  await page.click("#playBtn");
  await expect(page.locator("#phase")).toHaveText("Breathing out", {
    timeout: 5000,
  });
  expect(await still()).toBe(before);
  await expect(page.locator("#body .pop").first()).toHaveCSS("opacity", /0.7/);
});

test("layout: no sideways scroll on phones, foldables, tablets or landscape", async ({
  page,
}) => {
  await openSimulator(page, "?sound=wheezePoly");
  for (const theme of ["light", "dark"]) {
    if ((await page.locator("html").getAttribute("data-theme")) !== theme)
      await page.click("#themeBtn");
    for (const [width, height] of [
      [280, 653], [320, 640], [390, 844], [673, 841], [717, 512],
      [820, 1180], [844, 390], [1366, 900],
    ]) {
      await page.setViewportSize({ width, height });
      for (const mode of ["sounds", "patients", "quiz"]) {
        await page.click(`#modes [data-v="${mode}"]`);
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(over, `${mode} at ${width}, ${theme}`).toBeLessThanOrEqual(0);
      }
    }
  }
}); // prettier-ignore

test("offline: the illustration is in the precache list", () => {
  const list = fs.readFileSync(
    path.join(__dirname, "../precache-manifest.js"),
    "utf8",
  );
  for (const f of [
    "images/lung-sounds-lungs.webp",
    "images/lung-sounds-torso.webp",
    "images/lung-sounds-airway.webp",
    "pages/lung-anatomy.js",
  ])
    expect(list).toContain(f);
});

test("muted playback does not unlock a listening quiz", async ({ page }) => {
  await openSimulator(page, "?quiz=sound");
  await page.click("#muteBtn");
  await page.click("#playBtn");
  await expect(page.locator("#playLbl")).toHaveText("Pause");
  await expect.poll(() => page.locator("#seek").inputValue()).not.toBe("0");
  await expect(page.locator("#qOpts button").first()).toBeDisabled();
  await page.click("#muteBtn");
  await expect(page.locator("#qOpts button").first()).toBeEnabled();
});

test("phone: stridor waveform, anatomy and teaching heading fit together", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSimulator(page, "?sound=stridor");
  const lungs = await page.locator("#body").boundingBox();
  const heading = await page.locator("#hearTitle").boundingBox();
  expect(lungs.y + lungs.height).toBeLessThan(844);
  expect(heading.y + heading.height).toBeLessThanOrEqual(844);
});

test("library: filter by name or group, step through results and reset in Patients", async ({
  page,
}) => {
  await openSimulator(page);
  const search = page.locator("#search");
  await search.fill("CRACKLES");
  await expect(page.locator("#choices button")).toHaveCount(2);
  await page.click('#choices [data-key="fine"]');
  await page.click("#nextBtn");
  await expect(page.locator("#monName")).toHaveText("Coarse crackles");
  await expect(page.locator('#choices [aria-current="true"]')).toHaveText(
    "Coarse crackles",
  );
  await page.click("#nextBtn");
  await expect(page).toHaveURL(/sound=fine/);
  await search.fill("not a sound");
  await expect(page.locator("#empty")).toBeVisible();
  await search.fill("continuous");
  await expect(page.locator('[data-group="Discontinuous"]')).toHaveCount(0);
  await search.fill("reduced");
  await expect(page.locator("#choices button")).toHaveCount(2);
  await page.click('#modes [data-v="patients"]');
  await expect(search).toHaveValue("");
  await search.fill("asthma");
  await search.press("Enter");
  await expect(page.locator("#playBtn")).toBeFocused();
  await expect(page.locator("#monName")).toHaveText("Acute asthma");
  await expect(page.locator("#choices button")).toHaveCount(2);
});

test("phone: the library sheet and enlarged anatomy keep the same sound and view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSimulator(page);
  await page.click("#pick");
  await page.fill("#search", "crackles");
  await page.click('#choices [data-key="fine"]');
  await expect(page.locator("#libraryDialog")).not.toHaveAttribute("open", "");
  await expect(page.locator("#pick")).toBeFocused();
  await expect(page.locator("#monName")).toHaveText("Fine crackles");
  await page.click("#zoomBtn");
  await expect(page.locator("#enlarged #body")).toBeVisible();
  await page.click("#whereBtn");
  await page.click('#views [data-v="back"]');
  await page.keyboard.press("Escape");
  await expect(page.locator("#enlarged")).toBeHidden();
  await expect(page.locator("#zoomBtn")).toBeFocused();
  await expect(page.locator('#views [data-v="back"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator('#choices [aria-current="true"]')).toHaveAttribute(
    "data-key",
    "fine",
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('#choices [aria-current="true"]')).toHaveText(
    "Fine crackles",
  );
});

test("library sheet handles interruption, keyboard selection and breakpoint changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openSimulator(page);
  const dialog = page.locator("#libraryDialog");
  const trigger = page.locator("#pick");
  await expect(page.locator(".brand img")).toHaveAttribute(
    "src",
    "../icons/icon.png",
  );
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) {
      document.getElementById("pick").click();
      document.getElementById("closeLibrary").click();
    }
  });
  await expect(dialog).toBeHidden();
  await trigger.press("Enter");
  await expect(page.locator("#closeLibrary")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.click('#modes [data-v="patients"]');
  await trigger.press("Space");
  await page.keyboard.press("Tab");
  await expect(page.locator("#search")).toBeFocused();
  await page.keyboard.type("asthma");
  await page.keyboard.press("Enter");
  await expect(trigger).toBeFocused();
  await expect(page.locator("#monName")).toHaveText("Acute asthma");
  await trigger.press("Enter");
  await expect(dialog).toHaveCSS("transform", "none");
  await expect(page.locator("#choices button")).toHaveCount(
    Object.keys(L.PATIENTS).length,
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(dialog).toBeHidden();
  await expect(page.locator('#picker [aria-current="true"]')).toHaveText(
    "Acute asthma",
  );
});

test("patient anatomy loads both views and all 14 sites work on compact screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openSimulator(page, "?patient=asthma");
  const torso = page.locator("#torsoImage");
  await torso.locator("img").evaluate((img) => img.decode());
  for (const view of ["front", "back"]) {
    await page.click(`#views [data-v="${view}"]`);
    await expect(torso).toHaveAttribute("data-view", view);
    await expect(torso).toBeVisible();
    for (const [id, site] of Object.entries(L.SITES)) {
      if (site.view !== view) continue;
      const button = page.locator(`[data-site="${id}"]`);
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#siteName")).toHaveText(site.name);
    }
  }
  await expect(page.locator("#chestHint")).toHaveText("14 of 14 sites heard");
  await page.click('#modes [data-v="sounds"]');
  await expect(torso).toBeHidden();
});

test("phone: anatomy leads both learning modes and returns to the same position after zoom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await openSimulator(page);
  const anatomy = page.locator("#chest");
  const monitor = page.locator(".monitor");
  const expectAnatomyFirst = async () => {
    const a = await anatomy.boundingBox();
    const m = await monitor.boundingBox();
    expect(a.y + a.height).toBeLessThan(m.y);
    expect(m.height).toBeLessThan(330);
  };
  await expectAnatomyFirst();
  expect((await page.locator("#torso").boundingBox()).width).toBeGreaterThan(
    225,
  );
  await page.click("#zoomBtn");
  await expect(page.locator("#enlarged")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#zoomBtn")).toBeFocused();
  await expectAnatomyFirst();
  await page.click('#modes [data-v="patients"]');
  await expectAnatomyFirst();
  expect((await page.locator("#torso").boundingBox()).width).toBeGreaterThan(
    330,
  );
  await page.click('#views [data-v="back"]');
  await expect(page.locator("#torsoImage")).toHaveAttribute(
    "data-view",
    "back",
  );
  await expectAnatomyFirst();
});

test("standard footer keeps educational disclosure and all clinical sources accessible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSimulator(page);
  const footer = page.locator("footer.app-footer");
  await expect(footer).toContainText("Created & Maintained by Soliman Anas");
  await expect(footer).toContainText("educational and revision purposes");
  await expect(footer.locator("a")).toHaveCount(3);
  expect((await footer.boundingBox()).height).toBeLessThan(120);
  await page.click("#helpBtn");
  await expect(page.locator("#help")).toBeVisible();
  await expect(page.locator(".help-resources")).toContainText(
    "not a validated",
  );
  await expect(page.locator(".help-resources a")).toHaveCount(5);
});
