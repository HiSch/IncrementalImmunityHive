// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { t } from './i18n';
import { Icon, type IconName } from './Icon';
import { hrefFor, type Screen, useScreen } from './router';
import { CreditsScreen } from './screens/CreditsScreen';
import { HiveScreen } from './screens/HiveScreen';

const NAV: ReadonlyArray<{ screen: Screen; icon: IconName }> = [
  { screen: 'hive', icon: 'hive' },
  { screen: 'credits', icon: 'info' },
];

export function App() {
  const screen = useScreen();
  return (
    <div class="shell">
      <header class="topbar">
        <h1 class="title">{t('game.title')}</h1>
      </header>
      <main class="content" id="main">
        {screen === 'hive' && <HiveScreen />}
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
