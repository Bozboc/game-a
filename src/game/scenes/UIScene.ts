import Phaser from 'phaser';
import { formatShort } from '../../core/format';
import type { Ledger } from '../../core/types';
import { dayOf, monthOf, secondsToMonthEnd } from '../../core/time';
import { COLORS, SERVICES_KEY, TOP_INSET } from '../config';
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
  private gemText?: Phaser.GameObjects.Text;
  private incomeText?: Phaser.GameObjects.Text;
  private debugText?: Phaser.GameObjects.Text;
  private monthText?: Phaser.GameObjects.Text;
  private reportText?: Phaser.GameObjects.Text;
  private disposers: (() => void)[] = [];
  private dirty = { top: false, floors: false, footer: false };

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
    this.root.add([this.topRoot, this.floorRoot, this.footerRoot, this.toastBox]);
    this.buildToast();
    this.buildAll();

    const mark = (what: Partial<typeof this.dirty>) => () => Object.assign(this.dirty, what);
    const handlers: [string, (...a: never[]) => void][] = [
      ['state', mark({ floors: true, footer: true })],
      ['sheet', mark({ floors: true, footer: true })],
      ['tab', mark({ footer: true })],
      ['floor', mark({ top: true, floors: true, footer: true })],
      ['toast', (m: string) => this.toast(m)],
      ['error', (m: string) => this.toast(m)],
    ];
    for (const [event, fn] of handlers) this.store.on(event, fn as (...a: unknown[]) => void);
    const stopSim = this.store.sim.on((e) => {
      if (e.type !== 'MonthEnded') return;
      const net = e.report.sales - e.report.cogs + e.report.rent - e.report.salaries - e.report.maintenance;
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

    const { state } = this.store.sim;
    this.cashText?.setText(formatShort(state.cash));
    this.gemText?.setText(formatShort(state.gems));
    this.incomeText?.setText(formatShort(this.store.sim.incomePerMin));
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
  }

  private buildToast(): void {
    this.toastText = this.ui.makeText('', 13, 800, '#FFFFFF', [0.5, 0.5], 'center');
    this.toastBox.add([this.add.graphics(), this.toastText]);
  }

  private runDisposers(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
  }

  private buildTop(): void {
    this.dirty.top = false;
    const { ui, store } = this;
    const { W } = this.size();
    const t = this.topRoot;
    t.removeAll(true);

    ui.rect(t, 10, 30, 118, 32, 16, 0xffffff, 0.7);
    ui.icon(t, 'coin', 24, 46, 28);
    this.cashText = ui.text(t, 42, 46, '', 19, 900, COLORS.inkCss);
    ui.rect(t, 136, 30, 82, 32, 16, 0xffffff, 0.7);
    ui.icon(t, 'gem', 150, 46, 28);
    this.gemText = ui.text(t, 168, 46, '', 19, 900, COLORS.inkCss);

    ui.icon(t, 'icon-tasks', W - 72, 48, 30);
    t.add(this.add.circle(W - 60, 34, 5.5, 0xe5484d).setStrokeStyle(2, 0xffffff));
    ui.icon(t, 'icon-gear', W - 28, 48, 30);

    // mall name + current floor
    const state = store.state;
    const name = ui.text(t, 0, 0, state.mallName, 20, 900, COLORS.inkCss);
    const rating = '★'.repeat(state.rating) + '☆'.repeat(5 - state.rating);
    const floor = ui.text(t, 0, 0, `${rating}  Floor ${store.floor.level}`, 11.5, 800, COLORS.muted);
    const cardW = Math.max(name.width, floor.width) + 28;
    t.sendToBack(ui.rect(t, 12, 66, cardW, 50, 14, 0xffffff, 1));
    name.setPosition(26, 83);
    floor.setPosition(26, 104);

    // income card
    const incW = 112;
    ui.rect(t, W - 12 - incW, 66, incW, 52, 14, 0xffffff, 1);
    ui.text(t, W - 12 - incW / 2, 80, 'INCOME / MIN', 11, 900, COLORS.inkCss, [0.5, 0.5], 'center');
    ui.icon(t, 'coin', W - 12 - incW + 22, 101, 22);
    this.incomeText = ui.text(t, W - 12 - incW + 40, 101, '', 21, 900, COLORS.green);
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
      const y = TOP_INSET + 62 + i * 54;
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
    ui.text(f, 34, TOP_INSET + 20, 'FLOOR', 9.5, 900, COLORS.muted, [0.5, 0.5], 'center');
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

    const ctx: SheetCtx = { ui, store, parent: c, W, H, top, dispose: (fn) => this.disposers.push(fn) };
    const sheet = store.sheet;
    if (sheet?.type === 'unit') buildUnitSheet(ctx, sheet.id);
    else if (sheet?.type === 'floor') buildFloorSheet(ctx, sheet.id);
    else this.buildHome(ctx);

    this.toastBox.setPosition(W / 2, top - 28);
    this.debugText?.destroy();
    this.debugText = import.meta.env.DEV ? ui.text(this.footerRoot, 8, top - 12, '', 11, 800, COLORS.muted) : undefined;
  }

  /** Home: overview of the current floor, plus the (placeholder) navigation bar. */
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

    // navigation bar (Build/Upgrade/Staff are reached by tapping shops on the map for now)
    const ny = py + 196 + 8;
    ui.rect(p, px, ny, pw, 64, 20, COLORS.panel);
    const items = [
      { label: 'Soon', icon: 'icon-lock', off: true, on: false, msg: 'Coming soon' },
      {
        label: 'Build',
        icon: 'icon-build',
        off: false,
        on: false,
        msg: 'Tap an empty unit on the map to lease it or build a shop',
      },
      { label: 'Home', icon: 'icon-home', off: false, on: true, msg: '' },
      {
        label: 'Upgrade',
        icon: 'icon-upgrade',
        off: false,
        on: false,
        msg: 'Tap one of your shops on the map to open its upgrades',
      },
      {
        label: 'Staff',
        icon: 'icon-crew',
        off: false,
        on: false,
        msg: 'Tap one of your shops on the map to hire staff',
      },
    ];
    const iw = (pw - 8) / items.length;
    items.forEach((it, i) => {
      const x = px + 4 + i * iw;
      if (it.on) ui.rect(p, x, ny + 4, iw, 56, 15, COLORS.tabOn);
      ui.icon(p, it.icon, x + iw / 2, ny + 26, it.on ? 29 : 26);
      ui.text(p, x + iw / 2, ny + 49, it.label, 12, 900, it.off ? '#9AA6C2' : COLORS.inkCss, [0.5, 0.5], 'center');
      if (it.msg) {
        const z = this.add
          .zone(x, ny + 4, iw, 56)
          .setOrigin(0, 0)
          .setInteractive();
        z.on('pointerup', () => store.notify(it.msg));
        p.add(z);
      }
    });
  }
}

/** Money summary for the home panel: last month once there is one, otherwise the month so far. */
function reportLine(last: Ledger | null, now: Ledger): string {
  if (!last)
    return `Sales so far this month: ${formatShort(now.sales - now.cogs)} profit. Rent and wages settle on payday.`;
  const net = last.sales - last.cogs + last.rent - last.salaries - last.maintenance;
  return `Last month (${last.month}): sales ${formatShort(last.sales - last.cogs)} · rent ${formatShort(last.rent)} · wages -${formatShort(last.salaries)} · upkeep -${formatShort(last.maintenance)} · net ${net >= 0 ? '+' : ''}${formatShort(net)}`;
}
