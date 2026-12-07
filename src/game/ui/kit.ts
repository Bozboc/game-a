import Phaser from 'phaser';
import { audio } from '../audio';
import { COLORS, FONT } from '../config';

type Origin = [number, number];
type Parent = Phaser.GameObjects.Container;

export interface ButtonOpts {
  /** Centre of the button, in the parent's coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  onClick: () => void;
  size?: number;
  fill?: number;
  shadow?: number;
  textColor?: string;
  icon?: string;
  radius?: number;
  /** Looks greyed out; it still reports why when pressed (the command refuses with a reason). */
  dim?: boolean;
  /** Names this button so the tutorial can point at it (see Ui.tags). */
  tag?: string;
}

/** A rectangle in CSS pixels (centre + size), as the tutorial draws its highlight ring. */
export interface HintRect {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/** A pill button with a darker bottom edge, press feedback, and tap-vs-drag detection. */
export class UiButton extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly inner: Phaser.GameObjects.Container;
  private readonly labelText: Phaser.GameObjects.Text;

  constructor(ui: Ui, opts: ButtonOpts) {
    super(ui.scene, opts.x, opts.y);
    const { w, h } = opts;
    const dim = opts.dim ?? false;
    const fill = dim ? COLORS.royalDisabled : (opts.fill ?? COLORS.royal);
    const shadow = dim ? COLORS.royalDisabledDark : (opts.shadow ?? COLORS.royalDark);
    const r = opts.radius ?? Math.min(13, h / 2);

    this.bg = ui.scene.add.graphics();
    this.bg.fillStyle(shadow).fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
    this.bg.fillStyle(fill).fillRoundedRect(-w / 2, -h / 2, w, h - 1, r);

    this.labelText = ui.makeText(opts.label, opts.size ?? 14, 900, opts.textColor ?? '#FFFFFF', [0, 0.5]);
    const iconSize = Math.min(20, h * 0.58);
    const hasIcon = !!opts.icon && ui.scene.textures.exists(opts.icon);
    const total = (hasIcon ? iconSize + 4 : 0) + this.labelText.width;
    let cursor = -total / 2;
    this.inner = ui.scene.add.container(0, -0.5);
    if (hasIcon && opts.icon) {
      this.inner.add(ui.scene.add.image(cursor + iconSize / 2, 0, opts.icon).setDisplaySize(iconSize, iconSize));
      cursor += iconSize + 4;
    }
    this.labelText.setPosition(cursor, 0);
    this.inner.add(this.labelText);
    this.add([this.bg, this.inner]);

    this.setSize(w, h);
    if (opts.tag) ui.tags.set(opts.tag, () => this.hintRect(ui.dpr));
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.press(true));
    this.on('pointerout', () => this.press(false));
    this.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      this.press(false);
      // A finger that moved far enough was scrolling a list, not tapping this button.
      if (pointer.getDistance() < 12 * ui.dpr) {
        audio.sfx('tap');
        opts.onClick();
      }
    });
  }

  private press(down: boolean): void {
    this.bg.y = down ? 2 : 0;
    this.inner.y = down ? 1.5 : -0.5;
  }

  /** Where the button is on screen right now, or null when it is gone or scrolled out of view. */
  private hintRect(dpr: number): HintRect | null {
    if (!this.active || !this.input?.enabled) return null;
    const m = this.getWorldTransformMatrix();
    return { cx: m.tx / dpr, cy: m.ty / dpr, w: this.width, h: this.height };
  }

  /** Lists switch this off for rows scrolled out of view. */
  setPressable(active: boolean): void {
    if (!this.input) return;
    this.input.enabled = active;
  }
}

/** Helpers bound to one scene: crisp text at device resolution, rounded rectangles, icons, buttons, lists. */
export class Ui {
  /** Buttons the tutorial may point at, by tag; each returns the button's current screen rectangle (or null). */
  readonly tags = new Map<string, () => HintRect | null>();

  constructor(
    readonly scene: Phaser.Scene,
    readonly dpr: number,
  ) {}

  makeText(
    str: string,
    size: number,
    weight: number,
    color: string,
    origin: Origin = [0, 0.5],
    align = 'left',
  ): Phaser.GameObjects.Text {
    return this.scene.add
      .text(0, 0, str, {
        fontFamily: FONT,
        fontStyle: String(weight),
        fontSize: `${size}px`,
        color,
        align,
        resolution: this.dpr * 2,
      })
      .setOrigin(origin[0], origin[1]);
  }

  text(
    parent: Parent,
    x: number,
    y: number,
    str: string,
    size: number,
    weight: number,
    color: string,
    origin: Origin = [0, 0.5],
    align = 'left',
  ): Phaser.GameObjects.Text {
    const t = this.makeText(str, size, weight, color, origin, align).setPosition(x, y);
    parent.add(t);
    return t;
  }

