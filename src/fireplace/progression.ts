/**
 * Fire-care progression, wood burn profiles, wood pile restocking, 1-hour wood selector unlock,
 * Christmas coal unlock, separate individual decor items, Monkey Hand burned-decor 5x respawn tracking,
 * and safe browser persistence (localStorage + SameSite=Lax cookie mirror).
 */

import { FLAME_TECHNIQUE_IDS, FlameTechniqueId } from './proceduralFlames';
export type { FlameTechniqueId };

export type UnlockCategory = 'decor' | 'kindling' | 'stick' | 'magic' | 'wood' | 'flame';

export type MagicFireTheme = 'classic' | 'emerald' | 'cobalt' | 'violet' | 'prismatic';

export type PaperKind = 'newspaper' | 'flyer' | 'bills';

export type StickToolKind =
  | 'poker'
  | 'pointy_stick'
  | 'petting_hand'
  | 'cat_wand'
  | 'marshmallow'
  | 'monkey_hand'
  | 'wiener'
  | 'smores'
  | 'chestnut'
  | 'apple'
  | 'bannock'
  | 'rat'
  | 'voodoo'
  | 'one_ring';

export type ConsumableToolId =
  | 'marshmallow'
  | 'wiener'
  | 'smores'
  | 'chestnut'
  | 'apple'
  | 'bannock'
  | 'rat'
  | 'voodoo'
  | 'one_ring';

export type SmileFoodId =
  | 'marshmallow'
  | 'wiener'
  | 'smores'
  | 'chestnut'
  | 'apple'
  | 'bannock'
  | 'rat';

export type StorableItemId = ConsumableToolId | 'coal';

export const CONSUMABLE_TOOL_IDS: ConsumableToolId[] = [
  'marshmallow',
  'wiener',
  'smores',
  'chestnut',
  'apple',
  'bannock',
  'rat',
  'voodoo',
  'one_ring',
];

export const REGULAR_CONSUMABLE_IDS: Exclude<ConsumableToolId, 'one_ring'>[] = [
  'marshmallow',
  'wiener',
  'smores',
  'chestnut',
  'apple',
  'bannock',
  'rat',
  'voodoo',
];

export const SMILE_FOOD_IDS: SmileFoodId[] = [
  'marshmallow',
  'wiener',
  'smores',
  'chestnut',
  'apple',
  'bannock',
  'rat',
];

export const STORABLE_ITEM_IDS: StorableItemId[] = [...CONSUMABLE_TOOL_IDS, 'coal'];

export const STARTING_STOCK_PER_ITEM = 4; // 8 starter items × 4 each = 32 starting stocked items
export const SMILES_TO_UNLOCK_EXTRA_BAGS = 20;
export const SMILES_FOR_GILDED_TOOLS = 35;
export const SMILES_FOR_GRAND_MANTEL = 50;
export const ITEMS_PER_BAG = 4;
export const MAX_HEARTH_BAGS = 16; // 2 starter bags + up to 14 extra bags hung from Dubbi drops
export const MAX_EXTRA_BAGS = MAX_HEARTH_BAGS - 2; // 14

export type ConsumableStock = Record<ConsumableToolId, number>;
export type BagStorage = Record<StorableItemId, number>;

export type CatGiftId = 'golden_coal' | 'double_drop_charm' | 'goblin_lure';

export const CAT_GIFT_IDS: CatGiftId[] = [
  'golden_coal',
  'double_drop_charm',
  'goblin_lure',
];

export type CatGiftInventory = Record<CatGiftId, number>;

export function createEmptyCatGifts(): CatGiftInventory {
  return {
    golden_coal: 0,
    double_drop_charm: 0,
    goblin_lure: 0,
  };
}

export const CAT_GIFT_META: Record<
  CatGiftId,
  { label: string; shortLabel: string; description: string; color: string }
> = {
  golden_coal: {
    label: 'Golden Coal',
    shortLabel: 'GOLD COAL',
    description: 'Burns ultra-slow with radiant golden embers & 2x Care gain!',
    color: '#ffd84d',
  },
  double_drop_charm: {
    label: 'Double-Drop Charm',
    shortLabel: '2X CHARM',
    description: 'Activates 5 minutes of double hearth loot drops!',
    color: '#78e8ff',
  },
  goblin_lure: {
    label: 'Goblin Lure',
    shortLabel: 'GOBLIN LURE',
    description: 'Summons Rolf the Goblin quickly for a shot at The One Ring!',
    color: '#9aff78',
  },
};

export const ITEM_RARITY_RANK: Record<StorableItemId, number> = {
  marshmallow: 1,
  chestnut: 2,
  apple: 2,
  bannock: 3,
  wiener: 4,
  smores: 5,
  rat: 6,
  voodoo: 7,
  coal: 8,
  one_ring: 10,
};

/**
 * When all hearth bags/stockings are full and the player catches a rarer item,
 * automatically finds the most common lower-rarity stored item to swap out.
 */
export function findAutoTriageVictim(
  sackStorage: BagStorage,
  incomingKind: StorableItemId
): StorableItemId | null {
  const incomingRank = ITEM_RARITY_RANK[incomingKind] ?? 1;
  let bestVictim: StorableItemId | null = null;
  let bestRank = Infinity;
  let bestCount = -1;

  for (const id of STORABLE_ITEM_IDS) {
    const count = sackStorage[id] ?? 0;
    if (count <= 0) continue;
    const rank = ITEM_RARITY_RANK[id] ?? 1;
    if (rank >= incomingRank) continue;

    // Prefer lowest rarity first; break ties by highest stored count (most common item)
    if (rank < bestRank || (rank === bestRank && count > bestCount)) {
      bestVictim = id;
      bestRank = rank;
      bestCount = count;
    }
  }

  return bestVictim;
}

