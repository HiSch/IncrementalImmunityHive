// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import en from '../../data/i18n/en.json';
import { translate } from '../../src/ui/i18n';

describe('translate', () => {
  const messages = { greet: 'Hello {name}, you have {count} cells', plain: 'Plain' };

  it('returns the text for a key', () => {
    expect(translate(messages, 'plain')).toBe('Plain');
  });

  it('fills placeholders', () => {
    expect(translate(messages, 'greet', { name: 'Aurin', count: 3 })).toBe(
      'Hello Aurin, you have 3 cells',
    );
  });

  it('keeps unknown placeholders visible', () => {
    expect(translate(messages, 'greet', { name: 'Aurin' })).toBe(
      'Hello Aurin, you have {count} cells',
    );
  });

  it('returns the key for a missing text', () => {
    expect(translate(messages, 'missing.key')).toBe('missing.key');
  });
});

describe('en.json', () => {
  it('has only non-empty string values', () => {
    for (const [key, value] of Object.entries(en)) {
      expect(typeof value, key).toBe('string');
      expect((value as string).trim(), key).not.toBe('');
    }
  });
});
