import Phaser from 'phaser';
import { formatShort } from '../../core/format';
import type { Ledger } from '../../core/types';
import { dayOf, monthOf, secondsToMonthEnd } from '../../core/time';
import { audio } from '../audio';
import { COLORS, FLOORS_TOP, SERVICES_KEY } from '../config';
import type { Services } from '../config';
import type { GameStore } from '../store';
import { Ui } from '../ui/kit';
import { buildFloorSheet, buildUnitSheet } from '../ui/sheets';
import type { SheetCtx } from '../ui/sheets';
import type { MallScene } from './MallScene';

type Container = Phaser.GameObjects.Container;

/**
 * HUD overlay, drawn in CSS-pixel units inside a container scaled by the device pixel ratio:
 * top bar, floor selector, and the bottom area (home overview, or the sheet of the selected shop/floor).
 * Pieces are rebuilt when the game data they show changes (flagged dirty, rebuilt on the next frame).
 */
export class UIScene extends Phaser.Scene {
  private services!: Services;
  private store!: GameStore;
  private ui!: Ui;
  private root!: Container;
  private topRoot!: Container;
  private floorRoot!: Container;
  private footerRoot!: Container;
  private toastBox!: Container;
  private toastText!: Phaser.GameObjects.Text;
  private toastTween?: Phaser.Tweens.Tween;
  private cashText?: Phaser.GameObjects.Text;
  private incomeText?: Phaser.GameObjects.Text;
  private debugText?: Phaser.GameObjects.Text;
  private monthText?: Phaser.GameObjects.Text;
  private reportText?: Phaser.GameObjects.Text;
  private disposers: (() => void)[] = [];
  private settingsRoot!: Container;
  private settingsOpen = false;
  private footerKey = '';
  private dirty = { top: false, floors: false, footer: false, settings: false };

  constructor() {
    super('UI');
  }

  create(): void {
    this.services = this.registry.get(SERVICES_KEY) as Services;
    this.store = this.services.store;
    this.ui = new Ui(this, this.services.dpr);
    this.root = this.add.container(0, 0);
    this.topRoot = this.add.container(0, 0);
    this.floorRoot = this.add.container(0, 0);
    this.footerRoot = this.add.container(0, 0);
    this.toastBox = this.add.container(0, 0).setAlpha(0);
    this.settingsRoot = this.add.container(0, 0);
    this.root.add([this.topRoot, this.floorRoot, this.footerRoot, this.settingsRoot, this.toastBox]);
    this.buildToast();
    this.buildAll();

    const mark = (what: Partial<typeof this.dirty>) => () => Object.assign(this.dirty, what);
    const handlers: [string, (...a: never[]) => void][] = [
      ['state', mark({ floors: true, footer: true })],
      ['sheet', mark({ floors: true, footer: true })],
      ['tab', mark({ footer: true })],
      ['settings', mark({ settings: true })],
      ['floor', mark({ top: true, floors: true, footer: true })],
      ['fx', (c: string) => this.pulseCash(c)],
      ['toast', (m: string) => this.toast(m)],
      ['error', (m: string) => this.toast(m)],
    ];
    for (const [event, fn] of handlers) this.store.on(event, fn as (...a: unknown[]) => void);
    const stopSim = this.store.sim.on((e) => {
      if (e.type !== 'MonthEnded') return;
      const net = e.report.sales - e.report.cogs + e.report.rent - e.report.salaries - e.report.maintenance;
      audio.sfx('month');
      this.toast(`Month ${e.report.month} closed: ${net >= 0 ? '+' : ''}${formatShort(net)}`);
    });
    this.scale.on('resize', this.buildAll, this);
    this.events.once('shutdown', () => {
      for (const [event, fn] of handlers) this.store.off(event, fn as (...a: unknown[]) => void);
      this.scale.off('resize', this.buildAll, this);
      stopSim();
      this.runDisposers();
    });
  }

