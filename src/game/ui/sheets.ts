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
import { maxStaffFor, rentFor, sizeMultiplier } from '../../core/sizing';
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
  const sub = `${found.floor.name} · Unit ${found.unit.id.replace(/^F\d-/, '')} · ${found.unit.size}${mult !== 1 ? ` (×${+mult.toFixed(2)})` : ''}${capText}`;
  const chips = {
    owned: { text: 'OWNED', fill: COLORS.greenHex, color: '#FFFFFF' },
    leased: { text: 'LEASED', fill: COLORS.gold, color: COLORS.inkCss },
    empty: { text: 'EMPTY', fill: 0xd9dfec, color: '#5E6A88' },
    locked: { text: 'LOCKED', fill: 0xd9dfec, color: '#5E6A88' },
  } as const;
  const cuisine = findCuisine(store.catalog, state.cuisine);
  const title = cat
    ? cuisine
      ? `${cuisine.name}`
      : cat.name
    : state.status === 'locked'
      ? 'Locked unit'
      : 'Empty unit';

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
      lockedBody(c, state.id, found.unit.unlockCost);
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
  if (c.store.tab === 'menu') {
    for (const item of itemsOf(c.store.catalog, unit)) add(menuRow(c, rw, unit.id, item, unit, cat));
  } else if (c.store.tab === 'upgrades') {
    for (const up of shop.upgrades) add(upgradeRow(c, rw, unit, up, ctx));
    add(closeRow(c, rw, unit, cat, mult));
  } else {
    add(wagesRow(c, rw, shop, unit));
    for (const role of shop.staff) add(staffRow(c, rw, unit, role, mult));
  }
  list.finish();
  covers(c, listTop, listBottom);
}

function menuRow(c: SheetCtx, rw: number, unitId: string, def: ItemDef, unit: UnitState, cat: CategoryDef): ListRow {
  const { ui, store } = c;
  const h = 54;
  const node = rowNode(c, rw, h);
  const st = unit.items[def.id];
  const unlocked = !!st?.unlocked;
  const buttons: UiButton[] = [];
  ui.rect(node, 14, 17, 12, 12, 6, hex(cat.color), unlocked ? 1 : 0.35);
  ui.text(node, 36, 17, def.name, 14, 800, unlocked ? COLORS.inkCss : COLORS.muted);

  if (unlocked && st) {
    ui.text(node, 36, 34, `Base ${formatPrice(def.price)}`, 11, 700, COLORS.muted);
    const cx = rw - 70;
    ui.text(node, cx, 17, formatPrice(itemPrice(def, st)), 15, 900, COLORS.inkCss, [0.5, 0.5], 'center');
    ui.text(node, cx, 34, `${Math.round(st.mult * 100)}%`, 10.5, 800, COLORS.muted, [0.5, 0.5], 'center');
    const step = (dir: 1 | -1, label: string, x: number): UiButton =>
      ui.button(node, {
        x,
        y: 23,
        w: 30,
        h: 30,
        label,
        size: 20,
        radius: 10,
        ...GREY_BTN,
        onClick: () => store.run((s, k) => adjustPrice(s, k, unitId, def.id, dir)),
      });
    buttons.push(step(-1, '−', rw - 114), step(1, '+', rw - 26));
  } else {
    ui.text(node, 36, 34, 'Locked — unlock to sell it', 11, 700, COLORS.muted);
    buttons.push(
      ui.button(node, {
        x: rw - 66,
        y: 23,
        w: 108,
        h: 32,
        label: `Unlock ${formatShort(def.unlockCost)}`,
        icon: 'coin',
        size: 12.5,
        dim: store.state.cash < def.unlockCost,
        onClick: () => store.run((s, k) => unlockItem(s, k, unitId, def.id)),
      }),
    );
  }
  return { node, height: h, buttons };
}