export interface RoastStreakTier {
  title: string;
  speedMult: number;
  careBonus: number;
  color: string;
}

export function getStreakTier(streak: number): RoastStreakTier {
  if (streak >= 8) {
    return { title: 'HEARTH LEGEND', speedMult: 2.25, careBonus: 4, color: '#ffe066' };
  }
  if (streak >= 5) {
    return { title: 'MASTER ROASTER', speedMult: 1.8, careBonus: 2.5, color: '#ffae42' };
  }
  if (streak >= 3) {
    return { title: 'WARM STREAK', speedMult: 1.35, careBonus: 1.2, color: '#ffd180' };
  }
  return { title: '', speedMult: 1, careBonus: 0, color: '#c4b8a8' };
}

export function isConsumableTool(tool: StickToolKind): tool is ConsumableToolId {
  return (
    tool === 'marshmallow' ||
    tool === 'wiener' ||
    tool === 'smores' ||
    tool === 'chestnut' ||
    tool === 'apple' ||
    tool === 'bannock' ||
    tool === 'rat' ||
    tool === 'voodoo' ||
    tool === 'one_ring'
  );
}

export function isSmileFood(tool: StickToolKind): tool is SmileFoodId {
  return (
    tool === 'marshmallow' ||
    tool === 'wiener' ||
    tool === 'smores' ||
    tool === 'chestnut' ||
    tool === 'apple' ||
    tool === 'bannock' ||
    tool === 'rat'
  );
}

export function createEmptyConsumableStock(): ConsumableStock {
  return {
    marshmallow: 0,
    wiener: 0,
    smores: 0,
    chestnut: 0,
    apple: 0,
    bannock: 0,
    rat: 0,
    voodoo: 0,
    one_ring: 0,
  };
}

export function createEmptyBagStorage(): BagStorage {
  return {
    ...createEmptyConsumableStock(),
    coal: 0,
  };
}

export type DecorItemId =
  | 'garland'
  | 'stocking_left'
  | 'stocking_right'
  | 'candle_left'
  | 'candle_right'
  | 'lights'
  | 'pumpkin'
  | 'tinsel'
  | 'potion_red'
  | 'potion_blue';

export type WoodChoice =
  | 'mixed'
  | 'round_oak'
  | 'split_wedge'
  | 'birch_split'
  | 'split_plank'
  | 'charred_knot'
  | 'coal';

export type WoodTypeId = Exclude<WoodChoice, 'mixed'>;

export const WOOD_TYPE_IDS: WoodTypeId[] = [
  'round_oak',
  'split_wedge',
  'birch_split',
  'split_plank',
  'charred_knot',
  'coal',
];

export const REGULAR_WOOD_TYPE_IDS: Exclude<WoodTypeId, 'coal'>[] = [
  'round_oak',
  'split_wedge',
  'birch_split',
  'split_plank',
  'charred_knot',
];

export interface WoodBurnProfile {
  id: WoodTypeId;
  label: string;
  trait: string;
  burnRate: number;          // wood consumption speed multiplier
  heatMult: number;          // radiant heat / roasting power multiplier
  brightnessMult: number;    // visible flame height, glow & room brightness multiplier
  sparkMult: number;         // rising spark & ember emission multiplier
  crackleMult: number;       // audio crackle density multiplier
  pileCapacity: number;      // max logs/chunks stored in this unlocked wood pile
  restockIntervalSec: number;// seconds per +1 log restock once unlocked
  xmasOnly?: boolean;
}

export const WOOD_PROFILES: Record<WoodTypeId, WoodBurnProfile> = {
  round_oak: {
    id: 'round_oak',
    label: 'OAK',
    trait: 'SLOW STEADY',
    burnRate: 0.56,
    heatMult: 0.96,
    brightnessMult: 0.96,
    sparkMult: 0.65,
    crackleMult: 0.72,
    pileCapacity: 6,
    restockIntervalSec: 18,
  },
  split_wedge: {
    id: 'split_wedge',
    label: 'CEDAR',
    trait: 'BALANCED',
    burnRate: 0.96,
    heatMult: 1.06,
    brightnessMult: 1.04,
    sparkMult: 1.25,
    crackleMult: 1.15,
    pileCapacity: 7,
    restockIntervalSec: 15,
  },
  birch_split: {
    id: 'birch_split',
    label: 'BIRCH',
    trait: 'BRIGHT SPARKS',
    burnRate: 1.32,
    heatMult: 1.18,
    brightnessMult: 1.15,
    sparkMult: 1.95,
    crackleMult: 1.45,
    pileCapacity: 8,
    restockIntervalSec: 13,
  },
  split_plank: {
    id: 'split_plank',
    label: 'PINE',
    trait: 'FAST ROAR',
    burnRate: 1.48,
    heatMult: 1.24,
    brightnessMult: 1.18,
    sparkMult: 2.35,
    crackleMult: 1.78,
    pileCapacity: 9,
    restockIntervalSec: 12,
  },
  charred_knot: {
    id: 'charred_knot',
    label: 'IRONWOOD',
    trait: 'DEEP COALS',
    burnRate: 0.48,
    heatMult: 0.98,
    brightnessMult: 0.86,
    sparkMult: 0.55,
    crackleMult: 0.62,
    pileCapacity: 5,
    restockIntervalSec: 22,
  },
  coal: {
    id: 'coal',
    label: 'HOLIDAY COAL',
    trait: 'SLOW · HOT · DIM',
    burnRate: 0.20,
    heatMult: 1.55,
    brightnessMult: 0.36,
    sparkMult: 0.28,
    crackleMult: 0.35,
    pileCapacity: 16,
    restockIntervalSec: 24,
    xmasOnly: true,
  },
};

