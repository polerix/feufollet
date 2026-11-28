/**
 * Fire-care progression & unlock catalog for seasonal decor, burnable paper kindling,
 * roasting items on a stick, and magic fire colors & sparkles.
 */

export type UnlockCategory = 'decor' | 'kindling' | 'stick' | 'magic';

export type MagicFireTheme = 'classic' | 'emerald' | 'cobalt' | 'violet' | 'prismatic';

export type PaperKind = 'newspaper' | 'flyer' | 'bills';

export type StickToolKind =
  | 'poker'
  | 'marshmallow'
  | 'wiener'
  | 'smores'
  | 'rat'
  | 'voodoo'
  | 'one_ring';

export type DecorItemId =
  | 'garland'
  | 'stockings'
  | 'candles'
  | 'lights'
  | 'pumpkin'
  | 'tinsel'
  | 'potions';

export interface UnlockDefinition {
  id: string;
  careRequired: number;
  category: UnlockCategory;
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
 * Well-calculated milestone schedule earned by actively tending the fire
 * (adding wood, stoking/nudging logs, arranging wood, and sustaining healthy flames).
 */
export const UNLOCK_CATALOG: UnlockDefinition[] = [
  {
    id: 'decor_garland',
    careRequired: 12,
    category: 'decor',
    label: 'Pine Garland & Stockings',
    shortLabel: 'Garland',
    description: 'Evergreen boughs & knit stockings appear on the hearth.',
    decorId: 'garland',
  },
  {
    id: 'kindling_newspaper',
    careRequired: 24,
    category: 'kindling',
    label: 'Burnable Newspaper',
    shortLabel: 'Newspaper',
    description: 'Toss daily broadsheets into the fire for quick flare-ups.',
    paperKind: 'newspaper',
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
    id: 'decor_candles',
    careRequired: 52,
    category: 'decor',
    label: 'Beeswax Candles & Fairy Lights',
    shortLabel: 'Candles',
    description: 'Warm pillar candles & blinking lights line the bricks.',
    decorId: 'candles',
  },
  {
    id: 'magic_emerald',
    careRequired: 68,
    category: 'magic',
    label: 'Magic Fire: Emerald & Sparkles',
    shortLabel: 'Emerald',
    description: 'Alchemical green flames and twinkling starlight sparkles.',
    magicTheme: 'emerald',
    enablesSparkles: true,
  },
  {
    id: 'kindling_flyer',
    careRequired: 84,
    category: 'kindling',
    label: 'Glossy Sales Flyers',
    shortLabel: 'Flyers',
    description: 'Blammo bargain circulars that burn with vivid ink flashes.',
    paperKind: 'flyer',
  },
  {
    id: 'stick_wiener',
    careRequired: 102,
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
    id: 'decor_potions',
    careRequired: 268,
    category: 'decor',
    label: 'Alchemist Potion Shelf',
    shortLabel: 'Potions',
    description: 'Glowing mana & health vials along the brick pillars.',
    decorId: 'potions',
  },
  {
    id: 'stick_voodoo',
    careRequired: 296,
    category: 'stick',
    label: 'Voodoo Doll on a Stick',
    shortLabel: 'Voodoo',
    description: 'Stitched burlap doll that sparks strangely near the heat.',
    stickKind: 'voodoo',
  },
  {
    id: 'magic_prismatic',
    careRequired: 328,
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
    description: 'Hold it in the flames to reveal glowing fiery script.',
    stickKind: 'one_ring',
  },
];

export interface HearthDecorState {
  garland: boolean;
  stockings: boolean;
  candles: boolean;
  lights: boolean;
  pumpkin: boolean;
  tinsel: boolean;
  potions: boolean;
}

export const DEFAULT_DECOR_STATE: HearthDecorState = {
  garland: false,
  stockings: false,
  candles: false,
  lights: false,
  pumpkin: false,
  tinsel: false,
  potions: false,
};

export interface ProgressionSnapshot {
  careScore: number;
  unlockedIds: string[];
  nextUnlock: UnlockDefinition | null;
  progressToNext: number; // 0..1
}

const STORAGE_KEY = 'hearthlight_care_v1';

export function loadSavedCareScore(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { careScore?: number };
    return typeof parsed.careScore === 'number' && Number.isFinite(parsed.careScore)
      ? Math.max(0, parsed.careScore)
      : 0;
  } catch {
    return 0;
  }
}

export function saveCareScore(careScore: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ careScore: Math.round(careScore * 10) / 10 }));
  } catch {
    // Ignore storage quota / iframe restrictions
  }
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
