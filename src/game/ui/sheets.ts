import type Phaser from 'phaser';
import { eligibleCategories, findCategory, findCuisine, findUnit } from '../../core/catalog';
import {
  adjustPrice,
  buyUpgrade,
  closeShop,
  endLease,
  hireStaff,
  leaseUnit,
  openShop,
  openShopCost,
  renameShop,
  repayLoan,
  takeLoan,
  shuffleName,
  unlockFloor,
  unlockItem,
  unlockUnit,
  upgradeStaff,
} from '../../core/commands';
import { buildEconomy } from '../../core/economy';
import { managerValue } from '../../core/manager';
import { MANAGER_ROLE } from '../../core/roles';
import { availableCredit, bankOf, borrowLimit, creditLabel, monthlyDue, offerFor, totalDebt } from '../../core/bank';
import { formatShort } from '../../core/format';
import { monthsOf, quitCost, tenantPenalty } from '../../core/leases';
import { TICKS_PER_DAY } from '../../core/time';
import {
  formatPrice,
  formatUpgradeValue,
  maxLevelFor,
  upgradeMax,
  upgradeValue,
  itemPrice,
  itemsOf,
  managerOf,
  monthlySalaries,
  priceFactor,
  staffSkillCost,
  upgradeCost,
  shopContext,
} from '../../core/shop';
import type { ShopCtx } from '../../core/shop';
import { maxStaffFor, sizeMultiplier } from '../../core/sizing';
import { leaseTerms } from '../../core/location';
import { itemCost, itemMargins, marketOf, mixOf, shopCostLevel } from '../../core/market';
import { priceStatusOf, reviewParts, tenantRating } from '../../core/reviews';
import type { PriceStatus } from '../../core/reviews';
import type {
  Catalog,
  CategoryDef,
  CategoryId,
  FloorLayout,
  ItemDef,
  Loan,
  UnitLayout,
  ShopDef,
  StaffRoleDef,
  UnitState,
  UpgradeDef,
} from '../../core/types';
import { claimTask } from '../../core/commands';
import { taskList } from '../../core/guide';
import type { TaskStatus } from '../../core/guide';
import { COLORS } from '../config';
import type { GameStore, UnitTab } from '../store';
import { ScrollList } from './kit';
import type { ListRow, Ui, UiButton } from './kit';

type Container = Phaser.GameObjects.Container;

export interface SheetCtx {
  ui: Ui;
  store: GameStore;
  parent: Container;
  W: number;
  H: number;
  /** Top edge of the sheet in CSS px. */
  top: number;
  /** Register cleanup (scroll listeners) to run when the sheet is rebuilt. */
  dispose: (fn: () => void) => void;
}

const PAD = 16;
const GREY_BTN = { fill: 0xe3e8f2, shadow: 0xcdd4e6, textColor: COLORS.inkCss } as const;
const GOLD_BTN = { fill: COLORS.gold, shadow: COLORS.goldDark, textColor: COLORS.inkCss } as const;
const hex = (css: string): number => parseInt(css.replace('#', ''), 16);

// ------------------------------------------------------------------ shared pieces

function sheetBackground(c: SheetCtx): void {
  c.ui.rect(c.parent, 0, c.top, c.W, c.H - c.top + 40, { tl: 22, tr: 22, bl: 0, br: 0 }, COLORS.panel);
  c.ui.rect(c.parent, c.W / 2 - 18, c.top + 7, 36, 4, 2, 0xc3cbe0);
  c.ui.blocker(c.parent, 0, c.top, c.W, c.H - c.top); // taps on the sheet never reach the map
}

function header(
  c: SheetCtx,
  title: string,
  subtitle: string,
  chip: { text: string; fill: number; color: string } | null,
): void {
  const { ui, parent, top, W, store } = c;
  ui.text(parent, PAD + 4, top + 32, title, 20, 900, COLORS.inkCss);
  ui.text(parent, PAD + 4, top + 53, subtitle, 11.5, 800, COLORS.muted);
  ui.button(parent, {
    x: W - 32,
    y: top + 32,
    w: 34,
    h: 34,
    label: '✕',
    size: 15,
    radius: 17,
    ...GREY_BTN,
    onClick: () => store.closeSheet(),
  });
  if (chip) {
    const t = ui.makeText(chip.text, 10.5, 900, chip.color, [0.5, 0.5]);
    const w = t.width + 20;
    const x = W - 62 - w;
    ui.rect(parent, x, top + 21, w, 22, 11, chip.fill);
    t.setPosition(x + w / 2, top + 32);
    parent.add(t);
  }
}

/** Panel-coloured strips above and below a list hide rows that are scrolled past its edges. */
function covers(c: SheetCtx, listTop: number, listBottom: number): void {
  c.ui.rect(c.parent, 0, listTop - 90, c.W, 90, 0, COLORS.panel);
  c.ui.blocker(c.parent, 0, listTop - 90, c.W, 90);
  c.ui.rect(c.parent, 0, listBottom, c.W, c.H - listBottom + 40, 0, COLORS.panel);
  c.ui.blocker(c.parent, 0, listBottom, c.W, c.H - listBottom + 40);
}

function newList(c: SheetCtx, key: string, listTop: number, listBottom: number): ScrollList {
  const list = new ScrollList(
    c.ui,
    c.parent,
    PAD,
    listTop,
    c.W - PAD * 2,
    listBottom - listTop,
    c.store.scroll[key] ?? 0,
    (o) => {
      c.store.scroll[key] = o;
    },
  );
  c.dispose(() => list.destroy());
  return list;
}

function rowNode(c: SheetCtx, rw: number, height: number): Container {
  const node = c.ui.scene.add.container(0, 0);
  c.ui.rect(node, 0, 0, rw, height - 6, 14, COLORS.card, 1, [2, COLORS.cardLine]);
  return node;
}

function tabs(c: SheetCtx, y: number): void {
  const items: [UnitTab, string][] = [
    ['menu', 'MENU'],
    ['supply', 'SUPPLY'],
    ['upgrades', 'UPGRADES'],
    ['staff', 'STAFF'],
  ];
  const gap = 5;
  const w = (c.W - PAD * 2 - gap * 3) / 4;
  items.forEach(([key, label], i) => {
    const on = c.store.tab === key;
    c.ui.button(c.parent, {
      x: PAD + w / 2 + i * (w + gap),
      y,
      w,
      h: 34,
      label,
      size: 11,
      radius: 12,
      fill: on ? COLORS.tabOn : COLORS.tabOff,
      shadow: on ? 0xb9cdeb : 0xd2d9e8,
      textColor: on ? COLORS.inkCss : '#6F7B96',
      ...(key === 'staff' ? { tag: 'tab-staff' } : {}),
      onClick: () => c.store.setTab(key),
    });
  });
}

// ------------------------------------------------------------------ unit sheet

