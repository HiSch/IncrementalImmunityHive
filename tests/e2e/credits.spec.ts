// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from '@playwright/test';
import { dismissPrologue } from './helpers';

// Guards the attribution required by the additional term under AGPLv3 §7(b)
// and the source link required by §13. These must never disappear.
test('credits screen shows the attribution and both required links', async ({ page }) => {
  await page.goto('./');
  await dismissPrologue(page);
  await page.getByRole('link', { name: 'Credits' }).click();
  await expect(page).toHaveURL(/#\/credits$/);

  const attribution = page.getByTestId('attribution');
  await expect(attribution).toContainText('Incremental Immunity Hive by HiSch');
  await expect(attribution.getByRole('link', { name: 'HiSch' })).toHaveAttribute(
    'href',
    'https://github.com/HiSch',
  );
  await expect(page.getByTestId('source-link')).toHaveAttribute(
    'href',
    'https://github.com/HiSch/IncrementalImmunityHive',
  );
  await expect(page.getByTestId('third-party')).toContainText('preact');
  await expect(page.getByTestId('ai-notice')).toContainText('written by AI');
});

test('license files ship with the build', async ({ request }) => {
  for (const file of ['LICENSE', 'LICENSE-ADDITIONAL-TERMS.md', 'THIRD_PARTY_NOTICES.md']) {
    const response = await request.get(file);
    expect(response.ok(), file).toBe(true);
  }
  const terms = await (await request.get('LICENSE-ADDITIONAL-TERMS.md')).text();
  expect(terms).toContain('Incremental Immunity Hive by HiSch');
});
