// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { exportSave } from '../../src/persistence/codec';
import { migrate } from '../../src/persistence/migrate';
import { actionsOf, assignFirst, chamber, ONE_OFFSPRING_MS, openGame } from './helpers';

const bar = (page: Page) => page.getByTestId('story-bar');
const dialog = (page: Page) => page.getByTestId('story-dialog');

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const button of await page.getByRole('button').all()) {
    expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

test('the prologue opens by itself and leads into the first goal', async ({ page }) => {
  await page.goto('./');
  await expect(dialog(page)).toContainText('The First Fever');
  await expect(dialog(page)).toContainText('Mnemos:');
  await expect(dialog(page).getByTestId('goal')).toContainText('Wait for the first offspring');
  await dialog(page).getByRole('link', { name: 'Go to Hive' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(bar(page)).toHaveText(/Goal: Wait for the first offspring/);

  // It does not come back.
  await page.getByRole('link', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'Save now' }).click();
  await expect(page.getByTestId('save-message')).toHaveText('Saved.');
  await page.reload();
  await expect(bar(page)).toContainText('Goal:');
  await expect(dialog(page)).toBeHidden();
});

test('guides a new player through breeding, colony and battle', async ({ page }) => {
  test.slow();
  await openGame(page);
  const readScene = async (title: string) => {
    await expect(bar(page)).toContainText(`New scene: ${title}`);
    await bar(page).click();
    await expect(dialog(page).getByRole('heading')).toHaveText(title);
    await dialog(page).getByRole('button', { name: 'Close' }).click();
    await expect(dialog(page)).toBeHidden();
  };

  await page.clock.runFor(ONE_OFFSPRING_MS);
  await readScene('The First Child');
  await expect(bar(page)).toContainText('Goal: Promote a better offspring');
  const panel = await actionsOf(page, chamber(page).first());
  await panel.getByRole('button', { name: /^Promote/ }).click();
  await page.clock.runFor(200);
  await readScene('A New Generation');

  await expect(bar(page)).toContainText('Goal: Put two producers to work (0/2)');
  await page.clock.runFor(ONE_OFFSPRING_MS * 2);
  await assignFirst(page, 2, 'Producer');
  await page.clock.runFor(200);
  await readScene('Plasma Cells');

  await expect(bar(page)).toContainText('Goal: Extend the Nutrient Ducts');
  await page.clock.runFor(55_000);
  await bar(page).click();
  await dialog(page).getByRole('link', { name: 'Go to Colony' }).click();
  await page.getByRole('button', { name: /^Upgrade: .*, Nutrient Ducts/ }).click();
  await page.clock.runFor(200);

  await expect(bar(page)).toContainText('Goal: Assign three defenders (0/3)');
  await page.getByRole('link', { name: 'Hive', exact: true }).click();
  await page.clock.runFor(ONE_OFFSPRING_MS * 3);
  await assignFirst(page, 3, 'Defender');
  await page.clock.runFor(200);
  await readScene('Three Volunteers');

  await expect(bar(page)).toContainText('Goal: Win your first battle');
  await page.getByRole('link', { name: 'Battle' }).click();
  await page.getByTestId('fight').click();
  await page.clock.runFor(200);
  await readScene('First Contact');
  await expect(bar(page)).toContainText('Goal: Clear wave 3 of the Airways (1/3)');

  // The story screen keeps the scenes and shows how Mara is doing.
  await page.getByRole('link', { name: 'Story', exact: true }).click();
  await expect(page.getByTestId('mara')).toContainText('runny nose');
  await expect(page.getByRole('heading', { name: 'Goals of act 1 (6/13)' })).toBeVisible();
  const scene = page.getByTestId('story-log').locator('details');
  await expect(scene).toHaveCount(6);
  await scene.last().locator('summary').click();
  await expect(scene.last()).toContainText('Soma');
  await expectNoOverflow(page);
});

test('an advanced game has auto-battle, tolerance bands and scenes to catch up on', async ({
  page,
}) => {
  const fixture = new URL('../unit/fixtures/save-v4.json', import.meta.url);
  const save = migrate(JSON.parse(readFileSync(fixture, 'utf8')));
  await openGame(page);
  await page.getByRole('link', { name: 'Options' }).click();
  await page.getByLabel('Export text to import').fill(exportSave(save));
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-message')).toHaveText('Game imported.');

  await bar(page).click();
  await dialog(page).getByRole('button', { name: 'Next scene' }).click();
  await dialog(page).getByRole('button', { name: 'Skip to the goal' }).click();
  await expect(dialog(page).getByTestId('goal')).toContainText('every goal of act 1');
  await dialog(page).getByRole('button', { name: 'Close' }).click();

  await page.getByRole('link', { name: 'Hive', exact: true }).click();
  await expect(page.getByTestId('parent').first().locator('[data-trait="TOL"]')).toContainText(
    /low|med|high/,
  );
  await expectNoOverflow(page);
  await page.getByRole('link', { name: 'Colony' }).click();
  await expect(page.getByTestId('colony-mood')).toContainText('collapsed');

  await page.getByRole('link', { name: 'Battle' }).click();
  const auto = page.getByTestId('auto-battle');
  await expect(auto).toContainText('Auto-battle is on: Airways, wave 12');
  await expect(page.getByTestId('fight')).toBeDisabled();
  await expect(page.getByTestId('fight-status')).toContainText('Mara has collapsed');
  await auto.getByRole('button', { name: 'Stop auto-battle' }).click();
  await expect(auto.getByRole('button', { name: /^Repeat wave/ })).toBeVisible();
  await expectNoOverflow(page);
});
