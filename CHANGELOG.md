<!--
SPDX-FileCopyrightText: 2026 HiSch
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Changelog

Each entry states whether the version contains a save-game migration.

## 0.3.1 – Clearer Hive screen (unreleased)

No save-game migration.

- Promote advice in the Selection Chamber: every offspring shows a verdict
  against the parent it would replace (Better, Mixed, Same or Weaker), the
  change of each trait as a number (+1, −0.5) and an overall change in percent
  (mean relative change of the shown traits). The biggest overall gain per
  parent is marked ★ Best pick, gets a green edge and the filled Promote button.
- Compact cards: traits in one aligned row, mutations and a changed target
  profile in the head line, the lineage only for screen readers.
- Less clutter: the introduction folds into "How breeding works", the three
  role buttons fold into one Assign menu that also shows the trait each role
  uses, and Mnemos's Archive is a folding section with its fill level.
- One action row per offspring on common phone widths ("Promote",
  "Recycle +5 AA", "Assign ▾"); the Promote button keeps its full name for
  screen readers.
- The Hive screen subscribes to the game once instead of once per card, so it
  renders less often.

## 0.3.0 – Colony and economy (unreleased)

- Colony roles: producers make amino acids (Proliferation), suppliers turn
  5 AA into 1 cytokine (Stability), defenders wait for the battles of 0.4.
  Offspring are assigned from the Selection Chamber; colony cells can be
  released for amino acids.
- Chambers of Aurin with exponential costs (`base × factor^level`): Selection
  Chamber, Nutrient Ducts, Signal Lab and Follicle Barracks (up to 12
  defenders). Values live in the new `data/colony.json` (with schema).
- Ageing: assigned cells retire when their lifespan (LIF minutes) runs out,
  offline included. The breeding pair does not age.
- Mnemos's Archive keeps the last three replaced parents as blueprints; a kept
  blueprint is never pushed out. Recalling them follows with Remission.
- Offline progress: the first 10 minutes away are simulated tick by tick, the
  rest up to 24 hours is projected in 60-second steps, then a report shows
  births, retirements and resource changes. A long-throttled background tab is
  settled the same way.
- New Colony tab; cytokines in the header.
- Balancing simulation (`npm run sim`) with scripted players, and a pacing test.
  Drift and leap of AFF, STB, PRO and LIF now add a fixed amount instead of a
  percentage, so growth through selection is steady instead of exponential:
  an attentive player's pair reaches AFF 30 after about 2 hours (was 40–125).
- Save-game migration: yes, version 1 → 2 (adds cytokines, the colony, the
  Archive and two counters; existing games keep everything).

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
