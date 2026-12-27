// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useMemo, useState } from 'preact/hooks';
import type { GameController } from '../../app/game';
import {
  familyOf,
  highestWave,
  isUnlocked,
  regionById,
  regionProgress,
  simulateBattle,
  squadFor,
  unlockedRegions,
  waveEnemies,
  waveRewards,
  type BattleResult,
  type WaveEnemy,
} from '../../core/battle';
import { canAfford, membersIn, slotCount } from '../../core/colony';
import type { Amounts, RegionData, ResourceId } from '../../core/data';
import type { LastBattle, Member } from '../../core/state';
import { isScreened } from '../../core/tolerance';
import { CellTable } from '../CellTable';
import { logAt, unitName, unitsAt, type UnitState } from '../battleLog';
import { formatDuration, formatValue } from '../format';
import { t } from '../i18n';
import { useGame } from '../useGame';

/** The log replays at this multiple of real time. */
const REPLAY_SPEED = 4;
const LOG_LINES = 12;

function costText(cost: Amounts): string {
  const parts = (Object.entries(cost) as [ResourceId, number][]).map(
    ([r, amount]) => `${formatValue(amount)} ${t(`resource.${r}.short`)}`,
  );
  return parts.length ? parts.join(' + ') : t('battle.free');
}

function percent(value: number): string {
  return `${Math.round(value * 100)} %`;
}

/** Groups equal enemies: "4× Rhinal virion". */
function groups(enemies: readonly WaveEnemy[]) {
  const out: { enemy: WaveEnemy; count: number }[] = [];
  for (const e of enemies) {
    const same = out.find((g) => g.enemy.id === e.id && g.enemy.hp === e.hp);
    if (same) same.count += 1;
    else out.push({ enemy: e, count: 1 });
  }
  return out;
}