  override update(): void {
    // Rebuild on the frame after a change, never inside a button's own click handler.
    if (this.dirty.top) this.buildTop();
    if (this.dirty.floors) this.buildFloors();
    if (this.dirty.footer) this.buildFooter();
    if (this.dirty.settings) this.buildSettings();

    const { state } = this.store.sim;
    this.cashText?.setText(formatShort(state.cash));
    this.incomeText?.setText(`${formatShort(this.store.sim.incomePerMin)}/min`);
    this.incomeText?.setColor(this.store.sim.incomePerMin < 0 ? COLORS.red : COLORS.green);
    this.monthText?.setText(
      `Month ${monthOf(state.tick)} · day ${dayOf(state.tick)}/30 · payday in ${Math.ceil(secondsToMonthEnd(state.tick))}s`,
    );
    this.reportText?.setText(reportLine(state.lastReport, state.ledger));
    if (this.debugText) {
      const mall = this.scene.get('Mall') as MallScene;
      this.debugText.setText(
        `Day ${dayOf(state.tick)} · Month ${monthOf(state.tick)}   ${Math.round(this.game.loop.actualFps)} fps   zoom ${mall.zoomCss.toFixed(2)}`,
      );
    }
  }

  /** The cash figure bumps and flashes when you spend (red) or receive (green) money. */
  private pulseCash(change: string): void {
    const text = this.cashText;
    if (!text || !text.active) return;
    const gain = change === 'cash' || change === 'lease';
    text.setColor(gain ? '#17A34A' : '#E5484D');
    this.tweens.killTweensOf(text);
    text.setScale(1);
    this.tweens.add({
      targets: text,
      scale: 1.25,
      duration: 120,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => text.active && text.setColor(COLORS.green),
    });
  }

  /** Short message above the bottom area. */
  toast(message: string): void {
    this.toastText.setText(message);
    const w = Math.min(this.toastText.width + 32, this.size().W - 24);
    this.toastBox.removeAt(0, true);
    const bg = this.add
      .graphics()
      .fillStyle(COLORS.ink, 0.94)
      .fillRoundedRect(-w / 2, -17, w, 34, 17);
    this.toastBox.addAt(bg, 0);
    this.toastBox.setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({ targets: this.toastBox, alpha: 0, delay: 1800, duration: 400 });
  }

  // ---------------------------------------------------------------- layout

  private size(): { W: number; H: number } {
    const { dpr } = this.services;
    return { W: this.scale.width / dpr, H: this.scale.height / dpr };
  }

  private buildAll(): void {
    this.root.setScale(this.services.dpr);
    this.buildTop();
    this.buildFloors();
    this.buildFooter();
    this.buildSettings();
  }

  private buildToast(): void {
    this.toastText = this.ui.makeText('', 13, 800, '#FFFFFF', [0.5, 0.5], 'center');
    this.toastBox.add([this.add.graphics(), this.toastText]);
  }

  private runDisposers(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
  }

  /** Small sound settings card that drops down from the gear button. */
  private buildSettings(): void {
    this.dirty.settings = false;
    const { ui, store } = this;
    const { W, H } = this.size();
    const s = this.settingsRoot;
    s.removeAll(true);
    if (!this.settingsOpen) return;

    const close = this.add.zone(0, 0, W, H).setOrigin(0, 0).setInteractive();
    close.on('pointerup', () => {
      this.settingsOpen = false;
      this.dirty.settings = true;
    });
    s.add(close);
    const cw = 190;
    const cx = W - cw - 10;
    const cy = 60;
    ui.rect(s, cx, cy + 3, cw, 118, 18, COLORS.ink, 0.16);
    ui.rect(s, cx, cy, cw, 118, 18, 0xffffff, 0.98);
    ui.blocker(s, cx, cy, cw, 118);
    ui.text(s, cx + 16, cy + 22, 'SOUND', 11, 900, COLORS.muted);
    const rows: ['music' | 'sfx', string][] = [
      ['music', 'Music'],
      ['sfx', 'Effects'],
    ];
    rows.forEach(([key, label], i) => {
      const y = cy + 54 + i * 40;
      const on = store.state.settings?.[key] ?? true;
      ui.text(s, cx + 16, y, label, 14, 800, COLORS.inkCss);
      ui.button(s, {
        x: cx + cw - 46,
        y,
        w: 62,
        h: 28,
        label: on ? 'ON' : 'OFF',
        size: 12.5,
        radius: 14,
        ...(on
          ? { fill: COLORS.greenHex, shadow: 0x1f7a45 }
          : { fill: 0xc3cbe0, shadow: 0x9aa6c2, textColor: COLORS.inkCss }),
        onClick: () => store.setSound(key, !on),
      });
    });
  }