export function buildUnitSheet(c: SheetCtx, unitId: string): void {
  const { store } = c;
  const found = findUnit(store.catalog, unitId);
  const state = store.state.units[unitId];
  sheetBackground(c);
  if (!found || !state) {
    header(c, 'Unknown unit', '', null);
    return;
  }
  const cat = findCategory(store.catalog, state.category);
  const mult = cat ? sizeMultiplier(cat, found.unit.size) : 1;
  const ctx = shopContext(store.catalog, state);
  const capDef = cat
    ? store.catalog.shops[cat.id].upgrades.find((u) => u.id === store.catalog.shops[cat.id].capacityUpgrade)
    : undefined;
  const capText =
    ctx && capDef && state.status === 'owned'
      ? ` · ${capDef.stat} ${formatUpgradeValue(capDef, state.upgrades[capDef.id] ?? 0, ctx)}`
      : '';
  const cuisine = findCuisine(store.catalog, state.cuisine);
  const kind = cuisine?.name ?? cat?.name ?? '';
  const sub = `${cat ? `${kind} · ` : ''}${found.floor.name} · Unit ${found.unit.id.replace(/^F\d-/, '')} · ${found.unit.size}${mult !== 1 ? ` (×${+mult.toFixed(2)})` : ''}${capText}`;
  const chips = {
    owned: { text: 'OWNED', fill: COLORS.greenHex, color: '#FFFFFF' },
    leased: { text: 'LEASED', fill: COLORS.gold, color: COLORS.inkCss },
    empty: { text: 'EMPTY', fill: 0xd9dfec, color: '#5E6A88' },
    locked: { text: 'LOCKED', fill: 0xd9dfec, color: '#5E6A88' },
  } as const;
  const title = cat ? (state.name ?? kind) : state.status === 'locked' ? 'Locked unit' : 'Empty unit';

  switch (state.status) {
    case 'owned':
      if (cat) ownedBody(c, state, cat, ctx, mult);
      header(c, title, sub, chips.owned);
      tabs(c, c.top + 84);
      break;
    case 'leased':
      leasedBody(c, state, cat);
      header(c, title, sub, chips.leased);
      break;
    case 'empty':
      emptyBody(c, state.id, found.unit, found.floor);
      header(c, title, sub, chips.empty);
      break;
    case 'locked':
      lockedBody(c, state.id, found.unit.unlockCost, leaseTerms(store.catalog, found.floor, found.unit));
      header(c, title, sub, chips.locked);
      break;
  }
}

// ---- owned shop: menu / upgrades / staff

function ownedBody(c: SheetCtx, unit: UnitState, cat: CategoryDef, ctx: ShopCtx | undefined, mult: number): void {
  const shop = c.store.catalog.shops[cat.id];
  const listTop = c.top + 112;
  const listBottom = c.H - 12;
  const key = `${unit.id}:${c.store.tab}`;
  const list = newList(c, key, listTop, listBottom);
  const rw = c.W - PAD * 2;

  let y = 0;
  const add = (row: ListRow): void => {
    list.addRow(row, y);
    y += row.height;
  };
  /** Tiles in a grid, three across, instead of one long list. */
  const tiles = (builders: ((tw: number) => ListRow)[], th: number): void => {
    const gap = 8;
    const cols = 3;
    const tw = (rw - gap * (cols - 1)) / cols;
    builders.forEach((build, i) => {
      list.addRow(build(tw), y + Math.floor(i / cols) * th, (i % cols) * (tw + gap));
    });
    y += Math.ceil(builders.length / cols) * th;
  };
  if (c.store.tab === 'menu') {
    add(nameRow(c, rw, unit));
    add(ratingRow(c, rw, unit));
    if (managerOf(unit)) add(managerBanner(c, rw, unit));
    const losing = itemMargins(c.store.catalog, c.store.state, unit).filter((m) => m.status === 'loss').length;
    if (losing > 0) add(lossRow(c, rw, losing));
    tiles(
      itemsOf(c.store.catalog, unit).map((item) => (tw: number) => menuTile(c, tw, unit.id, item, unit, cat)),
      TILE_MENU,
    );
  } else if (c.store.tab === 'supply') {
    add(supplyHeader(c, rw, unit));
    tiles(
      usedIngredients(c.store.catalog, unit).map((id) => (tw: number) => ingredientTile(c, tw, id)),
      TILE_SUPPLY,
    );
  } else if (c.store.tab === 'upgrades') {
    tiles(
      shop.upgrades.map((up) => (tw: number) => upgradeTile(c, tw, unit, up, ctx)),
      TILE_UPGRADE,
    );
    add(closeRow(c, rw, unit, cat, mult));
  } else {
    add(wagesRow(c, rw, shop, unit));
    add(managerInfoRow(c, rw, unit));
    tiles(
      shop.staff.map((role) => (tw: number) => staffTile(c, tw, unit, role, mult)),
      TILE_STAFF,
    );
  }
  list.finish();
  covers(c, listTop, listBottom);
}

/** Top of the menu tab: the shop's sign name, with buttons to type a new one or roll a random one. */
function nameRow(c: SheetCtx, rw: number, unit: UnitState): ListRow {
  const { ui, store } = c;
  const h = 58;
  const node = rowNode(c, rw, h);
  ui.text(node, 16, 18, 'SHOP NAME', 10, 900, COLORS.muted);
  const t = ui.text(node, 16, 38, unit.name ?? 'My shop', 16, 900, COLORS.inkCss);
  t.setWordWrapWidth(rw - 190);
  const rename = ui.button(node, {
    x: rw - 120,
    y: 29,
    w: 78,
    h: 32,
    label: 'Rename',
    size: 12,
    radius: 10,
    ...GREY_BTN,
    onClick: () => {
      let typed: string | null = null;
      try {
        typed = window.prompt('Name your shop', unit.name ?? '');
      } catch {
        store.notify('Typing is not available here; use Shuffle');
      }
      if (typed !== null) store.run((s, k) => renameShop(s, k, unit.id, typed));
    },
  });
  const shuffle = ui.button(node, {
    x: rw - 44,
    y: 29,
    w: 66,
    h: 32,
    label: 'Shuffle',
    size: 12,
    radius: 10,
    ...GREY_BTN,
    onClick: () => store.run((s, k) => shuffleName(s, k, unit.id)),
  });
  return { node, height: h, buttons: [rename, shuffle] };
}

const TILE_MENU = 104;
const TILE_SUPPLY = 100;
const TILE_UPGRADE = 150;
const TILE_STAFF = 168;
const TILE_BUILD = 118;

/** A small card in a grid. */
function tileNode(c: SheetCtx, tw: number, th: number): Container {
  return rowNode(c, tw, th);
}

const wrapped = (t: Phaser.GameObjects.Text, w: number): Phaser.GameObjects.Text => {
  t.setWordWrapWidth(w);
  return t;
};

const STATUS_DOT: Record<PriceStatus, number> = { cheap: 0x3a55d6, fair: 0x2ebd6b, high: 0xf2a33d, gouging: 0xe5484d };

