// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Runs the core in the browser: the fixed 10-ticks-per-second loop, catching up
 * missed ticks, autosave, and the bridge between UI commands and the core.
 */

import { applyCommand, type Command, type CommandResult } from '../core/commands';
import type { GameData } from '../core/data';
import { settleAway, type AwayReport } from '../core/offline';
import { createGame, type GameState } from '../core/state';
import { advance } from '../core/tick';
import { exportSave, importSave } from '../persistence/codec';
import { openBrowserStore, SaveManager } from '../persistence/storage';

export type { AwayReport };

/** A gap in the running loop longer than this (e.g. a throttled background tab) is settled as time away. */
const AWAY_THRESHOLD_SECONDS = 60;
/** Shorter absences are settled without a report. */
const REPORT_MIN_SECONDS = 10;

type Listener = () => void;

function randomSeed(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0]!;
}

export class GameController {
  private current: GameState;
  private saves: SaveManager | null = null;
  private listeners = new Set<Listener>();
  private lastFrame = 0;
  private carry = 0;
  private loopTimer: ReturnType<typeof setInterval> | undefined;
  private saveTimer: ReturnType<typeof setInterval> | undefined;
  private saving: Promise<void> = Promise.resolve();
  ready = false;
  away: AwayReport | null = null;
  lastSavedAt: number | null = null;

  constructor(readonly data: GameData) {
    this.current = createGame(randomSeed(), data, Date.now());
  }

  get state(): GameState {
    return this.current;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }

  private get msPerTick() {
    return 1000 / this.data.breeding.tickRate;
  }

  private ticksFor(seconds: number) {
    return Math.floor(seconds * this.data.breeding.tickRate);
  }

  /** Loads the newest save (or starts a new game), settles the time away and starts the loop. */
  async start(): Promise<void> {
    try {
      this.saves = new SaveManager(await openBrowserStore());
      const loaded = await this.saves.load();
      if (loaded) {
        this.lastSavedAt = loaded.savedAt;
        this.current = loaded.state;
        this.catchUp(Date.now() - loaded.state.lastSeen);
      }
    } catch (error) {
      console.warn('Could not load the save game', error);
    }
    this.ready = true;
    this.lastFrame = performance.now();
    this.loopTimer = setInterval(() => this.frame(), this.msPerTick);
    this.saveTimer = setInterval(
      () => void this.save(),
      this.data.breeding.save.autosaveSeconds * 1000,
    );
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') void this.save();
    };
    document.addEventListener('visibilitychange', saveWhenHidden);
    window.addEventListener('pagehide', () => void this.save());
    this.notify();
  }

  /**
   * Settles time that passed while the game was closed or its tab was asleep:
   * exact at first, then projected, up to the offline cap.
   */
  private catchUp(elapsedMs: number) {
    const ticks = Math.max(0, Math.floor(elapsedMs / this.msPerTick));
    if (ticks <= 0) return;
    const { state, report } = settleAway(this.current, ticks, this.data);
    this.current = state;
    if (report.seconds >= REPORT_MIN_SECONDS) this.away = report;
  }

  private frame() {
    const now = performance.now();
    this.carry += now - this.lastFrame;
    this.lastFrame = now;
    const ticks = Math.floor(this.carry / this.msPerTick);
    if (ticks <= 0) return;
    this.carry -= ticks * this.msPerTick;
    if (ticks > this.ticksFor(AWAY_THRESHOLD_SECONDS)) {
      this.catchUp(ticks * this.msPerTick);
      void this.save();
    } else {
      this.current = advance(this.current, ticks, this.data);
    }
    this.notify();
  }

  dispatch(command: Command): CommandResult {
    const result = applyCommand(this.current, command, this.data);
    if (result.ok) {
      this.current = result.state;
      this.notify();
      if (command.type === 'promote' || command.type === 'upgrade') void this.save();
    }
    return result;
  }

  dismissAway() {
    this.away = null;
    this.notify();
  }

  /** Saves the current state; saves never overlap. */
  save(): Promise<void> {
    const saves = this.saves;
    if (!saves || !this.ready) return this.saving;
    this.saving = this.saving.then(async () => {
      const now = Date.now();
      this.current = { ...this.current, lastSeen: now };
      try {
        await saves.save(this.current, now);
        this.lastSavedAt = now;
        this.notify();
      } catch (error) {
        console.warn('Saving failed', error);
      }
    });
    return this.saving;
  }

  exportText(): string {
    return exportSave({ ...this.current, lastSeen: Date.now() });
  }

  /** Replaces the game with an imported save. Throws SaveError for bad text. */
  async importText(text: string): Promise<void> {
    const state = importSave(text);
    this.current = { ...state, lastSeen: Date.now() };
    this.away = null;
    this.notify();
    await this.save();
  }

  async newGame(): Promise<void> {
    this.current = createGame(randomSeed(), this.data, Date.now());
    this.away = null;
    this.notify();
    await this.save();
  }

  stop() {
    clearInterval(this.loopTimer);
    clearInterval(this.saveTimer);
  }
}
