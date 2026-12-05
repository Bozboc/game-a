import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import Phaser from 'phaser';
import { createSave, parseSave, serializeSave } from './core/save';
import { Simulation } from './core/simulation';
import { createInitialState, reconcileState } from './core/state';
import { BALANCE, CATALOG } from './data';
import { audio } from './game/audio';
import { getDpr, SERVICES_KEY } from './game/config';
import type { Services } from './game/config';
import { GameStore } from './game/store';
import { BootScene } from './game/scenes/BootScene';
import { MallScene } from './game/scenes/MallScene';
import { PreloadScene } from './game/scenes/PreloadScene';
import { UIScene } from './game/scenes/UIScene';
import { createPlatform } from './platform';

async function start(): Promise<void> {
  const platform = createPlatform();

  // Load the saved game, or start a new one. The seed comes from the wall clock here, outside src/core.
  const saved = parseSave(await platform.save.load());
  const state = saved ? saved.state : createInitialState(CATALOG, Date.now());
  reconcileState(state, CATALOG); // an updated game adds new floors/units to an older save
  const sim = new Simulation(state, CATALOG);

  const saveNow = (): void => {
    void platform.save.save(serializeSave(createSave(sim.state, Date.now())));
  };
  setInterval(saveNow, BALANCE.autosaveSeconds * 1000);
  platform.lifecycle.onPause(saveNow);
  audio.arm();
  audio.setEnabled(state.settings?.music ?? true, state.settings?.sfx ?? true);
  document.addEventListener('visibilitychange', () => audio.setPaused(document.hidden));
  const store = new GameStore(sim, CATALOG, saveNow);

  // The mall keeps earning while the app is closed (since the last save) or in the background (since it was hidden).
  if (saved) store.grantOffline((Date.now() - saved.savedAt) / 1000);
  let hiddenAt = 0;
  platform.lifecycle.onPause(() => void (hiddenAt = Date.now()));
  platform.lifecycle.onResume(() => {
    if (hiddenAt > 0) store.grantOffline((Date.now() - hiddenAt) / 1000);
    hiddenAt = 0;
  });

  // Render at device resolution (up to 2x) and let the browser scale the canvas back down to CSS size.
  const dpr = getDpr();
  const host = document.getElementById('game') as HTMLElement;
  const size = () => ({ w: Math.round(host.clientWidth * dpr), h: Math.round(host.clientHeight * dpr) });
  const { w, h } = size();

  const services: Services = { store, dpr, saveNow };
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#F7F9FD',
    width: w,
    height: h,
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    input: { activePointers: 3, mouse: { preventDefaultWheel: true } },
    render: { antialias: true },
    // registered before any scene starts, so scenes can rely on it in create()/preload()
    callbacks: { preBoot: (g: Phaser.Game) => g.registry.set(SERVICES_KEY, services) },
    scene: [BootScene, PreloadScene, MallScene, UIScene],
  });

  // developer console access (dev builds only), e.g. __game.scene.getScene('Mall')
  if (import.meta.env.DEV) {
    Object.assign(window, { __game: game, __audio: audio });
  }

  window.addEventListener('resize', () => {
    const s = size();
    game.scale.resize(s.w, s.h);
  });
}

void start();
