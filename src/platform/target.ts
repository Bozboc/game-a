/** Build target, chosen at build time with VITE_TARGET (see docs/04-technical-architecture.md §6). */
export type Target = 'web' | 'playables' | 'native';

const raw: unknown = import.meta.env.VITE_TARGET;
export const TARGET: Target = raw === 'playables' || raw === 'native' ? raw : 'web';
