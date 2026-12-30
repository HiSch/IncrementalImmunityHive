// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from '@playwright/test';
import { actionsOf, chamber, dismissPrologue, ONE_OFFSPRING_MS, openGame } from './helpers';

test.beforeEach(async ({ page }) => {
  await openGame(page);
});

test('shows the founders and breeds the first offspring', async ({ page }) => {
  const vela = page.getByTestId('parent').filter({ hasText: 'B-0001' });
  await expect(vela).toHaveAttribute('aria-label', 'Vela, B-0001');
  await expect(vela.locator('[data-trait="AFF"]')).toHaveText('8.5');
  const thal = page.getByTestId('parent').filter({ hasText: 'T-0002' });
  await expect(thal.locator('[data-trait="TOL"]')).toHaveText('?unknown');
  await expect(page.getByText('Selection Chamber (0/4)')).toBeVisible();

  await page.clock.runFor(ONE_OFFSPRING_MS);
  await expect(page.getByText('Selection Chamber (1/4)')).toBeVisible();
  await expect(chamber(page)).toHaveCount(1);
  const child = chamber(page).first();
  // Every trait has its own column, so values line up with the parent row above.
  await expect(child.locator('[data-trait]')).toHaveCount(
    await page.getByTestId('parent').first().locator('[data-trait]').count(),
  );
  await expect(child.getByTestId('verdict')).toContainText(
    /(Better than|Mixed vs|Same as|Weaker than) (Vela|Thal)/,
  );
  // The only offspring is selected, so its actions are open.
  await expect(page.getByTestId('row-actions')).toContainText(/Promote to (Vela|Thal)/);
});

test('promotes and recycles offspring', async ({ page }) => {
  await page.clock.runFor(ONE_OFFSPRING_MS * 2);
  await expect(chamber(page)).toHaveCount(2);

  const first = await actionsOf(page, chamber(page).first());
  await first.getByRole('button', { name: /^Recycle/ }).click();
  await expect(page.getByTestId('amino-acids')).toHaveText('5');
  await expect(chamber(page)).toHaveCount(1);

  const child = chamber(page).first();
  const id = await child.getAttribute('data-cell-id');
  const parent = id!.startsWith('B') ? 'Vela' : 'Thal';
  const panel = await actionsOf(page, child);
  await panel.getByRole('button', { name: `Promote to ${parent}` }).click();
  await expect(chamber(page)).toHaveCount(0);
  await expect(page.getByTestId('parent').filter({ hasText: id! })).toHaveAttribute(
    'aria-label',
    `${parent}, ${id}`,
  );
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
  await expect(page.locator(`tr[data-cell-id="${id}"]`)).toBeVisible();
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
  // The new game begins with the prologue again.
  await page.clock.runFor(200);
  await dismissPrologue(page);

  await page.getByLabel('Export text to import').fill('hello');
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-message')).toContainText('not an export text');

  await page.getByLabel('Export text to import').fill(text);
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-message')).toHaveText('Game imported.');

  await page.getByRole('link', { name: 'Hive', exact: true }).click();
  await expect(page.locator(`tr[data-cell-id="${id}"]`)).toBeVisible();
});
