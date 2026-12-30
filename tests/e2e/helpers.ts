// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, type Locator, type Page } from '@playwright/test';

/** With the founders, one offspring arrives about every 21.1 seconds. */
export const ONE_OFFSPRING_MS = 22_000;

/** Offspring rows of the Hive table. */
export const chamber = (page: Page) => page.getByTestId('chamber').getByTestId('offspring');

/** Selects a table row (if it is not selected yet) and returns its action panel. */
export async function actionsOf(page: Page, row: Locator): Promise<Locator> {
  const id = await row.getAttribute('data-cell-id');
  const select = row.getByRole('button', { name: /actions for/ });
  if ((await select.getAttribute('aria-expanded')) !== 'true') await select.click();
  const panel = page.locator(`[data-testid="row-actions"][data-cell-id="${id}"]`);
  await expect(panel).toBeVisible();
  return panel;
}

/** Assigns the first offspring `count` times to a role. */
export async function assignFirst(page: Page, count: number, role: string) {
  for (let i = 0; i < count; i++) {
    const row = chamber(page).first();
    const id = await row.getAttribute('data-cell-id');
    const panel = await actionsOf(page, row);
    await panel.getByRole('button', { name: new RegExp(`as ${role}`) }).click();
    // The screen redraws on the next animation frame; wait for it before the next pick.
    await expect(page.locator(`tr[data-cell-id="${id}"]`)).toHaveCount(0);
  }
}

/** Closes the prologue, which opens by itself in a new game. */
export async function dismissPrologue(page: Page) {
  const prologue = page.getByTestId('story-dialog');
  await expect(prologue).toContainText('The First Fever');
  await prologue.getByRole('button', { name: 'Close' }).click();
  await expect(prologue).toBeHidden();
}

export async function openGame(page: Page) {
  await page.clock.install();
  await page.goto('./');
  await page.clock.runFor(200);
  await dismissPrologue(page);
  await expect(page.getByRole('table', { name: /Breeding pair and offspring/ })).toBeVisible();
}
