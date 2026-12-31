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
  const e = sq.events.find((v) => v.type === "squawk");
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

test("library: stridor, squawk and rub keep their character at every rate", () => {
  const level = (r, a, b) =>
    rms(r.data.slice(Math.round(a * E.RATE), Math.round(b * E.RATE)));
  for (const rr of [10, 16, 24, 32]) {
    const st = render("stridor", { rr });
    expect(level(st, 0, st.ti)).toBeGreaterThan(
      2.5 * level(st, st.ti, st.ti + st.te),
    );
    const note = E.dominantHz(st.data, 0.3 * st.ti, 0.9 * st.ti);
    expect(note).toBeGreaterThan(450);
    expect(note).toBeLessThan(700);

    const sq = render("squawk", { rr });
    const first = sq.events.filter((e) => e.b === 0);
    const squeak = first.find((e) => e.type === "squawk");
    expect(squeak.d).toBeLessThan(0.2);
    const hz = E.dominantHz(sq.data, squeak.t, squeak.t + squeak.d);
    expect(hz).toBeGreaterThanOrEqual(200);
    expect(hz).toBeLessThanOrEqual(300);
    // Louder where it is marked than just before; nothing on expiration.
    expect(level(sq, squeak.t, squeak.t + squeak.d)).toBeGreaterThan(
      1.3 * level(sq, squeak.t - squeak.d, squeak.t),
    );
    expect(first.every((e) => inspiratory(sq, e) && e.t <= squeak.t)).toBe(
      true,
    );

    const rub = render("rub", { rr });
    const one = rub.events.filter((e) => e.b === 0);
    const inward = one.filter((e) => inspiratory(rub, e));
    expect(inward.length).toBe(one.length - inward.length);
    expect(level(rub, 0, rub.ti)).toBeGreaterThan(
      1.2 * level(rub, rub.ti, rub.ti + rub.te),
    );

    // Loops join quietly, with no click.
    for (const r of [st, sq, rub]) {
      const end = Math.round(r.loop * E.RATE) - 1;
      expect(Math.abs(r.data[end] - r.data[0])).toBeLessThan(0.005);
      expect(level(r, r.loop - 0.02, r.loop)).toBeLessThan(0.005);
    }
  }
});

test("library: stridor is loudest at the neck and the rub stays local", () => {
  const at = (p, s) => rms(heard(p, s).data);
  expect(at("croup", "trachea")).toBeGreaterThan(at("croup", "manubrium"));
  for (const id of Object.keys(L.SITES)) {
    if (id !== "trachea" && id !== "manubrium")
      expect(at("croup", "trachea")).toBeGreaterThan(2 * at("croup", id));
    const rubs = heard("pleurisy", id).events.some((e) => e.type === "rub");
    expect(rubs).toBe(id === "aLL" || id === "pLL");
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
    await page.click(`.lib-item[data-k="${k}"]`);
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
  await page.click('.lib-item[data-k="wheeze"]');
  await expect(page.locator("#playBtn")).toBeDisabled();
  await page.click('.lib-item[data-k="vesicular"]');
  await expect(page.locator("#playBtn")).toBeDisabled();
  await page.click('.lib-item[data-k="absent"]');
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
  await page.click('.lib-item[data-k="fine"]');
  await expect(page.locator("#playBtn")).toBeEnabled();
});
