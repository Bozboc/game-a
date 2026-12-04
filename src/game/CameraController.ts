import Phaser from 'phaser';
import { MAP_PAD } from './config';

/**
 * Pan (drag), zoom (wheel / pinch), animated focus and tap detection for the map camera.
 *
 * Phaser zooms around the camera centre, and `scroll` is the top-left of the *unzoomed* view, so
 *   screen = (world - (scroll + size/2)) * zoom + size/2        (all in camera-viewport pixels)
 * Zoom is exposed in CSS-pixel terms (`zoomCss`); device zoom = zoomCss × dpr.
 */
export class CameraController extends Phaser.Events.EventEmitter {
  readonly maxZoomCss = 2.4;
  /** Smallest zoom = the whole floor visible ("overview"). */
  minZoomCss = 0.3;

  private pinchDist = 0;
  private dragging = false;
  private moved = false;
  private downX = 0;
  private downY = 0;
  private focusTween?: Phaser.Tweens.Tween;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cam: Phaser.Cameras.Scene2D.Camera,
    private world: { w: number; h: number },
    private readonly dpr: number,
    private readonly pad = MAP_PAD,
    /** Extra margin above the map (the floating HUD sits there). */
    private readonly padTop = MAP_PAD,
  ) {
    super();
    const input = scene.input;
    input.on('pointerdown', this.onDown, this);
    input.on('pointermove', this.onMove, this);
    input.on('pointerup', this.onUp, this);
    input.on('pointerupoutside', this.onUp, this);
    input.on('wheel', this.onWheel, this);
    scene.events.once('shutdown', () => this.dispose());
  }

  get zoomCss(): number {
    return this.cam.zoom / this.dpr;
  }

  get center(): { x: number; y: number } {
    return { x: this.cam.scrollX + this.cam.width / 2, y: this.cam.scrollY + this.cam.height / 2 };
  }

  /** The map changed size (e.g. another floor). Call reset() afterwards to choose the first view. */
  setWorld(w: number, h: number): void {
    this.world = { w, h };
  }

  /** Start view: a comfortable zoom (not the tiny overview) centred on a point of interest. */
  reset(startZoomCss: number, cx: number, cy: number): void {
    this.focusTween?.stop();
    this.updateMinZoom();
    this.cam.setZoom(Phaser.Math.Clamp(startZoomCss, this.minZoomCss, this.maxZoomCss) * this.dpr);
    this.setCenter(cx, cy);
  }

  /** Start view with a world point at the viewport's top-left corner (so the first shops sit clear of the HUD). */
  resetAt(startZoomCss: number, left: number, top: number): void {
    this.focusTween?.stop();
    this.updateMinZoom();
    const z = Phaser.Math.Clamp(startZoomCss, this.minZoomCss, this.maxZoomCss);
    this.cam.setZoom(z * this.dpr);
    this.setCenter(left + this.cam.width / this.dpr / z / 2, top + this.cam.height / this.dpr / z / 2);
  }

  /** Keep the current view valid after the viewport size changes, without losing the player's place. */
  refit(): void {
    const wasOverview = this.zoomCss <= this.minZoomCss * 1.001;
    this.updateMinZoom();
    const c = this.center;
    this.cam.setZoom(
      Phaser.Math.Clamp(wasOverview ? this.minZoomCss : this.zoomCss, this.minZoomCss, this.maxZoomCss) * this.dpr,
    );
    this.setCenter(c.x, c.y);
  }

  /** Smoothly move/zoom so a world point is in the middle of the viewport. */
  focus(cx: number, cy: number, zoomCss: number, durationMs = 380): void {
    this.focusTween?.stop();
    const z0 = this.zoomCss;
    const z1 = Phaser.Math.Clamp(zoomCss, this.minZoomCss, this.maxZoomCss);
    const c0 = this.center;
    this.focusTween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: durationMs,
      ease: 'Sine.easeInOut',
      onUpdate: (tween) => {
        const v = tween.getValue() ?? 0;
        this.cam.setZoom((z0 + (z1 - z0) * v) * this.dpr);
        this.setCenter(c0.x + (cx - c0.x) * v, c0.y + (cy - c0.y) * v);
      },
    });
  }

  update(): void {
    const { pointer1: a, pointer2: b } = this.scene.input;
    if (a.isDown && b.isDown) {
      this.focusTween?.stop();
      const dist = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      if (this.pinchDist > 0 && dist > 0) {
        const mx = (a.x + b.x) / 2 - this.cam.x;
        const my = (a.y + b.y) / 2 - this.cam.y;
        this.zoomAt(this.zoomCss * (dist / this.pinchDist), mx, my);
      }
      this.pinchDist = dist;
      this.dragging = false;
      this.moved = true; // a pinch must never count as a tap
    } else {
      this.pinchDist = 0;
    }
  }

  screenToWorld(px: number, py: number): { x: number; y: number } {
    const sx = px - this.cam.x;
    const sy = py - this.cam.y;
    const z = this.cam.zoom;
    return {
      x: (sx - this.cam.width / 2) / z + this.cam.scrollX + this.cam.width / 2,
      y: (sy - this.cam.height / 2) / z + this.cam.scrollY + this.cam.height / 2,
    };
  }

  // ---------------------------------------------------------------- input

  private inViewport(p: Phaser.Input.Pointer): boolean {
    return (
      p.x >= this.cam.x &&
      p.x <= this.cam.x + this.cam.width &&
      p.y >= this.cam.y &&
      p.y <= this.cam.y + this.cam.height
    );
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.inViewport(p)) return;
    this.focusTween?.stop(); // the player took over: stop any automatic move
    this.dragging = true;
    this.moved = false;
    this.downX = p.x;
    this.downY = p.y;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!p.isDown || this.pinchDist > 0) return;
    if (!this.dragging) {
      // one finger is left after a pinch: continue panning from here, never as a tap
      if (!this.inViewport(p)) return;
      this.dragging = true;
      this.moved = true;
      return;
    }
    if (!this.moved && Phaser.Math.Distance.Between(p.x, p.y, this.downX, this.downY) > 8 * this.dpr) this.moved = true;
    if (!this.moved) return;
    const z = this.cam.zoom;
    const c = this.center;
    this.setCenter(c.x - (p.x - p.prevPosition.x) / z, c.y - (p.y - p.prevPosition.y) / z);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.dragging && !this.moved && p.upTime - p.downTime < 500) {
      const w = this.screenToWorld(p.x, p.y);
      this.emit('tap', w.x, w.y);
    }
    this.dragging = false;
  }

  private onWheel(p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void {
    if (!this.inViewport(p)) return;
    this.focusTween?.stop();
    this.zoomAt(this.zoomCss * Math.exp(-dy * 0.0015), p.x - this.cam.x, p.y - this.cam.y);
  }

  // ---------------------------------------------------------------- maths

  private updateMinZoom(): void {
    const vw = this.cam.width / this.dpr;
    const vh = this.cam.height / this.dpr;
    this.minZoomCss = Math.min(vw / (this.world.w + this.pad * 2), vh / (this.world.h + this.pad + this.padTop));
  }

  /** Zoom while keeping the world point under screen position (sx, sy) fixed. */
  private zoomAt(zoomCss: number, sx: number, sy: number): void {
    const before = this.screenToWorld(sx + this.cam.x, sy + this.cam.y);
    const z = Phaser.Math.Clamp(zoomCss, this.minZoomCss, this.maxZoomCss) * this.dpr;
    this.cam.setZoom(z);
    this.setCenter(before.x - (sx - this.cam.width / 2) / z, before.y - (sy - this.cam.height / 2) / z);
  }

  /** Centre the view on a world point, keeping the map inside the viewport (centred if it is smaller). */
  private setCenter(cx: number, cy: number): void {
    const z = this.cam.zoom;
    const viewW = this.cam.width / z;
    const viewH = this.cam.height / z;
    const fx =
      viewW >= this.world.w + 2 * this.pad
        ? this.world.w / 2
        : Phaser.Math.Clamp(cx, viewW / 2 - this.pad, this.world.w + this.pad - viewW / 2);
    const fy =
      viewH >= this.world.h + this.pad + this.padTop
        ? (this.world.h + this.pad - this.padTop) / 2
        : Phaser.Math.Clamp(cy, viewH / 2 - this.padTop, this.world.h + this.pad - viewH / 2);
    this.cam.setScroll(fx - this.cam.width / 2, fy - this.cam.height / 2);
  }

  private dispose(): void {
    this.focusTween?.stop();
    const input = this.scene.input;
    input.off('pointerdown', this.onDown, this);
    input.off('pointermove', this.onMove, this);
    input.off('pointerup', this.onUp, this);
    input.off('pointerupoutside', this.onUp, this);
    input.off('wheel', this.onWheel, this);
    this.removeAllListeners();
  }
}
