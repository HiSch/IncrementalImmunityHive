// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test, type Page } from '@playwright/test';

/** With the founders, one offspring arrives about every 21.1 seconds. */
const ONE_OFFSPRING_MS = 22_000;

const chamber = (page: Page) => page.getByTestId('chamber').getByTestId('cell-card');

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Breeding pair' })).toBeVisible();
});

test('shows the founders and breeds the first offspring', async ({ page }) => {
  await expect(page.getByRole('article', { name: 'Vela, B-0001' })).toContainText('AFF 8.5');
  await expect(page.getByRole('article', { name: 'Thal, T-0002' })).toContainText('TOL ?');
  await expect(page.getByText('Selection Chamber (0/4)')).toBeVisible();

  await page.clock.runFor(ONE_OFFSPRING_MS);
  await expect(page.getByText('Selection Chamber (1/4)')).toBeVisible();
  await expect(chamber(page)).toHaveCount(1);
  await expect(chamber(page).first()).toContainText('Gen 1');
  await expect(chamber(page).first().getByTestId('verdict')).toContainText(
    /^(★ Best pick)?(Better than|Mixed vs|Same as|Weaker than) (Vela|Thal)/,
  );
});

test('promotes and recycles offspring', async ({ page }) => {
  await page.clock.runFor(ONE_OFFSPRING_MS * 2);
  await expect(chamber(page)).toHaveCount(2);

  await chamber(page)
    .first()
    .getByRole('button', { name: /^Recycle/ })
    .click();
  await expect(page.getByTestId('amino-acids')).toHaveText('5');
  await expect(chamber(page)).toHaveCount(1);

  const child = chamber(page).first();
  const id = await child.getAttribute('data-cell-id');
  const parent = id!.startsWith('B') ? 'Vela' : 'Thal';
  await child.getByRole('button', { name: `Promote to ${parent}` }).click();
  await expect(chamber(page)).toHaveCount(0);
  await expect(page.getByRole('article', { name: `${parent}, ${id}` })).toBeVisible();
});

test('pauses breeding while the Selection Chamber is full', async ({ page }) => {
  await page.clock.runFor(ONE_OFFSPRING_MS * 6);
  await expect(page.getByText('Selection Chamber (4/4)')).toBeVisible();
  await expect(page.getByTestId('breeding-status')).toContainText('breeding paused');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const button of await page.getByRole('button').all()) {
    expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('continues with the same state after closing and reopening', async ({ page }) => {
  await page.clock.runFor(ONE_OFFSPRING_MS);
  const id = await chamber(page).first().getAttribute('data-cell-id');

  await page.getByRole('link', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'Save now' }).click();
  await expect(page.getByTestId('save-message')).toHaveText('Saved.');

  await page.reload();
  await page.getByRole('link', { name: 'Hive', exact: true }).click();
  await expect(page.locator(`[data-cell-id="${id}"]`)).toBeVisible();
});

test('exports and imports the game as text', async ({ page }) => {
  await page.clock.runFor(ONE_OFFSPRING_MS);
  const id = await chamber(page).first().getAttribute('data-cell-id');

  await page.getByRole('link', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'Create export text' }).click();
  const text = await page.getByLabel('Your export text').inputValue();
  expect(text).toMatch(/^IIH1\./);

  await page.getByRole('button', { name: 'Start a new game' }).click();
  await page.getByRole('button', { name: 'Yes, delete my game' }).click();
  await expect(page.getByTestId('reset-message')).toHaveText('A new game has started.');

  await page.getByLabel('Export text to import').fill('hello');
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-message')).toContainText('not an export text');

  await page.getByLabel('Export text to import').fill(text);
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-message')).toHaveText('Game imported.');

  await page.getByRole('link', { name: 'Hive', exact: true }).click();
  await expect(page.locator(`[data-cell-id="${id}"]`)).toBeVisible();
});