  /** A floating pill with a soft shadow, drawn over the map. */
  private floatingPill(t: Container, x: number, y: number, w: number, h: number): void {
    this.ui.rect(t, x, y + 2.5, w, h, h / 2, COLORS.ink, 0.14);
    this.ui.rect(t, x, y, w, h, h / 2, 0xffffff, 0.93);
  }

  /** HUD that floats over the full-screen map: cash, income, settings and the mall name. */
  private buildTop(): void {
    this.dirty.top = false;
    const { ui, store } = this;
    const { W } = this.size();
    const t = this.topRoot;
    t.removeAll(true);

    // cash (left)
    this.floatingPill(t, 10, 14, 148, 38);
    ui.icon(t, 'cash', 30, 33, 34);
    this.cashText = ui.text(t, 52, 33, '', 20, 900, COLORS.green);

    // income per minute (right of the cash), then settings
    const incW = 118;
    const incX = W - 54 - 8 - incW;
    this.floatingPill(t, incX, 14, incW, 38);
    ui.icon(t, 'cash', incX + 18, 33, 22);
    this.incomeText = ui.text(t, incX + 34, 33, '', 15, 900, COLORS.green);
    this.floatingPill(t, W - 54, 14, 44, 38);
    ui.icon(t, 'icon-gear', W - 32, 33, 26);
    const gear = this.add
      .zone(W - 54, 14, 44, 38)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    gear.on('pointerup', () => {
      audio.sfx('tap');
      this.settingsOpen = !this.settingsOpen;
      this.dirty.settings = true;
    });
    t.add(gear);

    // mall name and rating (small, under the cash)
    const state = store.state;
    const name = ui.makeText(state.mallName, 12.5, 900, COLORS.inkCss, [0, 0.5]);
    const stars = '★'.repeat(state.rating) + '☆'.repeat(5 - state.rating);
    const rating = ui.makeText(stars, 10.5, 800, '#C98516', [0, 0.5]);
    this.floatingPill(t, 10, 60, name.width + rating.width + 34, 28);
    name.setPosition(24, 74);
    rating.setPosition(24 + name.width + 8, 74);
    t.add([name, rating]);
  }

  /** Vertical floor buttons on the left of the map: highest floor on top, like a lift panel. */
  private buildFloors(): void {
    this.dirty.floors = false;
    const { ui, store } = this;
    const f = this.floorRoot;
    f.removeAll(true);
    const floors = [...store.catalog.floors].sort((a, b) => b.level - a.level);
    floors.forEach((floor, i) => {
      const open = store.state.floors[floor.id];
      const current = floor.id === store.floorId;
      const y = FLOORS_TOP + 42 + i * 54;
      ui.button(f, {
        x: 34,
        y,
        w: 44,
        h: 44,
        label: String(floor.level),
        size: 19,
        radius: 14,
        ...(current
          ? {}
          : open
            ? { fill: 0xffffff, shadow: 0xcdd4e6, textColor: COLORS.inkCss }
            : { fill: 0xd9dfec, shadow: 0xc0c8dc, textColor: '#8A94A6' }),
        onClick: () => store.selectFloor(floor.id),
      });
      if (!open) ui.icon(f, 'icon-lock', 50, y + 14, 16);
    });
    ui.text(f, 34, FLOORS_TOP + 8, 'FLOOR', 9.5, 900, COLORS.muted, [0.5, 0.5], 'center');
  }

