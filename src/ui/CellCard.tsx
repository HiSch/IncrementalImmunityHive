// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ComponentChildren } from 'preact';
import { traitsOf } from '../core/breeding';
import type { GameData, Trait } from '../core/data';
import type { Antibody } from '../core/state';
import type { Comparison } from './compare';
import { formatSigned, formatValue } from './format';
import { t } from './i18n';

const COMPARE_KEYS = { 1: 'compare.up', 0: 'compare.same', [-1]: 'compare.down' } as const;

function shownValue(trait: Trait, value: number | string): string {
  if (trait.kind === 'profile') return t(`profile.${value}`);
  const unit = trait.unit ? t(`unit.${trait.unit}`) : '';
  return `${formatValue(value as number)}${unit}`;
}

interface CellCardProps {
  readonly cell: Antibody;
  readonly data: GameData;
  /** Title such as "Vela"; offspring cards have none. */
  readonly title?: string;
  /** The parent this cell could replace and how the cell compares with it. */
  readonly compareWith?: {
    readonly cell: Antibody;
    readonly name: string;
    readonly result: Comparison;
  };
  /** Extra class such as the verdict, for the coloured edge. */
  readonly class?: string;
  /** Shown between the head line and the traits, e.g. the promote verdict. */
  readonly summary?: ComponentChildren;
  readonly children?: ComponentChildren;
}

/**
 * A cell as compact text: head line (id, generation, profile) and one row of traits.
 * With `compareWith`, each trait shows its change against that parent; hidden traits show "?".
 */
export function CellCard({
  cell,
  data,
  title,
  compareWith,
  class: extraClass,
  summary,
  children,
}: CellCardProps) {
  const traits = traitsOf(cell, data);
  const other = compareWith ? traitsOf(compareWith.cell, data) : null;
  const numeric = data.traits.filter((tr) => tr.kind === 'numeric');
  const profiles = data.traits.filter((tr) => tr.kind === 'profile' && tr.visible);
  const deltas = new Map(compareWith?.result.traits.map((d) => [d.id, d]));
  const lineage = t(`lineage.${cell.lineage}`);
  return (
    <article
      class={extraClass ? `card ${extraClass}` : 'card'}
      data-testid="cell-card"
      data-cell-id={cell.id}
      aria-label={title ? `${title}, ${cell.id}` : `${cell.id}, ${lineage}`}
    >
      <p class="card-head">
        {title && <strong class="card-title">{title}</strong>}
        <span class="cell-id">{cell.id}</span>
        <span class="muted">{t('cell.generation', { generation: cell.generation })}</span>
        {profiles.map((tr) => {
          const mine = traits[tr.id]!;
          const theirs = other?.[tr.id];
          const differs = theirs !== undefined && theirs !== mine;
          return (
            <span key={tr.id} class="profile" title={t(`trait.${tr.id}.name`)}>
              {shownValue(tr, mine)}
              {differs && compareWith && (
                <span class="muted small">
                  {' '}
                  {t('compare.profileWas', {
                    name: compareWith.name,
                    value: shownValue(tr, theirs),
                  })}
                </span>
              )}
            </span>
          );
        })}
        {cell.mutationCount > 0 && (
          <span class="muted small" title={t('cell.mutations', { count: cell.mutationCount })}>
            {t('cell.mutationsShort', { count: cell.mutationCount })}
          </span>
        )}
      </p>
      {summary}
      <ul class="traits" aria-label={t('cell.traitsLabel', { id: cell.id })}>
        {numeric.map((tr) => {
          const label = (
            <abbr class="trait-label" title={t(`trait.${tr.id}.name`)}>
              {t(`trait.${tr.id}.short`)}
            </abbr>
          );
          if (!tr.visible) {
            return (
              <li key={tr.id} data-trait={tr.id}>
                {label}{' '}
                <span class="value" aria-label={t('trait.hiddenLabel')}>
                  {t('trait.hidden')}
                </span>
              </li>
            );
          }
          const d = deltas.get(tr.id);
          return (
            <li key={tr.id} data-trait={tr.id}>
              {label} <span class="value">{shownValue(tr, traits[tr.id] as number)}</span>
              {d && compareWith && (
                <span class={`cmp cmp-${d.cmp > 0 ? 'up' : d.cmp < 0 ? 'down' : 'same'}`}>
                  <span aria-hidden="true">{d.cmp === 0 ? '=' : formatSigned(d.delta)}</span>
                  <span class="sr-only"> {t(COMPARE_KEYS[d.cmp], { name: compareWith.name })}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {children}
    </article>
  );
}
