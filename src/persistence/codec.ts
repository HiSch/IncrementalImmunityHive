// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Text export and import of a save game: `IIH1.<base64 JSON>.<checksum>`.
 * The prefix names the export format; the game state inside carries its own version.
 */

import type { GameState } from '../core/state';
import { checksum } from './checksum';
import { migrate, SaveError } from './migrate';

const PREFIX = 'IIH1';

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(base64: string): string {
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

/** Parses stored JSON and brings it up to the current version. */
export function deserialize(json: string): GameState {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new SaveError('damaged');
  }
  return migrate(raw);
}

export function exportSave(state: GameState): string {
  const json = serialize(state);
  return `${PREFIX}.${toBase64(json)}.${checksum(json)}`;
}

export function importSave(text: string): GameState {
  const parts = text.replace(/\s+/g, '').split('.');
  if (parts.length !== 3 || parts[0] !== PREFIX) throw new SaveError('notASave');
  let json: string;
  try {
    json = fromBase64(parts[1]!);
  } catch {
    throw new SaveError('damaged');
  }
  if (checksum(json) !== parts[2]) throw new SaveError('checksum');
  return deserialize(json);
}
