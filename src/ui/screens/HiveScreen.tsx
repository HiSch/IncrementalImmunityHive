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
import { CellCard } from '../CellCard';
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
      {chamber.length === 0 ? (
        <p class="muted">{t('hive.chamberEmpty')}</p>
      ) : (
        <>
          <p class="muted small">{t('hive.legend')}</p>
          <div class="cards" aria-labelledby="chamber-heading" data-testid="chamber">
            {chamber.map((cell) => (
              <OffspringCard
                key={cell.id}
                game={game}
                cell={cell}
                result={comparisons.get(cell.id)!.cmp}
                best={best.has(cell.id)}
              />
            ))}
          </div>
        </>
      )}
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

/** One offspring: its verdict against the parent it could replace, and the actions. */
function OffspringCard({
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
  const parent = state.breeding.pair[cell.lineage];
  const name = slotName(cell.lineage);
  const verdict = (
    <p class="verdict" data-testid="verdict" data-verdict={result.verdict}>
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
  );
  return (
    <CellCard
      cell={cell}
      data={data}
      compareWith={{ cell: parent, name, result }}
      class={`offspring verdict-edge-${best ? 'best' : result.verdict}`}
      summary={verdict}
    >
      <div class="actions">
        <button
          type="button"
          class={best || result.verdict === 'better' ? 'button primary' : 'button'}
          aria-label={t('hive.promote', { name })}
          onClick={() => game.dispatch({ type: 'promote', cellId: cell.id })}
        >
          {t('hive.promoteShort')}
        </button>
        <button
          type="button"
          class="button"
          onClick={() => game.dispatch({ type: 'recycle', cellId: cell.id })}
        >
          {t('hive.recycle', { amount: data.breeding.recycleAminoAcids })}
        </button>
        <AssignMenu game={game} cell={cell} />
      </div>
    </CellCard>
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

/** Assigning is a secondary choice, so the three role buttons fold away. */
function AssignMenu({ game, cell }: { readonly game: GameController; readonly cell: Antibody }) {
  const { data, state } = game;
  const traits = traitsOf(cell, data);
  const anyFree = ROLES.some((role) => freeSlots(state, data, role) > 0);
  return (
    <details class="assign">
      <summary class="button">{t(anyFree ? 'hive.assignMenu' : 'hive.assignMenuFull')}</summary>
      <div class="assign-options">
        {ROLES.map((role) => {
          const free = freeSlots(state, data, role);
          const roleName = t(`role.${role}.name`);
          const trait = roleTrait(role, data);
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
              <span class="small muted-inline">
                {' · '}
                {t('hive.assignUses', {
                  trait: t(`trait.${trait}.short`),
                  value: formatValue(traits[trait] as number),
                })}
              </span>
            </button>
          );
        })}
      </div>
    </details>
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
    </details>
  );
}