function WavePreview({
  game,
  region,
  wave,
}: {
  game: GameController;
  region: RegionData;
  wave: number;
}) {
  const { data, state } = game;
  const family = familyOf(data, region);
  const rewards = waveRewards(data, region, wave);
  const resistance = Object.entries(regionProgress(state, region.id).resistance).filter(
    ([, v]) => v > 0,
  );
  const squad = squadFor(state, data, region);
  const old = squad.filter((f) => f.oldStrain).length;
  return (
    <div class="card" data-testid="wave-preview">
      <p class="card-head">
        <strong class="card-title">{t('battle.waveTitle', { wave, waves: region.waves })}</strong>
      </p>
      <ul class="plain">
        {groups(waveEnemies(region, wave)).map(({ enemy, count }) => (
          <li key={`${enemy.id}-${enemy.hp}`}>
            {t('battle.enemyLine', {
              count,
              name: t(`enemy.${enemy.id}.name`),
              hp: formatValue(enemy.hp),
              damage: formatValue(enemy.damage),
              time: formatValue(enemy.attackSeconds),
            })}
            {enemy.role !== 'basic' && <span class="tag"> {t(`battle.role.${enemy.role}`)}</span>}
            {enemy.armour ? (
              <span class="muted small">
                {' '}
                {t('battle.armour', { armour: formatValue(enemy.armour) })}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      <p class="muted small">{t(`family.${family.id}.behaviour`)}</p>
      {resistance.length > 0 && (
        <p class="warning small">
          {t('battle.resistance', {
            list: resistance
              .map(([profile, v]) => `${t(`profile.${profile}`)} ${percent(v)}`)
              .join(', '),
          })}
        </p>
      )}
      {old > 0 && family.drift && (
        <p class="warning small">
          {t('battle.oldStrain', { count: old, penalty: percent(1 - family.drift.damageFactor) })}
        </p>
      )}
      <p class="small">
        {t('battle.rewards', {
          amount: rewards.aminoAcids,
          antigens: rewards.antigens,
          family: t(`profile.${family.id}`),
        })}
      </p>
    </div>
  );
}

/** Isotype choice for one defender; changing it costs resources. */
function IsotypeSelect({ game, member }: { game: GameController; member: Member }) {
  const { data, state } = game;
  const current = member.isotype ?? data.battle.isotypes[0]!.id;
  const options = data.battle.isotypes.filter((i) => isUnlocked(state, i.unlock));
  const selectId = `iso-${member.cell.id}`;
  return (
    <div class="actions">
      <label for={selectId} class="small">
        {t('battle.isotype')}
      </label>
      <select
        id={selectId}
        class="select"
        value={current}
        onChange={(e) =>
          game.dispatch({
            type: 'setIsotype',
            cellId: member.cell.id,
            isotype: (e.currentTarget as HTMLSelectElement).value,
          })
        }
      >
        {options.map((iso) => (
          <option
            key={iso.id}
            value={iso.id}
            disabled={iso.id !== current && !canAfford(state.resources, iso.cost)}
          >
            {iso.id === current
              ? t(`isotype.${iso.id}.name`)
              : t('battle.isotypeOption', {
                  name: t(`isotype.${iso.id}.name`),
                  cost: costText(iso.cost),
                })}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The squad side by side: isotype, wins and time left, then every trait. */
function SquadTable({ game, squad }: { game: GameController; squad: readonly Member[] }) {
  const { data, state } = game;
  const byId = new Map(squad.map((m) => [m.cell.id, m]));
  const member = (id: string) => byId.get(id)!;
  return (
    <CellTable
      data={data}
      screened={isScreened(state, data)}
      caption={t('battle.tableCaption')}
      testId="squad"
      columns={[
        {
          key: 'isotype',
          header: t('table.isotype'),
          title: t('battle.isotype'),
          render: (row) => {
            const iso = member(row.cell.id).isotype ?? data.battle.isotypes[0]!.id;
            return t(`isotype.${iso}.name`);
          },
        },
        {
          key: 'wins',
          header: t('table.wins'),
          render: (row) => member(row.cell.id).wins,
        },
        {
          key: 'retires',
          header: t('table.retires'),
          title: t('table.retiresName'),
          render: (row) =>
            formatDuration((member(row.cell.id).retiresTick - state.tick) / data.breeding.tickRate),
        },
      ]}
      groups={[
        {
          key: 'squad',
          rows: squad.map((m) => ({
            cell: m.cell,
            testId: 'squad-member',
            actions: <IsotypeSelect game={game} member={m} />,
          })),
        },
      ]}
    />
  );
}

function Bar({ unit }: { unit: UnitState }) {
  const share = unit.info.maxHp > 0 ? Math.max(0, unit.hp / unit.info.maxHp) : 0;
  const status =
    unit.hp <= 0
      ? t(unit.info.side === 'squad' ? 'battle.status.exhausted' : 'battle.status.destroyed')
      : unit.hidden
        ? t('battle.status.hidden')
        : '';
  const name = unitName(unit.info);
  const label = t('battle.hpLabel', {
    name,
    hp: formatValue(Math.max(0, unit.hp)),
    max: formatValue(unit.info.maxHp),
  });
  return (
    <li class={unit.hp <= 0 ? 'hp-row down' : 'hp-row'} data-testid="hp-row">
      <span class="hp-name">
        {name}
        {unit.info.isotype && <span class="muted small"> {unit.info.isotype}</span>}
      </span>
      <span
        class={`hp-bar ${unit.info.side}`}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={unit.info.maxHp}
        aria-valuenow={Math.max(0, unit.hp)}
      >
        <span style={{ width: `${share * 100}%` }} />
      </span>
      <span class="hp-value small">
        {formatValue(Math.max(0, unit.hp))}
        {status && <span class="muted"> {status}</span>}
      </span>
    </li>
  );
}

function BattleReplay({
  game,
  last,
  result,
}: {
  game: GameController;
  last: LastBattle;
  result: BattleResult;
}) {
  const { data, state } = game;
  const [skipped, setSkipped] = useState<number | null>(null);
  const elapsedTicks = (state.tick - last.tick) * REPLAY_SPEED;
  const done = skipped === last.tick || elapsedTicks >= result.ticks;
  const tick = done ? result.ticks : elapsedTicks;
  const units = unitsAt(result, tick);
  const region = regionById(data, last.input.region)!;
  const tissue = t(`region.${region.id}.tissue`);
  const lines = logAt(result, tick, LOG_LINES, tissue);
  const squad = units.filter((u) => u.info.side === 'squad');
  const enemies = units.filter((u) => u.info.side === 'enemy');
  return (
    <section aria-labelledby="last-battle-heading" data-testid="last-battle">
      <h3 id="last-battle-heading">
        {t('battle.lastHeading', { region: t(`region.${region.id}.name`), wave: last.input.wave })}
      </h3>
      <p class="muted small">
        {t('battle.clock', {
          time: formatValue(tick / data.breeding.tickRate),
          limit: data.battle.timeLimitSeconds,
        })}
      </p>
      <h4 class="small">{t('battle.squadHeading')}</h4>
      <ul class="hp-list">
        {squad.map((u) => (
          <Bar key={u.index} unit={u} />
        ))}
      </ul>
      <h4 class="small">{t('battle.enemiesHeading')}</h4>
      <ul class="hp-list">
        {enemies.map((u) => (
          <Bar key={u.index} unit={u} />
        ))}
      </ul>
      <ol class="battle-log" aria-label={t('battle.logLabel')}>
        {lines.map((l) => (
          <li key={l.key} class={`log-${l.tone}`}>
            <span class="muted">{formatValue(l.t / data.breeding.tickRate)} s</span> {l.text}
          </li>
        ))}
      </ol>
      {done ? (
        <p
          class={last.outcome === 'victory' ? 'notice' : 'warning'}
          role="status"
          data-testid="battle-outcome"
        >
          {t(`battle.outcome.${last.outcome}`)}
          {last.rewards &&
            ` ${t('battle.gained', {
              amount: last.rewards.aminoAcids,
              antigens: last.rewards.antigens,
              family: t(`profile.${region.family}`),
            })}`}
          {last.firstClear && ` ${t('battle.firstClear')}`}
          {last.friendlyHits > 0 && ` ${t('battle.friendlyFire', { count: last.friendlyHits })}`}
          {last.exhausted > 0 && ` ${t('battle.exhaustedCount', { count: last.exhausted })}`}
        </p>
      ) : (
        <div class="actions">
          <button type="button" class="button small" onClick={() => setSkipped(last.tick)}>
            {t('battle.skip')}
          </button>
        </div>
      )}
    </section>
  );
}

/** Repeats a cleared wave on its own: the switch, and why it waits or has stopped. */
function AutoBattle({
  game,
  region,
  wave,
}: {
  game: GameController;
  region: RegionData;
  wave: number;
}) {
  const { data, state } = game;
  const { minSoma, unlock } = data.battle.autoBattle;
  const { auto, autoStopped } = state.battle;
  const { cleared } = regionProgress(state, region.id);
  const target = Math.min(wave, cleared);
  if (!isUnlocked(state, unlock) && unlock) {
    return (
      <p class="muted small" data-testid="auto-battle">
        {t('auto.locked', { wave: unlock.wave, region: t(`region.${unlock.region}.name`) })}
      </p>
    );
  }
  return (
    <section aria-labelledby="auto-heading" data-testid="auto-battle">
      <h3 id="auto-heading">{t('auto.heading')}</h3>
      <p class="muted small">{t('auto.text', { soma: minSoma })}</p>
      {autoStopped && <p class="warning small">{t('auto.stopped')}</p>}
      {auto && (
        <p class="notice small">
          {state.soma < minSoma
            ? t('auto.waitSoma', { soma: minSoma })
            : membersIn(state, 'defender').length === 0
              ? t('auto.waitSquad')
              : t('auto.running', { region: t(`region.${auto.region}.name`), wave: auto.wave })}
        </p>
      )}
      <div class="actions">
        {auto ? (
          <button
            type="button"
            class="button small"
            onClick={() => game.dispatch({ type: 'autoBattle', target: null })}
          >
            {t('auto.stop')}
          </button>
        ) : (
          <button
            type="button"
            class="button small"
            disabled={target < 1}
            onClick={() =>
              game.dispatch({ type: 'autoBattle', target: { region: region.id, wave: target } })
            }
          >
            {t('auto.start', { wave: Math.max(1, target) })}
          </button>
        )}
      </div>
    </section>
  );
}

/** Region and wave picker, squad with isotypes, and the replayed text log of the last battle. */
export function BattleScreen() {
  const game = useGame();
  const { data, state } = game;
  const regions = unlockedRegions(state, data);
  const [regionId, setRegionId] = useState<string | null>(null);
  const [chosenWave, setChosenWave] = useState<number | null>(null);
  const last = state.battle.last;
  const result = useMemo(() => (last ? simulateBattle(last.input, data) : null), [last, data]);

  if (!game.ready) {
    return (
      <section class="screen" aria-labelledby="battle-heading">
        <h2 id="battle-heading">{t('battle.heading')}</h2>
        <p class="muted">{t('game.loading')}</p>
      </section>
    );
  }

  const region =
    regions.find((r) => r.id === regionId) ??
    (last ? regions.find((r) => r.id === last.input.region) : undefined) ??
    regions[regions.length - 1]!;
  const top = highestWave(state, region);
  const wave = Math.min(top, Math.max(1, chosenWave ?? top));
  const squad = membersIn(state, 'defender');
  const waitTicks = state.battle.readyTick - state.tick;
  const progress = regionProgress(state, region.id);

  return (
    <section class="screen" aria-labelledby="battle-heading">
      <h2 id="battle-heading">{t('battle.heading')}</h2>
      <details class="help">
        <summary>{t('battle.howTo')}</summary>
        <p>{t('battle.intro')}</p>
      </details>

      <div class="field">
        <label for="region-select">{t('battle.region')}</label>
        <select
          id="region-select"
          class="select"
          value={region.id}
          onChange={(e) => {
            setRegionId((e.currentTarget as HTMLSelectElement).value);
            setChosenWave(null);
          }}
        >
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {t('battle.regionOption', {
                name: t(`region.${r.id}.name`),
                family: t(`family.${r.family}.plural`),
                cleared: regionProgress(state, r.id).cleared,
                waves: r.waves,
              })}
            </option>
          ))}
        </select>
      </div>

      <div class="actions wave-picker">
        <button
          type="button"
          class="button small"
          disabled={wave <= 1}
          aria-label={t('battle.prevWave')}
          onClick={() => setChosenWave(wave - 1)}
        >
          −
        </button>
        <span data-testid="wave-number">
          {t('battle.wave', { wave })}
          {progress.cleared >= wave && <span class="muted small"> {t('battle.cleared')}</span>}
        </span>
        <button
          type="button"
          class="button small"
          disabled={wave >= top}
          aria-label={t('battle.nextWave')}
          onClick={() => setChosenWave(wave + 1)}
        >
          +
        </button>
      </div>

      <WavePreview game={game} region={region} wave={wave} />

      <div class="actions">
        <button
          type="button"
          class="button primary"
          data-testid="fight"
          disabled={squad.length === 0 || waitTicks > 0 || state.battle.auto !== null}
          onClick={() => {
            game.dispatch({ type: 'battle', region: region.id, wave });
            setChosenWave(null);
          }}
        >
          {t('battle.fight', { wave })}
        </button>
      </div>
      <p class="muted small" data-testid="fight-status">
        {squad.length === 0
          ? t('battle.noSquad')
          : waitTicks > 0
            ? t(state.tick < state.story.restUntil ? 'battle.resting' : 'battle.recovering', {
                time: formatDuration(waitTicks / data.breeding.tickRate),
              })
            : t('battle.ready')}
      </p>

      <AutoBattle game={game} region={region} wave={wave} />

      {last && result && <BattleReplay key={last.tick} game={game} last={last} result={result} />}

      <section aria-labelledby="squad-heading">
        <h3 id="squad-heading">
          {t('battle.squadCount', {
            count: squad.length,
            slots: slotCount(state, data, 'defender'),
          })}
        </h3>
        {squad.length === 0 ? (
          <p class="muted">{t('battle.noSquad')}</p>
        ) : (
          <SquadTable game={game} squad={squad} />
        )}
        <p class="muted small">
          {t('battle.memory', {
            count: state.colony.memory.length,
            max: data.battle.memory.max,
            wins: data.battle.memory.winsNeeded,
          })}
        </p>
      </section>
    </section>
  );
}
