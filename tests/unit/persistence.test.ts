// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { simulateBattle } from '../../src/core/battle';
import { breedingTicks } from '../../src/core/breeding';
import { createGame, STATE_VERSION } from '../../src/core/state';
import { advance } from '../../src/core/tick';
import { checksum } from '../../src/persistence/checksum';
import { deserialize, exportSave, importSave, serialize } from '../../src/persistence/codec';
import { migrate, SaveError } from '../../src/persistence/migrate';
import { LocalStorageStore, MemoryStore, SaveManager } from '../../src/persistence/storage';
import sampleV1 from './fixtures/save-v1.json';
import sampleV2 from './fixtures/save-v2.json';
import sampleV3 from './fixtures/save-v3.json';
import sampleV4 from './fixtures/save-v4.json';
import { DATA } from './helpers';

function playedState() {
  const state = createGame(77, DATA, 1_700_000_000_000);
  return advance(state, breedingTicks(state, DATA) * 3, DATA);
}

function codeOf(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error) {
    return error instanceof SaveError ? error.code : 'other';
  }
  return undefined;
}

describe('checksum', () => {
  it('is the 32-bit FNV-1a hash', () => {
    expect(checksum('')).toBe('811c9dc5');
    expect(checksum('a')).toBe('e40c292c');
    expect(checksum('foobar')).toBe('bf9cf968');
  });
});

describe('export and import', () => {
  it('round-trips the full game state', () => {
    const state = playedState();
    expect(state.breeding.chamber.length).toBe(3);
    const text = exportSave(state);
    expect(text).toMatch(/^IIH1\.[A-Za-z0-9+/=]+\.[0-9a-f]{8}$/);
    expect(importSave(text)).toEqual(state);
  });

  it('accepts text with line breaks and spaces from copying', () => {
    const state = playedState();
    const text = exportSave(state);
    const wrapped = `  ${text.slice(0, 40)}\n${text.slice(40)}  `;
    expect(importSave(wrapped)).toEqual(state);
  });

  it('rejects changed or incomplete text', () => {
    const text = exportSave(playedState());
    const [prefix, body, sum] = text.split('.');
    const changed = `${prefix}.${body!.slice(0, 10)}${body![10] === 'A' ? 'B' : 'A'}${body!.slice(11)}.${sum}`;
    expect(codeOf(() => importSave(changed))).toMatch(/checksum|damaged/);
    expect(codeOf(() => importSave(text.slice(0, -3)))).toBe('checksum');
    expect(codeOf(() => importSave('hello'))).toBe('notASave');
  });

  it('refuses saves from a newer game version', () => {
    const state = { ...playedState(), version: STATE_VERSION + 1 };
    expect(codeOf(() => importSave(exportSave(state)))).toBe('newerVersion');
  });
});

