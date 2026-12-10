// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { t } from '../i18n';

/** Placeholder for the main game screen; breeding arrives in milestone 2. */
export function HiveScreen() {
  return (
    <section class="screen" aria-labelledby="hive-heading">
      <h2 id="hive-heading">{t('hive.heading')}</h2>
      <p>{t('hive.intro')}</p>
      <p class="muted">{t('hive.comingSoon')}</p>
    </section>
  );
}
