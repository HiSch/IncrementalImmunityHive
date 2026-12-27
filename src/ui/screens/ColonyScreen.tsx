// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  building,
  canAfford,
  colonyRates,
  isMaxLevel,
  membersIn,
  producerRate,
  slotCount,
  supplierSeconds,
  upgradeCost,
} from '../../core/colony';
import type { GameController } from '../../app/game';
import type { Amounts, GameData, ResourceId } from '../../core/data';
import { ROLES, type GameState, type Member, type Role } from '../../core/state';
import { resourceChanges } from '../AwayReport';
import { CellTable } from '../CellTable';
import { formatDuration, formatValue } from '../format';
import { t } from '../i18n';
import { useGame } from '../useGame';
import { isUnlocked } from '../../core/battle';
import { harmonyState, isScreened } from '../../core/tolerance';
import { maraText } from '../mara';

function costText(cost: Amounts): string {
  return (Object.entries(cost) as [ResourceId, number][])
    .map(([r, amount]) => `${formatValue(amount)} ${t(`resource.${r}.short`)}`)
    .join(' + ');
}

/** What a member makes, as a short text for the table. */
function outputText(member: Member, state: GameState, data: GameData): string {
  const { cell, role } = member;
  const { supplier } = data.colony;
  if (role === 'producer') {
    return t('colony.output.producer', {
      amount: formatValue(producerRate(cell, data) * harmonyState(state, data).producerFactor),
    });
  }
  if (role === 'supplier') {
    return t('colony.output.supplier', {
      input: supplier.input.amount,
      output: supplier.output.amount,
      time: formatDuration(supplierSeconds(cell, data)),
    });
  }
  return t('colony.output.defender', {
    isotype: member.isotype ?? data.battle.isotypes[0]!.id,
    wins: member.wins,
  });
}

function RoleSection({ game, role }: { game: GameController; role: Role }) {
  const { data, state } = game;
  const release = data.colony.releaseAminoAcids;
  const byId = new Map(membersIn(state, role).map((m) => [m.cell.id, m]));
  const members = membersIn(state, role);
  const slots = slotCount(state, data, role);
  const plural = t(`role.${role}.plural`);
  const headingId = `role-${role}`;
  const { supplier } = data.colony;
  return (
    <section aria-labelledby={headingId} data-testid={`role-${role}`}>
      <h3 id={headingId}>
        {t('colony.roleHeading', { role: plural, count: members.length, slots })}
      </h3>
      <p class="muted small">
        {t(`role.${role}.text`, {
          input: supplier.input.amount,
          output: supplier.output.amount,
        })}
      </p>
      {members.length === 0 ? (
        <p class="muted">
          {slots === 0
            ? t('colony.noSlots', { building: t(`building.${building(data, role).id}.name`) })
            : t('colony.roleEmpty', { role: plural.toLowerCase() })}
        </p>
      ) : (
        <CellTable
          data={data}
          screened={isScreened(state, data)}
          caption={t('colony.tableCaption', { role: plural })}
          columns={[
            {
              key: 'output',
              header: t('table.output'),
              render: (row) => outputText(byId.get(row.cell.id)!, state, data),
            },
            {
              key: 'retires',
              header: t('table.retires'),
              title: t('table.retiresName'),
              render: (row) =>
                formatDuration(
                  (byId.get(row.cell.id)!.retiresTick - state.tick) / data.breeding.tickRate,
                ),
            },
          ]}
          groups={[
            {
              key: role,
              rows: members.map((m) => ({
                cell: m.cell,
                testId: 'member',
                actions: (
                  <div class="actions">
                    <button
                      type="button"
                      class="button small"
                      aria-label={t('colony.releaseLabel', { id: m.cell.id, amount: release })}
                      onClick={() => game.dispatch({ type: 'release', cellId: m.cell.id })}
                    >
                      {t('colony.release', { amount: release })}
                    </button>
                  </div>
                ),
              })),
            },
          ]}
        />
      )}
    </section>
  );
}

function Chambers() {
  const game = useGame();
  const { data, state } = game;
  return (
    <section aria-labelledby="chambers-heading">
      <h3 id="chambers-heading">{t('chambers.heading')}</h3>
      <ul class="cards members">
        {data.colony.buildings.map((b) => {
          const level = state.colony.buildings[b.id] ?? 0;
          const cost = upgradeCost(state, b);
          const max = isMaxLevel(state, b);
          const locked = !isUnlocked(state, b.unlock);
          const name = t(`building.${b.id}.name`);
          return (
            <li key={b.id} class="card" data-testid="building" data-building-id={b.id}>
              <p class="card-head">
                <strong class="card-title">{name}</strong>
              </p>
              <p class="member-line">{t(`building.${b.id}.text`, { max: b.max ?? '' })}</p>
              <p class="member-line muted">
                {t('chambers.level', {
                  level,
                  slots: slotCount(state, data, b.slot),
                  unit: t(`building.${b.id}.unit`),
                })}
              </p>
              <div class="actions">
                {max ? (
                  <span class="tag">{t('chambers.max')}</span>
                ) : locked && b.unlock ? (
                  <span class="muted small">
                    {t('chambers.locked', {
                      wave: b.unlock.wave,
                      region: t(`region.${b.unlock.region}.name`),
                    })}
                  </span>
                ) : (
                  <button
                    type="button"
                    class="button small"
                    disabled={!canAfford(state.resources, cost)}
                    aria-label={t('chambers.upgradeLabel', {
                      building: name,
                      cost: costText(cost),
                    })}
                    onClick={() => game.dispatch({ type: 'upgrade', buildingId: b.id })}
                  >
                    {t('chambers.upgrade', { cost: costText(cost) })}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Colony roles with their workers, and the chambers that add slots. */
export function ColonyScreen() {
  const game = useGame();
  if (!game.ready) {
    return (
      <section class="screen" aria-labelledby="colony-heading">
        <h2 id="colony-heading">{t('colony.heading')}</h2>
        <p class="muted">{t('game.loading')}</p>
      </section>
    );
  }
  const changes = resourceChanges(colonyRates(game.state, game.data));
  return (
    <section class="screen" aria-labelledby="colony-heading">
      <h2 id="colony-heading">{t('colony.heading')}</h2>
      <p>{t('colony.intro')}</p>
      <p class="notice" data-testid="colony-rates">
        {changes ? t('colony.rates', { changes }) : t('colony.noRates')}
      </p>
      {harmonyState(game.state, game.data).id !== 'balanced' && (
        <p class="warning small" data-testid="colony-mood">
          {maraText(game.state, game.data)}
        </p>
      )}
      {ROLES.map((role) => (
        <RoleSection key={role} game={game} role={role} />
      ))}
      <Chambers />
    </section>
  );
}
