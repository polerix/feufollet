import React, { useState } from 'react';
import {
  BagStorage,
  BurnedVisitorsMap,
  CAT_GIFT_IDS,
  CAT_GIFT_META,
  CatGiftId,
  CatGiftInventory,
  CONSUMABLE_TOOL_IDS,
  ConsumableStock,
  ConsumableToolId,
  DecorItemId,
  DecorRespawnMap,
  formatTimeRemaining,
  getLocalDateKey,
  getStreakTier,
  HearthDecorState,
  isConsumableTool,
  isSmileFood,
  isStockingSeason,
  MagicFireTheme,
  MAX_HEARTH_BAGS,
  PaperKind,
  PinnedVisitorsMap,
  ProgressionSnapshot,
  REGULAR_WOOD_TYPE_IDS,
  SMILES_FOR_GILDED_TOOLS,
  SMILES_FOR_GRAND_MANTEL,
  SMILES_TO_UNLOCK_EXTRA_BAGS,
  StickToolKind,
  STORABLE_ITEM_IDS,
  UNLOCK_CATALOG,
  UnlockCategory,
  UnlockDefinition,
  VISITOR_CATALOG,
  VISITOR_IDS,
  WOOD_PROFILES,
  WOOD_SELECTOR_UNLOCK_SEC,
  WoodChoice,
  WoodPileStock,
  WoodRestockProgress,
} from '../fireplace/progression';
import {
  FLAME_TECHNIQUE_CATALOG,
  FLAME_TECHNIQUE_IDS,
  FlameTechniqueId,
} from '../fireplace/proceduralFlames';
import {
  CatGiftIcon,
  CatSpringIcon,
  CrossedAxesIcon,
  DecorIcon,
  FlameTechniqueIcon,
  HearthMenuTabIcon,
  MagicFireIcon,
  PaperIcon,
  SparklesIcon,
  StorageContainerIcon,
  ToolIcon,
  WoodIcon,
} from './PixelIcons';

interface ControlDockProps {
  fuel: number;
  logCount: number;
  roastLevel: number;
  fireLit: boolean;
  oneRingPower: number;
  speed: number;
  soundEnabled: boolean;
  volume: number;
  isFullscreen: boolean;
  visible: boolean;
  manuallyHidden: boolean;
  woodPulse: boolean;
  progression: ProgressionSnapshot;
  playTimeSec: number;
  selectedWood: WoodChoice;
  xmasCoalUnlocked: boolean;
  woodStock: WoodPileStock;
  woodRestockSec: WoodRestockProgress;
  decorState: HearthDecorState;
  decorRespawnAtCare: DecorRespawnMap;
  hasMovedDecor: boolean;
  magicTheme: MagicFireTheme;
  flameTechnique: FlameTechniqueId;
  sparklesEnabled: boolean;
  stickTool: StickToolKind;
  toolStock: ConsumableStock;
  sackStorage: BagStorage;
  activeBagCount: number;
  maxBagCapacity: number;
  smileCount: number;
  catFavor: number;
  catGifts: CatGiftInventory;
  roastStreak: number;
  bestRoastStreak: number;
  doubleDropSecLeft: number;
  gildedTools: boolean;
  everFoundOneRing: boolean;
  pinnedVisitors: PinnedVisitorsMap;
  burnedVisitorsByDate: BurnedVisitorsMap;
  openDrawer: UnlockCategory | null;
  unseenCategories: Record<UnlockCategory, boolean>;
  recentUnlock: UnlockDefinition | null;
  onAddWood: () => void;
  onToggleFireLit: () => void;
  onSelectWood: (choice: WoodChoice) => void;
  onSpeedChange: (speed: number) => void;
  onToggleSound: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleFullscreen: () => void;
  onToggleHide: () => void;
  onHoverOpenMenu: () => void;
  onDockHoverChange: (hovered: boolean) => void;
  onToggleDrawer: (cat: UnlockCategory) => void;
  onCloseDrawer: () => void;
  onToggleDecor: (id: DecorItemId) => void;
  onResetDecorPositions: () => void;
  onTossPaper: (kind: PaperKind) => void;
  onSelectStickTool: (tool: StickToolKind) => void;
  onTossSpring: () => void;
  onUseCatGift: (gift: CatGiftId) => void;
  onRetrieveFromSack: (id: ConsumableToolId) => void;
  onStashToSack: (id: ConsumableToolId) => void;
  onTossBagCoal: () => void;
  onSelectMagicTheme: (theme: MagicFireTheme) => void;
  onSelectFlameTechnique: (technique: FlameTechniqueId) => void;
  onToggleSparkles: () => void;
  onDismissToast: () => void;
}

const CATEGORY_META: Record<UnlockCategory, { buttonLabel: string; windowTitle: string }> = {
  flame: { buttonLabel: 'FLAME', windowTitle: 'FLAME.ENGINE' },
  wood: { buttonLabel: 'WOOD', windowTitle: 'FUEL.WOOD' },
  decor: { buttonLabel: 'DECOR', windowTitle: 'HEARTH.DECOR' },
  kindling: { buttonLabel: 'KINDLING', windowTitle: 'PAPER.KINDLING' },
  stick: { buttonLabel: 'TOOL RACK', windowTitle: 'TOOL.RACK' },
  magic: { buttonLabel: 'MAGIC', windowTitle: 'MAGIC.FIRE' },
};

const STICK_LABELS: Record<StickToolKind, string> = {
  poker: 'IRON POKER',
  pointy_stick: 'POINTY STICK',
  petting_hand: 'PETTING HAND',
  cat_wand: 'CAT WAND TOY',
  marshmallow: 'MARSHMALLOW',
  monkey_hand: 'MONKEY PAW',
  wiener: 'LONG SAUSAGE',
  smores: "S'MORES",
  chestnut: 'CHESTNUT',
  apple: 'HEARTH APPLE',
  bannock: 'BANNOCK BREAD',
  rat: 'RAT ON STICK',
  voodoo: 'VOODOO DOLL',
  one_ring: 'THE ONE RING',
};

const STICK_HINTS: Record<StickToolKind, string> = {
  poker: 'POKE · SCRAPE · DRAG WOOD',
  pointy_stick: 'PICK UP DROPS (<20s) · NOT BAGS',
  petting_hand: 'GRAB & RUB FAT CAT -> FAVOR + GIFTS',
  cat_wand: 'SUMMON CAT & PLAY -> BUILDS FAVOR',
  marshmallow: 'PULL BACK PERFECT -> YUM!',
  monkey_hand: 'MOVE DECOR · CREEPY CAT RUBS',
  wiener: 'PULL BACK PERFECT -> YUM!',
  smores: 'PULL BACK PERFECT -> YUM!',
  chestnut: 'PULL BACK PERFECT -> YUM!',
  apple: 'PULL BACK PERFECT -> YUM!',
  bannock: 'PULL BACK PERFECT -> YUM!',
  rat: 'ROAST OR FEED TO CAT (+22 FAVOR!)',
  voodoo: 'BURN -> VOODOO GHOST!',
  one_ring: 'DRAWS HEAT · DARKENS ROOM',
};

