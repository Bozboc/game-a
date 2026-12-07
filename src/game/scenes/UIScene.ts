import Phaser from 'phaser';
import { bankOf, totalDebt } from '../../core/bank';
import { formatShort } from '../../core/format';
import { claimableCount, currentGoal } from '../../core/guide';
import { formatPrice } from '../../core/shop';
import type { Ledger } from '../../core/types';
import { dayOf, monthOf, secondsToMonthEnd } from '../../core/time';
import { audio } from '../audio';
import { TARGET } from '../../platform/target';
import { COLORS, FLOORS_TOP, SERVICES_KEY } from '../config';
import type { Services } from '../config';
import type { GameStore } from '../store';
import { Ui } from '../ui/kit';
import { buildBankSheet, buildFloorSheet, buildTasksSheet, buildUnitSheet } from '../ui/sheets';
import type { SheetCtx } from '../ui/sheets';
import type { MallScene } from './MallScene';

type Container = Phaser.GameObjects.Container;

/** The game's privacy policy page (also set in Play Console). */
const PRIVACY_URL = 'https://mallmogul.risvan.me/privacy.html';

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
  private bankText?: Phaser.GameObjects.Text;
  private incomeText?: Phaser.GameObjects.Text;
  private debugText?: Phaser.GameObjects.Text;
  private monthText?: Phaser.GameObjects.Text;
  private reportText?: Phaser.GameObjects.Text;
  private disposers: (() => void)[] = [];
  private settingsRoot!: Container;
  private alertRoot!: Container;
  private alertsOpen = false;
  private settingsOpen = false;
  private footerKey = '';
  private offlineRoot!: Container;
  private coachRoot!: Container;
  private hintGfx!: Phaser.GameObjects.Graphics;
  private goalText?: Phaser.GameObjects.Text;
  private goalBox?: Container;
  private lastReady: number | undefined;
  private dirty = {
    top: false,
    floors: false,
    footer: false,
    settings: false,
    alerts: false,
    offline: false,
    coach: false,
  };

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
    this.alertRoot = this.add.container(0, 0);
    this.offlineRoot = this.add.container(0, 0);
    this.coachRoot = this.add.container(0, 0);
    this.hintGfx = this.add.graphics();
    this.root.add([
      this.topRoot,
      this.floorRoot,
      this.footerRoot,
      this.alertRoot,
      this.settingsRoot,
      this.coachRoot,
      this.hintGfx,
      this.toastBox,
      this.offlineRoot,
    ]);
    this.buildToast();
    this.buildAll();
    if (this.store.pendingOffline) this.dirty.offline = true; // earned before this scene existed (app just opened)

    const mark = (what: Partial<typeof this.dirty>) => () => Object.assign(this.dirty, what);
    const handlers: [string, (...a: never[]) => void][] = [
      ['state', mark({ floors: true, footer: true, alerts: true })],
      ['sheet', mark({ floors: true, footer: true, coach: true })],
      ['tab', mark({ footer: true, coach: true })],
      ['tutorial', mark({ coach: true })],
      ['settings', mark({ settings: true })],
      ['floor', mark({ top: true, floors: true, footer: true })],
      ['speed', mark({ top: true })],
      ['offline', mark({ offline: true })],
      ['fx', (c: string) => this.pulseCash(c)],
      ['toast', (m: string) => this.toast(m)],
      ['error', (m: string) => this.toast(m)],
    ];
    for (const [event, fn] of handlers) this.store.on(event, fn as (...a: unknown[]) => void);
    const stopSim = this.store.sim.on((e) => {
      if (e.type === 'MarketUpdated') {
        this.dirty.alerts = true;
        this.dirty.footer = true;
        const big = e.moves.filter((m) => Math.abs(m.change) >= 0.06).slice(0, 2);
        const text = big.map((m) => `${m.name} ${m.change > 0 ? '+' : ''}${Math.round(m.change * 100)}%`).join(' · ');
        if (e.newLosses > 0) {
          audio.sfx('alert');
          this.toast(`${e.newLosses} product${e.newLosses > 1 ? 's' : ''} now sell at a loss`);
        } else if (text) this.toast(`Supplies: ${text}`);
        return;
      }
      if (e.type !== 'MonthEnded') return;
      const net =
        e.report.sales -
        e.report.cogs +
        e.report.rent -
        e.report.salaries -
        e.report.maintenance -
        (e.report.bank ?? 0);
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
    if (this.dirty.alerts) this.buildAlerts();
    if (this.dirty.offline) this.buildOffline();
    if (this.dirty.coach) this.buildCoach();
    this.store.guide.update();
    this.drawHint();
    this.updateGoal();

    const { state } = this.store.sim;
    this.cashText?.setText(formatShort(state.cash));
    const debt = totalDebt(bankOf(state, this.store.catalog.balance));
    this.bankText?.setText(debt > 0 ? `Debt ${formatShort(debt)}` : 'Bank');
    this.bankText?.setColor(debt > 0 || state.cash < 0 ? COLORS.red : COLORS.inkCss);
    // the model's per-minute rate is per simulation minute; show it per real minute at normal speed
    const perMin = this.store.sim.incomePerMin * this.store.baseScale;
    this.incomeText?.setText(`${formatShort(perMin)}/min`);
    this.incomeText?.setColor(perMin < 0 ? COLORS.red : COLORS.green);
    this.monthText?.setText(
      `Month ${monthOf(state.tick)} · day ${dayOf(state.tick)}/30 · payday in ${Math.ceil(secondsToMonthEnd(state.tick) / this.store.timeScale)}s`,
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
    this.buildAlerts();
    this.buildOffline();
    this.buildCoach();
  }

  /** "Welcome back" card: what the mall earned while the app was closed. Cash is already added; this just tells the player. */
  private buildOffline(): void {
    this.dirty.offline = false;
    const { ui, store } = this;
    const { W, H } = this.size();
    const o = this.offlineRoot;
    o.removeAll(true);
    const away = store.pendingOffline;
    if (!away) return;

    const dim = this.add.zone(0, 0, W, H).setOrigin(0, 0).setInteractive();
    o.add(dim);
    ui.rect(o, 0, 0, W, H, 0, COLORS.ink, 0.45);
    const cw = Math.min(W - 40, 300);
    const ch = 214;
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2 - 30;
    ui.rect(o, cx, cy + 4, cw, ch, 24, COLORS.ink, 0.18);
    ui.rect(o, cx, cy, cw, ch, 24, 0xffffff, 1);
    ui.blocker(o, cx, cy, cw, ch);
    ui.text(o, W / 2, cy + 34, 'Welcome back!', 20, 900, COLORS.inkCss, [0.5, 0.5], 'center');
    ui.text(
      o,
      W / 2,
      cy + 60,
      `Your mall kept earning for ${awayLabel(away.seconds)}`,
      12.5,
      700,
      COLORS.muted,
      [0.5, 0.5],
      'center',
    );
    ui.icon(o, 'cash', W / 2 - 66, cy + 112, 40);
    ui.text(o, W / 2 - 38, cy + 112, `+${formatShort(away.amount)}`, 32, 900, COLORS.green, [0, 0.5]);
    ui.button(o, {
      x: W / 2,
      y: cy + ch - 40,
      w: cw - 48,
      h: 44,
      label: 'Great!',
      size: 16,
      radius: 16,
      onClick: () => {
        audio.sfx('cash');
        store.pendingOffline = null;
        this.dirty.offline = true;
      },
    });
  }

  private buildToast(): void {
    this.toastText = this.ui.makeText('', 13, 800, '#FFFFFF', [0.5, 0.5], 'center');
    this.toastBox.add([this.add.graphics(), this.toastText]);
  }

  private runDisposers(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
  }

  /** Red warning pill (under the income) when products sell at a loss; tap for the list and jump to the shop. */
  private buildAlerts(): void {
    this.dirty.alerts = false;
    const { ui, store } = this;
    const { W, H } = this.size();
    const a = this.alertRoot;
    a.removeAll(true);
    const list = store.alerts();
    if (list.length === 0) {
      this.alertsOpen = false;
      return;
    }
    const pw = 66;
    const px = W - 54 - 8 - 118; // aligned under the income pill
    ui.rect(a, px, 59.5, pw, 30, 15, COLORS.ink, 0.14);
    ui.rect(a, px, 57, pw, 30, 15, 0xfdecec, 0.97, [2, 0xe5484d]);
    ui.icon(a, 'badge-warning', px + 17, 72, 22);
    ui.text(a, px + 32, 72, String(list.length), 15, 900, '#B53438');
    const z = this.add.zone(px, 57, pw, 30).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    z.on('pointerup', () => {
      audio.sfx('tap');
      this.alertsOpen = !this.alertsOpen;
      this.dirty.alerts = true;
    });
    a.add(z);
    if (!this.alertsOpen) return;

    const close = this.add.zone(0, 0, W, H).setOrigin(0, 0).setInteractive();
    close.on('pointerup', () => {
      this.alertsOpen = false;
      this.dirty.alerts = true;
    });
    a.addAt(close, 0);
    const shown = list.slice(0, 5);
    const rowH = 46;
    const cw = Math.min(W - 20, 330);
    const cx = W - cw - 10;
    const cy = 96;
    const ch = 40 + shown.length * rowH + (list.length > shown.length ? 22 : 8);
    ui.rect(a, cx, cy + 3, cw, ch, 18, COLORS.ink, 0.16);
    ui.rect(a, cx, cy, cw, ch, 18, 0xffffff, 0.98);
    ui.blocker(a, cx, cy, cw, ch);
    ui.text(a, cx + 16, cy + 20, 'SELLING AT A LOSS', 11, 900, '#B53438');
    shown.forEach((al, i) => {
      const y = cy + 40 + i * rowH;
      ui.rect(a, cx + 10, y, cw - 20, rowH - 6, 12, 0xfdf3f3);
      ui.text(a, cx + 20, y + 12, `${al.item} · ${al.shop}`, 12, 800, COLORS.inkCss);
      ui.text(
        a,
        cx + 20,
        y + 28,
        `sells ${formatPrice(al.price)} · costs ${formatPrice(al.cost)} · loses ${formatPrice(al.loss)}`,
        10.5,
        700,
        COLORS.muted,
      );
      ui.button(a, {
        x: cx + cw - 46,
        y: y + (rowH - 6) / 2,
        w: 62,
        h: 26,
        label: 'Fix',
        size: 12,
        radius: 10,
        onClick: () => {
          this.alertsOpen = false;
          this.dirty.alerts = true;
          store.openMenu(al.unitId);
        },
      });
    });
    if (list.length > shown.length) {
      ui.text(a, cx + 16, cy + ch - 12, `+${list.length - shown.length} more`, 10.5, 800, COLORS.muted);
    }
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
    const showPrivacy = TARGET !== 'playables'; // YouTube Playables builds must not link out
    const ch = showPrivacy ? 168 : 118; // sound rows (+ the privacy policy link)
    ui.rect(s, cx, cy + 3, cw, ch, 18, COLORS.ink, 0.16);
    ui.rect(s, cx, cy, cw, ch, 18, 0xffffff, 0.98);
    ui.blocker(s, cx, cy, cw, ch);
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
    // Google Play requires a privacy policy link inside the app (opens the system browser; nothing is sent from the game)
    if (showPrivacy)
      ui.button(s, {
        x: cx + cw / 2,
        y: cy + 138,
        w: cw - 32,
        h: 30,
        label: 'Privacy policy',
        size: 12.5,
        radius: 12,
        fill: 0xe3e8f2,
        shadow: 0xcdd4e6,
        textColor: COLORS.inkCss,
        onClick: () => window.open(PRIVACY_URL, '_blank', 'noopener'),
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

    // game speed (under the gear): tap to cycle x1 / x2 / x4
    const fast = store.speed > 1;
    this.floatingPill(t, W - 54, 60, 44, 28);
    if (fast) ui.rect(t, W - 54, 60, 44, 28, 14, COLORS.greenHex, 1);
    ui.text(t, W - 32, 74, `×${store.speed}`, 13, 900, fast ? '#FFFFFF' : COLORS.inkCss, [0.5, 0.5], 'center');
    const speed = this.add
      .zone(W - 54, 60, 44, 28)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    speed.on('pointerup', () => {
      audio.sfx('tap');
      store.cycleSpeed();
    });
    t.add(speed);
    this.ui.tags.set('speed', () => ({ cx: W - 32, cy: 74, w: 44, h: 28 }));

    // mall name and rating (small, under the cash)
    const state = store.state;
    const name = ui.makeText(state.mallName, 12.5, 900, COLORS.inkCss, [0, 0.5]);
    const stars = '★'.repeat(state.rating) + '☆'.repeat(5 - state.rating);
    const rating = ui.makeText(stars, 10.5, 800, '#C98516', [0, 0.5]);
    this.floatingPill(t, 10, 60, name.width + rating.width + 34, 28);
    name.setPosition(24, 74);
    rating.setPosition(24 + name.width + 8, 74);
    t.add([name, rating]);

    // the bank (under the mall name): debt shows in red once you have borrowed
    this.floatingPill(t, 10, 94, 112, 28);
    ui.icon(t, 'icon-bank', 26, 108, 20);
    this.bankText = ui.text(t, 42, 108, 'Bank', 12.5, 900, COLORS.inkCss);
    const bank = this.add.zone(10, 94, 112, 28).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    bank.on('pointerup', () => {
      audio.sfx('tap');
      if (store.sheet?.type === 'bank') store.closeSheet();
      else store.openBank();
    });
    t.add(bank);

    // the current goal (hidden while the tutorial is running, and once every goal is done)
    const gx = 130;
    const gw = W - gx - 10;
    const box = this.add.container(0, 0);
    this.floatingPill(box, gx, 94, gw, 28);
    this.ui.icon(box, 'badge-owned', gx + 16, 108, 18);
    this.goalText = this.ui.makeText('', 11.5, 800, COLORS.inkCss, [0, 0.5]).setPosition(gx + 32, 108);
    box.add(this.goalText);
    const tap = this.add.zone(gx, 94, gw, 28).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    tap.on('pointerup', () => {
      audio.sfx('tap');
      if (store.sheet?.type === 'tasks') store.closeSheet();
      else store.openTasks();
    });
    box.add(tap);
    t.add(box);
    this.goalBox = box;
  }

  /** Keeps the strip's text and visibility current; a toast when a task is finished and its reward can be claimed. */
  private updateGoal(): void {
    const text = this.goalText;
    const box = this.goalBox;
    if (!text || !box || !text.active) return;
    const running = this.store.guide.running;
    const cur = running ? null : currentGoal(this.store.state, this.store.catalog);
    box.setVisible(cur !== null);
    const ready = running ? 0 : claimableCount(this.store.state, this.store.catalog);
    if (this.lastReady !== undefined && ready > this.lastReady) {
      audio.sfx('cash');
      this.toast('Task done! Tap the goal bar to claim your reward');
    }
    this.lastReady = ready;
    if (!cur) return;
    const { goal, value } = cur;
    const reward = formatShort(goal.reward);
    const progress =
      goal.target <= 1000 ? `${value}/${goal.target}` : `${formatShort(value)}/${formatShort(goal.target)}`;
    text.setText(cur.done ? `Claim +${reward} · ${goal.text}` : `${goal.text}  ${progress} · +${reward}`);
    text.setColor(cur.done ? '#1F7A45' : COLORS.inkCss);
    const room = this.size().W - 130 - 10 - 40;
    text.setScale(text.width > room ? room / text.width : 1);
  }

  /** Pulsing gold ring around whatever button the tutorial step is pointing at. */
  private drawHint(): void {
    const g = this.hintGfx;
    g.clear();
    const tag = this.store.guide.hintTag;
    const rect = tag ? this.ui.tags.get(tag)?.() : null;
    if (!rect) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 180);
    const grow = 3 + pulse * 4;
    g.lineStyle(4, 0xf2b33d, 0.55 + pulse * 0.45);
    g.strokeRoundedRect(
      rect.cx - rect.w / 2 - grow,
      rect.cy - rect.h / 2 - grow,
      rect.w + grow * 2,
      rect.h + grow * 2,
      16,
    );
  }

  /** The coach card: what to do next, a "Got it" button on read-only steps, and a way to skip the tutorial. */
  private buildCoach(): void {
    this.dirty.coach = false;
    const { ui, store } = this;
    const c = this.coachRoot;
    c.removeAll(true);
    const guide = store.guide;
    const step = guide.step;
    if (!step) return;
    const { W, H } = this.size();
    const cw = Math.min(W - 24, 340);
    const cx = (W - cw) / 2;
    const text = ui.makeText(step.text, 13.5, 800, COLORS.inkCss, [0, 0], 'left');
    text.setWordWrapWidth(cw - 32);
    const hasBtn = guide.manual;
    const ch = 56 + text.height + (hasBtn ? 46 : 0);
    const cy = H - store.footerHeight - ch - 10;
    ui.rect(c, cx, cy + 3, cw, ch, 20, COLORS.ink, 0.2);
    ui.rect(c, cx, cy, cw, ch, 20, 0xffffff, 0.98, [3, 0xf2b33d]);
    ui.blocker(c, cx, cy, cw, ch);
    ui.text(c, cx + 16, cy + 18, `TIP ${guide.index + 1} OF ${guide.total}`, 10.5, 900, '#C98516');
    const skip = ui.text(c, cx + cw - 16, cy + 18, 'Skip tutorial', 11, 800, COLORS.muted, [1, 0.5], 'right');
    skip.setInteractive({ useHandCursor: true });
    skip.on('pointerup', () => {
      audio.sfx('tap');
      store.guide.finish();
    });
    text.setPosition(cx + 16, cy + 36);
    c.add(text);
    if (hasBtn) {
      ui.button(c, {
        x: cx + cw / 2,
        y: cy + ch - 28,
        w: cw - 32,
        h: 38,
        label: guide.nextLabel,
        size: 15,
        radius: 14,
        onClick: () => store.guide.next(),
      });
    }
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
    const key = store.sheet ? `${store.sheet.type}:${'id' in store.sheet ? store.sheet.id : ''}` : 'home';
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
    else if (sheet?.type === 'bank') buildBankSheet(ctx);
    else if (sheet?.type === 'tasks') buildTasksSheet(ctx);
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
/** "2 h 5 min", "35 min" — how long the player was away. */
function awayLabel(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} h ${min % 60} min` : `${min} min`;
}

function reportLine(last: Ledger | null, now: Ledger): string {
  if (!last)
    return `Sales so far this month: ${formatShort(now.sales - now.cogs)} profit. Rent and wages settle on payday.`;
  const net = last.sales - last.cogs + last.rent - last.salaries - last.maintenance - (last.bank ?? 0);
  return `Last month (${last.month}): sales ${formatShort(last.sales - last.cogs)} · rent ${formatShort(last.rent)} · wages -${formatShort(last.salaries)} · upkeep -${formatShort(last.maintenance)}${last.bank ? ` · bank -${formatShort(last.bank)}` : ''} · net ${net >= 0 ? '+' : ''}${formatShort(net)}`;
}
