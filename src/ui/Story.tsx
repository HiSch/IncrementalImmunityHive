// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameController } from '../app/game';
import type { StoryEventData } from '../core/data';
import { currentGoal, goalProgress } from '../core/story';
import { t } from './i18n';
import { hrefFor } from './router';
import { useGame } from './useGame';

/** The lines of a scene; the narrator speaks without a name. */
export function SceneText({ event }: { readonly event: StoryEventData }) {
  return (
    <>
      {event.lines.map((speaker, i) => (
        <p key={i} class={speaker === 'narrator' ? 'line narrator' : 'line'}>
          {speaker !== 'narrator' && <strong>{t(`speaker.${speaker}`)}: </strong>}
          {t(`story.${event.id}.${i + 1}`)}
        </p>
      ))}
    </>
  );
}

export function goalTitle(game: GameController): string {
  const goal = currentGoal(game.state, game.data);
  if (!goal) return t('story.barDone');
  const progress = goalProgress(game.state, goal);
  const title = t(`goal.${goal.id}.title`);
  return progress && progress.target > 1
    ? `${title} ${t('story.progress', { ...progress })}`
    : title;
}

/** The current tutorial goal: what to do and how. */
export function GoalText({
  game,
  labelled = true,
}: {
  readonly game: GameController;
  /** False where a heading already says that this is the goal. */
  readonly labelled?: boolean;
}) {
  const goal = currentGoal(game.state, game.data);
  return (
    <div class="notice goal" data-testid="goal">
      {labelled && <p class="small muted">{t('story.goalHeading')}</p>}
      <p>
        <strong>{goalTitle(game)}</strong>
      </p>
      <p>{goal ? t(`goal.${goal.id}.how`) : t('story.goalDone')}</p>
    </div>
  );
}

/**
 * The line under the title: a new scene or the current goal. It always has the
 * same height, so nothing jumps while the player is tapping. A tap opens the
 * dialog with the scene and the goal.
 */
export function StoryBar() {
  const game = useGame();
  const { state, data } = game;
  const { log, read } = state.story;
  const [open, setOpen] = useState(false);
  const [sceneId, setSceneId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const eventOf = (id: string | undefined) => data.story.events.find((e) => e.id === id);
  const unread = game.ready ? eventOf(log[read]?.id) : undefined;

  const showNext = () => {
    setSceneId(unread?.id ?? null);
    if (unread) game.dispatch({ type: 'readStory', count: read + 1 });
  };
  const show = () => {
    showNext();
    setOpen(true);
  };

  const opens = unread?.opens === true && !open;
  useEffect(() => {
    if (opens) show();
  }, [opens]);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  // A new scene starts at its first line.
  useEffect(() => dialog.current?.scrollTo(0, 0), [sceneId]);

  if (!game.ready) return <div class="story-bar" />;
  const scene = sceneId ? eventOf(sceneId) : undefined;
  const goal = currentGoal(state, data);
  const left = log.length - read;
  return (
    <>
      <button
        type="button"
        class={unread ? 'story-bar unread' : 'story-bar'}
        data-testid="story-bar"
        onClick={show}
      >
        <span class="story-bar-text">
          {unread
            ? t('story.barScene', { title: t(`story.${unread.id}.title`) })
            : goal
              ? t('story.barGoal', { title: goalTitle(game) })
              : goalTitle(game)}
        </span>
        <span aria-hidden="true">›</span>
      </button>
      <span class="sr-only" role="status">
        {unread && !open ? t('story.barScene', { title: t(`story.${unread.id}.title`) }) : ''}
      </span>
      <dialog
        ref={dialog}
        class="story-dialog"
        aria-labelledby="story-dialog-heading"
        data-testid="story-dialog"
        onClose={() => setOpen(false)}
      >
        {open && (
          <>
            <h2 id="story-dialog-heading">
              {scene ? t(`story.${scene.id}.title`) : t('story.goalHeading')}
            </h2>
            {scene && <SceneText event={scene} />}
            {left === 0 && <GoalText game={game} labelled={scene !== undefined} />}
            <div class="actions">
              {left > 0 ? (
                <>
                  <button type="button" class="button primary" onClick={showNext}>
                    {t('story.next')}
                  </button>
                  <button
                    type="button"
                    class="button"
                    onClick={() => {
                      game.dispatch({ type: 'readStory', count: log.length });
                      setSceneId(null);
                    }}
                  >
                    {t('story.readAll')}
                  </button>
                  <span class="muted small dialog-note">{t('story.unread', { count: left })}</span>
                </>
              ) : (
                <>
                  {goal && (
                    <a
                      class="button primary"
                      href={hrefFor(goal.screen)}
                      onClick={() => setOpen(false)}
                    >
                      {t('story.goTo', { screen: t(`nav.${goal.screen}`) })}
                    </a>
                  )}
                  <button type="button" class="button" onClick={() => setOpen(false)}>
                    {t('story.close')}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
