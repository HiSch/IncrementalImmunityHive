// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { RESOURCES } from '../core/data';
import { AwayReport } from './AwayReport';
import { t } from './i18n';
import { Icon, type IconName } from './Icon';
import { hrefFor, type Screen, useScreen } from './router';
import { BattleScreen } from './screens/BattleScreen';
import { ColonyScreen } from './screens/ColonyScreen';
import { CreditsScreen } from './screens/CreditsScreen';
import { HiveScreen } from './screens/HiveScreen';
import { OptionsScreen } from './screens/OptionsScreen';
import { StoryScreen } from './screens/StoryScreen';
import { LOW_SOMA } from './mara';
import { StoryBar } from './Story';
import { useGame } from './useGame';
import { formatValue } from './format';

const NAV: ReadonlyArray<{ screen: Screen; icon: IconName }> = [
  { screen: 'hive', icon: 'hive' },
  { screen: 'colony', icon: 'colony' },
  { screen: 'battle', icon: 'battle' },
  { screen: 'story', icon: 'story' },
  { screen: 'options', icon: 'options' },
  { screen: 'credits', icon: 'info' },
];

function Resources() {
  const game = useGame();
  return (
    <p class="resources" data-testid="resources">
      {RESOURCES.map((r) => (
        <span key={r} class="resource">
          <abbr title={t(`resource.${r}.name`)}>{t(`resource.${r}.short`)}</abbr>{' '}
          <span data-testid={r === 'aminoAcids' ? 'amino-acids' : r}>
            {formatValue(game.state.resources[r])}
          </span>
        </span>
      ))}
      <span class="resource">
        <abbr
          title={`${t('resource.antigens.name')}: ${Object.entries(game.state.antigens)
            .map(([family, n]) => `${t(`profile.${family}`)} ${formatValue(n)}`)
            .join(', ')}`}
        >
          {t('resource.antigens.short')}
        </abbr>{' '}
        <span data-testid="antigens">
          {formatValue(Object.values(game.state.antigens).reduce((sum, n) => sum + n, 0))}
        </span>
      </span>
      <span class={game.state.soma < LOW_SOMA ? 'resource soma low' : 'resource soma'}>
        <abbr title={t('soma.name')}>{t('soma.short')}</abbr>{' '}
        <span data-testid="soma">{Math.floor(game.state.soma)}</span>
      </span>
    </p>
  );
}

export function App() {
  const screen = useScreen();
  return (
    <div class="shell">
      <header class="topbar">
        <h1 class="title">{t('game.title')}</h1>
        <Resources />
        <StoryBar />
      </header>
      <main class="content" id="main">
        <AwayReport />
        {screen === 'hive' && <HiveScreen />}
        {screen === 'colony' && <ColonyScreen />}
        {screen === 'battle' && <BattleScreen />}
        {screen === 'story' && <StoryScreen />}
        {screen === 'options' && <OptionsScreen />}
        {screen === 'credits' && <CreditsScreen />}
      </main>
      <nav class="tabbar" aria-label={t('nav.label')}>
        {NAV.map((item) => (
          <a
            key={item.screen}
            class="tab"
            href={hrefFor(item.screen)}
            aria-current={screen === item.screen ? 'page' : undefined}
          >
            <Icon name={item.icon} />
            <span>{t(`nav.${item.screen}`)}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