export type WoodPileStock = Record<WoodTypeId, number>;
export type WoodRestockProgress = Record<WoodTypeId, number>;

export const WOOD_SELECTOR_UNLOCK_SEC = 3600; // 1 hour of hearth tending unlocks picking wood types

export function isChristmasDay(now: Date = new Date()): boolean {
  return now.getMonth() === 11 && now.getDate() === 25;
}

/**
 * Seasonally transforms burlap sacks into Xmas stockings from November 12 through January 23 inclusive,
 * and defines the holiday season during which Santa visits the chimney with coal!
 */
export function isStockingSeason(now: Date = new Date()): boolean {
  const month = now.getMonth(); // 0 = Jan, 10 = Nov, 11 = Dec
  const day = now.getDate();
  return (month === 10 && day >= 12) || month === 11 || (month === 0 && day <= 23);
}

export const isHolidaySeason = isStockingSeason;

export function getInitialUnlockedPileCount(id: WoodTypeId): number {
  return Math.max(2, Math.ceil(WOOD_PROFILES[id].pileCapacity * 0.5));
}

export function createDefaultWoodStock(
  woodSelectorUnlocked: boolean,
  xmasCoalUnlocked: boolean
): WoodPileStock {
  return {
    round_oak: woodSelectorUnlocked ? getInitialUnlockedPileCount('round_oak') : 0,
    split_wedge: woodSelectorUnlocked ? getInitialUnlockedPileCount('split_wedge') : 0,
    birch_split: woodSelectorUnlocked ? getInitialUnlockedPileCount('birch_split') : 0,
    split_plank: woodSelectorUnlocked ? getInitialUnlockedPileCount('split_plank') : 0,
    charred_knot: woodSelectorUnlocked ? getInitialUnlockedPileCount('charred_knot') : 0,
    coal: xmasCoalUnlocked ? getInitialUnlockedPileCount('coal') : 0,
  };
}

export function createDefaultRestockProgress(): WoodRestockProgress {
  return {
    round_oak: 0,
    split_wedge: 0,
    birch_split: 0,
    split_plank: 0,
    charred_knot: 0,
    coal: 0,
  };
}

export interface UnlockDefinition {
  id: string;
  careRequired: number;
  category: Exclude<UnlockCategory, 'wood'>;
  label: string;
  shortLabel: string;
  description: string;
  decorId?: DecorItemId;
  paperKind?: PaperKind;
  stickKind?: StickToolKind;
  magicTheme?: MagicFireTheme;
  enablesSparkles?: boolean;
}

/**
 * Well-calculated milestone schedule earned by actively tending the fire.
 * Every seasonal decor item is its own separate unlockable, toggleable, movable, and burnable item.
 */