/** One dish or product: its name, a dot showing how the price looks to customers, and − price + to change it. */
function menuTile(c: SheetCtx, tw: number, unitId: string, def: ItemDef, unit: UnitState, _cat: CategoryDef): ListRow {
  const { ui, store } = c;
  const node = tileNode(c, tw, TILE_MENU);
  const st = unit.items[def.id];
  const unlocked = !!st?.unlocked;
  const buttons: UiButton[] = [];
  const name = ui.text(node, 10, 15, def.name, 12, 800, unlocked ? COLORS.inkCss : COLORS.muted, [0, 0.5]);
  const room = tw - 30;
  if (name.width > room) name.setScale(room / name.width);

  if (unlocked && st) {
    const parts = reviewParts(store.catalog, unit, store.sim.service[unit.id] ?? 1);
    const status = priceStatusOf(st.mult, parts.fairPrice);
    ui.rect(node, tw - 17, 10, 9, 9, 4.5, STATUS_DOT[status]);
    const bw = 28;
    ui.text(node, tw / 2, 40, formatPrice(itemPrice(def, st)), 20, 900, COLORS.inkCss, [0.5, 0.5], 'center');
    // profit per sale after today's ingredient costs
    const profit = itemPrice(def, st) - itemCost(store.catalog, store.state, unit, def);
    const losing = profit < 0;
    const thin = !losing && profit < itemPrice(def, st) * store.catalog.balance.thinMargin;
    ui.text(
      node,
      tw / 2,
      59,
      losing ? `LOSS ${formatPrice(-profit)}` : `+${formatPrice(profit)} each`,
      10.5,
      900,
      losing ? '#E5484D' : thin ? '#C98516' : '#2EBD6B',
      [0.5, 0.5],
      'center',
    );
    if (losing) {
      const edge = ui.scene.add
        .graphics()
        .lineStyle(2.5, 0xe5484d)
        .strokeRoundedRect(1, 1, tw - 2, TILE_MENU - 8, 14);
      node.add(edge);
    }
    const step = (dir: 1 | -1, label: string, x: number): UiButton =>
      ui.button(node, {
        x,
        y: 82,
        w: bw + 14,
        h: 26,
        label,
        size: 18,
        radius: 9,
        ...GREY_BTN,
        ...(managerOf(unit) ? { dim: true } : {}), // the manager owns the prices; a tap explains why
        onClick: () => store.run((s, k) => adjustPrice(s, k, unitId, def.id, dir)),
      });
    buttons.push(step(-1, '−', 10 + (bw + 14) / 2), step(1, '+', tw - 10 - (bw + 14) / 2));
  } else {
    ui.icon(node, 'icon-lock', tw / 2, 46, 24);
    buttons.push(
      ui.button(node, {
        x: tw / 2,
        y: 82,
        w: tw - 20,
        h: 26,
        label: formatShort(def.unlockCost),
        icon: 'cash',
        size: 12,
        dim: store.state.cash < def.unlockCost,
        onClick: () => store.run((s, k) => unlockItem(s, k, unitId, def.id)),
      }),
    );
  }
  return { node, height: TILE_MENU, buttons };
}

/** Customer rating card: stars now, where it is heading, and the three things customers judge. */
function ratingRow(c: SheetCtx, rw: number, unit: UnitState): ListRow {
  const { ui, store } = c;
  const h = 96;
  const node = rowNode(c, rw, h);
  const parts = reviewParts(store.catalog, unit, store.sim.service[unit.id] ?? 1);
  const trend = parts.target - parts.rating;
  const arrow = trend > 0.05 ? '▲' : trend < -0.05 ? '▼' : '●';
  const arrowColor = trend > 0.05 ? '#2EBD6B' : trend < -0.05 ? '#E5484D' : '#8A94A6';
  ui.text(node, 14, 18, 'CUSTOMER RATING', 9.5, 900, COLORS.muted);
  ui.text(node, 14, 46, `★ ${parts.rating.toFixed(1)}`, 24, 900, '#C98516');
  ui.text(node, 104, 46, arrow, 13, 900, arrowColor, [0, 0.5]);
  const bars: [string, number, number][] = [
    ['Quality', parts.quality, 0x3a55d6],
    ['Value', parts.value, 0x2ebd6b],
    ['Service', parts.service, 0xf2a33d],
  ];
  const bx = rw - 150;
  bars.forEach(([label, v, color], i) => {
    const y = 20 + i * 17;
    ui.text(node, bx, y, label, 10, 800, COLORS.muted, [0, 0.5]);
    ui.rect(node, bx + 52, y - 3.5, 86, 7, 3.5, 0xe3e8f2);
    if (v > 0.02) ui.rect(node, bx + 52, y - 3.5, Math.max(7, 86 * v), 7, 3.5, color);
  });
  const hint =
    parts.priceStatus === 'gouging' || parts.priceStatus === 'high'
      ? 'Prices are high for this quality: ratings are falling.'
      : parts.service < 0.75
        ? 'Customers are being turned away: add seats or staff.'
        : parts.priceStatus === 'cheap'
          ? 'Great value: ratings are rising, but you earn less per sale.'
          : 'Customers think your prices are fair.';
  const t = ui.text(node, 14, 77, hint, 10.5, 700, COLORS.muted, [0, 0.5]);
  t.setWordWrapWidth(rw - 28);
  return { node, height: h, buttons: [] };
}

/** Red banner on the menu tab when some products cost more to make than they sell for. */
function lossRow(c: SheetCtx, rw: number, count: number): ListRow {
  const { ui } = c;
  const h = 52;
  const node = c.ui.scene.add.container(0, 0);
  ui.rect(node, 0, 0, rw, h - 6, 14, 0xfdecec, 1, [2, 0xf3b4b6]);
  ui.icon(node, 'badge-warning', 24, (h - 6) / 2, 26);
  ui.text(node, 46, 14, `${count} product${count > 1 ? 's' : ''} selling at a loss`, 12.5, 900, '#B53438', [0, 0.5]);
  const t = ui.text(
    node,
    46,
    31,
    'Ingredients got dearer: raise the red prices, or wait for the market.',
    10,
    700,
    '#8A4A4C',
    [0, 0.5],
  );
  t.setWordWrapWidth(rw - 60);
  return { node, height: h, buttons: [] };
}

/** Blue banner on the menu tab while a manager is setting the prices. */
function managerBanner(c: SheetCtx, rw: number, unit: UnitState): ListRow {
  const { ui } = c;
  const h = 52;
  const level = managerOf(unit)?.level ?? 1;
  const node = c.ui.scene.add.container(0, 0);
  ui.rect(node, 0, 0, rw, h - 6, 14, 0xeaf0ff, 1, [2, 0xb9cdeb]);
  ui.text(node, 14, 14, `Manager ${'★'.repeat(level)} sets your prices`, 12.5, 900, '#2F4AA8', [0, 0.5]);
  const t = ui.text(
    node,
    14,
    31,
    `Average price ×${priceFactor(unit).toFixed(2)} · best profit that keeps your rating up. Re-checked every week.`,
    10,
    700,
    '#4B5876',
    [0, 0.5],
  );
  t.setWordWrapWidth(rw - 24);
  return { node, height: h, buttons: [] };
}

