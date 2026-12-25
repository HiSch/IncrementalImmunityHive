// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test, type Page } from '@playwright/test';
import { actionsOf, assignFirst, chamber, ONE_OFFSPRING_MS, openGame } from './helpers';

test.beforeEach(async ({ page }) => {
  await openGame(page);
});

async function assignProducers(page: Page, count: number) {
  await page.clock.runFor(ONE_OFFSPRING_MS * count);
  await assignFirst(page, count, 'Producer');
}

test('assigns offspring as producers and upgrades the Nutrient Ducts', async ({ page }) => {
  await assignProducers(page, 2);
  await expect(chamber(page)).toHaveCount(0);

  await page.getByRole('link', { name: 'Colony' }).click();
  await expect(page.getByRole('heading', { name: 'Producers (2/2)' })).toBeVisible();
  await expect(page.getByTestId('role-producer').getByTestId('member')).toHaveCount(2);
  await expect(page.getByTestId('colony-rates')).toContainText('AA');

  const upgrade = page.getByRole('button', { name: /^Upgrade Nutrient Ducts for 20 AA/ });
  await expect(upgrade).toBeDisabled();
  await page.clock.runFor(50_000);
  await expect(upgrade).toBeEnabled();
  await upgrade.click();
  await expect(page.getByRole('heading', { name: 'Producers (2/3)' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Upgrade Nutrient Ducts for 29 AA/ }),
  ).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const button of await page.getByRole('button').all()) {
    expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('archives the replaced parent as a blueprint', async ({ page }) => {
  await page.clock.runFor(ONE_OFFSPRING_MS);
  const child = chamber(page).first();
  const id = await child.getAttribute('data-cell-id');
  const parent = id!.startsWith('B') ? 'B-0001' : 'T-0002';
  await (await actionsOf(page, child)).getByRole('button', { name: /^Promote/ }).click();
  await page.getByRole('heading', { name: "Mnemos's Archive (1/3)" }).click();
  const archive = page.getByTestId('archive');
  const row = archive.locator(`tr[data-cell-id="${parent}"]`);
  await expect(row.locator('[data-trait="AFF"]')).toBeVisible();
  const panel = await actionsOf(page, row);
  await panel.getByRole('button', { name: `Keep blueprint ${parent}` }).click();
  await expect(
    panel.getByRole('button', { name: `Stop keeping blueprint ${parent}` }),
  ).toBeVisible();
  await expect(row).toContainText('Kept');
});

test('shows a report after a long time away', async ({ page }) => {
  await assignProducers(page, 2);
  await page.clock.fastForward('08:00:00');
  const report = page.getByRole('status').filter({ hasText: 'While you were away' });
  await expect(report).toContainText('While you were away (8 h)');
  await expect(report).toContainText('Cells retired: 2');
  await expect(report).toContainText('estimated');
  await report.getByRole('button', { name: 'OK' }).click();
  await expect(report).toHaveCount(0);
});