export const UNLOCK_CATALOG: UnlockDefinition[] = [
  {
    id: 'decor_stocking_left',
    careRequired: 0,
    category: 'decor',
    label: 'Left Storage Sack / Stocking',
    shortLabel: 'Left Sack',
    description: 'Burlap sack (Xmas stocking Nov 12–Jan 23) holding up to 4 hearth items.',
    decorId: 'stocking_left',
  },
  {
    id: 'decor_stocking_right',
    careRequired: 0,
    category: 'decor',
    label: 'Right Storage Sack / Stocking',
    shortLabel: 'Right Sack',
    description: 'Second burlap sack (Xmas stocking Nov 12–Jan 23) holding up to 4 hearth items.',
    decorId: 'stocking_right',
  },
  {
    id: 'stick_marshmallow',
    careRequired: 0,
    category: 'stick',
    label: 'Marshmallow on a Stick',
    shortLabel: 'Mallow',
    description: 'Toast a puffy marshmallow over the glowing coals for a smile.',
    stickKind: 'marshmallow',
  },
  {
    id: 'stick_wiener',
    careRequired: 0,
    category: 'stick',
    label: 'Wiener on a Stick',
    shortLabel: 'Wiener',
    description: 'Roast a long flexible campfire sausage until it sizzles for a smile.',
    stickKind: 'wiener',
  },
  {
    id: 'stick_smores',
    careRequired: 0,
    category: 'stick',
    label: "S'mores on a Stick",
    shortLabel: "S'mores",
    description: 'Graham cracker, melting chocolate & toasted marshmallow for a smile.',
    stickKind: 'smores',
  },
  {
    id: 'stick_chestnut',
    careRequired: 0,
    category: 'stick',
    label: 'Chestnut on a Stick',
    shortLabel: 'Chestnut',
    description: 'Roast a glossy woodland chestnut over the embers until it splits & steams.',
    stickKind: 'chestnut',
  },
  {
    id: 'stick_apple',
    careRequired: 0,
    category: 'stick',
    label: 'Apple on a Stick',
    shortLabel: 'Apple',
    description: 'Caramelize a crisp ruby hearth apple over glowing coals for a smile.',
    stickKind: 'apple',
  },
  {
    id: 'stick_bannock',
    careRequired: 0,
    category: 'stick',
    label: 'Bannock on a Stick',
    shortLabel: 'Bannock',
    description: 'Bake spiral campfire bannock dough golden-brown over the fire for a smile.',
    stickKind: 'bannock',
  },
  {
    id: 'stick_rat',
    careRequired: 0,
    category: 'stick',
    label: 'Rat on a Stick',
    shortLabel: 'Rat',
    description: 'Classic retro dungeon tavern delicacy—pull back perfectly for a smile!',
    stickKind: 'rat',
  },
  {
    id: 'stick_voodoo',
    careRequired: 0,
    category: 'stick',
    label: 'Voodoo Doll on a Stick',
    shortLabel: 'Voodoo',
    description: 'Stitched burlap doll that releases a Voodoo Ghost up the chimney when burned.',
    stickKind: 'voodoo',
  },
  {
    id: 'decor_garland',
    careRequired: 12,
    category: 'decor',
    label: 'Pine Garland',
    shortLabel: 'Garland',
    description: 'Evergreen boughs with holly berries drape over the hearth.',
    decorId: 'garland',
  },
  {
    id: 'kindling_newspaper',
    careRequired: 26,
    category: 'kindling',
    label: 'Burnable Newspaper',
    shortLabel: 'Newspaper',
    description: 'Toss daily broadsheets into the fire for quick flare-ups.',
    paperKind: 'newspaper',
  },
  {
    id: 'decor_candle_left',
    careRequired: 48,
    category: 'decor',
    label: 'Left Beeswax Candle',
    shortLabel: 'Left Candle',
    description: 'A tall dripping beeswax pillar candle sits on the left ledge.',
    decorId: 'candle_left',
  },
  {
    id: 'stick_monkey_hand',
    careRequired: 56,
    category: 'stick',
    label: 'Monkey Hand on a Stick',
    shortLabel: 'Monkey Hand',
    description: 'Grab & move decorations around—or burn them to zero (5x respawn wait!).',
    stickKind: 'monkey_hand',
  },
  {
    id: 'decor_candle_right',
    careRequired: 64,
    category: 'decor',
    label: 'Right Beeswax Candle',
    shortLabel: 'Right Candle',
    description: 'A flickering beeswax pillar candle perches on the right ledge.',
    decorId: 'candle_right',
  },
  {
    id: 'magic_emerald',
    careRequired: 72,
    category: 'magic',
    label: 'Magic Fire: Emerald & Sparkles',
    shortLabel: 'Emerald',
    description: 'Alchemical green flames and twinkling starlight sparkles.',
    magicTheme: 'emerald',
    enablesSparkles: true,
  },
  {
    id: 'decor_lights',
    careRequired: 80,
    category: 'decor',
    label: 'Twinkling Fairy Lights',
    shortLabel: 'Fairy Lights',
    description: 'A strand of colorful blinking pixel bulbs lines the arch.',
    decorId: 'lights',
  },
  {
    id: 'kindling_flyer',
    careRequired: 90,
    category: 'kindling',
    label: 'Glossy Sales Flyers',
    shortLabel: 'Flyers',
    description: 'Blammo bargain circulars that burn with vivid ink flashes.',
    paperKind: 'flyer',
  },
  {
    id: 'decor_pumpkin',
    careRequired: 120,
    category: 'decor',
    label: 'Autumn Jack-o-Lantern',
    shortLabel: 'Pumpkin',
    description: 'A carved glowing pumpkin perched beside the firebox.',
    decorId: 'pumpkin',
  },
  {
    id: 'magic_cobalt',
    careRequired: 138,
    category: 'magic',
    label: 'Magic Fire: Arcane Cobalt',
    shortLabel: 'Cobalt',
    description: 'Electric sapphire wizard flames.',
    magicTheme: 'cobalt',
  },
  {
    id: 'kindling_bills',
    careRequired: 156,
    category: 'kindling',
    label: 'Overdue Bills',
    shortLabel: 'Bills',
    description: 'Deeply satisfying paper kindling stamped PAST DUE.',
    paperKind: 'bills',
  },
  {
    id: 'decor_tinsel',
    careRequired: 196,
    category: 'decor',
    label: 'Festive Tinsel & Baubles',
    shortLabel: 'Tinsel',
    description: 'Shimmering metallic pixel tinsel & ornaments.',
    decorId: 'tinsel',
  },
  {
    id: 'magic_violet',
    careRequired: 218,
    category: 'magic',
    label: 'Magic Fire: Witch Violet',
    shortLabel: 'Violet',
    description: 'Enchanted amethyst & magenta hearthfire.',
    magicTheme: 'violet',
  },
  {
    id: 'decor_potion_red',
    careRequired: 262,
    category: 'decor',
    label: 'Red Health Vial',
    shortLabel: 'Red Potion',
    description: 'A glowing crimson alchemist vial resting on the right brick.',
    decorId: 'potion_red',
  },
  {
    id: 'decor_potion_blue',
    careRequired: 282,
    category: 'decor',
    label: 'Blue Mana Vial',
    shortLabel: 'Blue Potion',
    description: 'A shimmering sapphire mana flask perched on the right ledge.',
    decorId: 'potion_blue',
  },
  {
    id: 'magic_prismatic',
    careRequired: 330,
    category: 'magic',
    label: 'Magic Fire: Prismatic',
    shortLabel: 'Prism',
    description: 'Shifting rainbow fire across the entire spectrum.',
    magicTheme: 'prismatic',
  },
];

export interface HearthDecorState {
  garland: boolean;
  stocking_left: boolean;
  stocking_right: boolean;
  candle_left: boolean;
  candle_right: boolean;
  lights: boolean;
  pumpkin: boolean;
  tinsel: boolean;
  potion_red: boolean;
  potion_blue: boolean;
}

export const DEFAULT_DECOR_STATE: HearthDecorState = {
  garland: false,
  stocking_left: false,
  stocking_right: false,
  candle_left: false,
  candle_right: false,
  lights: false,
  pumpkin: false,
  tinsel: false,
  potion_red: false,
  potion_blue: false,
};

export interface DecorOffset {
  dx: number; // normalized viewport offset (-0.65..0.65)
  dy: number; // normalized viewport offset (-0.65..0.65)
}

export type DecorOffsets = Partial<Record<DecorItemId, DecorOffset>>;

