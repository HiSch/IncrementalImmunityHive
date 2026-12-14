// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Number formatting for player-facing values (own code, no library). */

/** Shows whole numbers from 100 up, one decimal below, and drops a trailing ".0". */
export function formatValue(value: number): string {
  if (Math.abs(value) >= 100) return String(Math.round(value));
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Seconds as "21 s", "3 min 5 s" or "1 h 2 min". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  if (s < 60) return `${s} s`;
  const minutes = Math.floor(s / 60);
  if (minutes < 60) return s % 60 ? `${minutes} min ${s % 60} s` : `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

/** -1, 0 or 1 after rounding both values the way they are displayed. */
export function compareShown(a: number, b: number): -1 | 0 | 1 {
  const x = Number(formatValue(a));
  const y = Number(formatValue(b));
  return x > y ? 1 : x < y ? -1 : 0;
}

/** A change with its sign, such as "+12" or "−3.5" (true minus sign for screen readers). */
export function formatSigned(value: number): string {
  const shown = formatValue(Math.abs(value));
  if (shown === '0') return '0';
  return `${value > 0 ? '+' : '\u2212'}${shown}`;
}