describe('migration', () => {
  it('loads the stored version 1 sample save', () => {
    const state = migrate(structuredClone(sampleV1));
    expect(state.version).toBe(STATE_VERSION);
    expect(state.breeding.pair.B.id).toBe('B-0001');
    // The loaded game keeps running.
    const next = advance(state, 10, DATA);
    expect(next.tick).toBe(state.tick + 10);
  });

  it('adds the colony, cytokines and the Archive to a version 1 save', () => {
    const state = migrate(structuredClone(sampleV1));
    const fresh = createGame(1, DATA);
    expect(state.resources).toEqual({ aminoAcids: sampleV1.resources.aminoAcids, cytokines: 0 });
    expect(state.colony).toEqual(fresh.colony);
    expect(state.archive).toEqual({ blueprints: [] });
    expect(state.stats).toEqual({
      ...sampleV1.stats,
      assigned: 0,
      retired: 0,
      battles: 0,
      victories: 0,
      defeats: 0,
      friendlyFire: 0,
      primed: 0,
      defected: 0,
      collapses: 0,
    });
    // Everything from version 1 is kept.
    expect(state.breeding.chamber.map((c) => c.id)).toEqual(
      sampleV1.breeding.chamber.map((c) => c.id),
    );
    expect(state.breeding.pair.B.genome.AFF).toEqual(sampleV1.breeding.pair.B.genome.AFF);
    expect(state.breeding.progress).toBe(sampleV1.breeding.progress);
    expect(state.rngState).toEqual(sampleV1.rngState);
  });

  it('loads the stored version 2 sample save with a working colony', () => {
    const state = migrate(structuredClone(sampleV2));
    expect(state.colony.members.length).toBeGreaterThan(0);
    expect(state.archive.blueprints).toHaveLength(3);
    const next = advance(state, 600, DATA);
    expect(next.resources.aminoAcids + next.resources.cytokines).not.toBe(
      state.resources.aminoAcids + state.resources.cytokines,
    );
  });

  it('adds combat genes, isotypes and battle progress to a version 2 save', () => {
    const state = migrate(structuredClone(sampleV2));
    const fresh = createGame(1, DATA);
    expect(state.breeding.pair.B.genome.NEU!.alleles).toEqual([1, 0]);
    expect(state.breeding.pair.T.genome.CMP!.alleles).toEqual([0, 1]);
    for (const m of state.colony.members) {
      expect(m.cell.genome.TAG!.alleles).toEqual([0, 0]);
      expect(m.isotype).toBe(m.role === 'defender' ? 'IgG' : null);
      expect(m.wins).toBe(0);
    }
    for (const b of state.archive.blueprints) expect(b.cell.genome.NEU).toBeDefined();
    expect(state.antigens).toEqual(fresh.antigens);
    expect(state.soma).toBe(fresh.soma);
    expect(state.battle).toEqual(fresh.battle);
    expect(state.colony.memory).toEqual([]);
    expect(state.breeding.priming).toBeNull();
    // Kept from version 2.
    expect(state.colony.members.map((m) => m.retiresTick)).toEqual(
      sampleV2.colony.members.map((m) => m.retiresTick),
    );
    expect(state.rngState).toEqual(sampleV2.rngState);
  });

  it('loads the stored version 3 sample save and replays its last battle', () => {
    const state = migrate(structuredClone(sampleV3));
    expect(state.battle.regions.airways?.cleared).toBeGreaterThan(0);
    const last = state.battle.last!;
    expect(simulateBattle(last.input, DATA).outcome).toBe(last.outcome);
    const next = advance(state, 600, DATA);
    expect(next.tick).toBe(state.tick + 600);
  });

  it('adds the story, harmony and the Screening Station to a version 3 save', () => {
    const state = migrate(structuredClone(sampleV3));
    const fresh = createGame(1, DATA);
    expect(state.story).toEqual(fresh.story);
    expect(state.battle.auto).toBeNull();
    expect(state.colony.buildings).toEqual({ ...sampleV3.colony.buildings, screeningStation: 0 });
    expect(state.stats.defeats).toBe(sampleV3.stats.battles - sampleV3.stats.victories);
    expect(Object.keys(state.stats).sort()).toEqual(Object.keys(fresh.stats).sort());
    // The story catches up with everything the player has already done.
    const next = advance(state, 1, DATA);
    expect(next.story.log.map((e) => e.id)).toEqual(
      expect.arrayContaining(['prologue', 'firstWin']),
    );
    expect(next.story.read).toBe(0);
  });

  it('loads the stored version 4 sample save with its story and auto-battle', () => {
    const state = migrate(structuredClone(sampleV4));
    expect(state).toEqual(sampleV4);
    expect(state.story.flags.act1Complete).toBe(true);
    expect(state.battle.auto).not.toBeNull();
    const next = advance(state, 1200, DATA);
    expect(next.stats.battles).toBeGreaterThan(state.stats.battles);
  });

  it('rejects damaged saves', () => {
    expect(codeOf(() => migrate({ version: 1 }))).toBe('damaged');
    expect(codeOf(() => migrate([]))).toBe('notASave');
    expect(codeOf(() => deserialize('{nope'))).toBe('damaged');
  });
});

describe('rotating save slots', () => {
  it('alternates between two slots and loads the newest', async () => {
    const store = new MemoryStore();
    const saves = new SaveManager(store);
    const first = createGame(1, DATA);
    const second = advance(first, 50, DATA);
    const third = advance(second, 50, DATA);
    await saves.save(first, 1000);
    await saves.save(second, 2000);
    expect([...store.records.keys()].sort()).toEqual([0, 1]);
    await saves.save(third, 3000);
    expect(store.records.size).toBe(2);

    const loaded = await new SaveManager(store).load();
    expect(loaded?.state).toEqual(third);
    expect(loaded?.savedAt).toBe(3000);
  });

  it('falls back to the older slot when the newest one is damaged', async () => {
    const store = new MemoryStore();
    const saves = new SaveManager(store);
    const older = createGame(1, DATA);
    await saves.save(older, 1000);
    await saves.save(advance(older, 50, DATA), 2000);
    const newest = [...store.records.values()].sort((a, b) => b.seq - a.seq)[0]!;
    store.records.set(newest.slot, { ...newest, json: newest.json.slice(0, -5) });

    const reloaded = new SaveManager(store);
    expect((await reloaded.load())?.state).toEqual(older);
    // The next save must not overwrite the intact older slot.
    await reloaded.save(advance(older, 10, DATA), 3000);
    expect((await new SaveManager(store).load())?.savedAt).toBe(3000);
  });

  it('returns null when there is no save', async () => {
    expect(await new SaveManager(new MemoryStore()).load()).toBeNull();
  });

  it('works on top of localStorage', async () => {
    const backing = new Map<string, string>();
    const storage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => void backing.set(k, v),
      removeItem: (k: string) => void backing.delete(k),
    } as Storage;
    const saves = new SaveManager(new LocalStorageStore(storage));
    const state = playedState();
    await saves.save(state, 5);
    expect((await new SaveManager(new LocalStorageStore(storage)).load())?.state).toEqual(state);
    await saves.clear();
    expect(backing.size).toBe(0);
  });

  it('stores plain JSON that can be read back', () => {
    const state = playedState();
    expect(deserialize(serialize(state))).toEqual(state);
  });
});