function upgradeRow(c: SheetCtx, rw: number, unit: UnitState, def: UpgradeDef, ctx: ShopCtx | undefined): ListRow {
  const { ui, store } = c;
  const h = 70;
  const node = rowNode(c, rw, h);
  const level = unit.upgrades[def.id] ?? 0;
  const maxed = level >= def.maxLevel;
  ui.text(node, 14, 17, def.name, 14, 800, COLORS.inkCss);
  const cur = ui.text(node, 14, 38, `${def.stat} ${formatUpgradeValue(def, level, ctx)}`, 12.5, 800, '#4B5876');
  if (!maxed)
    ui.text(node, 14 + cur.width + 6, 38, `→ ${formatUpgradeValue(def, level + 1, ctx)}`, 12.5, 900, COLORS.green);
  ui.text(node, 14, 55, `Level ${level}/${def.maxLevel}`, 10.5, 800, COLORS.muted);

  const cost = upgradeCost(def, level, store.catalog.balance, ctx?.mult ?? 1);
  const button = maxed
    ? ui.button(node, {
        x: rw - 62,
        y: 32,
        w: 102,
        h: 38,
        label: 'MAX',
        size: 13,
        ...GREY_BTN,
        onClick: () => undefined,
      })
    : ui.button(node, {
        x: rw - 62,
        y: 32,
        w: 102,
        h: 38,
        label: formatShort(cost),
        icon: 'coin',
        dim: store.state.cash < cost,
        onClick: () => store.run((s, k) => buyUpgrade(s, k, unit.id, def.id)),
      });
  return { node, height: h, buttons: [button] };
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

function staffRow(c: SheetCtx, rw: number, unit: UnitState, role: StaffRoleDef, mult: number): ListRow {
  const { ui, store } = c;
  const h = 84;
  const node = rowNode(c, rw, h);
  const st = unit.staff[role.id] ?? { count: 0, level: 1 };
  const balance = store.catalog.balance;
  const wage = Math.round(role.salary * (1 + 0.25 * (st.level - 1)));
  const limit = maxStaffFor(role, mult);
  ui.text(node, 14, 17, role.name, 14, 800, COLORS.inkCss);
  ui.text(
    node,
    14,
    38,
    `Hired ${st.count}/${limit} · Skill ${'★'.repeat(st.level)}${'☆'.repeat(balance.staffMaxSkill - st.level)}`,
    11.5,
    800,
    '#4B5876',
  );
  ui.text(node, 14, 56, `Wage ${formatShort(wage)}/month each`, 11, 700, COLORS.muted);

  const full = st.count >= limit;
  const hire = ui.button(node, {
    x: rw - 66,
    y: 22,
    w: 112,
    h: 32,
    label: full ? 'FULL' : `Hire ${formatShort(role.hireCost)}`,
    icon: full ? undefined : 'coin',
    size: 12.5,
    dim: !full && store.state.cash < role.hireCost,
    ...(full ? GREY_BTN : {}),
    onClick: () => store.run((s, k) => hireStaff(s, k, unit.id, role.id)),
  });

  const maxed = st.level >= balance.staffMaxSkill;
  const cost = staffSkillCost(role, st.level, balance);
  const label = st.count === 0 ? 'Hire first' : maxed ? 'MAX SKILL' : `★ Train ${formatShort(cost)}`;
  const train = ui.button(node, {
    x: rw - 66,
    y: 58,
    w: 112,
    h: 32,
    label,
    size: 12.5,
    ...(st.count === 0 || maxed ? GREY_BTN : GOLD_BTN),
    onClick: () => store.run((s, k) => upgradeStaff(s, k, unit.id, role.id)),
  });
  return { node, height: h, buttons: [hire, train] };
}

// ---- leased

function leasedBody(c: SheetCtx, unit: UnitState, cat: CategoryDef | undefined): void {
  const { ui, parent, store, W, top } = c;
  const lease = unit.lease;
  const y = top + 92;
  const card = ui.scene.add.container(0, 0);
  parent.add(card);
  ui.rect(card, PAD, y, W - PAD * 2, 126, 16, COLORS.card, 1, [2, COLORS.cardLine]);
  ui.text(card, PAD + 16, y + 24, `Rented to a ${cat?.name ?? 'shop'} tenant`, 15, 900, COLORS.inkCss);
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
  const balance = store.catalog.balance;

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

  const options = eligibleCategories(store.catalog, size, floor, layout);

  options.forEach((cat, i) => {
    const h = 92;
    const node = rowNode(c, rw, h);
    const rent = rentFor(cat, size);
    const deposit = rent * balance.depositMonths;
    const build = openShopCost(store.catalog, cat.id, size);
    ui.rect(node, 10, 12, 60, 60, 12, 0xf4f6fb);
    ui.fitImage(node, `unit-${cat.id}`, 40, 42, 52, 52);
    ui.text(node, 82, 20, cat.name, 15, 900, COLORS.inkCss);
    ui.text(node, 82, 41, `Rent ${formatShort(rent)}/mo`, 11.5, 800, COLORS.green);
    ui.text(
      node,
      82,
      58,
      cat.hasCuisine ? 'Pick a cuisine next' : `Deposit ${formatShort(deposit)}`,
      11,
      700,
      COLORS.muted,
    );

    const lease = ui.button(node, {
      x: rw - 72,
      y: 25,
      w: 120,
      h: 32,
      label: `Lease +${formatShort(deposit)}`,
      size: 12.5,
      ...GOLD_BTN,
      onClick: () =>
        cat.hasCuisine
          ? store.pickCuisine({ unitId, category: cat.id, mode: 'lease' })
          : store.run((s, k) => leaseUnit(s, k, unitId, cat.id)),
    });
    const own = ui.button(node, {
      x: rw - 72,
      y: 59,
      w: 120,
      h: 32,
      label: `Build ${formatShort(build)}`,
      icon: 'coin',
      size: 12.5,
      dim: store.state.cash < build,
      onClick: () =>
        cat.hasCuisine
          ? store.pickCuisine({ unitId, category: cat.id, mode: 'own' })
          : store.run((s, k) => openShop(s, k, unitId, cat.id)),
    });
    list.addRow({ node, height: h, buttons: [lease, own] }, i * h);
  });
  list.finish();
  covers(c, listTop, listBottom);
  ui.text(
    c.parent,
    PAD + 4,
    c.top + 80,
    floor.foodCourt
      ? 'Food court · restaurants and cafés only'
      : 'Lease for quick cash, or build your own for bigger profit',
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
  const rent = rentFor(cat, layout.size);
  const deposit = rent * store.catalog.balance.depositMonths;
  const build = openShopCost(store.catalog, cat.id, layout.size);
  store.catalog.cuisines.forEach((cu, i) => {
    const h = 70;
    const node = rowNode(c, rw, h);
    ui.rect(node, 10, 11, 48, 48, 12, hex(cu.color));
    ui.fitImage(node, 'unit-restaurant', 34, 35, 34, 34);
    ui.text(node, 70, 22, cu.name, 14.5, 900, COLORS.inkCss);
    const dishes = cu.items
      .filter((it) => it.unlockCost === 0)
      .slice(0, 3)
      .map((it) => it.name)
      .join(', ');
    const t = ui.text(node, 70, 42, dishes, 10.5, 700, COLORS.muted);
    t.setWordWrapWidth(rw - 70 - 112);
    const lease = pending.mode === 'lease';
    const btn = ui.button(node, {
      x: rw - 62,
      y: 35,
      w: 104,
      h: 34,
      label: lease ? `Lease +${formatShort(deposit)}` : `Build ${formatShort(build)}`,
      icon: lease ? undefined : 'coin',
      size: 12,
      ...(lease ? GOLD_BTN : {}),
      dim: !lease && store.state.cash < build,
      onClick: () => {
        const r = store.run((s, k) =>
          lease ? leaseUnit(s, k, pending.unitId, cat.id, cu.id) : openShop(s, k, pending.unitId, cat.id, cu.id),
        );
        if (r.ok) store.pickCuisine(null);
      },
    });
    list.addRow({ node, height: h, buttons: [btn] }, i * h);
  });
}

// ---- locked

function lockedBody(c: SheetCtx, unitId: string, cost: number): void {
  const { ui, parent, store, W, top } = c;
  ui.icon(parent, 'icon-lock', W / 2, top + 120, 54);
  ui.text(parent, W / 2, top + 168, 'This unit is locked', 16, 900, COLORS.inkCss, [0.5, 0.5], 'center');
  ui.text(
    parent,
    W / 2,
    top + 192,
    'Unlock it to lease it or build your own shop here.',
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
    icon: 'coin',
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
    icon: 'coin',
    size: 15,
    dim: store.state.cash < floor.unlockCost,
    onClick: () => {
      const r = store.run((s, k) => unlockFloor(s, k, floorId));
      if (r.ok) store.selectFloor(floorId);
    },
  });
}
