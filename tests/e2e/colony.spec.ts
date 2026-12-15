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

async function assignProducers(page: Page, count: number) {
  await page.clock.runFor(ONE_OFFSPRING_MS * count);
  for (let i = 0; i < count; i++) {
    const cell = chamber(page).first();
    await cell.getByText('Assign').click();
    await cell.getByRole('button', { name: /as Producer/ }).click();
  }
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
  await child.getByRole('button', { name: /^Promote/ }).click();
  await page.getByRole('heading', { name: "Mnemos's Archive (1/3)" }).click();
  const archive = page.getByTestId('archive');
  await expect(archive.locator(`[data-cell-id="${parent}"]`)).toBeVisible();
  await archive.getByRole('button', { name: `Keep blueprint ${parent}` }).click();
  await expect(
    archive.getByRole('button', { name: `Stop keeping blueprint ${parent}` }),
  ).toBeVisible();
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
