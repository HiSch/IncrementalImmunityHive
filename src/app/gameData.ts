// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import battle from '../../data/battle.json';
import breeding from '../../data/breeding.json';
import colony from '../../data/colony.json';
import pathogens from '../../data/pathogens.json';
import story from '../../data/story.json';
import tolerance from '../../data/tolerance.json';
import traits from '../../data/traits.json';
import { parseGameData, type GameData } from '../core/data';

/** The game's data files, validated once at startup. */
export const GAME_DATA: GameData = parseGameData({
  traits,
  breeding,
  colony,
  battle,
  pathogens,
  tolerance,
  story,
});
