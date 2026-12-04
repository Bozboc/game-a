import type { SaveAdapter } from './SaveAdapter';

export class LocalStorageAdapter implements SaveAdapter {
  constructor(private readonly key = 'mallmogul.save') {}

  async load(): Promise<string | null> {
    try {
      return localStorage.getItem(this.key);
    } catch {
      return null; // storage blocked (private mode, sandboxed iframe)
    }
  }

  async save(raw: string): Promise<void> {
    try {
      localStorage.setItem(this.key, raw);
    } catch {
      // quota exceeded or blocked: skip silently, the next autosave will retry
    }
  }

  async clear(): Promise<void> {
    try {
      localStorage.removeItem(this.key);
    } catch {
      // ignore
    }
  }
}
