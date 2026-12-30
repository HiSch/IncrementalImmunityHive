// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { traitsOf } from '../core/breeding';
import type { GameData, Trait } from '../core/data';
import type { Antibody } from '../core/state';
import { toleranceBand, toleranceTrend } from '../core/tolerance';
import type { Comparison } from './compare';
import { formatSigned, formatValue } from './format';
import { t } from './i18n';

const COMPARE_KEYS = { 1: 'compare.up', 0: 'compare.same', [-1]: 'compare.down' } as const;

/** One cell in a table: one row, one column per attribute. */
export interface CellRow {
  readonly cell: Antibody;
  /** Name shown instead of the bare id, such as "Vela". */
  readonly title?: string;
  /** data-testid of the row, e.g. "offspring" or "member". */
  readonly testId?: string;
  readonly class?: string;
  /** The parent this cell could replace; each trait then shows its change. */
  readonly compare?: {
    readonly cell: Antibody;
    readonly name: string;
    readonly result: Comparison;
  };
  /** Shown in a row below this one while the row is selected. */
  readonly actions?: ComponentChildren;
}

/** An extra column, shown between the cell column and the traits. */
export interface ExtraColumn {
  readonly key: string;
  readonly header: string;
  /** Full name for the header's tooltip and screen readers. */
  readonly title?: string;
  readonly render: (row: CellRow) => ComponentChildren;
}

export interface RowGroup {
  readonly key: string;
  /** Group heading row, e.g. "Vela's line"; none for a flat table. */
  readonly label?: string;
  readonly rows: readonly CellRow[];
}

interface CellTableProps {
  readonly data: GameData;
  readonly caption: string;
  readonly groups: readonly RowGroup[];
  readonly columns?: readonly ExtraColumn[];
  /** Row selected until the player picks another; falls back to none. */
  readonly preferredId?: string | null;
  readonly testId?: string;
  /** The Screening Station is built: hidden self-tolerance shows as a band instead of "?". */
  readonly screened: boolean;
}

function shownValue(trait: Trait, value: number | string): string {
  if (trait.kind === 'profile') return t(`profile.${value}.short`);
  const unit = trait.unit ? t(`unit.${trait.unit}`) : '';
  return `${formatValue(value as number)}${unit}`;
}

/**
 * Cells side by side: one row per cell and one column per attribute, so the
 * same trait lines up for every cell. Wide tables scroll sideways with the
 * cell column kept in view. Tapping a cell selects it and shows its actions
 * directly below its row.
 */
