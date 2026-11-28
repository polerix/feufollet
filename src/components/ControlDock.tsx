import React from 'react';
import {
  DecorItemId,
  DecorRespawnMap,
  formatTimeRemaining,
  HearthDecorState,
  MagicFireTheme,
  PaperKind,
  ProgressionSnapshot,
  REGULAR_WOOD_TYPE_IDS,
  StickToolKind,
  UNLOCK_CATALOG,
  UnlockCategory,
  UnlockDefinition,
  WOOD_PROFILES,
  WOOD_SELECTOR_UNLOCK_SEC,
  WoodChoice,
  WoodPileStock,
  WoodRestockProgress,
} from '../fireplace/progression';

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
  sparklesEnabled: boolean;
  stickTool: StickToolKind;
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
  onDockHoverChange: (hovered: boolean) => void;
  onToggleDrawer: (cat: UnlockCategory) => void;
  onCloseDrawer: () => void;
  onToggleDecor: (id: DecorItemId) => void;
  onResetDecorPositions: () => void;
  onTossPaper: (kind: PaperKind) => void;
  onSelectStickTool: (tool: StickToolKind) => void;
  onResetStickRoast: () => void;
  onSelectMagicTheme: (theme: MagicFireTheme) => void;
  onToggleSparkles: () => void;
  onDismissToast: () => void;
}

/**
 * Crisp 16x16 pixel-art icon of two crossed woodcutting axes forming an "X"
 * used instead of a browser "no" symbol whenever an item is unavailable.
 */
const CrossedAxesIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5 shrink-0' }) => (
  <svg
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    aria-hidden="true"
    className={className}
  >
    {/* Dark blade outlines */}
    <rect x="2" y="1" width="4" height="4" fill="#140905" />
    <rect x="10" y="1" width="4" height="4" fill="#140905" />
    {/* Left & right steel axe heads */}
    <rect x="3" y="2" width="3" height="2" fill="#d6dde6" />
    <rect x="2" y="2" width="1" height="3" fill="#ffffff" />
    <rect x="10" y="2" width="3" height="2" fill="#d6dde6" />
    <rect x="13" y="2" width="1" height="3" fill="#ffffff" />
    {/* Crossed wooden handles forming an "X" */}
    <path d="M4 4h2v2H4zM6 6h2v2H6zM8 8h2v2H8zM10 10h2v2h-2zM12 12h2v2h-2z" fill="#b56b32" />
    <path d="M10 4h2v2h-2zM8 6h2v2H8zM6 8h2v2H6zM4 10h2v2H4zM2 12h2v2H2z" fill="#cf7f40" />
    {/* Handle crossing shadow */}
    <rect x="7" y="7" width="2" height="2" fill="#7a4119" />
  </svg>
);

const CATEGORY_META: Record<UnlockCategory, { buttonLabel: string; windowTitle: string }> = {
  wood: { buttonLabel: 'WOOD', windowTitle: 'FUEL.WOOD' },
  decor: { buttonLabel: 'DECOR', windowTitle: 'HEARTH.DECOR' },
  kindling: { buttonLabel: 'KINDLING', windowTitle: 'PAPER.KINDLING' },
  stick: { buttonLabel: 'STICKS', windowTitle: 'ROAST.STICKS' },
  magic: { buttonLabel: 'MAGIC', windowTitle: 'MAGIC.FIRE' },
};

const THEME_SWATCH: Record<MagicFireTheme, string> = {
  classic: '#ff8a1e',
  emerald: '#32e66b',
  cobalt: '#3ba3ff',
  violet: '#d44dff',
  prismatic: 'linear-gradient(90deg, #ff4747 0%, #ffd43b 33%, #3be676 66%, #459cff 100%)',
};

