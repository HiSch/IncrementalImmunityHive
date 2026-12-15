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
import type { Amounts, ResourceId } from '../../core/data';
import { ROLES, type Member, type Role } from '../../core/state';
import { resourceChanges } from '../AwayReport';
import { formatDuration, formatValue } from '../format';
import { t } from '../i18n';
import { useGame } from '../useGame';
import { traitsOf } from '../../core/breeding';
import { isUnlocked } from '../../core/battle';

/** The trait each role reads, shown next to the cell. */
const KEY_TRAIT: Record<Role, readonly string[]> = {
  producer: ['PRO'],
  supplier: ['STB'],
  defender: ['AFF', 'STB'],
};

function costText(cost: Amounts): string {
  return (Object.entries(cost) as [ResourceId, number][])
    .map(([r, amount]) => `${formatValue(amount)} ${t(`resource.${r}.short`)}`)
    .join(' + ');
}

function MemberCard({ member }: { member: Member }) {
  const game = useGame();
  const { data, state } = game;
  const { cell, role } = member;
  const traits = traitsOf(cell, data);
  const { supplier } = data.colony;
  const output =
    role === 'producer'
      ? t('colony.output.producer', { amount: formatValue(producerRate(cell, data)) })
      : role === 'supplier'
        ? t('colony.output.supplier', {
            input: supplier.input.amount,
            output: supplier.output.amount,
            time: formatDuration(supplierSeconds(cell, data)),
          })
        : t('colony.output.defender', {
            isotype: member.isotype ?? data.battle.isotypes[0]!.id,
            wins: member.wins,
          });
  const left = (member.retiresTick - state.tick) / data.breeding.tickRate;
  const release = data.colony.releaseAminoAcids;
  return (
    <li class="card member" data-testid="member" data-cell-id={cell.id}>
      <p class="card-head">
        <span class="cell-id">{cell.id}</span>
        <span>{t(`lineage.${cell.lineage}`)}</span>
        <span>{t('cell.generation', { generation: cell.generation })}</span>
        {KEY_TRAIT[role].map((id) => (
          <span key={id}>
            <abbr title={t(`trait.${id}.name`)}>{t(`trait.${id}.short`)}</abbr>{' '}
            {formatValue(traits[id] as number)}
          </span>
        ))}
      </p>
      <p class="member-line">{output}</p>
      <p class="member-line muted">{t('colony.retiresIn', { time: formatDuration(left) })}</p>
      <div class="actions">
        <button
          type="button"
          class="button small"
          aria-label={t('colony.releaseLabel', { id: cell.id, amount: release })}
          onClick={() => game.dispatch({ type: 'release', cellId: cell.id })}
        >
          {t('colony.release', { amount: release })}
        </button>
      </div>
    </li>
  );
}

function RoleSection({ role }: { role: Role }) {
  const game = useGame();
  const { data, state } = game;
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
        <ul class="cards members">
          {members.map((m) => (
            <MemberCard key={m.cell.id} member={m} />
          ))}
        </ul>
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
      {ROLES.map((role) => (
        <RoleSection key={role} role={role} />
      ))}
      <Chambers />
    </section>
  );
}
