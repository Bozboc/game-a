import Phaser from 'phaser';

/** First scene: nothing to load yet, just hand over to Preload (kept separate so boot-time setup has a home). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.scene.start('Preload');
  }
}
