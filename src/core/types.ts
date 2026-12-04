/** Shared types. Data tables (src/data/*.json) are cast to these in src/data/index.ts. */

export type UnitSize = 'S' | 'M' | 'W' | 'L' | 'XL';
export type UnitStatus = 'locked' | 'empty' | 'leased' | 'owned';
export type CategoryId =
  'clothing' | 'toys' | 'cafe' | 'electronics' | 'restaurant' | 'supermarket' | 'gym' | 'cinema' | 'hotel';

/** Footprint of each unit size in world pixels (64 px tile grid). */
export const UNIT_SIZE_PX: Readonly<Record<UnitSize, { w: number; h: number }>> = {
  S: { w: 128, h: 128 },
  M: { w: 192, h: 128 },
  /** Wide: a long frontage. */
  W: { w: 256, h: 128 },
  L: { w: 192, h: 192 },
  XL: { w: 256, h: 256 },
};

export const SIZE_ORDER: readonly UnitSize[] = ['S', 'M', 'W', 'L', 'XL'];

// ------------------------------------------------------------------ data tables

export interface CategoryDef {
  id: CategoryId;
  name: string;
  minSize: UnitSize;
  model: 'retail' | 'membership' | 'rooms';
  avgTicket: number;
  conversion: number;
  cogs: number;
  visitSeconds: number;
  color: string;
  /** One-off cost to build and fit out the shop yourself. */
  buildCost: number;
  /** Real restaurants only open on a food-court floor. */
  foodCourtOnly?: boolean;
  /** The owner picks a cuisine (biryani, pizza…) when building or leasing. */
  hasCuisine?: boolean;
}

/** What a restaurant serves. Replaces the generic menu and tilts spend and pull on shoppers. */
export interface Cuisine {
  id: string;
  name: string;
  color: string;
  /** Spend per customer relative to the category average. */
  ticketMult: number;
  /** Pull on shoppers relative to other restaurants. */
  appeal: number;
  items: ItemDef[];
}

/** Something the shop sells (a coffee, a T-shirt, a room type…). Price is the base price; the player scales it. */
export interface ItemDef {
  id: string;
  name: string;
  price: number;
  /** 0 = available from the start. */
  unlockCost: number;
}

/** A shop upgrade with levels. value(level) = base + step×level (mode "add") or base × step^level (mode "mul"). */
export interface UpgradeDef {
  id: string;
  name: string;
  stat: string;
  base: number;
  step: number;
  mode: 'add' | 'mul';
  digits: number;
  unit: string;
  baseCost: number;
  maxLevel: number;
}

export interface StaffRoleDef {
  id: string;
  name: string;
  hireCost: number;
  salary: number;
  maxCount: number;
  /** Base cost of raising this role's skill by one star. */
  upgradeCost: number;
}

export interface ShopDef {
  items: ItemDef[];
  upgrades: UpgradeDef[];
  staff: StaffRoleDef[];
  /** Id of the upgrade that is this shop's capacity (seats, display space, machines…); its base comes from the layout. */
  capacityUpgrade: string;
}

/** Side of a unit that opens onto the concourse (where the door and sign are). */
export type Facing = 'N' | 'S' | 'E' | 'W';

export interface UnitLayout {
  id: string;
  x: number;
  y: number;
  size: UnitSize;
  /** Which wall has the door/storefront. Shoppers walk freely across the concourse to reach it. */
  facing: Facing;
  unlockCost: number;
  /** If set, only these shop types may go here (the food court's stalls). */
  only?: CategoryId[];
  initial: { status: UnitStatus; category: CategoryId | null };
}

export interface PropLayout {
  key: string;
  x: number;
  y: number;
  w: number;
}

