import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test("home opens the required setting selector; modules and progress stay track-specific", async ({
  page,
}) => {
  await page.goto("/");
  const row = page.getByRole("link", { name: /JCIA: Patient Safety/ });
  await expect(row).toBeVisible();
  const order = await page
    .locator('[data-section="courses"] .h-link b')
    .allTextContents();
  expect(order.slice(0, 3)).toEqual([
    "Courses",
    "JCIA: Patient Safety",
    "Prometric Paramedic / EMT exam",
  ]);
  await row.click();
  await expect(
    page.getByRole("heading", { name: "Choose your clinical setting" }),
  ).toBeVisible();
  await expect(
    page.getByText("1. International Patient Safety Goals (IPSG)", {
      exact: true,
    }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Prehospital \/ EMS/ }).click();
  await expect(page.locator("#modules > details > summary").nth(0)).toHaveText(
    "1. International Patient Safety Goals (IPSG)",
  );
  await expect(page.locator("#modules > details > summary").nth(1)).toHaveText(
    "2. Infection Prevention Bundles",
  );
  await expect(
    page.getByText("IPSG 7 · Vehicle and equipment safety"),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Hospital patient safety goals" }),
  ).toHaveCount(0);
  await expect(page.locator("#poster-grid .poster-card")).toHaveCount(3);
  await expect(
    page.getByRole("img", { name: /Prehospital infographic/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mark module 1 reviewed" }).click();
  await expect(page.locator("#progress")).toContainText("1 of 5");
  await page
    .getByText("2. Infection Prevention Bundles", { exact: true })
    .click();
  await expect(
    page.getByText("Ventilated transfer and respiratory precautions"),
  ).toBeVisible();
  await expect(page.locator(".bundle-icon")).toHaveCount(0);
  await expect(page.locator(".ipsg-icon--ems")).toHaveCount(6);
  await expect(
    page
      .getByRole("heading", { name: /IPSG 4 · Surgery/ })
      .locator(".ipsg-icon"),
  ).toHaveCount(0);
  for (const [title, position] of [
    [/IPSG 5 · Infection/, "0% 100%"],
    [/IPSG 6 · Falls/, "50% 100%"],
    [/IPSG 7 · Vehicle/, "100% 100%"],
  ]) {
    const icon = page
      .getByRole("heading", { name: title })
      .locator(".ipsg-icon--ems");
    await expect(icon).toHaveCSS("background-position", position);
    await expect(icon).toHaveCSS("background-image", /ems-ipsg-icons\.webp/);
  }
  await page.getByRole("button", { name: "Change setting" }).click();
  await page.getByRole("button", { name: /In-Hospital/ }).click();
  await expect(page.locator("#progress")).toContainText("0 of 5");
  await expect(
    page.getByText("IPSG 7 · Vehicle and equipment safety"),
  ).toHaveCount(0);
  const goals = page.locator("#modules > details").nth(0);
  const positions = ["0% 0%", "50% 0%", "100% 0%", "0% 100%", "50% 100%"];
  await expect(goals.locator(".ipsg-icon")).toHaveCount(5);
  for (const [n, position] of positions.entries()) {
    await expect(goals.locator(".ipsg-icon").nth(n)).toHaveCSS(
      "background-position",
      position,
    );
  }
  const standards = page.locator("#modules > details").nth(2);
  await standards.locator("summary").click();
  await expect(standards.locator(".ipsg-icon--falls")).toHaveCSS(
    "background-position",
    "100% 100%",
  );

  const hospitalPoster = page.locator(".poster-card").filter({
    has: page.getByRole("heading", { name: "Hospital patient safety goals" }),
  });
  await hospitalPoster.getByText("Study notes", { exact: true }).click();
  await expect(
    page.getByText(/falls are taught under AOP.02.00/),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Earlier infographic/ }),
  ).toBeVisible();
  await page
    .getByText("2. Infection Prevention Bundles", { exact: true })
    .click();
  for (const [name, position] of [
    [/^CAUTI/, "0% 0%"],
    [/^CLABSI/, "100% 0%"],
    [/^VAP \/ VAE/, "0% 100%"],
    [/^SSI/, "100% 100%"],
  ]) {
    const heading = page.getByRole("heading", { name });
    await expect(heading).toBeVisible();
    const icon = heading.locator(".bundle-icon");
    await expect(icon).toHaveCSS("background-position", position);
    await expect(icon).toHaveAttribute("aria-hidden", "true");
  }
  expect(
    await page.evaluate(async () => {
      const icon = new Image();
      icon.src = new URL("hospital-bundle-icons.webp", location.href).href;
      await icon.decode();
      return icon.naturalWidth === icon.naturalHeight;
    }),
  ).toBe(true);
  const bundlesPoster = page.locator(".poster-card").filter({
    has: page.getByRole("heading", {
      name: "Infection prevention bundles",
      exact: true,
    }),
  });
  await bundlesPoster.getByText("Study notes", { exact: true }).click();
  await expect(
    page.getByText(/VAE is a separate surveillance definition/),
  ).toBeVisible();
  await expect(
    page.getByRole("img", {
      name: /Infographic reviewing prevention measures/,
    }),
  ).toBeVisible();
  await page.getByText("4. Incident Reporting", { exact: true }).click();
  const governance = {
    "near-miss": "0% 0%",
    adverse: "50% 0%",
    sentinel: "100% 0%",
    tracer: "0% 100%",
    capa: "50% 100%",
    training: "100% 100%",
  };
  for (const [icon, position] of Object.entries(governance)) {
    await expect(page.locator(".governance-icon--" + icon)).toHaveCSS(
      "background-position",
      position,
    );
  }
  await page.getByText("5. Tracer Practice & Quiz", { exact: true }).click();
  const first = page.locator("#modules fieldset").first();
  await first
    .getByRole("radio", {
      name: "Pause and reconcile through the approved process",
    })
    .check();
  await first.getByRole("button", { name: "Check answer" }).click();
  await expect(first.getByRole("status")).toContainText("Correct.");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("the Courses catalog links to the reviewer and it reloads offline", async ({
  page,
  context,
}) => {
  await page.goto("/pages/courses.html");
  await page.getByRole("link", { name: /JCIA/ }).click();
  await expect(
    page.getByRole("heading", { name: "Choose your clinical setting" }),
  ).toBeVisible();
  // Enter through the app shell, where SmartCare installs its service worker.
  await page.goto("/");
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await page.getByRole("link", { name: /JCIA: Patient Safety/ }).click();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: /Prehospital \/ EMS/ }).click();
  await expect(
    page.getByText("IPSG 7 · Vehicle and equipment safety"),
  ).toBeVisible();
});

test("large lesson art fits narrow mobile screens", async ({ page }) => {
  for (const width of [320, 412]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto("/courses/jcia/index.html");
    await page.getByRole("button", { name: /In-Hospital/ }).click();
    await page
      .getByText("2. Infection Prevention Bundles", { exact: true })
      .click();
    const icon = page.locator(".bundle-icon--cauti");
    await expect(icon).toBeVisible();
    expect((await icon.boundingBox()).width).toBeGreaterThanOrEqual(80);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
});

test("full-resolution handouts download from the poster gallery without expanding lessons", async ({
  page,
}) => {
  await page.goto("/courses/jcia/index.html");
  const handouts = [
    ["ems", "EMS patient safety goals", "prehospital-ipsg.jpg"],
    ["ems", "Structured handoffs", "structured-handoffs.jpg"],
    ["ems", "High-alert meds & LASA", "high-alert-lasa.jpg"],
    ["hospital", "Structured handoffs", "structured-handoffs.jpg"],
    ["hospital", "High-alert meds & LASA", "high-alert-lasa.jpg"],
    [
      "hospital",
      "Hospital patient safety goals",
      "hospital-ipsg-reference.webp",
    ],
    [
      "hospital",
      "Infection prevention bundles",
      "hospital-infection-prevention-bundles.jpg",
    ],
    [
      "hospital",
      "Detailed hospital HAI handout",
      "hospital-hai-study-handout.svg",
    ],
  ];
  let current = null;
  for (const [track, caption, filename] of handouts) {
    if (track !== current) {
      if (current)
        await page.getByRole("button", { name: "Change setting" }).click();
      await page.locator('[data-track="' + track + '"]').click();
      current = track;
    }
    const card = page.locator("#poster-grid .poster-card").filter({
      has: page.getByRole("heading", { name: caption, exact: true }),
    });
    const downloadControl = card.getByRole("link", { name: /^Download / });
    await expect(downloadControl).toBeVisible();
    await expect(downloadControl).toHaveText("Download");
    await expect(page.locator("#modules .download-handout")).toHaveCount(0);
    await expect(downloadControl).toHaveAttribute("download", filename);
    const ready = page.waitForEvent("download");
    await downloadControl.click();
    const download = await ready;
    expect(download.suggestedFilename()).toBe(filename);
    expect(await download.failure()).toBeNull();
  }
});

test("the gallery follows all five saved SmartCare themes", async ({
  page,
}) => {
  await page.goto("/");
  const colors = {
    dark: "rgb(16, 28, 35)",
    amoled: "rgb(0, 0, 0)",
    light: "rgb(224, 242, 254)",
    sepia: "rgb(244, 228, 193)",
    forest: "rgb(218, 233, 211)",
  };
  for (const [theme, background] of Object.entries(colors)) {
    await page.waitForFunction(
      (value) => window.SmartTheme?.set(value) === value,
      theme,
    );
    await page.getByRole("link", { name: /JCIA: Patient Safety/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      background,
    );
    await page.getByRole("button", { name: /Prehospital \/ EMS/ }).click();
    await expect(
      page.locator("#poster-grid .download-handout").first(),
    ).toHaveText("Download");
    await page.getByRole("link", { name: "Home" }).click();
  }
});

test("posters open in a viewer, progress shows on cards and the quiz keeps score", async ({
  page,
}) => {
  await page.goto("/courses/jcia/index.html");
  await page.locator('[data-track="hospital"]').click();
  const card = page.locator(".poster-card").filter({
    has: page.getByRole("heading", {
      name: "Structured handoffs",
      exact: true,
    }),
  });
  await card.locator(".poster-preview").click();
  const viewer = page.getByRole("dialog", { name: "Structured handoffs" });
  await expect(viewer).toBeVisible();
  await expect(
    viewer.getByRole("link", { name: "Download Structured handoffs" }),
  ).toHaveAttribute("download", "structured-handoffs.jpg");
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();

  await page.getByRole("button", { name: "Mark module 1 reviewed" }).click();
  await expect(page.locator("#modules > details").first()).toHaveClass(
    /is-done/,
  );
  await expect(page.locator("#progress-bar")).toHaveJSProperty("value", 1);
  await page
    .getByRole("button", { name: /^Next: Infection Prevention Bundles/ })
    .click();
  await expect(page.locator("#modules > details").nth(1)).toHaveAttribute(
    "open",
    "",
  );
  await expect(page.locator("#modules > details").first()).not.toHaveAttribute(
    "open",
    "",
  );

  await page.getByText("5. Tracer Practice & Quiz", { exact: true }).click();
  const first = page.locator("#modules fieldset").first();
  await first.getByRole("radio", { name: "Use the bed number" }).check();
  await first.getByRole("button", { name: "Check answer" }).click();
  await expect(first.getByRole("status")).toContainText("Not quite.");
  await expect(first.locator(".option.is-correct")).toContainText(
    "Pause and reconcile",
  );
  await expect(first.locator(".option.is-wrong")).toContainText(
    "Use the bed number",
  );
  await expect(page.locator(".quiz-score")).toHaveText(
    "0 of 7 correct · 6 still to check",
  );

  await page.getByRole("button", { name: "Change setting" }).click();
  await expect(
    page.locator('[data-track="hospital"] .choice-progress'),
  ).toHaveText("1 of 5 reviewed");
  await expect(
    page.locator('[data-track="ems"] .choice-progress'),
  ).toBeHidden();
});
