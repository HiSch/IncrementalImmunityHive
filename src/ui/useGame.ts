// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { GameController } from '../app/game';

export const GameContext = createContext<GameController | null>(null);

/** The running game; re-renders the component at most once per animation frame when the state changes. */
export function useGame(): GameController {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame needs a GameContext provider');
  const [, setVersion] = useState(0);
  useEffect(() => {
    let frame = 0;
    const unsubscribe = game.subscribe(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setVersion((v) => v + 1);
      });
    });
    return () => {
      unsubscribe();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [game]);
  return game;
}
