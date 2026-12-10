// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import en from '../../data/i18n/en.json';

export type Messages = Readonly<Record<string, string>>;

/**
 * Looks up a player-facing text and fills `{name}` placeholders.
 * A missing key returns the key itself, so gaps are visible instead of silent.
 */
export function translate(
  messages: Messages,
  key: string,
  params: Readonly<Record<string, string | number>> = {},
): string {
  const template = messages[key];
  if (template === undefined) return key;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export function t(key: string, params?: Readonly<Record<string, string | number>>): string {
  return translate(en, key, params);
}
