// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  breedingSeconds,
  breedingTicks,
  chamberCapacity,
  isChamberFull,
} from '../../core/breeding';
import { LINEAGES } from '../../core/state';
import { CellCard } from '../CellCard';
import { formatDuration } from '../format';
import { t } from '../i18n';
import { useGame } from '../useGame';

/** The breeding loop: the pair, the breeding timer and the Selection Chamber. */
export function HiveScreen() {
  const game = useGame();
  const { data } = game;
  if (!game.ready) {
    return (
      <section class="screen" aria-labelledby="hive-heading">
        <h2 id="hive-heading">{t('hive.heading')}</h2>
        <p class="muted">{t('game.loading')}</p>
      </section>
    );
  }
  const state = game.state;
  const { pair, chamber, progress } = state.breeding;
  const needed = breedingTicks(state, data);
  const full = isChamberFull(state, data);
  const remaining = (needed - progress) / data.breeding.tickRate;
  const slotName = (lineage: 'B' | 'T') => t(`hive.slot.${lineage}`);

  return (
    <section class="screen" aria-labelledby="hive-heading">
      <h2 id="hive-heading">{t('hive.heading')}</h2>
      <p>{t('hive.intro')}</p>

      {game.away && (
        <p class="notice" role="status">
          {t('hive.away', { duration: formatDuration(game.away.seconds), born: game.away.born })}{' '}
          <button type="button" class="button small" onClick={() => game.dismissAway()}>
            {t('hive.awayDismiss')}
          </button>
        </p>
      )}

      <h3>{t('hive.pairHeading')}</h3>
      <div class="cards">
        {LINEAGES.map((lineage) => (
          <CellCard key={lineage} cell={pair[lineage]} data={data} title={slotName(lineage)} />
        ))}
      </div>

      <div class="breeding-status" data-testid="breeding-status">
        <div
          class="meter"
          role="progressbar"
          aria-label={t('hive.interval', { time: formatDuration(breedingSeconds(state, data)) })}
          aria-valuemin={0}
          aria-valuemax={needed}
          aria-valuenow={Math.min(progress, needed)}
        >
          <span style={{ width: `${Math.min(100, (progress / needed) * 100)}%` }} />
        </div>
        <p class={full ? 'warning' : 'muted'}>
          {full ? t('hive.paused') : t('hive.nextIn', { time: formatDuration(remaining) })}
          {!full && (
            <>
              {' · '}
              {t('hive.interval', { time: formatDuration(breedingSeconds(state, data)) })}
            </>
          )}
        </p>
      </div>

      <h3 id="chamber-heading">
        {t('hive.chamberHeading', { count: chamber.length, capacity: chamberCapacity(data) })}
      </h3>
      {chamber.length === 0 ? (
        <p class="muted">{t('hive.chamberEmpty')}</p>
      ) : (
        <div class="cards" aria-labelledby="chamber-heading">
          {chamber.map((cell) => {
            const name = slotName(cell.lineage);
            return (
              <CellCard
                key={cell.id}
                cell={cell}
                data={data}
                compareWith={{ cell: pair[cell.lineage], name }}
              >
                <div class="actions">
                  <button
                    type="button"
                    class="button primary"
                    onClick={() => game.dispatch({ type: 'promote', cellId: cell.id })}
                  >
                    {t('hive.promote', { name })}
                  </button>
                  <button
                    type="button"
                    class="button"
                    onClick={() => game.dispatch({ type: 'recycle', cellId: cell.id })}
                  >
                    {t('hive.recycle', { amount: data.breeding.recycleAminoAcids })}
                  </button>
                </div>
              </CellCard>
            );
          })}
        </div>
      )}
      <p class="muted small">{t('hive.assignLater')}</p>
      <p class="muted small" data-testid="stats">
        {t('hive.stats', { ...state.stats })}
      </p>
    </section>
  );
}
