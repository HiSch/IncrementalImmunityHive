// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from 'preact/hooks';
import { SaveError } from '../../persistence/migrate';
import { t } from '../i18n';
import { useGame } from '../useGame';

type Message = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

function Feedback({ message, testId }: { message: Message; testId: string }) {
  if (!message) return null;
  return (
    <p class={message.kind === 'error' ? 'warning' : 'muted'} role="status" data-testid={testId}>
      {message.text}
    </p>
  );
}

/** Save now, export and import as text, and starting over. */
export function OptionsScreen() {
  const game = useGame();
  const [saveMessage, setSaveMessage] = useState<Message>(null);
  const [exportText, setExportText] = useState('');
  const [exportMessage, setExportMessage] = useState<Message>(null);
  const [importText, setImportText] = useState('');
  const [importMessage, setImportMessage] = useState<Message>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetMessage, setResetMessage] = useState<Message>(null);

  const saveNow = async () => {
    await game.save();
    setSaveMessage({ kind: 'ok', text: t('options.saved') });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportText);
      setExportMessage({ kind: 'ok', text: t('options.copied') });
    } catch {
      setExportMessage({ kind: 'error', text: t('options.copyFailed') });
    }
  };

  const runImport = async () => {
    try {
      await game.importText(importText);
      setImportText('');
      setImportMessage({ kind: 'ok', text: t('options.imported') });
    } catch (error) {
      const code = error instanceof SaveError ? error.code : 'damaged';
      setImportMessage({ kind: 'error', text: t(`save.error.${code}`) });
    }
  };

  const reset = async () => {
    await game.newGame();
    setConfirmReset(false);
    setExportText('');
    setResetMessage({ kind: 'ok', text: t('options.resetDone') });
  };

  return (
    <section class="screen" aria-labelledby="options-heading">
      <h2 id="options-heading">{t('options.heading')}</h2>

      <h3>{t('options.saveHeading')}</h3>
      <p>{t('options.saveText')}</p>
      <p class="muted" data-testid="last-saved">
        {game.lastSavedAt
          ? t('options.lastSaved', { time: new Date(game.lastSavedAt).toLocaleTimeString() })
          : t('options.neverSaved')}
      </p>
      <button type="button" class="button primary" onClick={saveNow} disabled={!game.ready}>
        {t('options.saveNow')}
      </button>
      <Feedback message={saveMessage} testId="save-message" />

      <h3>{t('options.exportHeading')}</h3>
      <p>{t('options.exportText')}</p>
      <div class="actions">
        <button
          type="button"
          class="button"
          onClick={() => setExportText(game.exportText())}
          disabled={!game.ready}
        >
          {t('options.export')}
        </button>
        {exportText && (
          <button type="button" class="button" onClick={copy}>
            {t('options.copy')}
          </button>
        )}
      </div>
      {exportText && (
        <label class="field">
          <span>{t('options.exportLabel')}</span>
          <textarea
            readOnly
            rows={4}
            value={exportText}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      <Feedback message={exportMessage} testId="export-message" />

      <h3>{t('options.importHeading')}</h3>
      <p>{t('options.importText')}</p>
      <label class="field">
        <span>{t('options.importLabel')}</span>
        <textarea
          rows={4}
          value={importText}
          onInput={(e) => setImportText(e.currentTarget.value)}
          spellcheck={false}
          autocomplete="off"
        />
      </label>
      <button
        type="button"
        class="button"
        onClick={runImport}
        disabled={!game.ready || importText.trim() === ''}
      >
        {t('options.import')}
      </button>
      <Feedback message={importMessage} testId="import-message" />

      <h3>{t('options.resetHeading')}</h3>
      <p>{t('options.resetText')}</p>
      {confirmReset ? (
        <div class="actions">
          <button type="button" class="button danger" onClick={reset}>
            {t('options.resetConfirm')}
          </button>
          <button type="button" class="button" onClick={() => setConfirmReset(false)}>
            {t('options.resetCancel')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          class="button"
          onClick={() => setConfirmReset(true)}
          disabled={!game.ready}
        >
          {t('options.reset')}
        </button>
      )}
      <Feedback message={resetMessage} testId="reset-message" />
    </section>
  );
}