/**
 * Maps a burned decor item ID to the `careScore` threshold required before it respawns
 * (5x longer than its normal unlock requirement).
 */
export type DecorRespawnMap = Partial<Record<DecorItemId, number>>;

export function getDecorBaseCareCost(id: DecorItemId): number {
  const def = UNLOCK_CATALOG.find((item) => item.decorId === id);
  return def ? Math.max(18, def.careRequired) : 40;
}

export function getBurnedDecorRespawnCost(id: DecorItemId): number {
  return getDecorBaseCareCost(id) * 5;
}

export type VisitorId = 'dubbi' | 'rolf' | 'oswald' | 'phatto' | 'crispy' | 'sizzle';

export interface VisitorDefinition {
  id: VisitorId;
  name: string;
  role: string;
  catchStick: StickToolKind;
  catchStickLabel: string;
  explosive?: boolean;
}

export const VISITOR_CATALOG: Record<VisitorId, VisitorDefinition> = {
  dubbi: {
    id: 'dubbi',
    name: 'Dubbi',
    role: 'the house elf',
    catchStick: 'voodoo',
    catchStickLabel: 'VOODOO DOLL',
  },
  rolf: {
    id: 'rolf',
    name: 'Rolf',
    role: 'goblin',
    catchStick: 'rat',
    catchStickLabel: 'RAT',
  },
  oswald: {
    id: 'oswald',
    name: 'Oswald',
    role: 'the bat',
    catchStick: 'wiener',
    catchStickLabel: 'WIENER',
  },
  phatto: {
    id: 'phatto',
    name: 'Phatto',
    role: 'the burglar',
    catchStick: 'monkey_hand',
    catchStickLabel: 'MONKEY HAND',
  },
  crispy: {
    id: 'crispy',
    name: 'Crispy',
    role: 'the squirrel',
    catchStick: 'marshmallow',
    catchStickLabel: 'MARSHMALLOW',
  },
  sizzle: {
    id: 'sizzle',
    name: 'Sizzle',
    role: 'the exploding cockroach',
    catchStick: 'poker',
    catchStickLabel: 'IRON POKER',
    explosive: true,
  },
};

export const VISITOR_IDS: VisitorId[] = [
  'dubbi',
  'rolf',
  'oswald',
  'phatto',
  'crispy',
  'sizzle',
];

export const VISITOR_COOLDOWN_MS = 3600_000; // Strict limit: no more than one chimney visitor per hour

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface PinnedVisitorState {
  x: number;          // normalized viewport X (0.04..0.96)
  y: number;          // normalized viewport Y (0.08..0.92)
  grabLocalX: number; // grab origin offset X in pixel-cell units from sprite center
  grabLocalY: number; // grab origin offset Y in pixel-cell units from sprite center
  angle: number;      // settled gravity-pivot angle in radians
}

export type PinnedVisitorsMap = Partial<Record<VisitorId, PinnedVisitorState>>;
export type BurnedVisitorsMap = Partial<Record<VisitorId, string>>; // VisitorId -> 'YYYY-MM-DD'

export interface ProgressionSnapshot {
  careScore: number;
  unlockedIds: string[];
  nextUnlock: UnlockDefinition | null;
  progressToNext: number; // 0..1
}

export interface SavedProgress {
  v: 2;
  careScore: number;
  playTimeSec: number;
  smileCount: number;
  selectedWood: WoodChoice;
  xmasCoalUnlocked: boolean;
  woodStock: WoodPileStock;
  woodRestockSec: WoodRestockProgress;
  savedAtMs: number;
  magicTheme: MagicFireTheme;
  sparklesEnabled: boolean;
  decorState?: Partial<HearthDecorState>;
  decorOffsets: DecorOffsets;
  decorRespawnAtCare: DecorRespawnMap;
  lastVisitorSpawnMs: number;
  pinnedVisitors: PinnedVisitorsMap;
  burnedVisitorsByDate: BurnedVisitorsMap;
  toolStock: ConsumableStock;
  sackStorage: BagStorage;
  seededConsumables: Partial<Record<ConsumableToolId, boolean>>;
  everFoundOneRing: boolean;
  extraBags: number;
  flameTechnique: FlameTechniqueId;
  catFavor: number;
  catGifts: CatGiftInventory;
  roastStreak: number;
  bestRoastStreak: number;
  doubleDropUntilMs: number;
}

const LEGACY_STORAGE_KEY_V1 = 'hearthlight_care_v1';
const LEGACY_STORAGE_KEY_V2 = 'hearthlight_save_v2';
const LEGACY_COOKIE_NAME = 'hearthlight_save';
const STORAGE_KEY = 'feu_follet_save_v2';
const COOKIE_NAME = 'feu_follet_save';

const VALID_WOOD_CHOICES = new Set<WoodChoice>([
  'mixed',
  'round_oak',
  'split_wedge',
  'birch_split',
  'split_plank',
  'charred_knot',
  'coal',
]);

const VALID_MAGIC_THEMES = new Set<MagicFireTheme>([
  'classic',
  'emerald',
  'cobalt',
  'violet',
  'prismatic',
]);

const VALID_FLAME_TECHNIQUES = new Set<FlameTechniqueId>(FLAME_TECHNIQUE_IDS);

export const VALID_DECOR_IDS: DecorItemId[] = [
  'garland',
  'stocking_left',
  'stocking_right',
  'candle_left',
  'candle_right',
  'lights',
  'pumpkin',
  'tinsel',
  'potion_red',
  'potion_blue',
];

function readCookie(name: string): string | null {
  try {
    const prefix = `${name}=`;
    const parts = document.cookie.split(';');
    for (let i = 0; i < parts.length; i++) {
      const entry = parts[i].trim();
      if (entry.startsWith(prefix)) {
        return decodeURIComponent(entry.slice(prefix.length));
      }
    }
  } catch {
    // Ignore restricted cookie access
  }
  return null;
}