const STICK_LABELS: Record<StickToolKind, string> = {
  poker: 'IRON POKER',
  marshmallow: 'MARSHMALLOW',
  monkey_hand: 'MONKEY HAND',
  wiener: 'WIENER',
  smores: "S'MORES",
  rat: 'RAT',
  voodoo: 'VOODOO DOLL',
  one_ring: 'THE ONE RING',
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
  sparklesEnabled,
  stickTool,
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
  onDockHoverChange,
  onToggleDrawer,
  onCloseDrawer,
  onToggleDecor,
  onResetDecorPositions,
  onTossPaper,
  onSelectStickTool,
  onResetStickRoast,
  onSelectMagicTheme,
  onToggleSparkles,
  onDismissToast,
}) => {
  const unlockedSet = new Set(progression.unlockedIds);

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

  const categoryUnlockCounts: Record<UnlockCategory, { unlocked: number; total: number }> = {
    wood: { unlocked: woodUnlockedCount, total: REGULAR_WOOD_TYPE_IDS.length + 1 },
    decor: { unlocked: 0, total: 0 },
    kindling: { unlocked: 0, total: 0 },
    stick: { unlocked: 0, total: 0 },
    magic: { unlocked: 0, total: 0 },
  };
  for (const item of UNLOCK_CATALOG) {
    categoryUnlockCounts[item.category].total++;
    if (unlockedSet.has(item.id)) {
      categoryUnlockCounts[item.category].unlocked++;
    }
  }

  const unlockedOtherCategories = (['decor', 'kindling', 'stick', 'magic'] as UnlockCategory[]).filter(
    (cat) => categoryUnlockCounts[cat].unlocked > 0
  );
  const drawerCategories: UnlockCategory[] = ['wood', ...unlockedOtherCategories];

  // Every decor item is an independent, separate unlockable item
  const allDecorOptions: Array<{ id: DecorItemId; label: string; unlocked: boolean }> = [
    { id: 'garland', label: 'PINE GARLAND', unlocked: unlockedSet.has('decor_garland') },
    { id: 'stocking_left', label: 'RED STOCKING', unlocked: unlockedSet.has('decor_stocking_left') },
    { id: 'stocking_right', label: 'GREEN STOCKING', unlocked: unlockedSet.has('decor_stocking_right') },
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

  const allStickOptions: Array<{ tool: StickToolKind; label: string; unlocked: boolean }> = [
    { tool: 'poker', label: 'IRON POKER', unlocked: true },
    { tool: 'marshmallow', label: 'MARSHMALLOW', unlocked: unlockedSet.has('stick_marshmallow') },
    { tool: 'monkey_hand', label: 'MONKEY HAND', unlocked: unlockedSet.has('stick_monkey_hand') },
    { tool: 'wiener', label: 'WIENER', unlocked: unlockedSet.has('stick_wiener') },
    { tool: 'smores', label: "S'MORES", unlocked: unlockedSet.has('stick_smores') },
    { tool: 'rat', label: 'RAT', unlocked: unlockedSet.has('stick_rat') },
    { tool: 'voodoo', label: 'VOODOO DOLL', unlocked: unlockedSet.has('stick_voodoo') },
    { tool: 'one_ring', label: 'THE ONE RING', unlocked: unlockedSet.has('stick_one_ring') },
  ];
  const stickOptions = allStickOptions.filter((s) => s.unlocked);

  const allMagicOptions: Array<{ theme: MagicFireTheme; label: string; unlocked: boolean }> = [
    { theme: 'classic', label: 'CLASSIC', unlocked: true },
    { theme: 'emerald', label: 'EMERALD', unlocked: unlockedSet.has('magic_emerald') },
    { theme: 'cobalt', label: 'COBALT', unlocked: unlockedSet.has('magic_cobalt') },
    { theme: 'violet', label: 'VIOLET', unlocked: unlockedSet.has('magic_violet') },
    { theme: 'prismatic', label: 'PRISMATIC', unlocked: unlockedSet.has('magic_prismatic') },
  ];
  const magicOptions = allMagicOptions.filter((m) => m.unlocked);

  const sparklesUnlocked = unlockedSet.has('magic_emerald');

  const roastPct = Math.max(0, Math.min(100, Math.round((roastLevel / 1.1) * 100)));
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
      ? roastLevel > 0.4
        ? 'CURSED!'
        : roastLevel > 0.12
        ? 'SPARKING'
        : 'CALM'
      : roastLevel > 0.98
      ? 'FLAMING!'
      : roastLevel > 0.72
      ? 'CHARRED'
      : roastLevel > 0.38
      ? 'GOLDEN'
      : roastLevel > 0.12
      ? 'TOASTING'
      : 'FRESH';

  const carePct = Math.max(0, Math.min(100, Math.round(progression.progressToNext * 100)));

  const canShowOpenDrawer =
    openDrawer !== null && (openDrawer === 'wood' || categoryUnlockCounts[openDrawer].unlocked > 0);

  const selectedPileCount = selectedWood === 'mixed' ? null : woodStock[selectedWood];
  const selectedPileEmpty = selectedWood !== 'mixed' && woodStock[selectedWood] <= 0;
  const selectedPileRestockLeft =
    selectedWood !== 'mixed'
      ? Math.max(
          1,
          Math.ceil(WOOD_PROFILES[selectedWood].restockIntervalSec - woodRestockSec[selectedWood])
        )
      : 0;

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

      {/* Hidden UI minimal corner trigger */}
      {manuallyHidden ? (
        <div className="fixed bottom-4 right-4 z-20">
          <button
            type="button"
            onClick={onToggleHide}
            aria-label="Show fireplace controls"
            className="wb-btn px-3 py-1.5 text-[10px] opacity-55 hover:opacity-100 focus-visible:opacity-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
          >
            [UI]
          </button>
        </div>
      ) : (
        <div
          onMouseEnter={() => onDockHoverChange(true)}
          onMouseLeave={() => onDockHoverChange(false)}
          className={`fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-3 pt-6 pointer-events-none transition-opacity duration-200 ${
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
                        PILES RESTOCK OVER TIME ONCE UNLOCKED
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectWood('mixed')}
                        aria-pressed={selectedWood === 'mixed'}
                        className={`${
                          selectedWood === 'mixed' ? 'wb-btn-active' : 'wb-btn'
                        } px-2.5 py-1.5 text-[10px] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                      >
                        <span>MIXED</span>
                        <span className="font-pixel-readout text-sm leading-none text-[#c7afa0]">
                          (RANDOM)
                        </span>
                      </button>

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

                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={unavailable}
                            onClick={() => onSelectWood(key)}
                            aria-pressed={active}
                            title={
                              !woodSelectorUnlocked
                                ? 'Unlocks after 1 hour of hearth tending'
                                : isEmpty
                                ? `${prof.label} pile empty — restocks +1 log in ${restockLeft}s`
                                : `${prof.label}: ${prof.trait} (${count}/${prof.pileCapacity} in pile${
                                    count < prof.pileCapacity ? `, +1 in ${restockLeft}s` : ', FULL'
                                  })`
                            }
                            className={`${
                              active
                                ? 'wb-btn-active'
                                : unavailable
                                ? 'wb-btn-unavailable cursor-crossed-axes'
                                : 'wb-btn cursor-pointer'
                            } px-2.5 py-1.5 text-[10px] flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                          >
                            {unavailable && <CrossedAxesIcon />}
                            <span>{prof.label}</span>
                            {!woodSelectorUnlocked ? (
                              <span className="font-pixel-readout text-sm leading-none text-[#a38e83]">
                                (1H)
                              </span>
                            ) : (
                              <>
                                <span
                                  className={`font-pixel-readout text-sm leading-none ${
                                    active
                                      ? 'text-[#160a05]'
                                      : isEmpty
                                      ? 'text-[#ff8a70]'
                                      : 'text-[#ffd166]'
                                  }`}
                                >
                                  [{count}/{prof.pileCapacity}]
                                </span>
                                <span
                                  className={`font-pixel-readout text-sm leading-none ${
                                    active ? 'text-[#2b1507]' : 'text-[#c7afa0]'
                                  }`}
                                >
                                  {count < prof.pileCapacity ? `+1 ${restockLeft}s` : prof.trait}
                                </span>
                              </>
                            )}
                          </button>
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

                        return (
                          <button
                            type="button"
                            disabled={unavailable}
                            onClick={() => onSelectWood('coal')}
                            aria-pressed={active}
                            title={
                              !xmasCoalUnlocked
                                ? 'Play on Christmas Day (Dec 25) to unlock Coal pile'
                                : isEmpty
                                ? `Coal pile empty — restocks +1 chunk in ${restockLeft}s`
                                : `Christmas Coal: ${prof.trait} (${count}/${prof.pileCapacity} in pile)`
                            }
                            className={`${
                              active
                                ? 'wb-btn-active'
                                : unavailable
                                ? 'wb-btn-unavailable cursor-crossed-axes'
                                : 'wb-btn-amber cursor-pointer'
                            } px-2.5 py-1.5 text-[10px] flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                          >
                            {unavailable && <CrossedAxesIcon />}
                            <span>XMAS COAL</span>
                            {!xmasCoalUnlocked ? (
                              <span className="font-pixel-readout text-sm leading-none text-[#a38e83]">
                                (DEC 25)
                              </span>
                            ) : (
                              <>
                                <span
                                  className={`font-pixel-readout text-sm leading-none ${
                                    active
                                      ? 'text-[#160a05]'
                                      : isEmpty
                                      ? 'text-[#ff8a70]'
                                      : 'text-[#160a05]'
                                  }`}
                                >
                                  [{count}/{prof.pileCapacity}]
                                </span>
                                <span
                                  className={`font-pixel-readout text-sm leading-none ${
                                    active ? 'text-[#2b1507]' : isEmpty ? 'text-[#c7afa0]' : 'text-[#2b1507]'
                                  }`}
                                >
                                  {count < prof.pileCapacity ? `+1 ${restockLeft}s` : prof.trait}
                                </span>
                              </>
                            )}
                          </button>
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
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={isBurned}
                            onClick={() => onToggleDecor(item.id)}
                            aria-pressed={active}
                            title={
                              isBurned
                                ? `Burned to ash! Takes 5x longer (${careLeft} more care) to respawn.`
                                : `Toggle ${item.label}`
                            }
                            className={`${
                              isBurned
                                ? 'wb-btn-unavailable cursor-crossed-axes text-[#ff8a70]'
                                : active
                                ? 'wb-btn-active cursor-pointer'
                                : 'wb-btn cursor-pointer'
                            } px-2.5 py-1.5 text-[10px] flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                          >
                            {isBurned && <CrossedAxesIcon />}
                            <span>
                              {isBurned
                                ? `ASH // ${item.label} (5x: ${careLeft} CARE)`
                                : `${active ? '[*] ' : '[ ] '}${item.label}`}
                            </span>
                          </button>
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
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => onTossPaper(item.kind)}
                        className="wb-btn px-3 py-1.5 text-[10px] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
                      >
                        <span className="text-[#ffd166]">TOSS</span>
                        <span>{item.label}</span>
                        <span className="font-pixel-readout text-sm leading-none text-[#c7afa0]">
                          ({item.hint})
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {openDrawer === 'stick' && (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {stickOptions.map((item) => {
                        const active = stickTool === item.tool;
                        return (
                          <button
                            key={item.tool}
                            type="button"
                            onClick={() => onSelectStickTool(item.tool)}
                            aria-pressed={active}
                            className={`${
                              active ? 'wb-btn-active' : 'wb-btn'
                            } px-2.5 py-1.5 text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>

                    {stickTool === 'monkey_hand' && (
                      <div className="wb-inset flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
                        <span className="font-pixel text-[10px] text-[#ffd166] whitespace-nowrap">
                          MONKEY HAND
                        </span>
                        <span className="font-pixel-readout text-base leading-none text-[#f4eadb]">
                          DRAG ANY DECOR TO MOVE // HOLD IN FLAMES TO BURN TO ZERO (5x RESPAWN)
                        </span>
                      </div>
                    )}

                    {stickTool !== 'poker' && stickTool !== 'monkey_hand' && (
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
                              ? 'DRAWS ALL HEAT & DARKENS ROOM'
                              : 'HOLD IN FLAMES'}
                          </span>
                          <button
                            type="button"
                            onClick={onResetStickRoast}
                            className="wb-btn px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]"
                          >
                            FRESH
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {openDrawer === 'magic' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {magicOptions.map((item) => {
                        const active = magicTheme === item.theme;
                        return (
                          <button
                            key={item.theme}
                            type="button"
                            onClick={() => onSelectMagicTheme(item.theme)}
                            aria-pressed={active}
                            className={`${
                              active ? 'wb-btn-active' : 'wb-btn'
                            } px-2.5 py-1.5 text-[10px] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                          >
                            <span
                              className="inline-block w-2.5 h-2.5 border border-[#0b0608] shrink-0"
                              style={{ background: THEME_SWATCH[item.theme] }}
                              aria-hidden="true"
                            />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {sparklesUnlocked && (
                      <button
                        type="button"
                        onClick={onToggleSparkles}
                        aria-pressed={sparklesEnabled}
                        className={`${
                          sparklesEnabled ? 'wb-btn-active' : 'wb-btn'
                        } px-2.5 py-1.5 text-[10px] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#ffd166]`}
                      >
                        SPARKLES: {sparklesEnabled ? 'ON' : 'OFF'}
                      </button>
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
                  HEARTHLIGHT.WB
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
