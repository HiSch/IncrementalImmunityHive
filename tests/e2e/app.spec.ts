// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from '@playwright/test';
import { dismissPrologue } from './helpers';

test('opens on the hive screen and navigates between screens', async ({ page }) => {
  await page.goto('./');
  await dismissPrologue(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Incremental Immunity Hive');
  await expect(page.getByRole('heading', { name: 'Germinal Center Aurin' })).toBeVisible();

  await page.getByRole('link', { name: 'Credits' }).click();
  await expect(page.getByRole('heading', { name: 'Credits' })).toBeVisible();
  await page.getByRole('link', { name: 'Hive', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Germinal Center Aurin' })).toBeVisible();
});

test('fits the viewport without horizontal scrolling', async ({ page }) => {
  await page.goto('./#/credits');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('navigation targets are at least 44 px high', async ({ page }) => {
  await page.goto('./');
  for (const tab of await page.locator('.tab').all()) {
    const box = await tab.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('is installable: manifest with icons is served', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest.display).toBe('standalone');
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons as { src: string }[]) {
    expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
  }
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('./');
  await dismissPrologue(page);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }),
      );
    }
    return registration.active?.state;
  });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Germinal Center Aurin' })).toBeVisible();
  await page.getByRole('link', { name: 'Credits' }).click();
  await expect(page.getByTestId('attribution')).toContainText('by HiSch');
  await context.setOffline(false);
});