  rect(
    parent: Parent,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number | Phaser.Types.GameObjects.Graphics.RoundedRectRadius,
    color: number,
    alpha = 1,
    stroke?: [number, number],
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().fillStyle(color, alpha).fillRoundedRect(x, y, w, h, r);
    if (stroke) g.lineStyle(stroke[0], stroke[1]).strokeRoundedRect(x, y, w, h, r);
    parent.add(g);
    return g;
  }

  icon(parent: Parent, key: string, cx: number, cy: number, size: number): Phaser.GameObjects.Image | undefined {
    if (!this.scene.textures.exists(key)) return undefined;
    const img = this.scene.add.image(cx, cy, key).setDisplaySize(size, size);
    parent.add(img);
    return img;
  }

  /** Fit an image inside a box, keeping its aspect ratio. */
  fitImage(
    parent: Parent,
    key: string,
    cx: number,
    cy: number,
    boxW: number,
    boxH: number,
  ): Phaser.GameObjects.Image | undefined {
    if (!this.scene.textures.exists(key)) return undefined;
    const img = this.scene.add.image(cx, cy, key);
    const s = Math.min(boxW / img.width, boxH / img.height);
    img.setScale(s);
    parent.add(img);
    return img;
  }

  button(parent: Parent, opts: ButtonOpts): UiButton {
    const b = new UiButton(this, opts);
    this.scene.add.existing(b);
    parent.add(b);
    return b;
  }

  /** Invisible rectangle that swallows taps so objects hidden underneath cannot be pressed through it. */
  blocker(parent: Parent, x: number, y: number, w: number, h: number): void {
    const z = this.scene.add.zone(x, y, w, h).setOrigin(0, 0).setInteractive();
    parent.add(z);
  }
}

export interface ListRow {
  /** Container positioned at the row's top-left, relative to the list content. */
  node: Phaser.GameObjects.Container;
  height: number;
  buttons: UiButton[];
}

/**
 * Vertical drag/wheel scrolling inside a rectangle. Rows outside the rectangle are hidden and their buttons disabled.
 * (Phaser 4 moved masks to a filter system; hiding off-screen rows and covering the overflow keeps this simple and portable.)
 */
export class ScrollList {
  private offset: number;
  private readonly content: Phaser.GameObjects.Container;
  private readonly rows: ListRow[] = [];
  private contentHeight = 0;
  private dragging = false;
  private moved = false;

  constructor(
    private readonly ui: Ui,
    parent: Parent,
    private readonly x: number,
    private readonly y: number,
    private readonly w: number,
    private readonly h: number,
    initialOffset: number,
    private readonly onScroll: (offset: number) => void,
  ) {
    this.offset = initialOffset;
    this.content = ui.scene.add.container(x, y);
    parent.add(this.content);
    const input = ui.scene.input;
    input.on('pointerdown', this.onDown, this);
    input.on('pointermove', this.onMove, this);
    input.on('pointerup', this.onUp, this);
    input.on('pointerupoutside', this.onUp, this);
    input.on('wheel', this.onWheel, this);
  }

  /** Add a row (or a tile, with `left` set) at a position relative to the list content. */
  addRow(row: ListRow, top: number, left = 0): void {
    row.node.setPosition(left, top);
    this.content.add(row.node);
    this.rows.push({ ...row, node: row.node });
    row.node.setData('top', top);
    this.contentHeight = Math.max(this.contentHeight, top + row.height);
  }

  /** Call after adding all rows. */
  finish(): void {
    this.setOffset(this.offset);
  }

  destroy(): void {
    const input = this.ui.scene.input;
    input.off('pointerdown', this.onDown, this);
    input.off('pointermove', this.onMove, this);
    input.off('pointerup', this.onUp, this);
    input.off('pointerupoutside', this.onUp, this);
    input.off('wheel', this.onWheel, this);
  }

  private setOffset(value: number): void {
    const max = Math.max(0, this.contentHeight - this.h);
    this.offset = Phaser.Math.Clamp(value, 0, max);
    this.content.y = this.y - this.offset;
    for (const r of this.rows) {
      const top = (r.node.getData('top') as number) - this.offset;
      const inView = top + r.height > 0 && top < this.h;
      r.node.setVisible(inView);
      for (const b of r.buttons) b.setPressable(inView);
    }
    this.onScroll(this.offset);
  }

  private inside(p: Phaser.Input.Pointer): boolean {
    const px = p.x / this.ui.dpr;
    const py = p.y / this.ui.dpr;
    return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h;
  }

  private onDown(p: Phaser.Input.Pointer): void {
    this.dragging = this.inside(p);
    this.moved = false;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.dragging || !p.isDown) return;
    if (!this.moved && p.getDistance() > 8 * this.ui.dpr) this.moved = true;
    if (this.moved) this.setOffset(this.offset - (p.y - p.prevPosition.y) / this.ui.dpr);
  }

  private onUp(): void {
    this.dragging = false;
  }

  private onWheel(p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number): void {
    if (this.inside(p)) this.setOffset(this.offset + dy * 0.6);
  }
}