  private buildFooter(): void {
    this.dirty.footer = false;
    this.runDisposers();
    this.monthText = undefined; // those texts are destroyed with the old footer
    this.reportText = undefined;
    const { ui, store } = this;
    const { W, H } = this.size();
    const c = this.footerRoot;
    c.removeAll(true);
    const top = H - store.footerHeight;
    // the bottom area slides up when a different sheet opens (not on every refresh of the same one)
    const key = store.sheet ? `${store.sheet.type}:${store.sheet.id}` : 'home';
    if (this.footerKey && key !== this.footerKey) {
      this.tweens.killTweensOf(c);
      c.setY(40).setAlpha(0.3);
      this.tweens.add({ targets: c, y: 0, alpha: 1, duration: 220, ease: 'Cubic.easeOut' });
    }
    this.footerKey = key;

    const ctx: SheetCtx = { ui, store, parent: c, W, H, top, dispose: (fn) => this.disposers.push(fn) };
    const sheet = store.sheet;
    if (sheet?.type === 'unit') buildUnitSheet(ctx, sheet.id);
    else if (sheet?.type === 'floor') buildFloorSheet(ctx, sheet.id);
    else this.buildHome(ctx);

    this.toastBox.setPosition(W / 2, top - 28);
    this.debugText?.destroy();
    this.debugText = import.meta.env.DEV ? ui.text(this.footerRoot, 8, top - 12, '', 11, 800, COLORS.muted) : undefined;
  }

  /** Home: overview of the current floor and the money so far. */
  private buildHome(c: SheetCtx): void {
    const { ui, parent: p, W, store, top } = c;
    ui.rect(p, 0, top, W, c.H - top, 0, COLORS.footer);

    const px = 12;
    const py = top + 10;
    const pw = W - 24;
    ui.rect(p, px, py, pw, 196, 22, COLORS.panel);
    ui.text(p, px + 16, py + 24, `Floor ${store.floor.level} · ${store.floor.name}`, 15, 900, COLORS.inkCss);

    const counts = { owned: 0, leased: 0, empty: 0, locked: 0 };
    for (const u of store.floor.units) {
      const s = store.state.units[u.id];
      if (s) counts[s.status]++;
    }
    const tiles: [keyof typeof counts, string, number][] = [
      ['owned', 'Owned', COLORS.greenHex],
      ['leased', 'Leased', COLORS.gold],
      ['empty', 'Empty', 0x8fa3d1],
      ['locked', 'Locked', 0xb3bdd3],
    ];
    const gap = 8;
    const tw = (pw - 32 - gap * 3) / 4;
    tiles.forEach(([key, label, color], i) => {
      const x = px + 16 + i * (tw + gap);
      ui.rect(p, x, py + 44, tw, 76, 14, COLORS.card, 1, [2, COLORS.cardLine]);
      ui.rect(p, x + tw / 2 - 12, py + 52, 24, 5, 2.5, color);
      ui.text(p, x + tw / 2, py + 82, String(counts[key]), 26, 900, COLORS.inkCss, [0.5, 0.5], 'center');
      ui.text(p, x + tw / 2, py + 106, label, 11.5, 800, COLORS.muted, [0.5, 0.5], 'center');
    });
    this.monthText = ui.text(p, px + 16, py + 138, '', 12.5, 900, COLORS.inkCss);
    this.reportText = ui.text(p, px + 16, py + 158, '', 11.5, 700, COLORS.muted, [0, 0]);
    this.reportText.setWordWrapWidth(pw - 32);
  }
}

/** Money summary for the home panel: last month once there is one, otherwise the month so far. */
function reportLine(last: Ledger | null, now: Ledger): string {
  if (!last)
    return `Sales so far this month: ${formatShort(now.sales - now.cogs)} profit. Rent and wages settle on payday.`;
  const net = last.sales - last.cogs + last.rent - last.salaries - last.maintenance;
  return `Last month (${last.month}): sales ${formatShort(last.sales - last.cogs)} · rent ${formatShort(last.rent)} · wages -${formatShort(last.salaries)} · upkeep -${formatShort(last.maintenance)} · net ${net >= 0 ? '+' : ''}${formatShort(net)}`;
}