export interface FloorLayout {
  id: string;
  name: string;
  /** 1 = ground floor. */
  level: number;
  /** Cost to open the whole floor (0 = open from the start). */
  unlockCost: number;
  width: number;
  height: number;
  /** Only the ground floor has an entrance. */
  entrance?: { x: number; y: number; w: number; h: number };
  /** Rent multiplier for the whole floor (upper floors see less footfall). */
  rentMult?: number;
  /** The mall hall: the outer wall is drawn around this rectangle. */
  building: { w: number; h: number };
  units: UnitLayout[];
  props: PropLayout[];
  /** The food court floor: restaurants may open here. */
  foodCourt?: boolean;
  /** Painted floor areas, e.g. the food court's seating hall. */
  zones?: { kind: 'foodcourt'; x: number; y: number; w: number; h: number; label: string }[];
}

export interface Balance {
  startCash: number;
  startRating: number;
  mallName: string;
  /** Monthly rent of a small (S) unit with an average location; bigger units and better spots pay more. */
  rentPerS: number;
  depositMonths: number;
  autosaveSeconds: number;
  /** Cost growth per upgrade level: cost = baseCost × upgradeGrowth^level (docs/02-economy.md §4). */
  upgradeGrowth: number;
  staffSkillGrowth: number;
  staffMaxSkill: number;
  /** Share of the build cost refunded when you close your own shop. */
  sellRefund: number;
  priceMin: number;
  priceMax: number;
  priceStep: number;
  /** Shoppers arriving per minute at 3 stars before bonuses. Each one stands for `groupSize` real customers. */
  baseFootfall: number;
  groupSize: number;
  /** Footfall multiplier by star rating (index 0 = 1 star). */
  ratingFootfall: number[];
  /** Extra footfall per anchor store, and per open shop. */
  anchorBonus: number;
  shopCountBonus: number;
  anchors: CategoryId[];
  /** Demand falls as price^-priceElasticity. */
  priceElasticity: number;
  /** Monthly upkeep as a share of build cost. */
  maintenanceRate: number;
  /** Ticket bonus per average staff star above 1. */
  skillTicketBonus: number;
  /** Appeal bonus per extra unlocked menu item. */
  itemAppeal: number;
}

/** Everything the commands need to know about the game's content. Built from JSON in src/data. */
export interface Catalog {
  categories: CategoryDef[];
  shops: Record<CategoryId, ShopDef>;
  cuisines: Cuisine[];
  floors: FloorLayout[];
  balance: Balance;
}

// ------------------------------------------------------------------ save state

export interface ItemState {
  unlocked: boolean;
  /** Player's price multiplier on the base price (1 = base). */
  mult: number;
}

export interface StaffState {
  count: number;
  /** Skill stars, 1..staffMaxSkill. */
  level: number;
}

export interface UnitState {
  id: string;
  status: UnitStatus;
  category: CategoryId | null;
  level: number;
  /** Seed for this shop's generated interior; fixed when the shop is placed, so it looks the same every time. */
  seed: number;
  /** The shop's name on its sign: a tenant's random name, or the owner's own. */
  name?: string;
  /** Restaurants only: what the kitchen serves. */
  cuisine?: string;
  items: Record<string, ItemState>;
  upgrades: Record<string, number>;
  staff: Record<string, StaffState>;
  /** Present while status is "leased". */
  lease?: { rent: number; deposit: number };
}

/** Money moved in one game-month (shown in the month report). */
export interface Ledger {
  month: number;
  /** Gross sales of owned shops and the cost of goods sold on them. */
  sales: number;
  cogs: number;
  rent: number;
  salaries: number;
  maintenance: number;
  /** Simulated shoppers who came into owned shops / bought something / were turned away (full or unstaffed). */
  visits: number;
  buyers: number;
  turnedAway: number;
}

export interface GameState {
  mallName: string;
  cash: number;
  rating: number;
  /** Simulation ticks since the game began (the only clock; day/month are derived). */
  tick: number;
  rngState: number;
  /** Which floors the player has opened. */
  floors: Record<string, boolean>;
  units: Record<string, UnitState>;
  /** The month in progress, and the one before it (null until a month has finished). */
  ledger: Ledger;
  lastReport: Ledger | null;
  /** Sound options (absent in older saves = both on). */
  settings?: { music: boolean; sfx: boolean };
}