interface IconTileButtonProps {
  tooltipTitle: string;
  tooltipSub?: string;
  active?: boolean;
  unavailable?: boolean;
  amber?: boolean;
  badge?: string | number | null;
  ariaPressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

/**
 * Icon-only Amiga Workbench option tile with crisp hover/focus pixel tooltip
 * replacing verbose text labels inside expanded panel menus.
 */
const IconTileButton: React.FC<IconTileButtonProps> = ({
  tooltipTitle,
  tooltipSub,
  active = false,
  unavailable = false,
  amber = false,
  badge = null,
  ariaPressed,
  onClick,
  children,
}) => {
  const [hovered, setHovered] = useState(false);

  const variantClass = active
    ? 'wb-btn-active cursor-pointer'
    : unavailable
    ? 'wb-btn-unavailable cursor-crossed-axes'
    : amber
    ? 'wb-btn-amber cursor-pointer'
    : 'wb-btn cursor-pointer';

  const fullTitle = tooltipSub ? `${tooltipTitle} — ${tooltipSub}` : tooltipTitle;

  return (
    <div className="relative inline-flex">
      {hovered && (
        <div
          role="tooltip"
          className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 wb-panel px-2.5 py-1.5 whitespace-nowrap z-40"
        >
          <div className="font-pixel text-[9px] text-[#ffd166] leading-tight">{tooltipTitle}</div>
          {tooltipSub && (
            <div className="font-pixel-readout text-sm text-[#e0ccb9] leading-none mt-0.5">
              {tooltipSub}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={unavailable}
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        aria-pressed={ariaPressed}
        aria-label={fullTitle}
        title={fullTitle}
        className={`${variantClass} relative w-11 h-11 flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
      >
        <div className={unavailable ? 'opacity-35' : ''}>{children}</div>

        {unavailable && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <CrossedAxesIcon className="w-5 h-5" />
          </span>
        )}

        {badge !== null && badge !== undefined && !unavailable && (
          <span
            className={`pointer-events-none absolute bottom-0 right-0.5 font-pixel-readout text-xs leading-none drop-shadow-[1px_1px_0_#000] ${
              active ? 'text-[#160a05] drop-shadow-none font-bold' : 'text-[#ffd166]'
            }`}
          >
            {badge}
          </span>
        )}
      </button>
    </div>
  );
};

export const ControlDock: React.FC<ControlDockProps> = ({
  fuel,
  logCount,
  roastLevel,
  fireLit,
  oneRingPower,
  speed,
  soundEnabled,
  volume,
  isFullscreen,
  visible,
  manuallyHidden,
  woodPulse,
  progression,
  playTimeSec,
  selectedWood,
  xmasCoalUnlocked,
  woodStock,
  woodRestockSec,
  decorState,
  decorRespawnAtCare,
  hasMovedDecor,
  magicTheme,
  flameTechnique,
  sparklesEnabled,
  stickTool,
  toolStock,
  sackStorage,
  activeBagCount,
  maxBagCapacity,
  smileCount,
  catFavor,
  catGifts,
  roastStreak,
  bestRoastStreak,
  doubleDropSecLeft,
  gildedTools,
  everFoundOneRing,
  pinnedVisitors,
  burnedVisitorsByDate,
  openDrawer,
  unseenCategories,
  recentUnlock,
  onAddWood,
  onToggleFireLit,
  onSelectWood,
  onSpeedChange,
  onToggleSound,
  onVolumeChange,
  onToggleFullscreen,
  onToggleHide,
  onHoverOpenMenu,
  onDockHoverChange,
  onToggleDrawer,
  onCloseDrawer,
  onToggleDecor,
  onResetDecorPositions,
  onTossPaper,
  onSelectStickTool,
  onTossSpring,
  onUseCatGift,
  onRetrieveFromSack,
  onStashToSack,
  onTossBagCoal,
  onSelectMagicTheme,
  onSelectFlameTechnique,
  onToggleSparkles,
  onDismissToast,
}) => {
  const [menuTabHovered, setMenuTabHovered] = useState(false);
  const unlockedSet = new Set(progression.unlockedIds);
  const stockingSeason = isStockingSeason();
  const storageContainerName = stockingSeason ? 'XMAS STOCKING' : 'BURLAP SACK';

  const fuelPct = fireLit
    ? Math.max(0, Math.min(100, Math.round(((fuel - 0.2) / 0.8) * 100)))
    : 0;
  const intensityLabel = !fireLit
    ? 'OUT'
    : fuelPct >= 78
    ? 'ROARING'
    : fuelPct >= 42
    ? 'COZY'
    : fuelPct >= 15
    ? 'LOW'
    : 'EMBERS';

  const woodSelectorUnlocked = playTimeSec >= WOOD_SELECTOR_UNLOCK_SEC;
  const woodUnlockPct = Math.max(
    0,
    Math.min(100, Math.round((playTimeSec / WOOD_SELECTOR_UNLOCK_SEC) * 100))
  );
  const woodUnlockedCount =
    (woodSelectorUnlocked ? REGULAR_WOOD_TYPE_IDS.length : 0) + (xmasCoalUnlocked ? 1 : 0);

  const hasOneRingUnlocked =
    everFoundOneRing || toolStock.one_ring > 0 || sackStorage.one_ring > 0;

  const categoryUnlockCounts: Record<UnlockCategory, { unlocked: number; total: number }> = {
    flame: { unlocked: FLAME_TECHNIQUE_IDS.length, total: FLAME_TECHNIQUE_IDS.length },
    wood: { unlocked: woodUnlockedCount, total: REGULAR_WOOD_TYPE_IDS.length + 1 },
    decor: { unlocked: 0, total: 0 },
    kindling: { unlocked: 0, total: 0 },
    stick: { unlocked: 4 + (hasOneRingUnlocked ? 1 : 0), total: 5 }, // Poker + Pointy Stick + Petting Hand + Cat Wand + One Ring
    magic: { unlocked: 0, total: 0 },
  };
  for (const item of UNLOCK_CATALOG) {
    categoryUnlockCounts[item.category].total++;
    if (unlockedSet.has(item.id)) {
      categoryUnlockCounts[item.category].unlocked++;
    }
  }

  const unlockedOtherCategories = (['decor', 'kindling', 'magic'] as UnlockCategory[]).filter(
    (cat) => categoryUnlockCounts[cat].unlocked > 0
  );
  const drawerCategories: UnlockCategory[] = ['flame', 'wood', 'stick', ...unlockedOtherCategories];

  // Every decor item is an independent, separate unlockable item; stockings switch seasonally (Nov 12 - Jan 23)
  const allDecorOptions: Array<{ id: DecorItemId; label: string; unlocked: boolean }> = [
    { id: 'garland', label: 'PINE GARLAND', unlocked: unlockedSet.has('decor_garland') },
    {
      id: 'stocking_left',
      label: stockingSeason ? 'RED XMAS STOCKING' : 'LEFT BURLAP SACK',
      unlocked: unlockedSet.has('decor_stocking_left'),
    },
    {
      id: 'stocking_right',
      label: stockingSeason ? 'GREEN XMAS STOCKING' : 'RIGHT BURLAP SACK',
      unlocked: unlockedSet.has('decor_stocking_right'),
    },
    { id: 'candle_left', label: 'LEFT CANDLE', unlocked: unlockedSet.has('decor_candle_left') },
    { id: 'candle_right', label: 'RIGHT CANDLE', unlocked: unlockedSet.has('decor_candle_right') },
    { id: 'lights', label: 'FAIRY LIGHTS', unlocked: unlockedSet.has('decor_lights') },
    { id: 'pumpkin', label: 'JACK-O-LANTERN', unlocked: unlockedSet.has('decor_pumpkin') },
    { id: 'tinsel', label: 'TINSEL', unlocked: unlockedSet.has('decor_tinsel') },
    { id: 'potion_red', label: 'RED POTION', unlocked: unlockedSet.has('decor_potion_red') },
    { id: 'potion_blue', label: 'BLUE POTION', unlocked: unlockedSet.has('decor_potion_blue') },
  ];
  const decorOptions = allDecorOptions.filter((d) => d.unlocked);

  const allPaperOptions: Array<{ kind: PaperKind; label: string; hint: string; unlocked: boolean }> = [
    { kind: 'newspaper', label: 'NEWSPAPER', hint: 'QUICK FLARE', unlocked: unlockedSet.has('kindling_newspaper') },
    { kind: 'flyer', label: 'SALES FLYER', hint: 'INK FLASH', unlocked: unlockedSet.has('kindling_flyer') },
    { kind: 'bills', label: 'OVERDUE BILLS', hint: 'PAST DUE', unlocked: unlockedSet.has('kindling_bills') },
  ];
  const paperOptions = allPaperOptions.filter((p) => p.unlocked);

  const hasStockFor = (id: ConsumableToolId): boolean =>
    (toolStock[id] || 0) + (sackStorage[id] || 0) > 0;

  // Turn off unavailable things on a stick from the menu if there is no stock on stick or in bags/stockings!
  const allStickOptions: Array<{ tool: StickToolKind; visible: boolean }> = [
    { tool: 'poker', visible: true },
    { tool: 'pointy_stick', visible: true },
    { tool: 'petting_hand', visible: true },
    { tool: 'cat_wand', visible: true },
    { tool: 'marshmallow', visible: unlockedSet.has('stick_marshmallow') && hasStockFor('marshmallow') },
    { tool: 'wiener', visible: unlockedSet.has('stick_wiener') && hasStockFor('wiener') },
    { tool: 'smores', visible: unlockedSet.has('stick_smores') && hasStockFor('smores') },
    { tool: 'chestnut', visible: unlockedSet.has('stick_chestnut') && hasStockFor('chestnut') },
    { tool: 'apple', visible: unlockedSet.has('stick_apple') && hasStockFor('apple') },
    { tool: 'bannock', visible: unlockedSet.has('stick_bannock') && hasStockFor('bannock') },
    { tool: 'rat', visible: unlockedSet.has('stick_rat') && hasStockFor('rat') },
    { tool: 'voodoo', visible: unlockedSet.has('stick_voodoo') && hasStockFor('voodoo') },
    { tool: 'monkey_hand', visible: unlockedSet.has('stick_monkey_hand') },
    { tool: 'one_ring', visible: hasOneRingUnlocked && hasStockFor('one_ring') },
  ];
  const stickOptions = allStickOptions.filter((s) => s.visible);

  const allMagicOptions: Array<{ theme: MagicFireTheme; label: string; unlocked: boolean }> = [
    { theme: 'classic', label: 'CLASSIC FIRE', unlocked: true },
    { theme: 'emerald', label: 'EMERALD FLAME', unlocked: unlockedSet.has('magic_emerald') },
    { theme: 'cobalt', label: 'COBALT FLAME', unlocked: unlockedSet.has('magic_cobalt') },
    { theme: 'violet', label: 'VIOLET FLAME', unlocked: unlockedSet.has('magic_violet') },
    { theme: 'prismatic', label: 'PRISMATIC FLAME', unlocked: unlockedSet.has('magic_prismatic') },
  ];
  const magicOptions = allMagicOptions.filter((m) => m.unlocked);

  const sparklesUnlocked = unlockedSet.has('magic_emerald');

  const roastPct = Math.max(0, Math.min(100, Math.round((roastLevel / 1.24) * 100)));
  const isPerfectFood = isSmileFood(stickTool);
  const roastLabel =
    stickTool === 'one_ring'
      ? oneRingPower > 0.25
        ? 'DRAWING HEAT!'
        : roastLevel > 0.45
        ? 'RUNES GLOW'
        : roastLevel > 0.14
        ? 'WARMING'
        : 'COOL GOLD'
      : stickTool === 'voodoo'
      ? roastLevel > 0.92
        ? 'GHOST RISING!'
        : roastLevel > 0.4
        ? 'CURSED!'
        : roastLevel > 0.12
        ? 'SPARKING'
        : 'CALM'
      : isPerfectFood && roastLevel >= 0.65 && roastLevel < 1.04
      ? 'PERFECT! PULL!'
      : roastLevel >= 1.04
      ? 'BURNING UP!'
      : roastLevel > 0.36
      ? 'GOLDEN'
      : roastLevel > 0.12
      ? 'TOASTING'
      : 'FRESH';

  const carePct = Math.max(0, Math.min(100, Math.round(progression.progressToNext * 100)));

  const canShowOpenDrawer =
    openDrawer !== null &&
    (openDrawer === 'flame' ||
      openDrawer === 'wood' ||
      openDrawer === 'stick' ||
      categoryUnlockCounts[openDrawer].unlocked > 0);

  const selectedPileCount = selectedWood === 'mixed' ? null : woodStock[selectedWood];
  const selectedPileEmpty = selectedWood !== 'mixed' && woodStock[selectedWood] <= 0;
  const selectedPileRestockLeft =
    selectedWood !== 'mixed'
      ? Math.max(
          1,
          Math.ceil(WOOD_PROFILES[selectedWood].restockIntervalSec - woodRestockSec[selectedWood])
        )
      : 0;

  const totalSackStored = STORABLE_ITEM_IDS.reduce((sum, id) => sum + (sackStorage[id] || 0), 0);
  const bagsExpandedUnlocked = smileCount >= SMILES_TO_UNLOCK_EXTRA_BAGS;

  return (
    <>
      {/* Amiga Workbench Unlock Notification Toast */}
      {recentUnlock && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,420px)] pointer-events-auto">
          <div className="wb-panel">
            <div className="wb-titlebar flex items-center justify-between px-2 py-1">
              <span className="font-pixel text-[10px] tracking-wider text-[#ffd166] whitespace-nowrap">
                UNLOCKED // {CATEGORY_META[recentUnlock.category].buttonLabel}
              </span>
              <button
                type="button"
                onClick={onDismissToast}
                aria-label="Dismiss unlock notice"
                className="wb-btn px-1.5 py-0 text-[10px] leading-tight cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
              >
                X
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <div className="font-pixel text-xs text-[#fff4e0] truncate">
                  {recentUnlock.label}
                </div>
                <div className="font-pixel-readout text-base leading-tight text-[#d9c5b4] mt-0.5">
                  {recentUnlock.description}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleDrawer(recentUnlock.category);
                  onDismissToast();
                }}
                className="wb-btn-amber px-2.5 py-1.5 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
              >
                OPEN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minimised Tool Menu handle on far-left edge (directly opposite the right-edge Tool Basket) */}
      {manuallyHidden ? (
        <aside
          aria-label="Minimised Tool Menu"
          onMouseEnter={() => {
            setMenuTabHovered(true);
            onHoverOpenMenu();
          }}
          onMouseLeave={() => setMenuTabHovered(false)}
          className={`fixed left-0 top-1/2 -translate-y-1/2 z-20 flex items-center transition-opacity duration-300 ${
            visible ? 'opacity-100' : 'opacity-0 hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={onHoverOpenMenu}
              onFocus={() => setMenuTabHovered(true)}
              onBlur={() => setMenuTabHovered(false)}
              aria-label="Open tool menu"
              title="Open Tool Menu (hover or click)"
              className="relative w-[46px] py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 cursor-pointer bg-[#141016] border-t-2 border-r-2 border-b-2 border-t-[#5c4f5c] border-r-[#73564c] border-b-[#070508] shadow-[4px_4px_0_rgba(0,0,0,0.75)] hover:bg-[#1f1922] focus-visible:outline-2 focus-visible:outline-[#ffd166]"
            >
              {/* Right firelight metallic edge (mirror of Tool Basket) */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-1 bottom-1 w-[2px] bg-[#e87e1e]/45"
              />
              <HearthMenuTabIcon hovered={menuTabHovered} />
              <span className="font-pixel text-[8px] leading-none text-[#d6beae]">&gt;</span>
            </button>

            {menuTabHovered && (
              <div
                role="tooltip"
                className="pointer-events-none absolute left-full ml-2 top-1/2 -translate-y-1/2 wb-panel px-2.5 py-1.5 whitespace-nowrap z-30"
              >
                <div className="font-pixel text-[9px] text-[#ffd166] leading-tight">
                  OPEN TOOL MENU
                </div>
                <div className="font-pixel-readout text-sm text-[#e0ccb9] leading-none mt-0.5">
                  HEARTH CONTROLS &amp; DRAWERS
                </div>
              </div>
            )}
          </div>
        </aside>
      ) : (
        <div
          onMouseEnter={() => onDockHoverChange(true)}
          onMouseLeave={() => onDockHoverChange(false)}
          className={`fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-3 pt-6 pointer-events-none transition-opacity duration-300 ${
            visible || openDrawer !== null ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Expanding Hidden Workbench Drawer for Active Unlock Category */}
          {canShowOpenDrawer && openDrawer && (
            <div
              className={`w-full max-w-4xl mb-2 wb-panel ${
                visible || openDrawer !== null ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <div className="wb-titlebar flex items-center justify-between px-2.5 py-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-pixel text-[10px] tracking-wider text-[#ffd166] whitespace-nowrap">
                    {CATEGORY_META[openDrawer].windowTitle}
                  </span>
                  <span className="font-pixel-readout text-sm leading-none text-[#c9b29f] whitespace-nowrap">
                    [{categoryUnlockCounts[openDrawer].unlocked}/{categoryUnlockCounts[openDrawer].total}]
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label="Close drawer"
                  className="wb-btn px-2 py-0 text-[10px] leading-tight cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
                >
                  X
                </button>
              </div>

              <div className="p-2.5">
                {openDrawer === 'flame' && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {FLAME_TECHNIQUE_IDS.map((techId, idx) => {
                        const meta = FLAME_TECHNIQUE_CATALOG[techId];
                        const active = flameTechnique === techId;
                        return (
                          <IconTileButton
                            key={techId}
                            tooltipTitle={meta.label}
                            tooltipSub={meta.spec}
                            active={active}
                            amber={techId === 'hybrid' && !active}
                            badge={idx === 0 ? 'ALL' : idx}
                            ariaPressed={active}
                            onClick={() => onSelectFlameTechnique(techId)}
                          >
                            <FlameTechniqueIcon technique={techId} />
                          </IconTileButton>
                        );
                      })}
                    </div>

                    <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                      <span className="font-pixel text-[10px] text-[#ffd166] whitespace-nowrap">
                        {FLAME_TECHNIQUE_CATALOG[flameTechnique].label}
                      </span>
                      <span className="font-pixel-readout text-base leading-none text-[#f4eadb]">
                        {FLAME_TECHNIQUE_CATALOG[flameTechnique].spec} // [V] CYCLE
                      </span>
                    </div>
                  </div>
                )}

                {openDrawer === 'wood' && (
                  <div className="flex flex-col gap-2">
                    <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="font-pixel text-[9px] text-[#ffd166] whitespace-nowrap">
                          {woodSelectorUnlocked
                            ? 'WOOD PILES UNLOCKED // AUTO-RESTOCKING'
                            : `WOOD PILES UNLOCK IN ${formatTimeRemaining(
                                WOOD_SELECTOR_UNLOCK_SEC - playTimeSec
                              )}`}
                        </span>
                        {!woodSelectorUnlocked && (
                          <div className="grid grid-cols-10 gap-[2px] w-24 h-2">
                            {Array.from({ length: 10 }).map((_, idx) => {
                              const filled = woodUnlockPct >= (idx + 1) * 10 - 4;
                              return (
                                <div
                                  key={idx}
                                  className={filled ? 'bg-[#f28016]' : 'bg-[#2a1d22]'}
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <span className="font-pixel-readout text-sm leading-none text-[#c7afa0] whitespace-nowrap">
                        HOVER ICON FOR WOOD STATS
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <IconTileButton
                        tooltipTitle="MIXED WOOD"
                        tooltipSub="RANDOM LOGS · UNLIMITED"
                        active={selectedWood === 'mixed'}
                        ariaPressed={selectedWood === 'mixed'}
                        onClick={() => onSelectWood('mixed')}
                      >
                        <WoodIcon choice="mixed" />
                      </IconTileButton>

                      {REGULAR_WOOD_TYPE_IDS.map((key) => {
                        const prof = WOOD_PROFILES[key];
                        const active = selectedWood === key;
                        const count = woodStock[key];
                        const restockLeft = Math.max(
                          1,
                          Math.ceil(prof.restockIntervalSec - woodRestockSec[key])
                        );
                        const isEmpty = woodSelectorUnlocked && count <= 0;
                        const unavailable = !woodSelectorUnlocked || isEmpty;

                        const sub = !woodSelectorUnlocked
                          ? 'UNLOCKS AFTER 1 HOUR OF TENDING'
                          : isEmpty
                          ? `EMPTY · +1 LOG IN ${restockLeft}s`
                          : `${prof.trait} · [${count}/${prof.pileCapacity}]${
                              count < prof.pileCapacity ? ` · +1 IN ${restockLeft}s` : ' · FULL'
                            }`;

                        return (
                          <IconTileButton
                            key={key}
                            tooltipTitle={prof.label}
                            tooltipSub={sub}
                            active={active}
                            unavailable={unavailable}
                            badge={woodSelectorUnlocked ? count : null}
                            ariaPressed={active}
                            onClick={() => onSelectWood(key)}
                          >
                            <WoodIcon choice={key} />
                          </IconTileButton>
                        );
                      })}

                      {(() => {
                        const prof = WOOD_PROFILES.coal;
                        const active = selectedWood === 'coal';
                        const count = woodStock.coal;
                        const restockLeft = Math.max(
                          1,
                          Math.ceil(prof.restockIntervalSec - woodRestockSec.coal)
                        );
                        const isEmpty = xmasCoalUnlocked && count <= 0;
                        const unavailable = !xmasCoalUnlocked || isEmpty;
                        const sub = !xmasCoalUnlocked
                          ? 'NOV 12–JAN 23 HOLIDAY SEASON · SANTA DROPS COAL'
                          : isEmpty
                          ? `EMPTY · +1 CHUNK IN ${restockLeft}s`
                          : `${prof.trait} · [${count}/${prof.pileCapacity}]${
                              count < prof.pileCapacity ? ` · +1 IN ${restockLeft}s` : ' · FULL'
                            }`;

                        return (
                          <IconTileButton
                            tooltipTitle="XMAS COAL"
                            tooltipSub={sub}
                            active={active}
                            amber={xmasCoalUnlocked && !unavailable}
                            unavailable={unavailable}
                            badge={xmasCoalUnlocked ? count : null}
                            ariaPressed={active}
                            onClick={() => onSelectWood('coal')}
                          >
                            <WoodIcon choice="coal" />
                          </IconTileButton>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {openDrawer === 'decor' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {decorOptions.map((item) => {
                        const respawnAt = decorRespawnAtCare[item.id];
                        const isBurned =
                          respawnAt !== undefined && progression.careScore < respawnAt;
                        const active = !isBurned && decorState[item.id];
                        const careLeft = isBurned
                          ? Math.max(1, Math.ceil(respawnAt - progression.careScore))
                          : 0;
                        const isStorageDecor =
                          item.id === 'stocking_left' || item.id === 'stocking_right';
                        const sub = isBurned
                          ? `ASH · RESPAWNS IN ${careLeft} CARE (5x)`
                          : isStorageDecor
                          ? `${active ? 'ON HEARTH' : 'HIDDEN'} · STORES EXTRA ITEMS (${
                              stockingSeason ? 'NOV 12–JAN 23' : 'BURLAP SACK'
                            })`
                          : active
                          ? 'ON HEARTH · CLICK TO REMOVE'
                          : 'OFF HEARTH · CLICK TO PLACE';

                        return (
                          <IconTileButton
                            key={item.id}
                            tooltipTitle={item.label}
                            tooltipSub={sub}
                            active={active}
                            unavailable={isBurned}
                            ariaPressed={active}
                            onClick={() => onToggleDecor(item.id)}
                          >
                            <DecorIcon id={item.id} />
                          </IconTileButton>
                        );
                      })}
                    </div>

                    {hasMovedDecor && (
                      <button
                        type="button"
                        onClick={onResetDecorPositions}
                        title="Return moved decorations to default spots"
                        className="wb-btn px-2.5 py-1.5 text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
                      >
                        RESET POS
                      </button>
                    )}
                  </div>
                )}

                {openDrawer === 'kindling' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {paperOptions.map((item) => (
                      <IconTileButton
                        key={item.kind}
                        tooltipTitle={`TOSS ${item.label}`}
                        tooltipSub={item.hint}
                        onClick={() => onTossPaper(item.kind)}
                      >
                        <PaperIcon kind={item.kind} />
                      </IconTileButton>
                    ))}
                  </div>
                )}

                {openDrawer === 'stick' && (
                  <div className="flex flex-col gap-2">
                    {/* Matched Icon Tool Row with Tooltips + Toss Spring Toy (1–9 / Wheel quick-swap) */}
                    <div className="flex flex-wrap items-center gap-2">
                      {stickOptions.map((item, idx) => {
                        const active = stickTool === item.tool;
                        const consumable = isConsumableTool(item.tool);
                        const totalCount = isConsumableTool(item.tool)
                          ? (toolStock[item.tool] || 0) + (sackStorage[item.tool] || 0)
                          : null;
                        const fromBagOnly =
                          isConsumableTool(item.tool) &&
                          (toolStock[item.tool] || 0) <= 0 &&
                          (sackStorage[item.tool] || 0) > 0;
                        const keyPrefix = idx < 9 ? `[${idx + 1}] ` : '';

                        const title = consumable
                          ? `${keyPrefix}${STICK_LABELS[item.tool]} (${totalCount})`
                          : `${keyPrefix}${STICK_LABELS[item.tool]}`;

                        const sub = fromBagOnly
                          ? `IN ${storageContainerName} · CLICK TO PULL & EQUIP`
                          : STICK_HINTS[item.tool];

                        return (
                          <IconTileButton
                            key={item.tool}
                            tooltipTitle={title}
                            tooltipSub={sub}
                            active={active}
                            badge={consumable ? totalCount : null}
                            ariaPressed={active}
                            onClick={() => onSelectStickTool(item.tool)}
                          >
                            <ToolIcon tool={item.tool} active={active} gilded={gildedTools} />
                          </IconTileButton>
                        );
                      })}

                      <IconTileButton
                        tooltipTitle="TOSS SPRING TOY"
                        tooltipSub="DISTRACTS FAT CAT UNTIL LOST · +FAVOR"
                        onClick={onTossSpring}
                      >
                        <CatSpringIcon />
                      </IconTileButton>
                    </div>

                    {/* Cat Favor, Rare Cat Gifts, Roasting Streak & Smile Tier Progress */}
                    {(() => {
                      const streakTier = getStreakTier(roastStreak);
                      const isLoyalCat = catFavor >= 60;
                      const ownedGifts = CAT_GIFT_IDS.filter((g) => (catGifts[g] || 0) > 0);
                      return (
                        <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-pixel text-[9px] whitespace-nowrap px-1.5 py-0.5 border ${
                                isLoyalCat
                                  ? 'text-[#ffd84d] border-[#8c6b1c] bg-[#2e230d]'
                                  : 'text-[#ffba8c] border-[#5c3d30] bg-[#261815]'
                              }`}
                            >
                              CAT FAVOR: {Math.floor(catFavor)}
                              {isLoyalCat ? ' · LOYAL FAMILIAR' : ` · GIFT ${Math.floor(catFavor) % 30}/30`}
                            </span>

                            <span
                              className={`font-pixel text-[9px] whitespace-nowrap px-1.5 py-0.5 border ${
                                roastStreak >= 3
                                  ? 'text-[#ffe066] border-[#8a5d1c] bg-[#2b1d0e]'
                                  : 'text-[#d6c2b0] border-[#4f3d44] bg-[#21181c]'
                              }`}
                            >
                              STREAK x{roastStreak}
                              {streakTier.title ? ` · ${streakTier.title} (${streakTier.speedMult}x)` : ''}
                              {bestRoastStreak > 0 ? ` · BEST ${bestRoastStreak}` : ''}
                            </span>

                            {doubleDropSecLeft > 0 && (
                              <span className="font-pixel text-[9px] whitespace-nowrap px-1.5 py-0.5 border border-[#3a7b9e] bg-[#132938] text-[#78e8ff]">
                                2X DROPS {formatTimeRemaining(doubleDropSecLeft)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {ownedGifts.length > 0 ? (
                              ownedGifts.map((gift) => {
                                const meta = CAT_GIFT_META[gift];
                                return (
                                  <IconTileButton
                                    key={gift}
                                    tooltipTitle={`USE ${meta.label.toUpperCase()}`}
                                    tooltipSub={meta.description.toUpperCase()}
                                    amber
                                    badge={catGifts[gift]}
                                    onClick={() => onUseCatGift(gift)}
                                  >
                                    <CatGiftIcon gift={gift} />
                                  </IconTileButton>
                                );
                              })
                            ) : (
                              <span className="font-pixel-readout text-sm leading-none text-[#c7afa0] whitespace-nowrap">
                                PET CAT OR FEED RATS FOR RARE GIFTS · [1–9/WHEEL] SWAP
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Seasonal Storage Bar: Xmas Stockings (Nov 12 – Jan 23) or Burlap Bags + Smile Tiers (20/35/50) */}
                    <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StorageContainerIcon
                          variant="left"
                          filledSegments={
                            totalSackStored === 0
                              ? 0
                              : maxBagCapacity <= 4
                              ? Math.min(4, totalSackStored)
                              : Math.min(4, Math.max(1, Math.ceil((totalSackStored / maxBagCapacity) * 4)))
                          }
                          className="w-5 h-5 shrink-0"
                        />
                        <span className="font-pixel text-[9px] text-[#ffd166] whitespace-nowrap">
                          {storageContainerName} [{totalSackStored}/{maxBagCapacity} · {activeBagCount}/{MAX_HEARTH_BAGS}{' '}
                          {stockingSeason ? 'STOCKINGS' : 'BAGS'}]
                        </span>
                        <span
                          className={`font-pixel text-[9px] whitespace-nowrap px-1.5 py-0.5 border ${
                            bagsExpandedUnlocked
                              ? 'text-[#a8ff8c] border-[#426b36] bg-[#192817]'
                              : 'text-[#ffe082] border-[#664b2a] bg-[#2a1d14]'
                          }`}
                        >
                          SMILES: {smileCount} ·{' '}
                          {smileCount >= SMILES_FOR_GRAND_MANTEL
                            ? 'GRAND MANTEL'
                            : smileCount >= SMILES_FOR_GILDED_TOOLS
                            ? `GILDED (${smileCount}/${SMILES_FOR_GRAND_MANTEL} MANTEL)`
                            : bagsExpandedUnlocked
                            ? `SLOTS 3–16 (${smileCount}/${SMILES_FOR_GILDED_TOOLS} GILDED)`
                            : `${smileCount}/${SMILES_TO_UNLOCK_EXTRA_BAGS} BAGS`}
                        </span>
                      </div>

                      {totalSackStored === 0 ? (
                        <span className="font-pixel-readout text-sm leading-none text-[#c7afa0]">
                          {bagsExpandedUnlocked
                            ? `4 PER ${stockingSeason ? 'STOCKING' : 'BAG'} · AUTO-TRIAGE SWAPS RARER DROPS WHEN FULL`
                            : `EARN 20 SMILES TO UNLOCK ${stockingSeason ? 'STOCKING' : 'BAG'} SLOTS 3–16`}
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {CONSUMABLE_TOOL_IDS.filter((id) => sackStorage[id] > 0).map((id) => (
                            <IconTileButton
                              key={id}
                              tooltipTitle={`TAKE ${STICK_LABELS[id]}`}
                              tooltipSub={`${sackStorage[id]} IN ${storageContainerName} · CLICK TO EQUIP`}
                              badge={sackStorage[id]}
                              onClick={() => onRetrieveFromSack(id)}
                            >
                              <ToolIcon tool={id} />
                            </IconTileButton>
                          ))}
                          {sackStorage.coal > 0 && (
                            <IconTileButton
                              tooltipTitle="TOSS BAGGED COAL"
                              tooltipSub={`${sackStorage.coal} IN ${storageContainerName} · SLOW · VERY HOT · DIM`}
                              amber
                              badge={sackStorage.coal}
                              onClick={onTossBagCoal}
                            >
                              <WoodIcon choice="coal" />
                            </IconTileButton>
                          )}
                        </div>
                      )}
                    </div>

                    {stickTool === 'pointy_stick' && (
                      <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                        <span className="font-pixel text-[10px] text-[#ffd166] whitespace-nowrap">
                          POINTY STICK
                        </span>
                        <span className="font-pixel-readout text-base leading-none text-[#f4eadb]">
                          PICK UP FALLEN DROPS (&lt;20s) &amp; DROP IN {storageContainerName} (OR FEED RATS TO CAT!)
                        </span>
                      </div>
                    )}

                    {stickTool === 'petting_hand' && (
                      <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                        <span className="font-pixel text-[10px] text-[#ffd166] whitespace-nowrap">
                          PETTING HAND
                        </span>
                        <span className="font-pixel-readout text-base leading-none text-[#f4eadb]">
                          GRAB &amp; STROKE THE FAT CAT TO SOOTHE IT, EARN FAVOR &amp; UNLOCK RARE GIFTS
                        </span>
                      </div>
                    )}

                    {stickTool === 'cat_wand' && (
                      <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                        <span className="font-pixel text-[10px] text-[#ffd166] whitespace-nowrap">
                          CAT WAND TOY
                        </span>
                        <span className="font-pixel-readout text-base leading-none text-[#f4eadb]">
                          WAVE FEATHER NEAR HEARTH TO SUMMON THE CAT FROM OFFSCREEN &amp; PLAY FOR FAVOR!
                        </span>
                      </div>
                    )}

                    {stickTool === 'monkey_hand' && (
                      <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                        <span className="font-pixel text-[10px] text-[#ffd166] whitespace-nowrap">
                          MONKEY PAW
                        </span>
                        <span className="font-pixel-readout text-base leading-none text-[#f4eadb]">
                          DRAG DECOR TO MOVE/BURN // ALSO GIVES THE FAT CAT CREEPY GOOD RUBS!
                        </span>
                      </div>
                    )}

                    {stickTool !== 'poker' &&
                      stickTool !== 'pointy_stick' &&
                      stickTool !== 'petting_hand' &&
                      stickTool !== 'cat_wand' &&
                      stickTool !== 'monkey_hand' && (
                      <div className="wb-inset flex flex-wrap items-center justify-between gap-3 px-2.5 py-1.5">
                        <div className="flex items-center gap-2.5">
                          <span className="font-pixel text-[10px] text-[#ffd166] whitespace-nowrap">
                            {STICK_LABELS[stickTool]}
                          </span>
                          <div className="grid grid-cols-10 gap-[2px] w-28 h-2.5">
                            {Array.from({ length: 10 }).map((_, idx) => {
                              const filled = roastPct >= (idx + 1) * 10 - 4;
                              const color = !filled
                                ? 'bg-[#2a1d22]'
                                : stickTool === 'voodoo'
                                ? 'bg-[#d44dff]'
                                : stickTool === 'one_ring'
                                ? 'bg-[#ffbf29]'
                                : idx < 3
                                ? 'bg-[#f5d59c]'
                                : idx < 7
                                ? 'bg-[#e88b2a]'
                                : 'bg-[#cc2e12]';
                              return <div key={idx} className={color} />;
                            })}
                          </div>
                          <span className="font-pixel-readout text-base leading-none text-[#f4eadb] whitespace-nowrap">
                            {roastLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-pixel-readout text-sm text-[#c7afa0] whitespace-nowrap">
                            {stickTool === 'one_ring'
                              ? 'BURNS UP IF OVERHEATED · GOBLIN 1/10'
                              : isConsumableTool(stickTool)
                              ? 'BURNED ITEMS REPLENISH VIA DROPS'
                              : 'HOLD IN FLAMES'}
                          </span>
                          {isConsumableTool(stickTool) && toolStock[stickTool] > 0 && (
                            <button
                              type="button"
                              disabled={totalSackStored >= maxBagCapacity}
                              onClick={() => onStashToSack(stickTool)}
                              title={
                                totalSackStored >= maxBagCapacity
                                  ? `${storageContainerName} full (${totalSackStored}/${maxBagCapacity}) — hang more bags!`
                                  : `Store 1 ${STICK_LABELS[stickTool]} in ${storageContainerName}`
                              }
                              className={`${
                                totalSackStored >= maxBagCapacity
                                  ? 'wb-btn-unavailable cursor-crossed-axes opacity-70'
                                  : 'wb-btn cursor-pointer'
                              } px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                            >
                              {totalSackStored >= maxBagCapacity ? 'FULL' : 'STASH'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {(() => {
                      const todayKey = getLocalDateKey();
                      const pinnedIds = VISITOR_IDS.filter((id) => Boolean(pinnedVisitors[id]));
                      const burnedIds = VISITOR_IDS.filter((id) => burnedVisitorsByDate[id] === todayKey);
                      if (pinnedIds.length === 0 && burnedIds.length === 0) return null;
                      return (
                        <div className="wb-inset flex flex-wrap items-center gap-x-4 gap-y-1 px-2.5 py-1.5">
                          {pinnedIds.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-pixel text-[9px] text-[#ffd166] whitespace-nowrap">
                                PINNED:
                              </span>
                              {pinnedIds.map((id) => (
                                <span
                                  key={id}
                                  className="font-pixel-readout text-sm leading-none text-[#f4eadb] bg-[#2f1f24] px-1.5 py-0.5 border border-[#5f474d]"
                                >
                                  {VISITOR_CATALOG[id].name}
                                </span>
                              ))}
                            </div>
                          )}
                          {burnedIds.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-pixel text-[9px] text-[#ff8a70] whitespace-nowrap">
                                BURNED (TOMORROW):
                              </span>
                              {burnedIds.map((id) => (
                                <span
                                  key={id}
                                  className="font-pixel-readout text-sm leading-none text-[#ff9f87] bg-[#2a1719] px-1.5 py-0.5 border border-[#5f3530]"
                                >
                                  {VISITOR_CATALOG[id].name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {openDrawer === 'magic' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {magicOptions.map((item) => {
                        const active = magicTheme === item.theme;
                        return (
                          <IconTileButton
                            key={item.theme}
                            tooltipTitle={item.label}
                            tooltipSub={active ? 'ACTIVE FLAME PALETTE' : 'CLICK TO ENCHANT FIRE'}
                            active={active}
                            ariaPressed={active}
                            onClick={() => onSelectMagicTheme(item.theme)}
                          >
                            <MagicFireIcon theme={item.theme} />
                          </IconTileButton>
                        );
                      })}
                    </div>

                    {sparklesUnlocked && (
                      <IconTileButton
                        tooltipTitle={`SPARKLES: ${sparklesEnabled ? 'ON' : 'OFF'}`}
                        tooltipSub="TOGGLE ENCHANTED FIRE SPARKLES"
                        active={sparklesEnabled}
                        ariaPressed={sparklesEnabled}
                        onClick={onToggleSparkles}
                      >
                        <SparklesIcon active={sparklesEnabled} />
                      </IconTileButton>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Main Chunky Amiga Workbench Control Bar */}
          <div
            className={`w-full max-w-4xl wb-panel ${
              visible || openDrawer !== null ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            {/* Workbench Top Strip: Title + Hidden Category Drawer Buttons + Utility Gadgets */}
            <div className="wb-titlebar flex flex-wrap items-center justify-between gap-2 px-2.5 py-1">
              <div className="flex items-center gap-2">
                <span className="font-pixel text-[10px] tracking-wider text-[#f4eadb] whitespace-nowrap">
                  FEU FOLLET.WB
                </span>
                {stickTool !== 'poker' && (
                  <button
                    type="button"
                    onClick={() => onSelectStickTool('poker')}
                    title="Switch back to Black Iron Fire Poker"
                    className="wb-btn-active px-1.5 py-0 text-[9px] leading-tight whitespace-nowrap cursor-pointer"
                  >
                    {STICK_LABELS[stickTool]} [X]
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {drawerCategories.map((cat) => {
                  const isOpen = openDrawer === cat;
                  const isUnseen = unseenCategories[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => onToggleDrawer(cat)}
                      aria-expanded={isOpen}
                      className={`${
                        isOpen
                          ? 'wb-btn-active'
                          : isUnseen
                          ? 'wb-btn-amber'
                          : 'wb-btn'
                      } px-2 py-0.5 text-[10px] leading-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                    >
                      {CATEGORY_META[cat].buttonLabel}
                      {isUnseen ? '!' : isOpen ? ' v' : ' ^'}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
                  className="wb-btn px-2 py-0.5 text-[10px] leading-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
                >
                  {isFullscreen ? 'WIN' : 'FULL'}
                </button>
                <button
                  type="button"
                  onClick={onToggleHide}
                  aria-label="Hide controls"
                  title="Hide controls (H)"
                  className="wb-btn px-2 py-0.5 text-[10px] leading-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
                >
                  HIDE
                </button>
              </div>
            </div>

            {/* Workbench Main Controls Row */}
            <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 px-3 py-2.5">
              {/* Add Wood + Fire On/Off + Stepped Fuel Bar */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={selectedPileEmpty}
                  onClick={onAddWood}
                  title={
                    selectedPileEmpty
                      ? `${WOOD_PROFILES[selectedWood].label} pile empty — restocks +1 in ${selectedPileRestockLeft}s`
                      : 'Add wood to fire (Space / W)'
                  }
                  className={`${
                    selectedPileEmpty
                      ? 'wb-btn-unavailable cursor-crossed-axes text-[#ff8a70]'
                      : 'wb-btn-amber cursor-pointer'
                  } px-2.5 py-2 text-[10px] font-bold tracking-wide flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffd166] ${
                    woodPulse && !selectedPileEmpty ? 'translate-y-[1px] brightness-110' : ''
                  }`}
                >
                  {selectedPileEmpty ? (
                    <>
                      <CrossedAxesIcon />
                      <span>EMPTY ({selectedPileRestockLeft}s)</span>
                    </>
                  ) : selectedWood === 'mixed' ? (
                    <span>+ ADD WOOD</span>
                  ) : (
                    <span>
                      + {WOOD_PROFILES[selectedWood].label} ({selectedPileCount})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleFireLit}
                  aria-pressed={fireLit}
                  title="Toggle fireplace fire on or off (L)"
                  className={`${
                    fireLit ? 'wb-btn-active' : 'wb-btn'
                  } px-2 py-2 text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                >
                  {fireLit ? 'FIRE ON' : 'FIRE OFF'}
                </button>

                <div className="wb-inset px-2 py-1 min-w-[110px]">
                  <div className="flex items-center justify-between gap-2 text-[9px] leading-none mb-1">
                    <span className={fireLit ? 'text-[#ffd166]' : 'text-[#9d8b80]'}>
                      {intensityLabel}
                    </span>
                    <span className="font-pixel-readout text-sm leading-none text-[#d6c2b0] whitespace-nowrap">
                      {logCount} {selectedWood === 'coal' ? 'PCS' : 'LOGS'}
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-10 gap-[2px] h-2 w-full"
                    role="progressbar"
                    aria-label="Fire fuel level"
                    aria-valuenow={fuelPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    {Array.from({ length: 10 }).map((_, idx) => {
                      const filled = fuelPct >= (idx + 1) * 10 - 4;
                      const colorClass = !filled
                        ? 'bg-[#2a1d22]'
                        : idx < 3
                        ? 'bg-[#c9340e]'
                        : idx < 7
                        ? 'bg-[#f28016]'
                        : 'bg-[#ffd24c]';
                      return <div key={idx} className={colorClass} />;
                    })}
                  </div>
                </div>
              </div>

              {/* Fire Speed Control */}
              <div className="flex flex-col gap-0.5 flex-1 min-w-[126px] max-w-[186px]">
                <div className="flex items-center justify-between text-[9px] leading-none">
                  <label htmlFor="fire-speed-slider" className="text-[#d6c2b0] whitespace-nowrap">
                    SPEED
                  </label>
                  <span className="font-pixel-readout text-base leading-none text-[#ffd166]">
                    {speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="fire-speed-slider"
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={speed}
                  onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
                  className="wb-slider w-full"
                  aria-label="Adjust fire speed"
                />
              </div>

              {/* Sound Toggle & Volume */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-label={soundEnabled ? 'Mute crackling fire audio' : 'Enable crackling fire audio'}
                  className={`${
                    soundEnabled ? 'wb-btn-active' : 'wb-btn'
                  } px-2 py-1.5 text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                >
                  {soundEnabled ? 'SFX ON' : 'SFX OFF'}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={volume}
                  onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                  aria-label="Crackling fire volume"
                  className="wb-slider w-14"
                />
              </div>

              {/* Fire-Care Progression Meter */}
              <div className="wb-inset px-2 py-1 min-w-[110px] shrink-0">
                <div className="flex items-center justify-between gap-2 text-[9px] leading-none mb-1">
                  <span className="text-[#d6c2b0] whitespace-nowrap">CARE</span>
                  <span className="font-pixel-readout text-sm leading-none text-[#ffd166] whitespace-nowrap">
                    {progression.nextUnlock
                      ? `${Math.floor(progression.careScore)}/${progression.nextUnlock.careRequired}`
                      : 'ALL OPEN'}
                  </span>
                </div>
                <div
                  className="grid grid-cols-10 gap-[2px] h-2 w-full"
                  role="progressbar"
                  aria-label="Fire care progress toward next unlock"
                  aria-valuenow={carePct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const filled = carePct >= (idx + 1) * 10 - 4;
                    return (
                      <div
                        key={idx}
                        className={filled ? 'bg-[#52d178]' : 'bg-[#2a1d22]'}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
