/** Shared types. Data tables (src/data/*.json) are cast to these in src/data/index.ts. */

export type UnitSize = 'S' | 'M' | 'W' | 'L' | 'XL';
export type UnitStatus = 'locked' | 'empty' | 'leased' | 'owned';
export type CategoryId =
  | 'clothing'
  | 'toys'
  | 'cafe'
  | 'electronics'
  | 'restaurant'
  | 'supermarket'
  | 'gym'
  | 'cinema'
  | 'hotel'
  | 'icecream'
  | 'bakery'
  | 'shoes'
  | 'jewelry'
  | 'cosmetics'
  | 'books'
  | 'pharmacy'
  | 'optical'
  | 'mobile'
  | 'sports'
  | 'salon'
  | 'homedecor'
  | 'arcade';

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
  /** Customers lost per 1 % price rise (necessities are lower). */
  elasticity: number;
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
  /** What the kitchen buys. */
  mix: Mix;
  /** Food cost: the share of price spent on ingredients (pizza 27 %, sushi 38 %). */
  cogs: number;
}

/** Something shops buy. Its price on the market moves every week around `base`. */
export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  /** Typical price per unit. */
  base: number;
  /** How much the price typically moves in a week (fraction). */
  volatility: number;
  /** Size of a rare shortage spike (fraction). */
  shock: number;
  /** How much of a price move reaches the products made from it (raw cotton is a small part of a shirt's price: 0.3). */
  passThrough: number;
}

/** Share of a product's cost that each ingredient accounts for (sums to 1). */
export type Mix = Record<string, number>;

/** Something the shop sells (a coffee, a T-shirt, a room type…). Price is the base price; the player scales it. */
export interface ItemDef {
  id: string;
  name: string;
  price: number;
  /** 0 = available from the start. */
  unlockCost: number;
  /** What it is made from; defaults to the shop's (or cuisine's) mix. */
  mix?: Mix;
  /** Cost of goods as a share of price, if it differs from the shop type's (cinema tickets vs popcorn). */
  cogs?: number;
  /** Share of stock lost to spoilage and waste, added to the cost (fresh produce 6 %). */
  shrink?: number;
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
  /** Default ingredient mix of the shop type. */
  mix: Mix;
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
  /** Advance deposit the tenant pays, in months of rent. */
  depositMonths: number;
  /** Lengths (in months) a tenant's agreement can have; each new tenant gets one of them. */
  leaseTermOptions: number[];
  /** If you end an agreement early you repay the deposit and pay this many months of rent on top. */
  quitPenaltyMonths: number;
  /** If the tenant leaves early they forfeit this many months of rent out of their deposit. */
  tenantPenaltyMonths: number;
  /** A tenant who cancels keeps paying rent for this many months before they leave. */
  noticeMonths: number;
  /** Chance per month that a tenant (with more than the notice period left) cancels their agreement. */
  tenantCancelChance: number;
  autosaveSeconds: number;
  /** Real minutes one game-month lasts at normal speed (the clock runs faster than the model's 5 minutes). */
  monthMinutes: number;
  /** While the app is closed or in the background the mall keeps earning, up to this many hours. */
  offlineCapHours: number;
  /** Share of the shops' sales profit earned while away (rent counts in full). */
  offlineEfficiency: number;
  /** Shorter absences earn nothing and show no "welcome back" card. */
  offlineMinSeconds: number;
  /** Loan lengths (months) the bank offers, and the extra monthly interest each one carries (same order). */
  bankTermOptions: number[];
  bankTermExtra: number[];
  /** Monthly interest at perfect credit, and the extra added as credit falls to 0. */
  bankRate: number;
  bankCreditRate: number;
  /** One-off fee, as a share of the amount borrowed. */
  bankFee: number;
  /** The bank lends up to this many months of your net income (never less than `bankMinLimit`), scaled by credit. */
  bankLimitMonths: number;
  bankMinLimit: number;
  bankMinLoan: number;
  bankMaxLoans: number;
  /** A missed payment adds this share of the amount due as a late fee. */
  bankLateFee: number;
  /** Monthly interest charged on negative cash. */
  overdraftRate: number;
  /** Credit score 0–100: where it starts, and what on-time payments, a missed payment and paying a loan off do to it. */
  creditStart: number;
  creditOnTime: number;
  creditMissed: number;
  creditPayoff: number;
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
  /** Fallback demand elasticity if a category has none. */
  priceElasticity: number;
  /** Footfall change per star of shop rating: pull = e^(ratingAppeal × (rating − 3.5)). */
  ratingAppeal: number;
  /** Share of the gap between a shop's rating and its target that closes each second. */
  ratingDrift: number;
  /** What customers consider a fair price: fairBase + fairQuality × quality (1 = the base prices). */
  fairBase: number;
  fairQuality: number;
  /** Monthly upkeep as a share of build cost. */
  maintenanceRate: number;
  /** Ticket bonus per average staff star above 1. */
  skillTicketBonus: number;
  /** Appeal bonus per extra unlocked menu item. */
  itemAppeal: number;
  /** Customers served per unit of capacity per visit-time: seats turn over several times during a visit's length. */
  serviceRate: number;
  /** Ingredient prices are re-set every this many game-days (7 = weekly). */
  marketDays: number;
  /** Share of the gap to the normal price that closes each period. */
  marketRevert: number;
  /** Chance per ingredient per period of a shortage spike. */
  marketShockChance: number;
  /** Price steps the Manager tries (finer than the player's `priceStep`). */
  managerStep: number;
  /** A skill-1 manager prices this much below the highest price that keeps the rating from falling; it shrinks to 0 at max skill. */
  managerBuffer: number;
  /** A product earning less than this share of its price is flagged as thin. */
  thinMargin: number;
}

