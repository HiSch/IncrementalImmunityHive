// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { isGoalDone } from '../../core/story';
import { t } from '../i18n';
import { maraText } from '../mara';
import { GoalText, SceneText } from '../Story';
import { useGame } from '../useGame';

/** Mara's condition, the current goal, reached goals and every scene read so far. */
export function StoryScreen() {
  const game = useGame();
  const { state, data } = game;
  if (!game.ready) {
    return (
      <section class="screen" aria-labelledby="story-heading">
        <h2 id="story-heading">{t('story.heading')}</h2>
        <p class="muted">{t('game.loading')}</p>
      </section>
    );
  }
  const { goals, events } = data.story;
  const reached = goals.filter((g) => isGoalDone(state, g));
  const scenes = state.story.log
    .slice(0, state.story.read)
    .flatMap((entry) => events.filter((e) => e.id === entry.id))
    .reverse();
  return (
    <section class="screen" aria-labelledby="story-heading">
      <h2 id="story-heading">{t('story.act', { act: 1, title: t('act.1.title') })}</h2>
      <h3>{t('mara.heading')}</h3>
      <p data-testid="mara">{maraText(state, data)}</p>
      <GoalText game={game} />
      <details class="section">
        <summary>
          <h3>{t('story.goalsHeading', { done: reached.length, total: goals.length })}</h3>
        </summary>
        <ul class="goal-list">
          {reached.map((g) => (
            <li key={g.id}>
              <span aria-hidden="true">✓ </span>
              {t(`goal.${g.id}.title`)}
              <span class="sr-only"> ({t('story.goalReached')})</span>
            </li>
          ))}
        </ul>
      </details>
      <h3>{t('story.logHeading')}</h3>
      {scenes.length === 0 && <p class="muted">{t('story.logEmpty')}</p>}
      <div data-testid="story-log">
        {scenes.map((event) => (
          <details key={event.id} class="scene">
            <summary>{t(`story.${event.id}.title`)}</summary>
            <SceneText event={event} />
          </details>
        ))}
      </div>
    </section>
  );
}
