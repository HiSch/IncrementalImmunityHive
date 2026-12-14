// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  breedingSeconds,
  breedingTicks,
  chamberCapacity,
  isChamberFull,
} from '../../core/breeding';
import { freeSlots } from '../../core/colony';
import { LINEAGES, ROLES } from '../../core/state';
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
        {t('hive.chamberHeading', {
          count: chamber.length,
          capacity: chamberCapacity(state, data),
        })}
      </h3>
      {chamber.length === 0 ? (
        <p class="muted">{t('hive.chamberEmpty')}</p>
      ) : (
        <div class="cards" aria-labelledby="chamber-heading" data-testid="chamber">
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
                  {ROLES.map((role) => {
                    const free = freeSlots(state, data, role);
                    const roleName = t(`role.${role}.name`);
                    return (
                      <button
                        key={role}
                        type="button"
                        class="button"
                        disabled={free <= 0}
                        aria-label={t('hive.assignLabel', { id: cell.id, role: roleName, free })}
                        onClick={() => game.dispatch({ type: 'assign', cellId: cell.id, role })}
                      >
                        {t('hive.assign', { role: roleName, free })}
                      </button>
                    );
                  })}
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
      <ArchiveSection />
      <p class="muted small" data-testid="stats">
        {t('hive.stats', { ...state.stats })}
      </p>
    </section>
  );
}

/** Mnemos's Archive: blueprints of replaced parents. */
function ArchiveSection() {
  const game = useGame();
  const { data, state } = game;
  const { blueprints } = state.archive;
  return (
    <>
      <h3 id="archive-heading">{t('archive.heading')}</h3>
      <p class="muted small">{t('archive.intro', { slots: data.colony.archiveSlots })}</p>
      {blueprints.length === 0 ? (
        <p class="muted">{t('archive.empty')}</p>
      ) : (
        <div class="cards" aria-labelledby="archive-heading" data-testid="archive">
          {blueprints.map((b) => (
            <CellCard key={b.cell.id} cell={b.cell} data={data}>
              <div class="actions">
                {b.pinned && <span class="tag">{t('archive.kept')}</span>}
                <button
                  type="button"
                  class="button small"
                  aria-label={t(b.pinned ? 'archive.unkeepLabel' : 'archive.keepLabel', {
                    id: b.cell.id,
                  })}
                  aria-pressed={b.pinned}
                  onClick={() =>
                    game.dispatch({ type: 'pinBlueprint', cellId: b.cell.id, pinned: !b.pinned })
                  }
                >
                  {t(b.pinned ? 'archive.unkeep' : 'archive.keep')}
                </button>
              </div>
            </CellCard>
          ))}
        </div>
      )}
    </>
  );
}
