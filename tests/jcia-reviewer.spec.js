import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('home opens the required setting selector; modules and progress stay track-specific', async ({ page }) => {
  await page.goto('/');
  const row = page.getByRole('link', { name: /JCIA: Patient Safety/ });
  await expect(row).toBeVisible();
  const order = await page.locator('[data-section="courses"] .h-link b').allTextContents();
  expect(order.slice(0, 3)).toEqual(['Courses', 'JCIA: Patient Safety', 'Prometric Paramedic / EMT exam']);
  await row.click();
  await expect(page.getByRole('heading', { name: 'Choose your clinical setting' })).toBeVisible();
  await expect(page.getByText('1. International Patient Safety Goals (IPSG)', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Prehospital \/ EMS/ }).click();
  await expect(page.locator('#modules > details > summary').nth(0)).toHaveText('1. International Patient Safety Goals (IPSG)');
  await expect(page.locator('#modules > details > summary').nth(1)).toHaveText('2. Infection Prevention Bundles');
  await expect(page.getByText('IPSG 7 · Vehicle and equipment safety')).toBeVisible();
  await expect(page.getByText(/View hospital infographic/)).toHaveCount(0);
  await page.getByText('View Prehospital / EMS infographic', { exact: true }).click();
  await expect(page.getByRole('img', { name: /Prehospital infographic/ })).toBeVisible();
  await page.getByRole('button', { name: 'Mark module 1 reviewed' }).click();
  await expect(page.locator('#progress')).toContainText('1 of 5');
  await page.getByText('2. Infection Prevention Bundles', { exact: true }).click();
  await expect(page.getByText('Ventilated transfer and respiratory precautions')).toBeVisible();
  await page.getByRole('button', { name: 'Change setting' }).click();
  await page.getByRole('button', { name: /In-Hospital/ }).click();
  await expect(page.locator('#progress')).toContainText('0 of 5');
  await expect(page.getByText('IPSG 7 · Vehicle and equipment safety')).toHaveCount(0);
  await page.getByText(/View hospital infographic/).click();
  await expect(page.getByText(/falls are taught under AOP.02.00/)).toBeVisible();
  await expect(page.getByRole('img', { name: /Earlier infographic/ })).toBeVisible();
  await page.getByText('2. Infection Prevention Bundles', { exact: true }).click();
  for (const name of [/^CAUTI/, /^CLABSI/, /^VAP \/ VAE/, /^SSI/]) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await page.getByText('View hospital infection prevention bundles infographic', { exact: true }).click();
  await expect(page.getByText(/VAE is a separate surveillance definition/)).toBeVisible();
  await expect(page.getByRole('img', { name: /Infographic reviewing prevention measures/ })).toBeVisible();
  await page.getByText('5. Tracer Practice & Quiz', { exact: true }).click();
  const first = page.locator('#modules fieldset').first();
  await first.getByRole('radio', { name: 'Pause and reconcile through the approved process' }).check();
  await first.getByRole('button', { name: 'Check answer' }).click();
  await expect(first.getByRole('status')).toContainText('Correct.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('the Courses catalog links to the reviewer and it reloads offline', async ({ page, context }) => {
  await page.goto('/pages/courses.html');
  await page.getByRole('link', { name: /JCIA/ }).click();
  await expect(page.getByRole('heading', { name: 'Choose your clinical setting' })).toBeVisible();
  // Enter through the app shell, where SmartCare installs its service worker.
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.getByRole('link', { name: /JCIA: Patient Safety/ }).click();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: /Prehospital \/ EMS/ }).click();
  await expect(page.getByText('IPSG 7 · Vehicle and equipment safety')).toBeVisible();
});
