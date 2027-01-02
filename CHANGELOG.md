<!--
SPDX-FileCopyrightText: 2026 HiSch
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Changelog

Each entry states whether the version contains a save-game migration.

## 1.0.0 – First public release (unreleased)

No save-game migration. Existing games keep their progress; the new values
apply to the next offspring and the next battle.

- Balancing: careful breeding now pays off. Self-tolerance varies more from
  parent to child (20 % chance per allele, up to ±6; was 6 % and ±4), so a
  player who picks tolerant offspring can lead a line out of the low band
  in under an hour instead of several. Friendly fire is twice as likely (20 % per
  attack at self-tolerance 20, was 10 %).
- Lungs: later waves and the boss are stronger, so the region lasts. Gut:
  more and tougher parasites whose armour grows faster per wave. It is still
  the least tuned region.
- Target pacing and the simulated times are documented in `docs/balancing.md`.
- Accessibility: with large text the resources and the tab bar wrap instead of
  leaving the screen, and the header scrolls away; exhausted units in the
  battle log keep enough contrast; input fields have a clearer border; wide
  tables can be scrolled with the keyboard; screen readers announce new
  scenes, read "unknown" for hidden self-tolerance and hear the same words
  that buttons show.
- An empty Selection Chamber no longer claims that the very first offspring is
  on its way.
- License audit: no new third-party material; Preact stays the only shipped
  library. Development tools updated for a security advisory (minimatch).

## 0.5.0 – Story act 1 (unreleased)

Save-game migration from version 3 to 4: the story starts with nothing read,
harmony starts at 80, the Screening Station is not built and auto-battle is
off. Scenes and goals an older game is already past are filled in at once and
can be read or skipped.

- Story events: `data/story.json` lists scenes with conditions (counters,
  waves, cells in a role, chambers, flags, harmony). Each fires once, sets
  flags and joins the story log. Act 1, "The Cold", has 22 scenes from the
  first fever to the fall of the Sniffle Strain.
- Tutorial: 13 goals lead through breeding, colony and battle. A bar under the
  title always shows a new scene or the current goal; a tap opens what to do
  and how. The prologue opens by itself in a new game.
- New Story tab: Mara's condition, the current goal, reached goals and every
  scene read so far.
- Hidden harmony (`data/tolerance.json`): it follows the self-tolerance of the
  colony, Vela and Thal counting three times. Below 60 producers make 10 %
  less and Mara recovers at half speed; below 40 Soma Integrity drains and
  every 5 minutes the least tolerant cell leaves; below 20 breeding also takes
  twice as long. Only the symptoms are shown.
- At Soma Integrity 0 Mara collapses: the squad rests for 10 minutes and half
  of the amino acids and cytokines are lost. Cells, chambers and wave progress
  stay. Only battles can cause it, never time away.
- Screening Station (after the Airways boss): shows the self-tolerance of
  every cell as low, medium or high, with an arrow when an offspring is more or
  less tolerant than its parent.
- Auto-battle (after the Airways boss): repeats a cleared wave, also while
  the game is closed. It stops after a lost battle and waits while Soma
  Integrity is below 25. The away report counts the battles won.
- Changing the tab starts at the top of the new screen.

## 0.4.1 – Cell tables (released as v0.4.2 on 2026-12-27)

No save-game migration.

- Cells are shown in tables instead of cards: one row per cell, one column per
  attribute (target profile, every trait, generation, mutations), so the same
  trait lines up for every cell and can be compared at a glance.
- Hive: the breeding pair and the Selection Chamber share one table, grouped by
  line. Each offspring sits directly under the parent it would replace, with
  its change under every value, the verdict (▲ better, ◆ mixed, ▼ weaker,
  ★ best pick) and the overall change in a "vs parent" column.
- Tapping a cell opens its actions right below its row (promote, recycle,
  assign with the trait each role uses; keep a blueprint; release; isotype).
  The best pick, or else the first offspring, is open by default.
- The same table is used for Mnemos's Archive, each colony role and the
  battle squad (with output, isotype, wins and time to retirement as extra
  columns).
- On narrow screens the table scrolls sideways and the cell column stays in
  view; on desktop all columns fit.

## 0.4.0 – Battle (2026-12-15)

Save-game migration from version 2 to 3: every cell gets the combat genes
NEU, TAG and CMP (the breeding pair the founders' alleles 1/0 and 0/1, all
other cells 0/0), defenders become IgG, and the game starts with no battle
progress, no antigen samples and full Soma Integrity.

- New Battle tab: pick a region and a wave, see the enemies and the reward,
  and send the defender squad. The battle is a deterministic simulation from
  the squad, the wave and a seed, so a stored battle replays to the same log.
  The text log replays at 4× speed with hit-point bars and can be skipped.
- Three regions in `data/pathogens.json`: Airways (viruses, 15 waves, boss
  The Sniffle Strain), Lungs (bacteria, 25 waves) and Gut (parasites, 30
  waves). Viruses hide and copy themselves and drift every third wave;
  bacteria split and adapt to the profile that hurts them most; parasites
  carry armour and hit the whole squad. Every 10th wave brings a guardian.
- Damage = AFF × isotype × profile (×1.5 matching, ×0.8 other) × memory ×
  tagging × (1 − resistance) − armour. New genes Neutralization, Tagging and
  Complement give chances per hit with diminishing returns.
- Isotypes IgG, IgM (wave 5), IgA and IgE, switched for cytokines.
- Friendly fire below self-tolerance 40, shown as red log lines; it costs
  Soma Integrity (new value in the header), as do lost battles. Soma
  regenerates 1 per minute.
- Exhausted defenders lose 10 % of their remaining lifespan. Defenders that
  retire after 5 wins become memory cells (+1 % damage against the families
  they fought).
- Rewards: amino acids growing per wave and antigen samples per family.
  From Airways wave 10, 10 samples prime Thal: the next 10 offspring flip
  their target profile to that family with 25 % chance.
- The Follicle Barracks open after the first win, the Signal Lab after
  wave 3.

Balancing (checked with `npm run sim` and `tests/unit/balance.test.ts`):

- The Airways boss falls after about 1.5–3 hours (median about 2 hours).
- Proliferation speeds breeding up along a square-root curve: founders 21 s,
  PRO 40 about 14 s (was 10 s); producer output also grows with the square
  root of PRO, and Nutrient Ducts cost ×1.45 per level.
- Amino acids no longer pile up: with battles the Signal Lab and the Barracks
  are worth buying, and the stock stays within one or two upgrades.
- Self-tolerance falls more slowly: each mutation costs 0.25–1 tolerance
  (was 1–4) and tolerance drift is symmetric (±4). Greedy play keeps the pair
  above 40 for about 2 hours and reaches 0 only after about 4 hours of
  Proliferation-heavy selection.

## 0.3.1 – Clearer Hive screen (2026-12-14)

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

## 0.3.0 – Colony and economy (2026-12-14)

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

## 0.2.0 – Breeding prototype (2026-12-10)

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

## 0.1.0 – Foundation (2026-12-10)

- App shell: mobile-first layout, tab navigation, installable PWA, offline mode.
- Credits screen with author attribution, source link, licenses and third-party list.
- License setup: AGPLv3 with §7(b) attribution term, CC BY-SA 4.0 content, REUSE.
- CI: type check, lint, unit and end-to-end tests, REUSE lint, license allowlist.
- Deployment to GitHub Pages on tag.
- Save-game migration: none (no save games yet).
