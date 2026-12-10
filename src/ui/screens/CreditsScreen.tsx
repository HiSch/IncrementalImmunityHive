// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import thirdParty from '../../../data/third-party.json';
import { AGPL_URL, AUTHOR_NAME, AUTHOR_URL, CC_BY_SA_URL, SOURCE_URL } from '../../app/links';
import { t } from '../i18n';

interface ThirdPartyEntry {
  name: string;
  version: string;
  author: string;
  license: string;
  url: string;
}

/**
 * Credits screen. Required by the additional term under AGPLv3 section 7(b)
 * (visible attribution to HiSch) and by section 13 (link to the source code).
 */
export function CreditsScreen() {
  const packages = thirdParty as ThirdPartyEntry[];
  return (
    <section class="screen" aria-labelledby="credits-heading">
      <h2 id="credits-heading">{t('credits.heading')}</h2>

      <p class="attribution" data-testid="attribution">
        {t('game.title')} {t('credits.by')}{' '}
        <a href={AUTHOR_URL} rel="author noopener" target="_blank">
          {AUTHOR_NAME}
        </a>
      </p>
      <p class="muted">{t('credits.version', { version: __APP_VERSION__ })}</p>

      <h3>{t('credits.aiHeading')}</h3>
      <p data-testid="ai-notice">{t('credits.aiText')}</p>

      <h3>{t('credits.sourceHeading')}</h3>
      <p>
        {t('credits.sourceText')}{' '}
        <a href={SOURCE_URL} rel="noopener" target="_blank" data-testid="source-link">
          {t('credits.sourceLink')}
        </a>
      </p>

      <h3>{t('credits.licenseHeading')}</h3>
      <ul class="plain">
        <li>
          {t('credits.licenseCode')}{' '}
          <a href={AGPL_URL} rel="noopener license" target="_blank">
            GNU AGPLv3
          </a>{' '}
          {t('credits.licenseCodeTerm')}{' '}
          <a href="./LICENSE-ADDITIONAL-TERMS.md" target="_blank">
            {t('credits.licenseTermLink')}
          </a>
        </li>
        <li>
          {t('credits.licenseContent')}{' '}
          <a href={CC_BY_SA_URL} rel="noopener license" target="_blank">
            CC BY-SA 4.0
          </a>
        </li>
      </ul>

      <h3>{t('credits.thirdPartyHeading')}</h3>
      <ul class="plain" data-testid="third-party">
        {packages.map((p) => (
          <li key={p.name}>
            <a href={p.url} rel="noopener" target="_blank">
              {p.name}
            </a>{' '}
            {p.version}, {p.author}, {p.license}
          </li>
        ))}
      </ul>
      <p>
        <a href="./THIRD_PARTY_NOTICES.md" target="_blank">
          {t('credits.noticesLink')}
        </a>
      </p>
    </section>
  );
}
