// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from 'preact/hooks';

export const SCREENS = ['hive', 'colony', 'battle', 'story', 'options', 'credits'] as const;
export type Screen = (typeof SCREENS)[number];
export const DEFAULT_SCREEN: Screen = 'hive';

/** Maps a location hash such as `#/credits` to a screen; unknown hashes fall back to the hive. */
export function screenFromHash(hash: string): Screen {
  const name = hash.replace(/^#\/?/, '');
  return (SCREENS as readonly string[]).includes(name) ? (name as Screen) : DEFAULT_SCREEN;
}

export function hrefFor(screen: Screen): string {
  return `#/${screen}`;
}

/** Hash-based routing: works on any static host and inside an installed PWA. */
export function useScreen(): Screen {
  const [screen, setScreen] = useState<Screen>(() => screenFromHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setScreen(screenFromHash(window.location.hash));
      // Every screen starts at its top instead of at the previous screen's scroll position.
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return screen;
}
