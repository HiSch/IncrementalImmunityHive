// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  traitsOf,
  breedingSeconds,
  breedingTicks,
  chamberCapacity,
  isChamberFull,
} from '../../core/breeding';
import type { GameController } from '../../app/game';
import { isUnlocked } from '../../core/battle';
import { freeSlots } from '../../core/colony';
import type { GameData } from '../../core/data';
import { LINEAGES, ROLES, type Antibody, type Role } from '../../core/state';
import { isScreened, toleranceBand } from '../../core/tolerance';
import { CellTable, type CellRow, type ExtraColumn } from '../CellTable';
import { bestPicks, compareCells, formatScore, type Comparison } from '../compare';
import { formatDuration, formatValue } from '../format';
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
  const comparisons = new Map(
    chamber.map((cell) => [cell.id, { cell, cmp: compareCells(cell, pair[cell.lineage], data) }]),
  );
  const best = bestPicks(comparisons);

  return (
    <section class="screen" aria-labelledby="hive-heading">
      <h2 id="hive-heading">{t('hive.heading')}</h2>
      <details class="help">
        <summary>{t('hive.howTo')}</summary>
        <p>{t('hive.intro')}</p>
      </details>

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
        <p class={full ? 'warning' : 'muted small'}>
          {full ? t('hive.paused') : t('hive.nextIn', { time: formatDuration(remaining) })}
          {!full && (
            <>
              {' · '}
              {t('hive.interval', { time: formatDuration(breedingSeconds(state, data)) })}
            </>
          )}
        </p>
      </div>

      <PrimingSection game={game} />

      <h3 id="chamber-heading">
        {t('hive.chamberHeading', {
          count: chamber.length,
          capacity: chamberCapacity(state, data),
        })}
      </h3>
      <p class="muted small">
        {chamber.length > 0
          ? t('hive.legend')
          : t(state.stats.born > 0 ? 'hive.chamberWaiting' : 'hive.chamberEmpty')}
      </p>
      <CellTable
        data={data}
        screened={isScreened(state, data)}
        caption={t('hive.tableCaption')}
        testId="chamber"
        columns={[verdictColumn]}
        preferredId={[...best][0] ?? chamber[0]?.id ?? null}
        groups={LINEAGES.map((lineage) => ({
          key: lineage,
          label: t('hive.group', { name: slotName(lineage), lineage: t(`lineage.${lineage}`) }),
          rows: [
            {
              cell: pair[lineage],
              title: slotName(lineage),
              testId: 'parent',
              class: 'parent-row',
            },
            ...chamber
              .filter((cell) => cell.lineage === lineage)
              .map((cell): CellRow => {
                const result = comparisons.get(cell.id)!.cmp;
                const isBest = best.has(cell.id);
                return {
                  cell,
                  testId: 'offspring',
                  class: `verdict-edge-${isBest ? 'best' : result.verdict}`,
                  compare: { cell: pair[lineage], name: slotName(lineage), result },
                  actions: (
                    <OffspringActions game={game} cell={cell} result={result} best={isBest} />
                  ),
                };
              }),
          ],
        }))}
      />
      <ArchiveSection game={game} />
      <p class="muted small" data-testid="stats">
        {t('hive.stats', { ...state.stats })}
      </p>
    </section>
  );
}

const slotName = (lineage: 'B' | 'T') => t(`hive.slot.${lineage}`);

const VERDICT_KEYS = {
  better: 'verdict.better',
  mixed: 'verdict.mixed',
  same: 'verdict.same',
  worse: 'verdict.worse',
} as const;

const VERDICT_SYMBOLS = { better: '▲', mixed: '◆', same: '=', worse: '▼' } as const;

/** "vs parent" column: verdict symbol and overall change; ★ marks the best pick. */
const verdictColumn: ExtraColumn = {
  key: 'verdict',
  header: t('table.verdict'),
  title: t('table.verdictName'),
  render: (row) => {
    const result = row.compare?.result;
    if (!result) return <span class="muted small">{t('table.parent')}</span>;
    const best = row.class === 'verdict-edge-best';
    return (
      <span
        class={`verdict-cell verdict-${result.verdict}`}
        data-testid="verdict"
        data-verdict={result.verdict}
        title={t(VERDICT_KEYS[result.verdict], {
          name: row.compare!.name,
          ups: result.ups,
          downs: result.downs,
        })}
      >
        {best && <span class="best-star">{t('verdict.bestShort')}</span>}
        <span aria-hidden="true">{VERDICT_SYMBOLS[result.verdict]}</span>{' '}
        {result.verdict === 'same' ? '' : formatScore(result.score)}
        <span class="sr-only">
          {best ? `${t('verdict.best')}, ` : ''}
          {t(VERDICT_KEYS[result.verdict], {
            name: row.compare!.name,
            ups: result.ups,
            downs: result.downs,
          })}
        </span>
      </span>
    );
  },
};

