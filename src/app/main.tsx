// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { render } from 'preact';
import { App } from '../ui/App';
import { GameContext } from '../ui/useGame';
import '../ui/styles.css';
import { GameController } from './game';
import { GAME_DATA } from './gameData';

const game = new GameController(GAME_DATA);

const root = document.getElementById('app');
if (root) {
  render(
    <GameContext.Provider value={game}>
      <App />
    </GameContext.Provider>,
    root,
  );
}
void game.start();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((error: unknown) => {
      console.warn('Service worker registration failed', error);
    });
  });
}
