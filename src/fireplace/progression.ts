/**
 * Fire-care progression, wood burn profiles, wood pile restocking, 1-hour wood selector unlock,
 * Christmas coal unlock, separate individual decor items, Monkey Hand burned-decor 5x respawn tracking,
 * and safe browser persistence (localStorage + SameSite=Lax cookie mirror).
 */

export type UnlockCategory = 'decor' | 'kindling' | 'stick' | 'magic' | 'wood';

export type MagicFireTheme = 'classic' | 'emerald' | 'cobalt' | 'violet' | 'prismatic';

export type PaperKind = 'newspaper' | 'flyer' | 'bills';

export type StickToolKind =
  | 'poker'
  | 'marshmallow'
  | 'monkey_hand'
  | 'wiener'
  | 'smores'
  | 'rat'
  | 'voodoo'
  | 'one_ring';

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
  heatMult: number;          // flame intensity / heat output multiplier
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
    heatMult: 1.22,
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
    heatMult: 1.30,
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
    heatMult: 0.92,
    sparkMult: 0.55,
    crackleMult: 0.62,
    pileCapacity: 5,
    restockIntervalSec: 22,
  },
  coal: {
    id: 'coal',
    label: 'XMAS COAL',
    trait: 'SEARING COALS',
    burnRate: 0.34,
    heatMult: 1.38,
    sparkMult: 0.42,
    crackleMult: 0.48,
    pileCapacity: 8,
    restockIntervalSec: 20,
    xmasOnly: true,
  },
};

export type WoodPileStock = Record<WoodTypeId, number>;
export type WoodRestockProgress = Record<WoodTypeId, number>;

export const WOOD_SELECTOR_UNLOCK_SEC = 3600; // 1 hour of hearth tending unlocks picking wood types

export function isChristmasDay(now: Date = new Date()): boolean {
  return now.getMonth() === 11 && now.getDate() === 25;
}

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
    id: 'decor_garland',
    careRequired: 12,
    category: 'decor',
    label: 'Pine Garland',
    shortLabel: 'Garland',
    description: 'Evergreen boughs with holly berries drape over the hearth.',
    decorId: 'garland',
  },
  {
    id: 'decor_stocking_left',
    careRequired: 20,
    category: 'decor',
    label: 'Red Knit Stocking',
    shortLabel: 'Red Stocking',
    description: 'A crimson holiday stocking hangs on the left masonry.',
    decorId: 'stocking_left',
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
    id: 'decor_stocking_right',
    careRequired: 32,
    category: 'decor',
    label: 'Green Knit Stocking',
    shortLabel: 'Grn Stocking',
    description: 'A forest-green knit stocking hangs on the right masonry.',
    decorId: 'stocking_right',
  },
  {
    id: 'stick_marshmallow',
    careRequired: 38,
    category: 'stick',
    label: 'Marshmallow on a Stick',
    shortLabel: 'Mallow',
    description: 'Toast a puffy marshmallow over the glowing coals.',
    stickKind: 'marshmallow',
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
    id: 'stick_wiener',
    careRequired: 104,
    category: 'stick',
    label: 'Wiener on a Stick',
    shortLabel: 'Wiener',
    description: 'Roast a campfire frank until it sizzles and blisters.',
    stickKind: 'wiener',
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
    id: 'stick_smores',
    careRequired: 176,
    category: 'stick',
    label: "S'mores on a Stick",
    shortLabel: "S'mores",
    description: 'Graham cracker, melting chocolate & toasted marshmallow.',
    stickKind: 'smores',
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
    id: 'stick_rat',
    careRequired: 242,
    category: 'stick',
    label: 'Rat on a Stick',
    shortLabel: 'Rat',
    description: 'Classic retro dungeon tavern delicacy.',
    stickKind: 'rat',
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
    id: 'stick_voodoo',
    careRequired: 300,
    category: 'stick',
    label: 'Voodoo Doll on a Stick',
    shortLabel: 'Voodoo',
    description: 'Stitched burlap doll that sparks strangely near the heat.',
    stickKind: 'voodoo',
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
  {
    id: 'stick_one_ring',
    careRequired: 365,
    category: 'stick',
    label: 'The ONE Ring on a Stick',
    shortLabel: 'One Ring',
    description: 'Draws all heat into itself, burns wood faster, and darkens the room.',
    stickKind: 'one_ring',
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
  return def ? def.careRequired : 40;
}

export function getBurnedDecorRespawnCost(id: DecorItemId): number {
  return getDecorBaseCareCost(id) * 5;
}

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
}

const LEGACY_STORAGE_KEY = 'hearthlight_care_v1';
const STORAGE_KEY = 'hearthlight_save_v2';
const COOKIE_NAME = 'hearthlight_save';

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

  const woodSelectorUnlocked = playTimeSec >= WOOD_SELECTOR_UNLOCK_SEC;
  const xmasCoalUnlocked = Boolean(rec.xmasCoalUnlocked) || isChristmasDay();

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

  return {
    v: 2,
    careScore,
    playTimeSec,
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
      const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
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