/** Actions for the selected offspring: its verdict in words, promote, recycle, assign. */
function OffspringActions({
  game,
  cell,
  result,
  best,
}: {
  readonly game: GameController;
  readonly cell: Antibody;
  readonly result: Comparison;
  readonly best: boolean;
}) {
  const { data, state } = game;
  const name = slotName(cell.lineage);
  const traits = traitsOf(cell, data);
  return (
    <>
      <p class="verdict" data-testid="verdict-text">
        <strong class="cell-id">{cell.id}</strong>
        {best && <span class="badge best">{t('verdict.best')}</span>}
        <span class={`badge verdict-${result.verdict}`}>
          {t(VERDICT_KEYS[result.verdict], { name, ups: result.ups, downs: result.downs })}
        </span>
        {result.verdict !== 'same' && (
          <span class="muted small" title={t('verdict.scoreHint')}>
            {t('verdict.score', { score: formatScore(result.score) })}
          </span>
        )}
      </p>
      {isScreened(state, data) && toleranceBand(cell, data) === 'low' && (
        <p class="warning small" data-testid="low-tolerance">
          {t('hive.lowTolerance')}
        </p>
      )}
      <div class="actions">
        <button
          type="button"
          class={best || result.verdict === 'better' ? 'button primary' : 'button'}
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
      <div class="actions assign-options">
        <span class="small muted assign-label">{t('hive.assignAs')}</span>
        {ROLES.map((role) => {
          const free = freeSlots(state, data, role);
          const roleName = t(`role.${role}.name`);
          const trait = roleTrait(role, data);
          const text = t('hive.assign', { role: roleName, free });
          const uses = t('hive.assignUses', {
            trait: t(`trait.${trait}.short`),
            value: formatValue(traits[trait] as number),
          });
          return (
            <button
              key={role}
              type="button"
              class="button"
              disabled={free <= 0}
              aria-label={`${text} · ${uses}, ${t('hive.assignLabel', { id: cell.id, role: roleName })}`}
              onClick={() => game.dispatch({ type: 'assign', cellId: cell.id, role })}
            >
              {text}
              <span class="small muted-inline">
                {' · '}
                {uses}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The main trait a role works with. */
function roleTrait(role: Role, data: GameData): string {
  if (role === 'producer') return data.colony.producer.trait;
  if (role === 'supplier') return data.colony.supplier.trait;
  return data.battle.traits.affinity;
}

/** Antigen samples from battles prime Thal towards a pathogen family. */
function PrimingSection({ game }: { readonly game: GameController }) {
  const { data, state } = game;
  const p = data.battle.priming;
  const { priming } = state.breeding;
  const total = Object.values(state.antigens).reduce((sum, n) => sum + n, 0);
  if (!isUnlocked(state, p.unlock)) {
    return total > 0 ? (
      <p class="muted small" data-testid="priming">
        {t('priming.locked', { wave: p.unlock?.wave ?? 0 })}
      </p>
    ) : null;
  }
  return (
    <section aria-labelledby="priming-heading" data-testid="priming">
      <h3 id="priming-heading">{t('priming.heading')}</h3>
      <p class="muted small">
        {t('priming.text', {
          cost: p.cost,
          offspring: p.offspring,
          chance: Math.round(p.flipChance * 100),
        })}
      </p>
      {priming && (
        <p class="notice small">
          {t('priming.active', { family: t(`profile.${priming.family}`), left: priming.left })}
        </p>
      )}
      <div class="actions">
        {data.pathogens.families.map((f) => {
          const have = state.antigens[f.id] ?? 0;
          return (
            <button
              key={f.id}
              type="button"
              class="button small"
              disabled={have < p.cost}
              onClick={() => game.dispatch({ type: 'prime', family: f.id })}
            >
              {t('priming.button', { family: t(`profile.${f.id}`), have, cost: p.cost })}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Mnemos's Archive: blueprints of replaced parents, folded away by default. */
function ArchiveSection({ game }: { readonly game: GameController }) {
  const { data, state } = game;
  const { blueprints } = state.archive;
  return (
    <details class="section">
      <summary>
        <h3 id="archive-heading">
          {t('archive.headingCount', {
            count: blueprints.length,
            slots: data.colony.archiveSlots,
          })}
        </h3>
      </summary>
      <p class="muted small">{t('archive.intro', { slots: data.colony.archiveSlots })}</p>
      {blueprints.length === 0 ? (
        <p class="muted">{t('archive.empty')}</p>
      ) : (
        <CellTable
          data={data}
          screened={isScreened(state, data)}
          caption={t('archive.tableCaption')}
          testId="archive"
          columns={[
            {
              key: 'kept',
              header: t('archive.keptShort'),
              title: t('archive.kept'),
              render: (row) =>
                blueprints.find((b) => b.cell.id === row.cell.id)?.pinned ? (
                  <span title={t('archive.kept')}>
                    <span aria-hidden="true">📌</span>
                    <span class="sr-only">{t('archive.kept')}</span>
                  </span>
                ) : (
                  ''
                ),
            },
          ]}
          groups={[
            {
              key: 'archive',
              rows: blueprints.map((b) => ({
                cell: b.cell,
                testId: 'blueprint',
                actions: (
                  <div class="actions">
                    <button
                      type="button"
                      class="button small"
                      aria-label={t(b.pinned ? 'archive.unkeepLabel' : 'archive.keepLabel', {
                        id: b.cell.id,
                      })}
                      aria-pressed={b.pinned}
                      onClick={() =>
                        game.dispatch({
                          type: 'pinBlueprint',
                          cellId: b.cell.id,
                          pinned: !b.pinned,
                        })
                      }
                    >
                      {t(b.pinned ? 'archive.unkeep' : 'archive.keep')}
                    </button>
                  </div>
                ),
              })),
            },
          ]}
        />
      )}
    </details>
  );
}
