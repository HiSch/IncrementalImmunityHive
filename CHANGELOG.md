<!--
SPDX-FileCopyrightText: 2026 HiSch
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Changelog

Each entry states whether the version contains a save-game migration.

## 0.2.0 – Breeding prototype (unreleased)

- Deterministic game core: fixed 10 ticks per second, commands, own seeded
  random number generator (xoshiro128\*\*).
- Six traits in `data/traits.json` (with schema): Affinity, Stability,
  Proliferation, Lifespan, Target profile and the hidden Self-tolerance.
- Inheritance by mean, weakest allele and dominance rules; additive rule ready
  for later traits. Mutation (drift, leap, profile flip, tolerance drift) with a
  tolerance cost for every mutation.
- Hive screen: Vela and Thal, breeding timer, Selection Chamber with text cards,
  ▲ ▼ = comparison against the parent, Promote and Recycle.
- Saving: IndexedDB (localStorage fallback), two rotating slots, autosave every
  30 seconds and when the page is hidden; missed time up to 10 minutes is caught
  up on load.
- Options screen: save now, export and import as text with checksum, new game.
- Credits screen states that large parts of the game were written by AI.
- Save-game migration: none (first save format, version 1).

## 0.1.0 – Foundation (unreleased)

- App shell: mobile-first layout, tab navigation, installable PWA, offline mode.
- Credits screen with author attribution, source link, licenses and third-party list.
- License setup: AGPLv3 with §7(b) attribution term, CC BY-SA 4.0 content, REUSE.
- CI: type check, lint, unit and end-to-end tests, REUSE lint, license allowlist.
- Deployment to GitHub Pages on tag.
- Save-game migration: none (no save games yet).
