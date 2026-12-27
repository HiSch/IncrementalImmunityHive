// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import battle from '../../assets/icons/battle.svg';
import colony from '../../assets/icons/colony.svg';
import hive from '../../assets/icons/hive.svg';
import info from '../../assets/icons/info.svg';
import options from '../../assets/icons/options.svg';
import story from '../../assets/icons/story.svg';

const ICONS = { hive, colony, battle, story, info, options } as const;
export type IconName = keyof typeof ICONS;

/**
 * Small decorative icon, tinted with the current text colour via a CSS mask.
 * Icons are decorative only: every icon sits next to a text label.
 */
export function Icon({ name }: { name: IconName }) {
  const url = `url("${ICONS[name]}")`;
  return <span class="icon" aria-hidden="true" style={{ maskImage: url, WebkitMaskImage: url }} />;
}
