import Phaser from 'phaser';
import { ASSET_SCALE, SVG_ASSETS } from '../assets';
import { COLORS, FONT, SERVICES_KEY } from '../config';
import type { Services } from '../config';

/** Loads the font and every SVG, with a simple progress bar. */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload(): void {
    const { width, height } = this.scale;
    const dpr = (this.registry.get(SERVICES_KEY) as Services).dpr;
    const barW = Math.min(width * 0.6, 320 * dpr);
    const barH = 10 * dpr;
    const x = (width - barW) / 2;
    const y = height / 2;

    const track = this.add
      .graphics()
      .fillStyle(COLORS.panel)
      .fillRoundedRect(x, y, barW, barH, barH / 2);
    const fill = this.add.graphics();
    this.add
      .text(width / 2, y - 28 * dpr, 'MALL MOGUL', {
        fontFamily: FONT,
        fontStyle: '900',
        fontSize: `${24 * dpr}px`,
        color: COLORS.inkCss,
      })
      .setOrigin(0.5);

    this.load.on('progress', (p: number) => {
      fill
        .clear()
        .fillStyle(0x3a55d6)
        .fillRoundedRect(x, y, barW * p, barH, barH / 2);
    });
    this.load.once('complete', () => track.destroy());

    for (const a of SVG_ASSETS) this.load.svg(a.key, a.url, { scale: ASSET_SCALE });
  }

  create(): void {
    // Text drawn by Phaser needs the web font to be ready first, or it falls back to the system font.
    const ready = Promise.all([800, 900, 700].map((w) => document.fonts.load(`${w} 16px Nunito`))).catch(
      () => undefined,
    );
    void ready.then(() => {
      this.scene.start('Mall');
      this.scene.launch('UI');
    });
  }
}
