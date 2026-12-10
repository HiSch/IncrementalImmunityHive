// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Local save games with two rotating slots: every save goes to the older slot,
 * so an interrupted write never destroys the only save. IndexedDB is the
 * primary store, localStorage the fallback.
 */

import type { GameState } from '../core/state';
import { checksum } from './checksum';
import { deserialize, serialize } from './codec';

export const SLOT_COUNT = 2;

export interface SlotRecord {
  readonly slot: number;
  /** Increases with every save; the highest valid one wins on load. */
  readonly seq: number;
  readonly savedAt: number;
  readonly json: string;
  readonly checksum: string;
}

export interface SlotStore {
  read(slot: number): Promise<SlotRecord | undefined>;
  write(record: SlotRecord): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryStore implements SlotStore {
  readonly records = new Map<number, SlotRecord>();
  async read(slot: number) {
    return this.records.get(slot);
  }
  async write(record: SlotRecord) {
    this.records.set(record.slot, record);
  }
  async clear() {
    this.records.clear();
  }
}

const LS_PREFIX = 'iih.save.';

export class LocalStorageStore implements SlotStore {
  constructor(private readonly storage: Storage) {}
  async read(slot: number) {
    const raw = this.storage.getItem(LS_PREFIX + slot);
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as SlotRecord;
    } catch {
      return undefined;
    }
  }
  async write(record: SlotRecord) {
    this.storage.setItem(LS_PREFIX + record.slot, JSON.stringify(record));
  }
  async clear() {
    for (let slot = 0; slot < SLOT_COUNT; slot++) this.storage.removeItem(LS_PREFIX + slot);
  }
}

const DB_NAME = 'incremental-immunity-hive';
const DB_STORE = 'saves';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

export class IndexedDbStore implements SlotStore {
  private constructor(private readonly db: IDBDatabase) {}

  static async open(factory: IDBFactory): Promise<IndexedDbStore> {
    const req = factory.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(DB_STORE, { keyPath: 'slot' });
    };
    return new IndexedDbStore(await request(req));
  }

  private async run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
    const tx = this.db.transaction(DB_STORE, mode);
    const result = request(action(tx.objectStore(DB_STORE)));
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    });
    return result;
  }

  async read(slot: number) {
    return (await this.run('readonly', (s) => s.get(slot))) as SlotRecord | undefined;
  }
  async write(record: SlotRecord) {
    await this.run('readwrite', (s) => s.put(record));
  }
  async clear() {
    await this.run('readwrite', (s) => s.clear());
  }
}

/** Picks the best available store in the browser. */
export async function openBrowserStore(): Promise<SlotStore> {
  if (typeof indexedDB !== 'undefined') {
    try {
      return await IndexedDbStore.open(indexedDB);
    } catch (error) {
      console.warn('IndexedDB unavailable, falling back to localStorage', error);
    }
  }
  try {
    if (typeof localStorage !== 'undefined') return new LocalStorageStore(localStorage);
  } catch {
    // Access to localStorage can throw in privacy modes.
  }
  return new MemoryStore();
}

export interface LoadedSave {
  readonly state: GameState;
  readonly savedAt: number;
}

export class SaveManager {
  private seq = 0;

  constructor(private readonly store: SlotStore) {}

  /** Loads the newest intact save, or null if there is none. Damaged slots are skipped. */
  async load(): Promise<LoadedSave | null> {
    let best: { record: SlotRecord; state: GameState } | null = null;
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      let record: SlotRecord | undefined;
      try {
        record = await this.store.read(slot);
      } catch {
        continue;
      }
      if (!record || typeof record.json !== 'string' || checksum(record.json) !== record.checksum)
        continue;
      this.seq = Math.max(this.seq, record.seq);
      try {
        const state = deserialize(record.json);
        if (!best || record.seq > best.record.seq) best = { record, state };
      } catch {
        // A damaged or unreadable slot: the other slot may still be fine.
      }
    }
    return best ? { state: best.state, savedAt: best.record.savedAt } : null;
  }

  async save(state: GameState, now: number): Promise<void> {
    const json = serialize(state);
    const seq = this.seq + 1;
    await this.store.write({
      slot: seq % SLOT_COUNT,
      seq,
      savedAt: now,
      json,
      checksum: checksum(json),
    });
    this.seq = seq;
  }

  async clear(): Promise<void> {
    await this.store.clear();
    this.seq = 0;
  }
}
