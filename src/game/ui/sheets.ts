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
  shuffleName,
  unlockFloor,
  unlockItem,
  unlockUnit,
  upgradeStaff,
} from '../../core/commands';
import { formatShort } from '../../core/format';
import {
  formatPrice,
  formatUpgradeValue,
  itemPrice,
  itemsOf,
  monthlySalaries,
  staffSkillCost,
  upgradeCost,
  shopContext,
} from '../../core/shop';
import type { ShopCtx } from '../../core/shop';
import { maxStaffFor, sizeMultiplier } from '../../core/sizing';
import { leaseTerms } from '../../core/location';
import type {
  CategoryDef,
  FloorLayout,
  ItemDef,
  UnitLayout,
  ShopDef,
  StaffRoleDef,
  UnitState,
  UpgradeDef,
} from '../../core/types';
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
    ['upgrades', 'UPGRADES'],
    ['staff', 'STAFF'],
  ];
  const gap = 6;
  const w = (c.W - PAD * 2 - gap * 2) / 3;
  items.forEach(([key, label], i) => {
    const on = c.store.tab === key;
    c.ui.button(c.parent, {
      x: PAD + w / 2 + i * (w + gap),
      y,
      w,
      h: 34,
      label,
      size: 12.5,
      radius: 12,
      fill: on ? COLORS.tabOn : COLORS.tabOff,
      shadow: on ? 0xb9cdeb : 0xd2d9e8,
      textColor: on ? COLORS.inkCss : '#6F7B96',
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
    tiles(
      itemsOf(c.store.catalog, unit).map((item) => (tw: number) => menuTile(c, tw, unit.id, item, unit, cat)),
      TILE_MENU,
    );
  } else if (c.store.tab === 'upgrades') {
    tiles(
      shop.upgrades.map((up) => (tw: number) => upgradeTile(c, tw, unit, up, ctx)),
      TILE_UPGRADE,
    );
    add(closeRow(c, rw, unit, cat, mult));
  } else {
    add(wagesRow(c, rw, shop, unit));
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

const TILE_MENU = 124;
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

function menuTile(c: SheetCtx, tw: number, unitId: string, def: ItemDef, unit: UnitState, cat: CategoryDef): ListRow {
  const { ui, store } = c;
  const node = tileNode(c, tw, TILE_MENU);
  const st = unit.items[def.id];
  const unlocked = !!st?.unlocked;
  const buttons: UiButton[] = [];
  ui.rect(node, 9, 12, 8, 8, 4, hex(cat.color), unlocked ? 1 : 0.35);
  wrapped(ui.text(node, 22, 8, def.name, 12, 800, unlocked ? COLORS.inkCss : COLORS.muted, [0, 0]), tw - 30);

  if (unlocked && st) {
    ui.text(node, tw / 2, 58, formatPrice(itemPrice(def, st)), 19, 900, COLORS.inkCss, [0.5, 0.5], 'center');
    ui.text(
      node,
      tw / 2,
      78,
      `${Math.round(st.mult * 100)}% of ${formatPrice(def.price)}`,
      10,
      800,
      COLORS.muted,
      [0.5, 0.5],
      'center',
    );
    const step = (dir: 1 | -1, label: string, x: number): UiButton =>
      ui.button(node, {
        x,
        y: 98,
        w: (tw - 24) / 2,
        h: 28,
        label,
        size: 19,
        radius: 10,
        ...GREY_BTN,
        onClick: () => store.run((s, k) => adjustPrice(s, k, unitId, def.id, dir)),
      });
    const bw = (tw - 24) / 2;
    buttons.push(step(-1, '−', 8 + bw / 2), step(1, '+', tw - 8 - bw / 2));
  } else {
    ui.text(node, tw / 2, 62, 'Locked', 11, 800, COLORS.muted, [0.5, 0.5], 'center');
    buttons.push(
      ui.button(node, {
        x: tw / 2,
        y: 98,
        w: tw - 16,
        h: 28,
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

function upgradeTile(c: SheetCtx, tw: number, unit: UnitState, def: UpgradeDef, ctx: ShopCtx | undefined): ListRow {
  const { ui, store } = c;
  const node = tileNode(c, tw, TILE_UPGRADE);
  const level = unit.upgrades[def.id] ?? 0;
  const maxed = level >= def.maxLevel;
  wrapped(ui.text(node, 9, 8, def.name, 12, 800, COLORS.inkCss, [0, 0]), tw - 16);
  ui.text(node, 9, 46, def.stat, 10, 800, COLORS.muted, [0, 0.5]);
  const cur = ui.text(node, 9, 64, formatUpgradeValue(def, level, ctx) || '0', 14, 900, '#4B5876', [0, 0.5]);
  if (!maxed) {
    ui.text(
      node,
      9 + cur.width + 5,
      64,
      `→ ${formatUpgradeValue(def, level + 1, ctx)}`,
      14,
      900,
      COLORS.green,
      [0, 0.5],
    );
  }
  ui.text(node, 9, 86, `Level ${level}/${def.maxLevel}`, 10, 800, COLORS.muted, [0, 0.5]);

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
  ui.rect(card, PAD, y, W - PAD * 2, 126, 16, COLORS.card, 1, [2, COLORS.cardLine]);
  ui.text(
    card,
    PAD + 16,
    y + 24,
    `Rented to ${unit.name ?? `a ${cat?.name ?? 'shop'} tenant`}`,
    15,
    900,
    COLORS.inkCss,
  );
  ui.text(card, PAD + 16, y + 52, 'Rent you receive each month', 12.5, 700, COLORS.muted);
  ui.text(card, W - PAD - 16, y + 52, `+${formatShort(lease?.rent ?? 0)}`, 15, 900, COLORS.green, [1, 0.5], 'right');
  ui.text(card, PAD + 16, y + 80, 'Advance deposit (already paid to you)', 12.5, 700, COLORS.muted);
  ui.text(card, W - PAD - 16, y + 80, formatShort(lease?.deposit ?? 0), 15, 900, COLORS.inkCss, [1, 0.5], 'right');
  ui.text(card, PAD + 16, y + 106, 'Ending the lease early means repaying the deposit.', 11.5, 700, COLORS.muted);

  const deposit = lease?.deposit ?? 0;
  ui.button(parent, {
    x: W / 2,
    y: y + 126 + 36,
    w: W - PAD * 2,
    h: 46,
    label: `End lease · repay ${formatShort(deposit)}`,
    size: 14.5,
    fill: 0xe5484d,
    shadow: 0xb53438,
    dim: store.state.cash < deposit,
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
    `Rent ${formatShort(terms.rent)}/mo · deposit ${formatShort(terms.deposit)} paid to you now`,
    11.5,
    800,
    COLORS.green,
  );
  ui.text(leaseNode, 16, 64, 'A tenant moves in and sells whatever they like.', 11, 700, COLORS.muted);
  const leaseBtn = ui.button(leaseNode, {
    x: rw / 2,
    y: 94,
    w: rw - 32,
    h: 32,
    label: `Lease +${formatShort(terms.deposit)}`,
    size: 13,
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