/** Everything the commands need to know about the game's content. Built from JSON in src/data. */
/** One step of the first-play tutorial (the conditions that complete it live in src/game/tutorial.ts). */
export interface TutorialStepDef {
  id: string;
  text: string;
}

export type GoalKind = 'shops' | 'owned' | 'staff' | 'manager' | 'cash' | 'floors' | 'rating';

/** A task on the task list (also the "next goal" under the cash display). Reaching it lets the player claim `reward` cash once. */
export interface GoalDef {
  id: string;
  kind: GoalKind;
  target: number;
  text: string;
  reward: number;
}

export interface GuideData {
  tutorial: TutorialStepDef[];
  goals: GoalDef[];
}

export interface Catalog {
  guide: GuideData;
  categories: CategoryDef[];
  shops: Record<CategoryId, ShopDef>;
  cuisines: Cuisine[];
  ingredients: Ingredient[];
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
  /** Average customer rating, 1–5 (owned shops drift toward what customers think of price, quality and queues). */
  rating?: number;
  /** The shop's name on its sign: a tenant's random name, or the owner's own. */
  name?: string;
  /** Restaurants only: what the kitchen serves. */
  cuisine?: string;
  items: Record<string, ItemState>;
  upgrades: Record<string, number>;
  staff: Record<string, StaffState>;
  /** Present while status is "leased". */
  lease?: Lease;
}

/** A tenant's rental agreement. Saves from before agreements had a length leave `months`/`left` unset. */
export interface Lease {
  rent: number;
  deposit: number;
  /** Length of the agreement in months, and how many are left (it ends at 0). */
  months?: number;
  left?: number;
  /** Months until a tenant who cancelled leaves (they pay rent meanwhile). */
  notice?: number;
}

/** A bank loan: fixed monthly payments, interest on the balance still owed. */
export interface Loan {
  id: number;
  /** Amount borrowed. */
  principal: number;
  /** Still owed (principal only; this month's interest is added when the payment is taken). */
  balance: number;
  /** Interest per month. */
  rate: number;
  /** Fixed monthly payment (principal and interest). */
  payment: number;
  /** Payments left, and the original number of months. */
  left: number;
  term: number;
  /** Payments missed so far. */
  late?: number;
}

export interface BankState {
  loans: Loan[];
  /** 0–100; good payment history raises how much the bank lends and lowers the interest. */
  credit: number;
  nextId: number;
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
  /** Loan payments and overdraft interest paid at the end of the month. */
  bank?: number;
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
  /** First-play tutorial progress. Absent in saves from before it existed (= already played, so it never shows). */
  tutorial?: { step: number; done: boolean };
  /** Ids of tasks whose cash reward was claimed (absent in older saves = none). */
  claimed?: string[];
  /** Loans and credit score; absent until the first visit to the bank. */
  bank?: BankState;
  /** Ingredient price levels (1 = normal) now and in the period before; absent in older saves. */
  market?: { period: number; mult: Record<string, number>; prev: Record<string, number> };
}
