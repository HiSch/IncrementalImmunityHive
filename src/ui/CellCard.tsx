// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ComponentChildren } from 'preact';
import { traitsOf } from '../core/breeding';
import type { GameData, Trait } from '../core/data';
import type { Antibody } from '../core/state';
import { compareShown, formatValue } from './format';
import { t } from './i18n';

const ARROWS = { 1: '▲', 0: '=', [-1]: '▼' } as const;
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
  /** The parent this cell could replace, for the ▲ ▼ = comparison. */
  readonly compareWith?: { readonly cell: Antibody; readonly name: string };
  readonly children?: ComponentChildren;
}

/** A cell as plain text: id, lineage, generation, profile and traits; hidden traits show "?". */
export function CellCard({ cell, data, title, compareWith, children }: CellCardProps) {
  const traits = traitsOf(cell, data);
  const other = compareWith ? traitsOf(compareWith.cell, data) : null;
  const numeric = data.traits.filter((tr) => tr.kind === 'numeric');
  const profiles = data.traits.filter((tr) => tr.kind === 'profile' && tr.visible);
  return (
    <article
      class="card"
      data-testid="cell-card"
      data-cell-id={cell.id}
      aria-label={title ? `${title}, ${cell.id}` : cell.id}
    >
      <p class="card-head">
        {title && <strong class="card-title">{title}</strong>}
        <span class="cell-id">{cell.id}</span>
        <span>{t(`lineage.${cell.lineage}`)}</span>
        <span>{t('cell.generation', { generation: cell.generation })}</span>
        {profiles.map((tr) => (
          <span key={tr.id} title={t(`trait.${tr.id}.name`)}>
            {shownValue(tr, traits[tr.id]!)}
          </span>
        ))}
      </p>
      <ul class="traits" aria-label={t('cell.traitsLabel', { id: cell.id })}>
        {numeric.map((tr) => {
          if (!tr.visible) {
            return (
              <li key={tr.id}>
                <abbr title={t(`trait.${tr.id}.name`)}>{t(`trait.${tr.id}.short`)}</abbr>{' '}
                <span aria-label={t('trait.hiddenLabel')}>{t('trait.hidden')}</span>
              </li>
            );
          }
          const value = traits[tr.id] as number;
          const cmp = other ? compareShown(value, other[tr.id] as number) : null;
          return (
            <li key={tr.id} data-trait={tr.id}>
              <abbr title={t(`trait.${tr.id}.name`)}>{t(`trait.${tr.id}.short`)}</abbr>{' '}
              <span class="value">{shownValue(tr, value)}</span>
              {cmp !== null && compareWith && (
                <span class={`cmp cmp-${cmp > 0 ? 'up' : cmp < 0 ? 'down' : 'same'}`}>
                  {' '}
                  <span aria-hidden="true">{ARROWS[cmp]}</span>
                  <span class="sr-only">{t(COMPARE_KEYS[cmp], { name: compareWith.name })}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {cell.mutationCount > 0 && (
        <p class="card-note">{t('cell.mutations', { count: cell.mutationCount })}</p>
      )}
      {children}
    </article>
  );
}
