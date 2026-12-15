// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Promote advice for the Selection Chamber: how an offspring compares with the
 * parent it could replace, over the visible numeric traits, the way they are shown.
 * Pure functions, so the verdict is testable without the UI.
 */

import { traitsOf } from '../core/breeding';
import type { GameData } from '../core/data';
import type { Antibody } from '../core/state';
import { compareShown, formatValue } from './format';

export type Verdict = 'better' | 'mixed' | 'same' | 'worse';

export interface TraitDelta {
  readonly id: string;
  readonly value: number;
  readonly parent: number;
  /** Difference of the shown values (offspring − parent). */
  readonly delta: number;
  readonly cmp: -1 | 0 | 1;
  /** Smallest value the relative change is measured against. */
  readonly floor: number;
}

export interface Comparison {
  readonly traits: readonly TraitDelta[];
  readonly ups: number;
  readonly downs: number;
  /** Mean relative change of the shown traits, e.g. 0.04 for +4 %. */
  readonly score: number;
  readonly verdict: Verdict;
}

/**
 * Smallest parent value a change is measured against. Additive traits (the
 * combat specials) start near 0, so a step from 0 to 1 must not count as +100 %.
 */
const ADDITIVE_FLOOR = 10;

/** Compares a cell with a parent over the visible numeric traits. */
export function compareCells(cell: Antibody, parent: Antibody, data: GameData): Comparison {
  const mine = traitsOf(cell, data);
  const theirs = traitsOf(parent, data);
  const traits = data.traits
    .filter((tr) => tr.kind === 'numeric' && tr.visible)
    .map((tr): TraitDelta => {
      const value = mine[tr.id] as number;
      const other = theirs[tr.id] as number;
      const delta = Number(formatValue(value)) - Number(formatValue(other));
      const floor = tr.kind === 'numeric' && tr.expression === 'additive' ? ADDITIVE_FLOOR : 1;
      return { id: tr.id, value, parent: other, delta, cmp: compareShown(value, other), floor };
    });
  const ups = traits.filter((d) => d.cmp > 0).length;
  const downs = traits.filter((d) => d.cmp < 0).length;
  const score =
    traits.length === 0
      ? 0
      : traits.reduce((sum, d) => sum + d.delta / Math.max(d.floor, Math.abs(d.parent)), 0) /
        traits.length;
  const verdict: Verdict =
    ups > 0 && downs === 0
      ? 'better'
      : ups === 0 && downs > 0
        ? 'worse'
        : ups === 0
          ? 'same'
          : 'mixed';
  return { traits, ups, downs, score, verdict };
}

/**
 * The id of the offspring per lineage that is the best promote pick: the highest
 * score among those that are better or mixed with a positive score. None if no
 * offspring would improve its parent.
 */
export function bestPicks(
  comparisons: ReadonlyMap<string, { readonly cell: Antibody; readonly cmp: Comparison }>,
): ReadonlySet<string> {
  const best = new Map<string, { id: string; score: number }>();
  for (const [id, { cell, cmp }] of comparisons) {
    if (cmp.verdict === 'worse' || cmp.verdict === 'same' || cmp.score <= 0) continue;
    const current = best.get(cell.lineage);
    if (!current || cmp.score > current.score) best.set(cell.lineage, { id, score: cmp.score });
  }
  return new Set([...best.values()].map((b) => b.id));
}

/** The score as a signed whole percent such as "+4 %" or "−12 %". */
export function formatScore(score: number): string {
  const percent = Math.round(score * 100);
  if (percent === 0) return '±0 %';
  return `${percent > 0 ? '+' : '−'}${Math.abs(percent)} %`;
}