/** First row of the staff tab: what the manager does, and what a better one is worth. */
function managerInfoRow(c: SheetCtx, rw: number, unit: UnitState): ListRow {
  const { ui, store } = c;
  const h = 78;
  const node = rowNode(c, rw, h);
  const hired = managerOf(unit);
  ui.text(
    node,
    14,
    15,
    hired ? 'YOUR MANAGER IS PRICING THIS SHOP' : 'HIRE A MANAGER TO SET PRICES',
    10,
    900,
    COLORS.muted,
  );
  const best = store.catalog.balance.staffMaxSkill;
  const text = hired
    ? `He picks the most profitable prices that keep the rating from falling, and never sells below cost. ${
        hired.level >= best ? 'Top skill: he uses every bit of headroom.' : 'Train him to price closer to the limit.'
      }`
    : 'He sets every price for the best profit that does not lower your rating, and re-checks each week as costs move. You stop adjusting prices yourself.';
  const t = ui.text(node, 14, 46, text, 10.5, 700, '#4B5876', [0, 0.5]);
  t.setWordWrapWidth(rw - 28);

  // before hiring: what he would add each month against his wage, so the player can decide
  const role = store.catalog.shops[unit.category as CategoryId].staff.find((r) => r.id === MANAGER_ROLE);
  if (!hired && role) {
    const value = managerValue(
      store.catalog,
      store.state,
      unit,
      store.sim.service[unit.id] ?? 1,
      buildEconomy(store.state, store.catalog),
    );
    const wageHigh = role.salary * (1 + 0.25 * (best - 1));
    const gain = (v: number): string => `+${formatShort(Math.round(v))}`;
    const money = ui.text(
      node,
      14,
      h + 4,
      `Adds about ${gain(value.gainLow)}/mo at ★ and ${gain(value.gainHigh)}/mo at ${'★'.repeat(best)}, for a wage of ${formatShort(role.salary)}–${formatShort(wageHigh)}/mo.`,
      10.5,
      800,
      value.gainHigh > wageHigh ? '#1F7A45' : '#B5671A',
      [0, 0.5],
    );
    money.setWordWrapWidth(rw - 28);
    return { node, height: h + 34, buttons: [] };
  }
  return { node, height: h, buttons: [] };
}

