import { createWebLifecycle } from './lifecycle';
import type { Lifecycle } from './lifecycle';
import { LocalStorageAdapter } from './save/LocalStorageAdapter';
import type { SaveAdapter } from './save/SaveAdapter';
import { TARGET } from './target';

export interface Platform {
  save: SaveAdapter;
  lifecycle: Lifecycle;
}

/** Picks adapters for the build target. Only "web" exists in Phase 2; native and Playables arrive in Phase 6. */
export function createPlatform(): Platform {
  if (TARGET !== 'web') {
    console.warn(`Target "${TARGET}" has no adapters yet; using web adapters.`);
  }
  return { save: new LocalStorageAdapter(), lifecycle: createWebLifecycle() };
}
