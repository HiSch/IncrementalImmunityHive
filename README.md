<!--
SPDX-FileCopyrightText: 2026 HiSch
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Incremental Immunity Hive

A text-based incremental browser game: breed antibodies with inheritable
traits, build up a colony and defend the body against bacteria, viruses and
parasites. Runs in any current browser on phone and desktop, works offline and
can be installed as an app. No account, no server.

The game is an original work. Only the general gameplay principle (breeding,
trait inheritance, colony, combat) is inspired by other incremental games; all
names, texts, values, formulas and graphics are created for this project.

**Status:** version 1.0, the first public release, with act 1 of the story. Vela and Thal breed offspring
with inherited and mutating traits; the player promotes the best into the
breeding pair, assigns others to colony roles (producers, suppliers,
defenders) and recycles the rest. Colony cells age and retire, chambers add
slots, replaced parents are kept as blueprints, and the game keeps running
while it is closed (up to 24 hours, with a report). The game saves itself in
the browser and can be exported and imported as text. Defender squads fight
waves of viruses, bacteria and a parasite in a deterministic battle with a
text log; wins pay amino acids and antigen samples that prime the breeding
pair towards a pathogen family. Act 1 of the story introduces all of this step
by step, and a hidden harmony punishes breeding for power alone.

## Playing

The current release runs on GitHub Pages:
https://hisch.github.io/IncrementalImmunityHive/

## Development

Requirements: Node.js 22.12 or later.

```sh
npm ci
npm run dev          # local dev server
npm run build        # production build in dist/
npm run preview      # serve the production build
npm run typecheck
npm run lint         # ESLint + Prettier check
npm test             # unit tests (Vitest)
npx playwright install chromium
npm run test:e2e     # end-to-end tests on a phone and a desktop viewport
npm run sim          # balancing simulation (SIM_HOURS, SIM_SEEDS)
npm run licenses:check
reuse lint           # needs the REUSE tool: pipx install reuse
```

Project layout:

| Path               | Content                                                                 |
| ------------------ | ----------------------------------------------------------------------- |
| `src/core/`        | pure, deterministic game logic (state, rules, ticks)                    |
| `src/persistence/` | save slots, export/import, save migrations                              |
| `src/ui/`          | Preact components, mobile-first                                         |
| `src/app/`         | start-up code, service worker, required links                           |
| `data/`            | game data with schemas (`data/schema/`) and texts (`data/i18n/en.json`) |
| `assets/`          | own icons                                                               |
| `build/`           | Vite plugins (service worker, release files)                            |
| `scripts/`         | license gate and notice generator                                       |
| `docs/`            | balancing targets, release notes                                        |
| `sim/`             | balancing simulation with scripted players                              |
| `tests/`           | unit (`tests/unit`) and end-to-end (`tests/e2e`) tests                  |

All player-facing texts live in `data/i18n/en.json`, not in code. Code,
comments and documentation are written in English.

## Releases

Push a tag `vX.Y.Z` (e.g. `v1.0.0`). The deploy workflow builds the game and
publishes it to GitHub Pages. In the repository settings, Pages must use
**GitHub Actions** as its source.

## License

- **Code:** [GNU AGPL-3.0-or-later](LICENSE), with an
  [additional attribution term under section 7(b)](LICENSE-ADDITIONAL-TERMS.md):
  every distributed or network-accessible version, including modified ones,
  must keep the visible credit “Incremental Immunity Hive by HiSch
  (https://github.com/HiSch)”.
- **Art, texts, story and game data:** [CC BY-SA 4.0](LICENSES/CC-BY-SA-4.0.txt).
- **Trivial configuration files:** [CC0-1.0](LICENSES/CC0-1.0.txt).

The repository follows the [REUSE specification](https://reuse.software/):
every file states its license in a header or in `REUSE.toml`.

### Rules for third-party material

Only use libraries, snippets and assets whose license is compatible with
AGPLv3 (code) or CC BY-SA 4.0 (content). Mark every third-party source in place
(origin and license in a comment, or in `REUSE.toml` for assets) and list it in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). Shipped npm packages are
checked against a license allowlist in CI (`npm run licenses:check`).
