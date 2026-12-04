import type { GameStore } from './store';

/** Colour tokens: docs/03-design-principles.md §2b. */
export const COLORS = {
  floor: 0xf7f9fd,
  footer: 0xdee4ef,
  panel: 0xeaeef6,
  card: 0xffffff,
  cardLine: 0xdde3ef,
  tabOn: 0xd3e2f7,
  tabOff: 0xe3e8f2,
  zone: 0xc9d1e3,
  zoneLabel: '#8A63B8',
  road: 0xa8b3cc,
  roadLine: 0xeef2fa,
  ink: 0x2f3d63,
  inkCss: '#2F3D63',
  muted: '#8A94A6',
  mutedHex: 0x8a94a6,
  green: '#2EBD6B',
  greenHex: 0x2ebd6b,
  red: '#E5484D',
  gold: 0xf2b33d,
  goldDark: 0xc98516,
  royal: 0x3a55d6,
  royalDark: 0x2c42b0,
  royalDisabled: 0xa9b6e8,
  royalDisabledDark: 0x8c9bd6,
  white: 0xffffff,
} as const;

export const FONT = 'Nunito, system-ui, sans-serif';

/** CSS-pixel space reserved above the map for the HUD. The footer height varies (see store.ts). */
export const TOP_INSET = 124;

/** Empty margin (world px) the camera may scroll past the map edge; also keeps shops clear of the floor buttons. */
export const MAP_PAD = 72;

/** Render at up to 2× device pixels: sharp on phones without the cost of 3× fill rate. */
export function getDpr(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

export interface Services {
  store: GameStore;
  dpr: number;
  /** Persist the game now (also called by autosave and when the app is backgrounded). */
  saveNow: () => void;
}

export const SERVICES_KEY = 'services';
