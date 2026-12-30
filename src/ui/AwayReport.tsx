// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { RESOURCES } from '../core/data';
import { formatDuration, formatSigned } from './format';
import { t } from './i18n';
import { useGame } from './useGame';

/** Resource changes as "+12 AA, −3 CYT"; unchanged resources are left out. */
export function resourceChanges(values: Readonly<Record<string, number>>): string {
  return RESOURCES.filter((r) => formatSigned(values[r] ?? 0) !== '0')
    .map((r) => `${formatSigned(values[r]!)} ${t(`resource.${r}.short`)}`)
    .join(', ');
}

/** What happened while the player was away (Technical Concept: "Offline progress"). */
export function AwayReport() {
  const game = useGame();
  const report = game.away;
  if (!report) return null;
  const { save } = game.data.breeding;
  const changes = resourceChanges(report.resources);
  return (
    <section class="notice away" role="status" aria-labelledby="away-heading">
      <h2 id="away-heading" class="away-heading">
        {t('away.heading', { duration: formatDuration(report.seconds) })}
      </h2>
      <ul class="plain">
        <li>{t('away.born', { count: report.born })}</li>
        {report.retired > 0 && <li>{t('away.retired', { count: report.retired })}</li>}
        {report.victories > 0 && <li>{t('away.victories', { count: report.victories })}</li>}
        {report.defected > 0 && <li>{t('away.defected', { count: report.defected })}</li>}
        {report.autoStopped && <li>{t('away.autoStopped')}</li>}
        {changes && <li>{t('away.resources', { changes })}</li>}
        {report.chamberFull && <li>{t('away.chamberFull')}</li>}
      </ul>
      {report.projected && (
        <p class="muted small">
          {t('away.projected', { exact: formatDuration(save.exactSeconds) })}
        </p>
      )}
      {report.cappedSeconds > 0 && (
        <p class="muted small">
          {t('away.capped', {
            cap: formatDuration(save.offlineCapSeconds),
            duration: formatDuration(report.cappedSeconds),
          })}
        </p>
      )}
      <button type="button" class="button small" onClick={() => game.dismissAway()}>
        {t('away.dismiss')}
      </button>
    </section>
  );
}
