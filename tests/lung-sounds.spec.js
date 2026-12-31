// Lung Sounds (pages/lung-sounds.html + lung-engine.js + lung-library.js).
// Guards the acoustic definitions each sound must meet, the left/right logic
// of the patients, and the page's playback, deep links and quizzes.
const { test, expect } = require("@playwright/test");
const E = require("../pages/lung-engine.js");
const L = require("../pages/lung-library.js");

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

test("engine: sounds meet their acoustic definitions", () => {
  const hz = (k) => E.dominantHz(render(k).data);
  expect(hz("wheeze")).toBeGreaterThanOrEqual(400);
  expect(hz("wheezeMono")).toBeGreaterThanOrEqual(400);
  expect(hz("rhonchi")).toBeLessThanOrEqual(200);
  expect(hz("vesicular")).toBeLessThan(200);
  expect(hz("bronchial")).toBeGreaterThan(hz("vesicular") + 100);

  const squawk = render("squawk");
  const s = squawk.events.find((e) => e.type === "squawk");
  expect(s.d).toBeLessThan(0.2);
  expect(E.dominantHz(squawk.data, s.t, s.t + s.d)).toBeGreaterThan(200);
  expect(E.dominantHz(squawk.data, s.t, s.t + s.d)).toBeLessThan(310);

  const fine = render("fine");
  const coarse = render("coarse");
  const mean = (r) => r.events.reduce((a, e) => a + e.d, 0) / r.events.length;
  expect(mean(fine)).toBeCloseTo(0.005, 3);
  expect(mean(coarse)).toBeGreaterThan(0.009);
  // Fine: late inspiration only. Coarse: starts early, reaches expiration.
  expect(
    fine.events.every((e) => {
      const u = (e.t % fine.T) / fine.ti;
      return u > 0.45 && u < 1;
    }),
  ).toBe(true);
  expect(coarse.events.some((e) => !inspiratory(coarse, e))).toBe(true);

  const stridor = render("stridor");
  expect(stridor.events.every((e) => inspiratory(stridor, e))).toBe(true);
  const rub = render("rub");
  const inward = rub.events.filter((e) => inspiratory(rub, e)).length;
  expect(inward * 2).toBe(rub.events.length);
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
  expect(render("coarse").data).toEqual(render("coarse").data);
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
