/**
 * Where the save string lives. The string itself is produced/parsed by src/core/save.ts.
 * Web: localStorage · Android/iOS: Capacitor Preferences · YouTube Playables: ytgame.game.saveData().
 */
export interface SaveAdapter {
  load(): Promise<string | null>;
  save(raw: string): Promise<void>;
  clear(): Promise<void>;
}