function writeSafeCookie(name: string, value: string): void {
  try {
    const encoded = encodeURIComponent(value);
    // Keep strictly below 4KB browser cookie limit
    if (encoded.length > 3500) return;
    const isSecure = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const secureFlag = isSecure ? '; Secure' : '';
    document.cookie = `${name}=${encoded}; Path=/; Max-Age=31536000; SameSite=Lax${secureFlag}`;
  } catch {
    // Ignore restricted cookie access in sandboxed iframes
  }
}

function sanitizeSavedProgress(rawObj: unknown, applyOfflineRestock = false): SavedProgress {
  const rec = (rawObj && typeof rawObj === 'object' ? rawObj : {}) as Record<string, unknown>;
  const careScore =
    typeof rec.careScore === 'number' && Number.isFinite(rec.careScore)
      ? Math.max(0, Math.min(999999, Math.round(rec.careScore * 10) / 10))
      : 0;
  const playTimeSec =
    typeof rec.playTimeSec === 'number' && Number.isFinite(rec.playTimeSec)
      ? Math.max(0, Math.min(9999999, Math.floor(rec.playTimeSec)))
      : 0;
  const smileCount =
    typeof rec.smileCount === 'number' && Number.isFinite(rec.smileCount)
      ? Math.max(0, Math.min(999999, Math.floor(rec.smileCount)))
      : 0;

  const woodSelectorUnlocked = playTimeSec >= WOOD_SELECTOR_UNLOCK_SEC;
  const xmasCoalUnlocked = Boolean(rec.xmasCoalUnlocked) || isStockingSeason();

  const selectedWoodRaw: WoodChoice =
    typeof rec.selectedWood === 'string' && VALID_WOOD_CHOICES.has(rec.selectedWood as WoodChoice)
      ? (rec.selectedWood as WoodChoice)
      : 'mixed';

  const selectedWood: WoodChoice =
    selectedWoodRaw === 'coal'
      ? xmasCoalUnlocked
        ? 'coal'
        : 'mixed'
      : selectedWoodRaw !== 'mixed' && !woodSelectorUnlocked
      ? 'mixed'
      : selectedWoodRaw;

  const magicTheme: MagicFireTheme =
    typeof rec.magicTheme === 'string' && VALID_MAGIC_THEMES.has(rec.magicTheme as MagicFireTheme)
      ? (rec.magicTheme as MagicFireTheme)
      : 'classic';

  const sparklesEnabled = Boolean(rec.sparklesEnabled);

  // Sanitize wood stock & restock progress, applying offline elapsed restock if loading from disk
  const defaultStock = createDefaultWoodStock(woodSelectorUnlocked, xmasCoalUnlocked);
  const woodStock: WoodPileStock = { ...defaultStock };
  const woodRestockSec: WoodRestockProgress = createDefaultRestockProgress();

  const rawStock = rec.woodStock && typeof rec.woodStock === 'object'
    ? (rec.woodStock as Record<string, unknown>)
    : null;
  const rawRestock = rec.woodRestockSec && typeof rec.woodRestockSec === 'object'
    ? (rec.woodRestockSec as Record<string, unknown>)
    : null;

  const nowMs = Date.now();
  const savedAtMs =
    typeof rec.savedAtMs === 'number' && Number.isFinite(rec.savedAtMs) && rec.savedAtMs > 0
      ? Math.min(nowMs, Math.floor(rec.savedAtMs))
      : nowMs;
  const elapsedOfflineSec = applyOfflineRestock ? Math.max(0, Math.min(86400, (nowMs - savedAtMs) / 1000)) : 0;

  for (const id of WOOD_TYPE_IDS) {
    const prof = WOOD_PROFILES[id];
    const unlocked = id === 'coal' ? xmasCoalUnlocked : woodSelectorUnlocked;
    if (!unlocked) {
      woodStock[id] = 0;
      woodRestockSec[id] = 0;
      continue;
    }

    const storedCount = rawStock ? rawStock[id] : undefined;
    let count =
      typeof storedCount === 'number' && Number.isFinite(storedCount)
        ? Math.max(0, Math.min(prof.pileCapacity, Math.floor(storedCount)))
        : defaultStock[id];

    const storedTimer = rawRestock ? rawRestock[id] : undefined;
    let timer =
      typeof storedTimer === 'number' && Number.isFinite(storedTimer)
        ? Math.max(0, Math.min(prof.restockIntervalSec, storedTimer))
        : 0;

    if (elapsedOfflineSec > 0 && count < prof.pileCapacity) {
      const total = timer + elapsedOfflineSec;
      const gained = Math.floor(total / prof.restockIntervalSec);
      count = Math.min(prof.pileCapacity, count + gained);
      timer = count >= prof.pileCapacity ? 0 : total % prof.restockIntervalSec;
    }

    woodStock[id] = count;
    woodRestockSec[id] = count >= prof.pileCapacity ? 0 : Math.round(timer * 10) / 10;
  }

  // Sanitize decor state (with graceful migration of legacy grouped keys)
  let decorState: Partial<HearthDecorState> | undefined;
  if (rec.decorState && typeof rec.decorState === 'object') {
    const src = rec.decorState as Record<string, unknown>;
    const acc: Partial<HearthDecorState> = {};
    for (const id of VALID_DECOR_IDS) {
      const val = src[id];
      if (typeof val === 'boolean') acc[id] = val;
    }
    if (typeof src.stockings === 'boolean') {
      if (acc.stocking_left === undefined) acc.stocking_left = src.stockings;
      if (acc.stocking_right === undefined) acc.stocking_right = src.stockings;
    }
    if (typeof src.candles === 'boolean') {
      if (acc.candle_left === undefined) acc.candle_left = src.candles;
      if (acc.candle_right === undefined) acc.candle_right = src.candles;
    }
    if (typeof src.potions === 'boolean') {
      if (acc.potion_red === undefined) acc.potion_red = src.potions;
      if (acc.potion_blue === undefined) acc.potion_blue = src.potions;
    }
    decorState = acc;
  }

  const decorOffsets: DecorOffsets = {};
  if (rec.decorOffsets && typeof rec.decorOffsets === 'object') {
    const src = rec.decorOffsets as Record<string, unknown>;
    for (const id of VALID_DECOR_IDS) {
      const off = src[id];
      if (off && typeof off === 'object') {
        const dx = (off as Record<string, unknown>).dx;
        const dy = (off as Record<string, unknown>).dy;
        if (typeof dx === 'number' && Number.isFinite(dx) && typeof dy === 'number' && Number.isFinite(dy)) {
          decorOffsets[id] = {
            dx: Math.max(-0.65, Math.min(0.65, Math.round(dx * 1000) / 1000)),
            dy: Math.max(-0.65, Math.min(0.65, Math.round(dy * 1000) / 1000)),
          };
        }
      }
    }
  }

  const decorRespawnAtCare: DecorRespawnMap = {};
  if (rec.decorRespawnAtCare && typeof rec.decorRespawnAtCare === 'object') {
    const src = rec.decorRespawnAtCare as Record<string, unknown>;
    for (const id of VALID_DECOR_IDS) {
      const val = src[id];
      if (typeof val === 'number' && Number.isFinite(val) && val > careScore) {
        decorRespawnAtCare[id] = Math.round(val * 10) / 10;
      }
    }
  }

  // Sanitize chimney visitor hourly timestamp, pinned hearth visitors, and burned-until-tomorrow records
  const lastVisitorSpawnMs =
    typeof rec.lastVisitorSpawnMs === 'number' && Number.isFinite(rec.lastVisitorSpawnMs) && rec.lastVisitorSpawnMs > 0
      ? Math.min(nowMs, Math.floor(rec.lastVisitorSpawnMs))
      : 0;

  const pinnedVisitors: PinnedVisitorsMap = {};
  if (rec.pinnedVisitors && typeof rec.pinnedVisitors === 'object') {
    const src = rec.pinnedVisitors as Record<string, unknown>;
    for (const id of VISITOR_IDS) {
      const item = src[id];
      if (item && typeof item === 'object') {
        const r = item as Record<string, unknown>;
        if (typeof r.x === 'number' && Number.isFinite(r.x) && typeof r.y === 'number' && Number.isFinite(r.y)) {
          pinnedVisitors[id] = {
            x: Math.max(0.04, Math.min(0.96, Math.round(r.x * 1000) / 1000)),
            y: Math.max(0.08, Math.min(0.92, Math.round(r.y * 1000) / 1000)),
            grabLocalX:
              typeof r.grabLocalX === 'number' && Number.isFinite(r.grabLocalX)
                ? Math.max(-10, Math.min(10, Math.round(r.grabLocalX * 100) / 100))
                : 0,
            grabLocalY:
              typeof r.grabLocalY === 'number' && Number.isFinite(r.grabLocalY)
                ? Math.max(-10, Math.min(10, Math.round(r.grabLocalY * 100) / 100))
                : -3,
            angle:
              typeof r.angle === 'number' && Number.isFinite(r.angle)
                ? Math.max(-Math.PI, Math.min(Math.PI, Math.round(r.angle * 1000) / 1000))
                : 0,
          };
        }
      }
    }
  }

  const todayKey = getLocalDateKey();
  const burnedVisitorsByDate: BurnedVisitorsMap = {};
  if (rec.burnedVisitorsByDate && typeof rec.burnedVisitorsByDate === 'object') {
    const src = rec.burnedVisitorsByDate as Record<string, unknown>;
    for (const id of VISITOR_IDS) {
      const val = src[id];
      // Only keep entries matching today's calendar date; past days expire automatically tomorrow!
      if (typeof val === 'string' && val === todayKey) {
        burnedVisitorsByDate[id] = val;
      }
    }
  }

  const toolStock: ConsumableStock = createEmptyConsumableStock();
  if (rec.toolStock && typeof rec.toolStock === 'object') {
    const src = rec.toolStock as Record<string, unknown>;
    for (const id of CONSUMABLE_TOOL_IDS) {
      const val = src[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        toolStock[id] = Math.max(0, Math.min(20, Math.floor(val)));
      }
    }
  }

  const maxTotalBagItems = MAX_HEARTH_BAGS * ITEMS_PER_BAG;
  const sackStorage: BagStorage = createEmptyBagStorage();
  if (rec.sackStorage && typeof rec.sackStorage === 'object') {
    const src = rec.sackStorage as Record<string, unknown>;
    for (const id of STORABLE_ITEM_IDS) {
      const val = src[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        sackStorage[id] = Math.max(0, Math.min(maxTotalBagItems, Math.floor(val)));
      }
    }
  }

  const seededConsumables: Partial<Record<ConsumableToolId, boolean>> = {};
  if (rec.seededConsumables && typeof rec.seededConsumables === 'object') {
    const src = rec.seededConsumables as Record<string, unknown>;
    for (const id of CONSUMABLE_TOOL_IDS) {
      if (src[id] === true) seededConsumables[id] = true;
    }
  }

  // At the beginning of the game, all 8 starter stocked sticks begin fully stocked with 4 each (32 total)!
  const unlockIdByConsumable: Record<Exclude<ConsumableToolId, 'one_ring'>, string> = {
    marshmallow: 'stick_marshmallow',
    wiener: 'stick_wiener',
    smores: 'stick_smores',
    chestnut: 'stick_chestnut',
    apple: 'stick_apple',
    bannock: 'stick_bannock',
    rat: 'stick_rat',
    voodoo: 'stick_voodoo',
  };
  for (const id of REGULAR_CONSUMABLE_IDS) {
    const def = UNLOCK_CATALOG.find((u) => u.id === unlockIdByConsumable[id]);
    if (def && careScore >= def.careRequired && !seededConsumables[id]) {
      toolStock[id] = Math.max(STARTING_STOCK_PER_ITEM, toolStock[id]);
      seededConsumables[id] = true;
    }
  }

  const everFoundOneRing =
    Boolean(rec.everFoundOneRing) || toolStock.one_ring > 0 || sackStorage.one_ring > 0;

  const extraBags =
    typeof rec.extraBags === 'number' && Number.isFinite(rec.extraBags)
      ? Math.max(0, Math.min(MAX_EXTRA_BAGS, Math.floor(rec.extraBags)))
      : 0;

  const flameTechnique: FlameTechniqueId =
    typeof rec.flameTechnique === 'string' &&
    VALID_FLAME_TECHNIQUES.has(rec.flameTechnique as FlameTechniqueId)
      ? (rec.flameTechnique as FlameTechniqueId)
      : 'hybrid';

  const catFavor =
    typeof rec.catFavor === 'number' && Number.isFinite(rec.catFavor)
      ? Math.max(0, Math.min(9999, Math.floor(rec.catFavor)))
      : 0;

  const catGifts: CatGiftInventory = createEmptyCatGifts();
  if (rec.catGifts && typeof rec.catGifts === 'object') {
    const src = rec.catGifts as Record<string, unknown>;
    for (const gid of CAT_GIFT_IDS) {
      const val = src[gid];
      if (typeof val === 'number' && Number.isFinite(val)) {
        catGifts[gid] = Math.max(0, Math.min(99, Math.floor(val)));
      }
    }
  }

  const roastStreak =
    typeof rec.roastStreak === 'number' && Number.isFinite(rec.roastStreak)
      ? Math.max(0, Math.min(9999, Math.floor(rec.roastStreak)))
      : 0;

  const bestRoastStreak =
    typeof rec.bestRoastStreak === 'number' && Number.isFinite(rec.bestRoastStreak)
      ? Math.max(roastStreak, Math.min(9999, Math.floor(rec.bestRoastStreak)))
      : roastStreak;

  const doubleDropUntilMs =
    typeof rec.doubleDropUntilMs === 'number' && Number.isFinite(rec.doubleDropUntilMs)
      ? Math.max(0, Math.floor(rec.doubleDropUntilMs))
      : 0;

  return {
    v: 2,
    careScore,
    playTimeSec,
    smileCount,
    selectedWood,
    xmasCoalUnlocked,
    woodStock,
    woodRestockSec,
    savedAtMs: nowMs,
    magicTheme,
    sparklesEnabled,
    decorState,
    decorOffsets,
    decorRespawnAtCare,
    lastVisitorSpawnMs,
    pinnedVisitors,
    burnedVisitorsByDate,
    toolStock,
    sackStorage,
    seededConsumables,
    everFoundOneRing,
    extraBags,
    flameTechnique,
    catFavor,
    catGifts,
    roastStreak,
    bestRoastStreak,
    doubleDropUntilMs,
  };
}