/** Ingredients this shop actually uses, the costliest first. */
function usedIngredients(catalog: Catalog, unit: UnitState): string[] {
  const weight = new Map<string, number>();
  for (const item of itemsOf(catalog, unit)) {
    if (!unit.items[item.id]?.unlocked) continue;
    for (const [id, share] of Object.entries(mixOf(catalog, unit, item))) {
      weight.set(id, (weight.get(id) ?? 0) + share * item.price);
    }
  }
  return [...weight.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

function supplyHeader(c: SheetCtx, rw: number, unit: UnitState): ListRow {
  const { ui, store } = c;
  const h = 62;
  const node = rowNode(c, rw, h);
  const period = TICKS_PER_DAY * store.catalog.balance.marketDays;
  const days = Math.max(1, Math.ceil((period - (store.state.tick % period)) / TICKS_PER_DAY));
  const level = shopCostLevel(store.catalog, marketOf(store.state, store.catalog), unit);
  const pct = Math.round((level - 1) * 100);
  const color = pct > 2 ? '#E5484D' : pct < -2 ? '#2EBD6B' : '#5E6A88';
  ui.text(node, 14, 17, 'Ingredient prices change every week', 12.5, 900, COLORS.inkCss, [0, 0.5]);
  ui.text(node, 14, 38, `Next update in ${days} day${days > 1 ? 's' : ''}`, 10.5, 700, COLORS.muted, [0, 0.5]);
  ui.text(
    node,
    rw - 14,
    38,
    pct === 0 ? 'Costs normal' : `Your costs ${pct > 0 ? '+' : ''}${pct}%`,
    11.5,
    900,
    color,
    [1, 0.5],
    'right',
  );
  return { node, height: h, buttons: [] };
}

function ingredientTile(c: SheetCtx, tw: number, id: string): ListRow {
  const { ui, store } = c;
  const node = tileNode(c, tw, TILE_SUPPLY);
  const ing = store.catalog.ingredients.find((i) => i.id === id);
  const market = marketOf(store.state, store.catalog);
  if (!ing) return { node, height: TILE_SUPPLY, buttons: [] };
  const level = market.mult[id] ?? 1;
  const change = level / (market.prev[id] ?? level) - 1;
  const name = ui.text(node, 10, 14, ing.name, 11.5, 800, COLORS.inkCss, [0, 0.5]);
  if (name.width > tw - 18) name.setScale((tw - 18) / name.width);
  ui.text(node, tw / 2, 42, formatPrice(ing.base * level), 19, 900, COLORS.inkCss, [0.5, 0.5], 'center');
  ui.text(node, tw / 2, 60, `per ${ing.unit}`, 10, 700, COLORS.muted, [0.5, 0.5], 'center');
  const up = change > 0.005;
  const down = change < -0.005;
  const chipColor = up ? 0xfdecec : down ? 0xe3f6ea : 0xeef1f7;
  ui.rect(node, tw / 2 - 30, 71, 60, 18, 9, chipColor);
  ui.text(
    node,
    tw / 2,
    80,
    up || down ? `${up ? '▲' : '▼'} ${Math.abs(Math.round(change * 100))}%` : '● steady',
    10.5,
    900,
    up ? '#E5484D' : down ? '#2EBD6B' : '#8A94A6',
    [0.5, 0.5],
    'center',
  );
  return { node, height: TILE_SUPPLY, buttons: [] };
}

function upgradeTile(c: SheetCtx, tw: number, unit: UnitState, def: UpgradeDef, ctx: ShopCtx | undefined): ListRow {
  const { ui, store } = c;
  const node = tileNode(c, tw, TILE_UPGRADE);
  const level = unit.upgrades[def.id] ?? 0;
  const levels = maxLevelFor(def, ctx);
  const maxed = level >= levels;
  const max = upgradeMax(def, ctx);
  wrapped(ui.text(node, 9, 8, def.name, 12, 800, COLORS.inkCss, [0, 0]), tw - 16);
  ui.text(node, 9, 46, def.stat, 10, 800, COLORS.muted, [0, 0.5]);
  if (max !== undefined) {
    // a count (seats, slots…): what you have out of the most this shop can hold, whatever level you are at
    const have = ui.text(node, 9, 64, String(upgradeValue(def, level, ctx)), 15, 900, COLORS.inkCss, [0, 0.5]);
    ui.text(node, 9 + have.width + 3, 65, `/ ${max}`, 11.5, 800, COLORS.muted, [0, 0.5]);
    if (!maxed)
      ui.text(
        node,
        tw - 9,
        64,
        `+${upgradeValue(def, level + 1, ctx) - upgradeValue(def, level, ctx)}`,
        13,
        900,
        COLORS.green,
        [1, 0.5],
        'right',
      );
  } else {
    const cur = ui.text(node, 9, 64, formatUpgradeValue(def, level, ctx) || '0', 14, 900, '#4B5876', [0, 0.5]);
    if (!maxed) {
      ui.text(
        node,
        9 + cur.width + 5,
        64,
        `→ ${formatUpgradeValue(def, level + 1, ctx)}`,
        13,
        900,
        COLORS.green,
        [0, 0.5],
      );
    }
  }
  // progress toward the top of this upgrade
  ui.rect(node, 9, 84, tw - 18, 6, 3, 0xe3e8f2);
  if (level > 0) ui.rect(node, 9, 84, Math.max(6, ((tw - 18) * level) / levels), 6, 3, 0x3a55d6);

  const cost = upgradeCost(def, level, store.catalog.balance, ctx?.mult ?? 1);
  const button = maxed
    ? ui.button(node, {
        x: tw / 2,
        y: 112,
        w: tw - 16,
        h: 30,
        label: 'MAX',
        size: 12.5,
        ...GREY_BTN,
        onClick: () => undefined,
      })
    : ui.button(node, {
        x: tw / 2,
        y: 112,
        w: tw - 16,
        h: 30,
        label: formatShort(cost),
        icon: 'cash',
        size: 12.5,
        dim: store.state.cash < cost,
        onClick: () => store.run((s, k) => buyUpgrade(s, k, unit.id, def.id)),
      });
  return { node, height: TILE_UPGRADE, buttons: [button] };
}

/** Closing your own shop returns part of the build cost and frees the unit. */
function closeRow(c: SheetCtx, rw: number, unit: UnitState, cat: CategoryDef, mult: number): ListRow {
  const { ui, store } = c;
  const h = 70;
  const node = rowNode(c, rw, h);
  const refund = Math.round(cat.buildCost * mult * store.catalog.balance.sellRefund);
  ui.text(node, 14, 20, 'Close this shop', 14, 800, COLORS.inkCss);
  ui.text(
    node,
    14,
    42,
    `Get ${formatShort(refund)} back (${Math.round(store.catalog.balance.sellRefund * 100)}% of the build cost)`,
    11,
    700,
    COLORS.muted,
  );
  const button = ui.button(node, {
    x: rw - 62,
    y: 32,
    w: 102,
    h: 38,
    label: `Close +${formatShort(refund)}`,
    size: 12.5,
    fill: 0xe5484d,
    shadow: 0xb53438,
    onClick: () => store.run((s, k) => closeShop(s, k, unit.id)),
  });
  return { node, height: h, buttons: [button] };
}

function wagesRow(c: SheetCtx, rw: number, shop: ShopDef, unit: UnitState): ListRow {
  const node = c.ui.scene.add.container(0, 0);
  c.ui.text(node, 4, 14, `Monthly wages: ${formatShort(monthlySalaries(shop, unit))}`, 13, 800, COLORS.inkCss);
  c.ui.text(node, rw - 4, 14, 'Hire & train below', 11, 700, COLORS.muted, [1, 0.5], 'right');
  return { node, height: 30, buttons: [] };
}

function staffTile(c: SheetCtx, tw: number, unit: UnitState, role: StaffRoleDef, mult: number): ListRow {
  const { ui, store } = c;
  const node = tileNode(c, tw, TILE_STAFF);
  const st = unit.staff[role.id] ?? { count: 0, level: 1 };
  const balance = store.catalog.balance;
  const wage = Math.round(role.salary * (1 + 0.25 * (st.level - 1)));
  const limit = maxStaffFor(role, mult);
  wrapped(ui.text(node, 9, 8, role.name, 12, 800, COLORS.inkCss, [0, 0]), tw - 16);
  ui.text(node, 9, 44, `Hired ${st.count}/${limit}`, 11.5, 800, '#4B5876', [0, 0.5]);
  ui.text(
    node,
    9,
    61,
    '★'.repeat(st.level) + '☆'.repeat(balance.staffMaxSkill - st.level),
    11,
    800,
    '#C98516',
    [0, 0.5],
  );
  ui.text(node, 9, 78, `${formatShort(wage)}/mo each`, 10, 700, COLORS.muted, [0, 0.5]);

  const full = st.count >= limit;
  const hire = ui.button(node, {
    x: tw / 2,
    y: 106,
    w: tw - 16,
    h: 28,
    label: full ? 'FULL' : formatShort(role.hireCost),
    icon: full ? undefined : 'cash',
    size: 12,
    dim: !full && store.state.cash < role.hireCost,
    ...(full ? GREY_BTN : {}),
    ...(unit.category && role.id === store.catalog.shops[unit.category].staff[0]?.id ? { tag: 'hire' } : {}),
    onClick: () => store.run((s, k) => hireStaff(s, k, unit.id, role.id)),
  });

  const maxed = st.level >= balance.staffMaxSkill;
  const cost = staffSkillCost(role, st.level, balance);
  const label = st.count === 0 ? 'Hire first' : maxed ? 'MAX ★' : `★ ${formatShort(cost)}`;
  const train = ui.button(node, {
    x: tw / 2,
    y: 138,
    w: tw - 16,
    h: 28,
    label,
    size: 12,
    ...(st.count === 0 || maxed ? GREY_BTN : GOLD_BTN),
    onClick: () => store.run((s, k) => upgradeStaff(s, k, unit.id, role.id)),
  });
  return { node, height: TILE_STAFF, buttons: [hire, train] };
}

// ---- leased

function leasedBody(c: SheetCtx, unit: UnitState, cat: CategoryDef | undefined): void {
  const { ui, parent, store, W, top } = c;
  const lease = unit.lease;
  const y = top + 92;
  const card = ui.scene.add.container(0, 0);
  parent.add(card);
  const cardH = 164;
  ui.rect(card, PAD, y, W - PAD * 2, cardH, 16, COLORS.card, 1, [2, COLORS.cardLine]);
  ui.text(
    card,
    PAD + 16,
    y + 24,
    `Rented to ${unit.name ?? `a ${cat?.name ?? 'shop'} tenant`}`,
    15,
    900,
    COLORS.inkCss,
  );
  ui.text(card, W - PAD - 16, y + 24, `★ ${tenantRating(unit.seed).toFixed(1)}`, 14, 900, '#C98516', [1, 0.5], 'right');
  ui.text(card, PAD + 16, y + 52, 'Rent you receive each month', 12.5, 700, COLORS.muted);
  ui.text(card, W - PAD - 16, y + 52, `+${formatShort(lease?.rent ?? 0)}`, 15, 900, COLORS.green, [1, 0.5], 'right');
  ui.text(card, PAD + 16, y + 78, 'Advance deposit (3 months, held by you)', 12.5, 700, COLORS.muted);
  ui.text(card, W - PAD - 16, y + 78, formatShort(lease?.deposit ?? 0), 15, 900, COLORS.inkCss, [1, 0.5], 'right');
  const { months, left } = lease ? monthsOf(lease) : { months: 0, left: 0 };
  ui.text(card, PAD + 16, y + 104, 'Agreement', 12.5, 700, COLORS.muted);
  ui.text(card, W - PAD - 16, y + 104, `${months} months · ${left} left`, 15, 900, COLORS.inkCss, [1, 0.5], 'right');
  const barW = W - PAD * 2 - 32;
  ui.rect(card, PAD + 16, y + 120, barW, 7, 3.5, 0xe3e8f3);
  if (months > 0) ui.rect(card, PAD + 16, y + 120, Math.max(7, (barW * (months - left)) / months), 7, 3.5, 0x3d7bf0);
  const penalty = lease ? tenantPenalty(store.catalog.balance, lease) : 0;
  const note =
    lease?.notice !== undefined
      ? `Tenant is leaving in ${lease.notice} month${lease.notice === 1 ? '' : 's'} (you keep ${formatShort(penalty)} of the deposit).`
      : 'End it early: repay the deposit and lose 1 month of rent.';
  ui.text(card, PAD + 16, y + 146, note, 11, 700, lease?.notice !== undefined ? '#C98516' : COLORS.muted);

  const cost = lease ? quitCost(store.catalog.balance, lease) : 0;
  ui.button(parent, {
    x: W / 2,
    y: y + cardH + 34,
    w: W - PAD * 2,
    h: 46,
    label: `End lease · pay ${formatShort(cost)}`,
    size: 14.5,
    fill: 0xe5484d,
    shadow: 0xb53438,
    dim: store.state.cash < cost,
    onClick: () => store.run((s, k) => endLease(s, k, unit.id)),
  });
}

// ---- empty: pick what to put here (the lease-or-own decision)

function emptyBody(c: SheetCtx, unitId: string, layout: UnitLayout, floor: FloorLayout): void {
  const { ui, store } = c;
  const size = layout.size;
  const listTop = c.top + 100;
  const listBottom = c.H - 12;
  const pending = store.pendingCuisine?.unitId === unitId ? store.pendingCuisine : null;
  const list = newList(c, `${unitId}:${pending ? 'cuisine' : 'pick'}`, listTop, listBottom);
  const rw = c.W - PAD * 2;

  if (pending) {
    cuisineList(c, list, rw, layout, pending);
    list.finish();
    covers(c, listTop, listBottom);
    ui.text(c.parent, PAD + 4, c.top + 80, 'What kind of food will it serve?', 12.5, 800, COLORS.muted);
    ui.button(c.parent, {
      x: c.W - PAD - 38,
      y: c.top + 76,
      w: 64,
      h: 26,
      label: 'Back',
      size: 12,
      radius: 10,
      ...GREY_BTN,
      onClick: () => store.pickCuisine(null),
    });
    return;
  }

  // Leasing: the rent depends only on where the unit is and how big; the tenant picks what to sell.
  const terms = leaseTerms(store.catalog, floor, layout);
  const leaseH = 116;
  const leaseNode = rowNode(c, rw, leaseH);
  const tierColor = { Prime: '#C98516', Good: '#2EBD6B', Standard: '#5E6A88', Quiet: '#8A94A6' }[terms.tier];
  ui.text(leaseNode, 16, 22, 'Lease it out', 15, 900, COLORS.inkCss);
  ui.text(leaseNode, rw - 16, 22, `${terms.tier} location`, 12, 900, tierColor, [1, 0.5], 'right');
  ui.text(
    leaseNode,
    16,
    46,
    `Rent ${formatShort(terms.rent)}/mo · deposit ${formatShort(terms.deposit)} (3 months) to you now`,
    11.5,
    800,
    COLORS.green,
  );
  const termOptions = store.catalog.balance.leaseTermOptions;
  ui.text(
    leaseNode,
    16,
    64,
    `Agreement ${Math.min(...termOptions)}–${Math.max(...termOptions)} months · quitting early costs 1 month's rent`,
    10.5,
    700,
    COLORS.muted,
  );
  const leaseBtn = ui.button(leaseNode, {
    x: rw / 2,
    y: 94,
    w: rw - 32,
    h: 32,
    label: `Lease +${formatShort(terms.deposit)}`,
    size: 13,
    tag: 'lease',
    ...GOLD_BTN,
    onClick: () => store.run((s, k) => leaseUnit(s, k, unitId)),
  });
  list.addRow({ node: leaseNode, height: leaseH, buttons: [leaseBtn] }, 0);

  // Building: pick the shop yourself.
  const options = eligibleCategories(store.catalog, size, floor, layout);
  const headH = 30;
  const head = rowNode(c, rw, headH);
  ui.text(
    head,
    4,
    16,
    floor.foodCourt ? 'Or build your own · food court (restaurants and cafés)' : 'Or build your own shop',
    12.5,
    800,
    COLORS.muted,
  );
  list.addRow({ node: head, height: headH, buttons: [] }, leaseH);
  const gap = 8;
  const tw = (rw - gap * 2) / 3;
  options.forEach((cat, i) => {
    const node = tileNode(c, tw, TILE_BUILD);
    const build = openShopCost(store.catalog, cat.id, size);
    ui.rect(node, tw / 2 - 25, 8, 50, 50, 12, 0xf4f6fb);
    ui.fitImage(node, `unit-${cat.id}`, tw / 2, 33, 42, 42);
    ui.text(node, tw / 2, 70, cat.name, 12, 900, COLORS.inkCss, [0.5, 0.5], 'center');
    const own = ui.button(node, {
      x: tw / 2,
      y: 94,
      w: tw - 16,
      h: 28,
      label: formatShort(build),
      icon: 'cash',
      size: 12,
      dim: store.state.cash < build,
      onClick: () =>
        cat.hasCuisine
          ? store.pickCuisine({ unitId, category: cat.id, mode: 'own' })
          : store.run((s, k) => openShop(s, k, unitId, cat.id)),
    });
    const top = leaseH + headH + Math.floor(i / 3) * TILE_BUILD;
    list.addRow({ node, height: TILE_BUILD, buttons: [own] }, top, (i % 3) * (tw + gap));
  });
  list.finish();
  covers(c, listTop, listBottom);
  ui.text(
    c.parent,
    PAD + 4,
    c.top + 80,
    'Lease for steady rent, or build your own for bigger profit',
    12,
    800,
    COLORS.muted,
  );
}

/** Second step of setting up a restaurant: choose its cuisine, then lease or build with it. */
function cuisineList(
  c: SheetCtx,
  list: ScrollList,
  rw: number,
  layout: UnitLayout,
  pending: NonNullable<GameStore['pendingCuisine']>,
): void {
  const { ui, store } = c;
  const cat = findCategory(store.catalog, pending.category);
  if (!cat) return;
  const build = openShopCost(store.catalog, cat.id, layout.size);
  const gap = 8;
  const tw = (rw - gap * 2) / 3;
  store.catalog.cuisines.forEach((cu, i) => {
    const node = tileNode(c, tw, TILE_BUILD);
    ui.rect(node, tw / 2 - 25, 8, 50, 50, 12, hex(cu.color));
    ui.fitImage(node, 'unit-restaurant', tw / 2, 33, 36, 36);
    ui.text(node, tw / 2, 70, cu.name, 12, 900, COLORS.inkCss, [0.5, 0.5], 'center');
    const btn = ui.button(node, {
      x: tw / 2,
      y: 94,
      w: tw - 16,
      h: 28,
      label: formatShort(build),
      icon: 'cash',
      size: 12,
      dim: store.state.cash < build,
      onClick: () => {
        const r = store.run((s, k) => openShop(s, k, pending.unitId, cat.id, cu.id));
        if (r.ok) store.pickCuisine(null);
      },
    });
    list.addRow({ node, height: TILE_BUILD, buttons: [btn] }, Math.floor(i / 3) * TILE_BUILD, (i % 3) * (tw + gap));
  });
}

// ---- locked

function lockedBody(c: SheetCtx, unitId: string, cost: number, terms: ReturnType<typeof leaseTerms>): void {
  const { ui, parent, store, W, top } = c;
  ui.icon(parent, 'icon-lock', W / 2, top + 120, 54);
  ui.text(parent, W / 2, top + 168, 'This unit is locked', 16, 900, COLORS.inkCss, [0.5, 0.5], 'center');
  ui.text(
    parent,
    W / 2,
    top + 192,
    `${terms.tier} location · leases for about ${formatShort(terms.rent)}/mo once unlocked`,
    12,
    700,
    COLORS.muted,
    [0.5, 0.5],
    'center',
  );
  ui.button(parent, {
    x: W / 2,
    y: top + 250,
    w: W - PAD * 2,
    h: 48,
    label: `Unlock for ${formatShort(cost)}`,
    icon: 'cash',
    size: 15,
    dim: store.state.cash < cost,
    onClick: () => store.run((s, k) => unlockUnit(s, k, unitId)),
  });
}

// ------------------------------------------------------------------ floor sheet

export function buildFloorSheet(c: SheetCtx, floorId: string): void {
  const { ui, parent, store, W, top } = c;
  const floor = store.catalog.floors.find((f) => f.id === floorId);
  sheetBackground(c);
  if (!floor) return;
  header(c, `Floor ${floor.level}`, `${floor.name} · closed`, {
    text: 'CLOSED',
    fill: 0xd9dfec,
    color: '#5E6A88',
  });
  ui.icon(parent, 'icon-lock', W / 2, top + 108, 46);
  ui.text(
    parent,
    W / 2,
    top + 148,
    `Open this floor to place ${floor.units.length} more shops`,
    13,
    800,
    COLORS.inkCss,
    [0.5, 0.5],
    'center',
  );
  ui.button(parent, {
    x: W / 2,
    y: top + 196,
    w: W - PAD * 2,
    h: 48,
    label: `Open floor for ${formatShort(floor.unlockCost)}`,
    icon: 'cash',
    size: 15,
    dim: store.state.cash < floor.unlockCost,
    onClick: () => {
      const r = store.run((s, k) => unlockFloor(s, k, floorId));
      if (r.ok) store.selectFloor(floorId);
    },
  });
}

// ------------------------------------------------------------------ bank sheet

const TILE_LOAN = 128;

export function buildBankSheet(c: SheetCtx): void {
  const { store } = c;
  const b = store.catalog.balance;
  const state = store.state;
  const bank = bankOf(state, b);
  const debt = totalDebt(bank);
  sheetBackground(c);

  const listTop = c.top + 72;
  const listBottom = c.H - 12;
  const list = newList(c, 'bank', listTop, listBottom);
  const rw = c.W - PAD * 2;
  let y = 0;
  const add = (row: ListRow): void => {
    list.addRow(row, y);
    y += row.height;
  };

  const room = availableCredit(state, store.catalog);
  const canBorrow = room >= b.bankMinLoan && bank.loans.length < b.bankMaxLoans;
  const amount = Math.min(Math.max(store.bankAmount, b.bankMinLoan), Math.max(room, b.bankMinLoan));

  add(bankSummary(c, rw, room, debt, monthlyDue(state.bank)));
  add(amountRow(c, rw, amount, room, canBorrow));

  // one tile per loan length
  const gap = 8;
  const tw = (rw - gap * 2) / 3;
  b.bankTermOptions.forEach((term, i) => {
    list.addRow(loanTile(c, tw, amount, term, canBorrow && amount <= room), y, i * (tw + gap));
  });
  y += TILE_LOAN;

  if (bank.loans.length > 0) {
    const head = c.ui.scene.add.container(0, 0);
    c.ui.text(head, 4, 14, 'YOUR LOANS', 11.5, 900, COLORS.muted);
    add({ node: head, height: 30, buttons: [] });
    for (const loan of bank.loans) add(loanRow(c, rw, loan));
  }
  const note = c.ui.scene.add.container(0, 0);
  const text = c.ui.text(
    note,
    4,
    6,
    'Payments come out of your cash every payday. A missed payment adds a late fee and hurts your credit; negative cash pays overdraft interest.',
    10.5,
    700,
    COLORS.muted,
    [0, 0],
  );
  text.setWordWrapWidth(rw - 8);
  add({ node: note, height: 56, buttons: [] });

  list.finish();
  covers(c, listTop, listBottom);
  header(
    c,
    'Bank',
    `Credit ${creditLabel(bank.credit)} (${Math.round(bank.credit)}) · limit ${formatShort(borrowLimit(state, store.catalog))}`,
    {
      text: debt > 0 ? `DEBT ${formatShort(debt)}` : 'NO DEBT',
      fill: debt > 0 ? 0xfdecec : 0xdff5e8,
      color: debt > 0 ? '#B53438' : '#17803D',
    },
  );
}

function bankSummary(c: SheetCtx, rw: number, room: number, debt: number, due: number): ListRow {
  const h = 84;
  const node = rowNode(c, rw, h);
  const cols: [string, string, string][] = [
    ['Can borrow', formatShort(room), COLORS.green],
    ['You owe', formatShort(debt), debt > 0 ? COLORS.red : COLORS.inkCss],
    ['Pay each month', formatShort(due), COLORS.inkCss],
  ];
  const cw = rw / 3;
  cols.forEach(([label, value, color], i) => {
    c.ui.text(node, cw * i + cw / 2, 26, value, 19, 900, color, [0.5, 0.5], 'center');
    c.ui.text(node, cw * i + cw / 2, 52, label, 11, 800, COLORS.muted, [0.5, 0.5], 'center');
  });
  return { node, height: h, buttons: [] };
}

/** How much to borrow: − and + change it in steps. */
function amountRow(c: SheetCtx, rw: number, amount: number, room: number, canBorrow: boolean): ListRow {
  const { ui, store } = c;
  const h = 74;
  const node = rowNode(c, rw, h);
  const step = Math.max(1000, Math.round(room / 10 / 1000) * 1000);
  ui.text(node, rw / 2, 14, 'Borrow', 11.5, 800, COLORS.muted, [0.5, 0.5], 'center');
  ui.text(node, rw / 2, 40, formatShort(amount), 24, 900, COLORS.inkCss, [0.5, 0.5], 'center');
  const set = (v: number): void =>
    store.setBankAmount(
      Math.min(Math.max(v, store.catalog.balance.bankMinLoan), Math.max(room, store.catalog.balance.bankMinLoan)),
    );
  const minus = ui.button(node, {
    x: 42,
    y: 38,
    w: 52,
    h: 38,
    label: '−',
    size: 20,
    ...GREY_BTN,
    dim: !canBorrow,
    onClick: () => set(amount - step),
  });
  const plus = ui.button(node, {
    x: rw - 42,
    y: 38,
    w: 52,
    h: 38,
    label: '+',
    size: 20,
    ...GREY_BTN,
    dim: !canBorrow,
    onClick: () => set(amount + step),
  });
  return { node, height: h, buttons: [minus, plus] };
}

/** One loan length: the monthly payment, the total cost, and a Borrow button. */
function loanTile(c: SheetCtx, tw: number, amount: number, term: number, enabled: boolean): ListRow {
  const { ui, store } = c;
  const node = rowNode(c, tw, TILE_LOAN);
  const offer = offerFor(store.catalog.balance, bankOf(store.state, store.catalog.balance).credit, amount, term);
  ui.text(node, tw / 2, 18, `${term} months`, 13, 900, COLORS.inkCss, [0.5, 0.5], 'center');
  ui.text(node, tw / 2, 42, `${formatShort(offer.payment)}/mo`, 15, 900, COLORS.green, [0.5, 0.5], 'center');
  ui.text(node, tw / 2, 62, `${(offer.rate * 100).toFixed(1)}% a month`, 10.5, 700, COLORS.muted, [0.5, 0.5], 'center');
  ui.text(node, tw / 2, 77, `costs ${formatShort(offer.cost)} extra`, 10.5, 700, COLORS.muted, [0.5, 0.5], 'center');
  const button = ui.button(node, {
    x: tw / 2,
    y: 100,
    w: tw - 16,
    h: 30,
    label: 'Borrow',
    size: 13,
    radius: 10,
    ...GOLD_BTN,
    dim: !enabled,
    onClick: () => store.run((s, k) => takeLoan(s, k, amount, term)),
  });
  return { node, height: TILE_LOAN, buttons: [button] };
}

function loanRow(c: SheetCtx, rw: number, loan: Loan): ListRow {
  const { ui, store } = c;
  const h = 88;
  const node = rowNode(c, rw, h);
  ui.text(node, 14, 20, `Loan of ${formatShort(loan.principal)} · ${loan.term} months`, 13, 900, COLORS.inkCss);
  ui.text(
    node,
    14,
    42,
    `Owe ${formatShort(loan.balance)} · pays ${formatShort(loan.payment)}/mo · ${loan.left} left`,
    11.5,
    700,
    COLORS.muted,
  );
  if (loan.late) ui.text(node, 14, 60, `${loan.late} late payment${loan.late > 1 ? 's' : ''}`, 11, 800, COLORS.red);
  const button = ui.button(node, {
    x: rw - 62,
    y: 56,
    w: 104,
    h: 32,
    label: `Pay off ${formatShort(loan.balance)}`,
    size: 12,
    radius: 10,
    dim: store.state.cash < loan.balance,
    onClick: () => store.run((s, k) => repayLoan(s, k, loan.id)),
  });
  return { node, height: h, buttons: [button] };
}

// ------------------------------------------------------------------ tasks

/** The task list: milestones with a cash reward. Finished ones come first so rewards are easy to collect. */
export function buildTasksSheet(c: SheetCtx): void {
  const { store } = c;
  const all = taskList(store.state, store.catalog);
  const ready = all.filter((t) => t.done && !t.claimed);
  const open = all.filter((t) => !t.done);
  const collected = all.filter((t) => t.claimed);
  sheetBackground(c);
  const listTop = c.top + 72;
  const listBottom = c.H - 12;
  const list = newList(c, 'tasks', listTop, listBottom);
  const rw = c.W - PAD * 2;
  let y = 0;
  for (const t of [...ready, ...open, ...collected]) {
    const row = taskRow(c, rw, t);
    list.addRow(row, y);
    y += row.height;
  }
  list.finish();
  covers(c, listTop, listBottom);
  header(
    c,
    'Tasks',
    `${collected.length} of ${all.length} done · finish a task, then claim its cash`,
    ready.length ? { text: `${ready.length} TO CLAIM`, fill: 0xfdf0d2, color: '#B07210' } : null,
  );
}

function taskRow(c: SheetCtx, rw: number, t: TaskStatus): ListRow {
  const { ui, store } = c;
  const h = 70;
  const node = rowNode(c, rw, h);
  const buttons: UiButton[] = [];
  const barW = rw - 150;
  ui.text(node, 14, 18, t.goal.text, 13, 900, t.claimed ? COLORS.muted : COLORS.inkCss);
  ui.rect(node, 14, 36, barW, 8, 4, 0xe3e8f2);
  const frac = Math.min(1, t.value / t.goal.target);
  if (frac > 0) ui.rect(node, 14, 36, Math.max(8, barW * frac), 8, 4, t.done ? COLORS.greenHex : COLORS.royal);
  const money = t.goal.target >= 10000;
  const progress = money
    ? `${formatShort(Math.min(t.value, t.goal.target))} / ${formatShort(t.goal.target)}`
    : `${Math.min(t.value, t.goal.target)} / ${t.goal.target}`;
  ui.text(node, 14, 54, progress, 10.5, 800, COLORS.muted);
  if (t.done && !t.claimed) {
    buttons.push(
      ui.button(node, {
        x: rw - 14 - 54,
        y: 33,
        w: 108,
        h: 38,
        label: `+${formatShort(t.goal.reward)}`,
        icon: 'cash',
        size: 14,
        ...GOLD_BTN,
        onClick: () => store.run((s, k) => claimTask(s, k, t.goal.id)),
      }),
    );
  } else if (t.claimed) {
    ui.text(node, rw - 14, 33, '✓ Collected', 12, 900, COLORS.green, [1, 0.5], 'right');
  } else {
    ui.icon(node, 'cash', rw - 14 - 62, 33, 20);
    ui.text(node, rw - 14, 33, `+${formatShort(t.goal.reward)}`, 14, 900, '#8A94A6', [1, 0.5], 'right');
  }
  return { node, height: h, buttons };
}
