// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Text colours against every background they appear on (WCAG 2.2, 1.4.3: at least 4.5:1). */
const css = readFileSync(new URL('../../src/ui/styles.css', import.meta.url), 'utf8');
const [light, dark] = [...css.matchAll(/:root \{([^}]*--bg:[^}]*)\}/g)].map((m) => m[1]!);

type Rgb = readonly number[];

function colours(block: string): Record<string, Rgb> {
  return Object.fromEntries(
    [...block.matchAll(/--([a-z-]+): #([0-9a-f]{6});/g)].map((m) => [
      m[1]!,
      [0, 2, 4].map((i) => parseInt(m[2]!.slice(i, i + 2), 16)),
    ]),
  );
}

/** Relative luminance and contrast ratio as defined by WCAG. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const mix = (a: Rgb, b: Rgb, share: number) => a.map((v, i) => v * share + b[i]! * (1 - share));

describe('colour contrast', () => {
  it.each([
    ['light', colours(light!)],
    ['dark', { ...colours(light!), ...colours(dark!) }],
  ])('keeps all text readable in the %s theme', (_, c) => {
    const backgrounds = {
      page: c.bg!,
      surface: c.surface!,
      // Selected table rows are tinted with 16 % of the accent colour.
      selected: mix(c.accent!, c.surface!, 0.16),
    };
    for (const [name, background] of Object.entries(backgrounds)) {
      for (const text of ['text', 'muted', 'accent', 'good', 'bad', 'warn']) {
        expect(contrast(c[text]!, background), `${text} on ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(c['bar-text']!, c.bar!)).toBeGreaterThanOrEqual(4.5);
  });
});