/**
 * Loads validated progress from localStorage first, falling back to the safe SameSite=Lax cookie
 * (and migrating any legacy v1 careScore save).
 */
export function loadSavedProgress(): SavedProgress {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }

  if (!raw) {
    raw = readCookie(COOKIE_NAME);
  }

  if (!raw) {
    try {
      raw = window.localStorage.getItem(LEGACY_STORAGE_KEY_V2);
    } catch {
      raw = null;
    }
  }

  if (!raw) {
    raw = readCookie(LEGACY_COOKIE_NAME);
  }

  if (!raw) {
    try {
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY_V1);
      if (legacy) {
        const parsed = JSON.parse(legacy) as { careScore?: number };
        return sanitizeSavedProgress({ careScore: parsed.careScore ?? 0 }, true);
      }
    } catch {
      // Ignore parse errors
    }
    return sanitizeSavedProgress({}, true);
  }

  try {
    return sanitizeSavedProgress(JSON.parse(raw), true);
  } catch {
    return sanitizeSavedProgress({}, true);
  }
}

/**
 * Safely persists non-sensitive hearth progress to localStorage AND a SameSite=Lax browser cookie.
 */
export function saveProgress(data: SavedProgress): void {
  const clean = sanitizeSavedProgress(data, false);
  const serialized = JSON.stringify(clean);

  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota or sandbox restrictions
  }

  writeSafeCookie(COOKIE_NAME, serialized);
}

export function formatTimeRemaining(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export function computeProgression(careScore: number): ProgressionSnapshot {
  const unlockedIds: string[] = [];
  let nextUnlock: UnlockDefinition | null = null;
  let prevThreshold = 0;

  for (const item of UNLOCK_CATALOG) {
    if (careScore >= item.careRequired) {
      unlockedIds.push(item.id);
      prevThreshold = item.careRequired;
    } else if (!nextUnlock) {
      nextUnlock = item;
    }
  }

  const progressToNext = nextUnlock
    ? Math.max(0, Math.min(1, (careScore - prevThreshold) / Math.max(1, nextUnlock.careRequired - prevThreshold)))
    : 1;

  return {
    careScore,
    unlockedIds,
    nextUnlock,
    progressToNext,
  };
}