export function CellTable({
  data,
  caption,
  groups,
  columns = [],
  preferredId = null,
  testId,
  screened,
}: CellTableProps) {
  // undefined: follow preferredId; null: the player closed the actions.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const all = groups.flatMap((g) => g.rows);
  const exists = (id: string | null | undefined) =>
    id != null && all.some((r) => r.cell.id === id && r.actions !== undefined);
  const selected =
    chosen === null ? null : exists(chosen) ? chosen! : exists(preferredId) ? preferredId : null;

  const profiles = data.traits.filter((tr) => tr.kind === 'profile' && tr.visible);
  const visible = data.traits.filter((tr) => tr.kind === 'numeric' && tr.visible);
  const hidden = data.traits.filter((tr) => tr.kind === 'numeric' && !tr.visible);
  const span = 3 + columns.length + profiles.length + visible.length + hidden.length;

  const head = (label: string, title: string, key: string) => (
    <th key={key} scope="col">
      <abbr title={title}>{label}</abbr>
    </th>
  );

  return (
    // Focusable, so a wide table can be scrolled sideways with the keyboard.
    <div class="table-scroll" data-testid={testId} role="region" aria-label={caption} tabIndex={0}>
      <table class="cell-table">
        <caption class="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" class="sticky">
              {t('table.cell')}
            </th>
            {columns.map((c) => head(c.header, c.title ?? c.header, c.key))}
            {profiles.map((tr) => head(t(`trait.${tr.id}.short`), t(`trait.${tr.id}.name`), tr.id))}
            {[...visible, ...hidden].map((tr) =>
              head(t(`trait.${tr.id}.short`), t(`trait.${tr.id}.name`), tr.id),
            )}
            {head(t('table.gen'), t('table.genName'), 'gen')}
            {head(t('table.mut'), t('table.mutName'), 'mut')}
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.key}>
            {g.label && (
              <tr class="group-row">
                <th scope="rowgroup" colSpan={span}>
                  <span class="sticky-text">{g.label}</span>
                </th>
              </tr>
            )}
            {g.rows.map((row) => {
              const isSelected = row.cell.id === selected;
              const traits = traitsOf(row.cell, data);
              const other = row.compare ? traitsOf(row.compare.cell, data) : null;
              const deltas = new Map(row.compare?.result.traits.map((d) => [d.id, d]));
              const name = row.title ? `${row.title}, ${row.cell.id}` : row.cell.id;
              const classes = ['cell-row', row.class, isSelected && 'selected']
                .filter(Boolean)
                .join(' ');
              const label = (
                <>
                  {row.title && <strong class="row-title">{row.title}</strong>}
                  <span class="cell-id">{row.cell.id}</span>
                </>
              );
              return [
                <tr
                  key={row.cell.id}
                  class={classes}
                  data-testid={row.testId ?? 'cell-row'}
                  data-cell-id={row.cell.id}
                  aria-label={name}
                >
                  <th scope="row" class="sticky">
                    {row.actions !== undefined ? (
                      <button
                        type="button"
                        class="row-select"
                        aria-expanded={isSelected}
                        aria-label={t(isSelected ? 'table.closeLabel' : 'table.selectLabel', {
                          name,
                        })}
                        onClick={() => setChosen(isSelected ? null : row.cell.id)}
                      >
                        {label}
                        <span class="row-caret" aria-hidden="true">
                          {isSelected ? '▾' : '▸'}
                        </span>
                      </button>
                    ) : (
                      <span class="row-label">{label}</span>
                    )}
                  </th>
                  {columns.map((c) => (
                    <td key={c.key} class="extra">
                      {c.render(row)}
                    </td>
                  ))}
                  {profiles.map((tr) => {
                    const mine = traits[tr.id]!;
                    const theirs = other?.[tr.id];
                    const differs = theirs !== undefined && theirs !== mine;
                    return (
                      <td
                        key={tr.id}
                        data-trait={tr.id}
                        class={differs ? 'profile changed' : 'profile'}
                        title={t(`profile.${mine}`)}
                      >
                        {shownValue(tr, mine)}
                        {differs && row.compare && (
                          <span class="delta">
                            <span aria-hidden="true">≠</span>
                            <span class="sr-only">
                              {' '}
                              {t('compare.profileWas', {
                                name: row.compare.name,
                                value: t(`profile.${theirs}`),
                              })}
                            </span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {visible.map((tr) => {
                    const d = deltas.get(tr.id);
                    return (
                      <td key={tr.id} data-trait={tr.id} class="num">
                        <span class="value">{shownValue(tr, traits[tr.id] as number)}</span>
                        {d && row.compare && (
                          <span
                            class={`delta cmp-${d.cmp > 0 ? 'up' : d.cmp < 0 ? 'down' : 'same'}`}
                          >
                            <span aria-hidden="true">
                              {d.cmp === 0 ? '=' : formatSigned(d.delta)}
                            </span>
                            <span class="sr-only">
                              {' '}
                              {t(COMPARE_KEYS[d.cmp], { name: row.compare.name })}
                            </span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {hidden.map((tr) => {
                    if (!screened || tr.id !== data.battle.traits.tolerance) {
                      return (
                        <td key={tr.id} data-trait={tr.id} class="num muted">
                          <span aria-hidden="true">{t('trait.hidden')}</span>
                          <span class="sr-only">{t('trait.hiddenLabel')}</span>
                        </td>
                      );
                    }
                    const band = toleranceBand(row.cell, data);
                    const trend = row.compare
                      ? toleranceTrend(row.cell, row.compare.cell, data)
                      : 0;
                    return (
                      <td key={tr.id} data-trait={tr.id} class={`num band-${band}`}>
                        <span class="value" aria-hidden="true">
                          {t(`band.${band}`)}
                        </span>
                        <span class="sr-only">{t(`band.${band}.label`)}</span>
                        {trend !== 0 && row.compare && (
                          <span class={`delta cmp-${trend > 0 ? 'up' : 'down'}`}>
                            <span aria-hidden="true">{trend > 0 ? '▲' : '▼'}</span>
                            <span class="sr-only">
                              {' '}
                              {t(COMPARE_KEYS[trend], { name: row.compare.name })}
                            </span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td class="num">{row.cell.generation}</td>
                  <td
                    class="num muted"
                    title={t('cell.mutations', { count: row.cell.mutationCount })}
                  >
                    {row.cell.mutationCount > 0 ? row.cell.mutationCount : '–'}
                  </td>
                </tr>,
                isSelected && (
                  <tr key={`${row.cell.id}-actions`} class="action-row">
                    <td colSpan={span}>
                      <div class="row-actions" data-testid="row-actions" data-cell-id={row.cell.id}>
                        {row.actions}
                      </div>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}
