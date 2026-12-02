/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FireplaceCanvas, FireplaceCanvasHandle } from './components/FireplaceCanvas';
import { ControlDock } from './components/ControlDock';
import { ToolRack } from './components/ToolRack';
import { FireplaceAudioEngine } from './fireplace/audioEngine';
import { FireStats } from './fireplace/fireSimulation';
import {
  BagStorage,
  BurnedVisitorsMap,
  CAT_GIFT_META,
  CatGiftId,
  CatGiftInventory,
  computeProgression,
  ConsumableStock,
  ConsumableToolId,
  DecorItemId,
  DecorOffsets,
  DecorRespawnMap,
  FlameTechniqueId,
  getBurnedDecorRespawnCost,
  getInitialUnlockedPileCount,
  getLocalDateKey,
  getStreakTier,
  HearthDecorState,
  isConsumableTool,
  isSmileFood,
  isStockingSeason,
  ITEMS_PER_BAG,
  loadSavedProgress,
  MagicFireTheme,
  MAX_EXTRA_BAGS,
  PaperKind,
  PinnedVisitorsMap,
  REGULAR_CONSUMABLE_IDS,
  REGULAR_WOOD_TYPE_IDS,
  SavedProgress,
  saveProgress,
  SmileFoodId,
  SMILES_FOR_GILDED_TOOLS,
  SMILES_FOR_GRAND_MANTEL,
  SMILES_TO_UNLOCK_EXTRA_BAGS,
  STARTING_STOCK_PER_ITEM,
  StickToolKind,
  STORABLE_ITEM_IDS,
  StorableItemId,
  UNLOCK_CATALOG,
  UnlockCategory,
  UnlockDefinition,
  VisitorId,
  WOOD_PROFILES,
  WOOD_SELECTOR_UNLOCK_SEC,
  WOOD_TYPE_IDS,
  WoodChoice,
  WoodPileStock,
  WoodRestockProgress,
} from './fireplace/progression';
import { FLAME_TECHNIQUE_IDS } from './fireplace/proceduralFlames';

function buildInitialDecorState(
  unlockedIds: string[],
  savedDecor: Partial<HearthDecorState> | undefined,
  respawnMap: DecorRespawnMap,
  careScore: number
): HearthDecorState {
  const set = new Set(unlockedIds);
  const resolve = (id: DecorItemId, unlockKey: string): boolean => {
    if (!set.has(unlockKey)) return false;
    const respawnAt = respawnMap[id];
    if (respawnAt !== undefined && careScore < respawnAt) return false;
    if (savedDecor && typeof savedDecor[id] === 'boolean') {
      return savedDecor[id] as boolean;
    }
    return true;
  };

  return {
    garland: resolve('garland', 'decor_garland'),
    stocking_left: resolve('stocking_left', 'decor_stocking_left'),
    stocking_right: resolve('stocking_right', 'decor_stocking_right'),
    candle_left: resolve('candle_left', 'decor_candle_left'),
    candle_right: resolve('candle_right', 'decor_candle_right'),
    lights: resolve('lights', 'decor_lights'),
    pumpkin: resolve('pumpkin', 'decor_pumpkin'),
    tinsel: resolve('tinsel', 'decor_tinsel'),
    potion_red: resolve('potion_red', 'decor_potion_red'),
    potion_blue: resolve('potion_blue', 'decor_potion_blue'),
  };
}

interface WoodPileState {
  stock: WoodPileStock;
  restockSec: WoodRestockProgress;
}

export default function App() {
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const initialSave = useMemo(() => loadSavedProgress(), []);
  const initialProgression = useMemo(
    () => computeProgression(initialSave.careScore),
    [initialSave.careScore]
  );

  const audioEngine = useMemo(() => new FireplaceAudioEngine(), []);
  const canvasHandleRef = useRef<FireplaceCanvasHandle | null>(null);

  const [stats, setStats] = useState<FireStats>({
    fuel: 0.64,
    logCount: 7,
    liveHeat: 0.64,
    crackleMult: 1.0,
    careScore: initialSave.careScore,
    roastLevel: 0,
    fireLit: true,
    oneRingPower: 0,
  });
  const [speed, setSpeed] = useState<number>(prefersReducedMotion ? 0.55 : 1.0);
  const [fireLit, setFireLit] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.72);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [manuallyHidden, setManuallyHidden] = useState<boolean>(false);
  const [woodPulse, setWoodPulse] = useState<boolean>(false);

  // Persisted progression, wood piles, and individual decor state
  const [playTimeSec, setPlayTimeSec] = useState<number>(initialSave.playTimeSec);
  const [xmasCoalUnlocked, setXmasCoalUnlocked] = useState<boolean>(
    () => initialSave.xmasCoalUnlocked || isStockingSeason()
  );
  const [selectedWood, setSelectedWood] = useState<WoodChoice>(initialSave.selectedWood);
  const [woodPiles, setWoodPiles] = useState<WoodPileState>(() => ({
    stock: initialSave.woodStock,
    restockSec: initialSave.woodRestockSec,
  }));
  const [decorOffsets, setDecorOffsets] = useState<DecorOffsets>(initialSave.decorOffsets);
  const [decorRespawnAtCare, setDecorRespawnAtCare] = useState<DecorRespawnMap>(
    initialSave.decorRespawnAtCare
  );
  const [decorState, setDecorState] = useState<HearthDecorState>(() =>
    buildInitialDecorState(
      initialProgression.unlockedIds,
      initialSave.decorState,
      initialSave.decorRespawnAtCare,
      initialSave.careScore
    )
  );
  const [magicTheme, setMagicTheme] = useState<MagicFireTheme>(initialSave.magicTheme);
  const [flameTechnique, setFlameTechnique] = useState<FlameTechniqueId>(
    initialSave.flameTechnique
  );
  const [sparklesEnabled, setSparklesEnabled] = useState<boolean>(initialSave.sparklesEnabled);
  const [lastVisitorSpawnMs, setLastVisitorSpawnMs] = useState<number>(initialSave.lastVisitorSpawnMs);
  const [pinnedVisitors, setPinnedVisitors] = useState<PinnedVisitorsMap>(initialSave.pinnedVisitors);
  const [burnedVisitorsByDate, setBurnedVisitorsByDate] = useState<BurnedVisitorsMap>(
    initialSave.burnedVisitorsByDate
  );
  const [stickTool, setStickTool] = useState<StickToolKind>('poker');
  const [toolRackOpen, setToolRackOpen] = useState<boolean>(false);
  const [toolStock, setToolStock] = useState<ConsumableStock>(initialSave.toolStock);
  const [sackStorage, setSackStorage] = useState<BagStorage>(initialSave.sackStorage);
  const [seededConsumables, setSeededConsumables] = useState<
    Partial<Record<ConsumableToolId, boolean>>
  >(initialSave.seededConsumables);
  const [everFoundOneRing, setEverFoundOneRing] = useState<boolean>(initialSave.everFoundOneRing);
  const [extraBags, setExtraBags] = useState<number>(initialSave.extraBags);
  const [smileCount, setSmileCount] = useState<number>(initialSave.smileCount);
  const [catFavor, setCatFavor] = useState<number>(initialSave.catFavor);
  const [catGifts, setCatGifts] = useState<CatGiftInventory>(initialSave.catGifts);
  const [roastStreak, setRoastStreak] = useState<number>(initialSave.roastStreak);
  const [bestRoastStreak, setBestRoastStreak] = useState<number>(initialSave.bestRoastStreak);
  const [doubleDropUntilMs, setDoubleDropUntilMs] = useState<number>(initialSave.doubleDropUntilMs);
  const [doubleDropSecLeft, setDoubleDropSecLeft] = useState<number>(() =>
    Math.max(0, Math.ceil((initialSave.doubleDropUntilMs - Date.now()) / 1000))
  );
  const [openDrawer, setOpenDrawer] = useState<UnlockCategory | null>(null);
  const [unseenCategories, setUnseenCategories] = useState<Record<UnlockCategory, boolean>>({
    flame: false,
    wood: false,
    decor: false,
    kindling: false,
    stick: false,
    magic: false,
  });
  const [recentUnlock, setRecentUnlock] = useState<UnlockDefinition | null>(null);

  const progression = useMemo(() => computeProgression(stats.careScore), [stats.careScore]);

  const dockHoveredRef = useRef<boolean>(false);
  const rackHoveredRef = useRef<boolean>(false);
  const openDrawerRef = useRef<UnlockCategory | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const rackCloseTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const hasAutoUnlockedRef = useRef<boolean>(false);
  const knownUnlockedRef = useRef<Set<string>>(new Set(initialProgression.unlockedIds));
  const lastSavedCareRef = useRef<number>(initialSave.careScore);
  const lastSavedPlaySecRef = useRef<number>(initialSave.playTimeSec);
  const woodUnlockedRef = useRef<boolean>(initialSave.playTimeSec >= WOOD_SELECTOR_UNLOCK_SEC);
  const xmasCoalUnlockedRef = useRef<boolean>(initialSave.xmasCoalUnlocked || isStockingSeason());
  const seededConsumablesRef = useRef<Partial<Record<ConsumableToolId, boolean>>>(
    initialSave.seededConsumables
  );
  const toolStockRef = useRef<ConsumableStock>(initialSave.toolStock);
  const sackStorageRef = useRef<BagStorage>(initialSave.sackStorage);
  const extraBagsRef = useRef<number>(initialSave.extraBags);
  const smileCountRef = useRef<number>(initialSave.smileCount);
  const roastStreakRef = useRef<number>(initialSave.roastStreak);
  const catGiftsRef = useRef<CatGiftInventory>(initialSave.catGifts);
  const doubleDropUntilMsRef = useRef<number>(initialSave.doubleDropUntilMs);

  const saveSnapshotRef = useRef<SavedProgress>({
    v: 2,
    careScore: initialSave.careScore,
    playTimeSec: initialSave.playTimeSec,
    selectedWood: initialSave.selectedWood,
    xmasCoalUnlocked: initialSave.xmasCoalUnlocked || isStockingSeason(),
    woodStock: initialSave.woodStock,
    woodRestockSec: initialSave.woodRestockSec,
    savedAtMs: Date.now(),
    magicTheme: initialSave.magicTheme,
    sparklesEnabled: initialSave.sparklesEnabled,
    decorState,
    decorOffsets,
    decorRespawnAtCare,
    lastVisitorSpawnMs: initialSave.lastVisitorSpawnMs,
    pinnedVisitors: initialSave.pinnedVisitors,
    burnedVisitorsByDate: initialSave.burnedVisitorsByDate,
    toolStock: initialSave.toolStock,
    sackStorage: initialSave.sackStorage,
    seededConsumables: initialSave.seededConsumables,
    everFoundOneRing: initialSave.everFoundOneRing,
    extraBags: initialSave.extraBags,
    smileCount: initialSave.smileCount,
    flameTechnique: initialSave.flameTechnique,
    catFavor: initialSave.catFavor,
    catGifts: initialSave.catGifts,
    roastStreak: initialSave.roastStreak,
    bestRoastStreak: initialSave.bestRoastStreak,
    doubleDropUntilMs: initialSave.doubleDropUntilMs,
  });

  openDrawerRef.current = openDrawer;
  woodUnlockedRef.current = playTimeSec >= WOOD_SELECTOR_UNLOCK_SEC;
  xmasCoalUnlockedRef.current = xmasCoalUnlocked;
  seededConsumablesRef.current = seededConsumables;
  toolStockRef.current = toolStock;
  sackStorageRef.current = sackStorage;
  extraBagsRef.current = extraBags;
  smileCountRef.current = smileCount;
  roastStreakRef.current = roastStreak;
  catGiftsRef.current = catGifts;
  doubleDropUntilMsRef.current = doubleDropUntilMs;
  saveSnapshotRef.current = {
    v: 2,
    careScore: stats.careScore,
    playTimeSec,
    selectedWood,
    xmasCoalUnlocked,
    woodStock: woodPiles.stock,
    woodRestockSec: woodPiles.restockSec,
    savedAtMs: Date.now(),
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
    smileCount,
    flameTechnique,
    catFavor,
    catGifts,
    roastStreak,
    bestRoastStreak,
    doubleDropUntilMs,
  };

  const persistNow = useCallback((override?: Partial<SavedProgress>) => {
    const next: SavedProgress = {
      ...saveSnapshotRef.current,
      ...override,
      savedAtMs: Date.now(),
      v: 2,
    };
    saveSnapshotRef.current = next;
    lastSavedCareRef.current = next.careScore;
    lastSavedPlaySecRef.current = next.playTimeSec;
    saveProgress(next);
  }, []);

  // Clean up audio engine & timers on unmount, and flush safe progress save on page hide/unload
  useEffect(() => {
    const handleFlush = () => {
      saveProgress({ ...saveSnapshotRef.current, savedAtMs: Date.now() });
    };
    const handleVisibility = () => {
      if (document.hidden) handleFlush();
    };
    window.addEventListener('beforeunload', handleFlush);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      handleFlush();
      window.removeEventListener('beforeunload', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibility);
      audioEngine.dispose();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      if (rackCloseTimerRef.current !== null) window.clearTimeout(rackCloseTimerRef.current);
    };
  }, [audioEngine]);

  // 1-second hearth clock: tracks 1-hour wood unlock, Xmas coal unlock, and over-time wood pile restocking
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;

      let justUnlockedRegular = false;
      let justUnlockedCoal = false;

      setPlayTimeSec((prev) => {
        const next = prev + 1;
        if (prev < WOOD_SELECTOR_UNLOCK_SEC && next >= WOOD_SELECTOR_UNLOCK_SEC) {
          justUnlockedRegular = true;
          woodUnlockedRef.current = true;
          audioEngine.playUnlockFanfare();
          setUnseenCategories((u) => (openDrawerRef.current === 'wood' ? u : { ...u, wood: true }));
        }
        if (next - lastSavedPlaySecRef.current >= 15) {
          persistNow({ playTimeSec: next });
        }
        return next;
      });

      if (isStockingSeason() && !xmasCoalUnlockedRef.current) {
        justUnlockedCoal = true;
        xmasCoalUnlockedRef.current = true;
        setXmasCoalUnlocked(true);
        audioEngine.playUnlockFanfare();
        setUnseenCategories((u) => (openDrawerRef.current === 'wood' ? u : { ...u, wood: true }));
      }

      // Restock unlocked wood piles over time (+1 log per restockIntervalSec up to pileCapacity)
      setWoodPiles((prev) => {
        const nextStock = { ...prev.stock };
        const nextRestock = { ...prev.restockSec };
        let changed = false;

        if (justUnlockedRegular) {
          for (const id of REGULAR_WOOD_TYPE_IDS) {
            if (nextStock[id] === 0) {
              nextStock[id] = getInitialUnlockedPileCount(id);
              nextRestock[id] = 0;
              changed = true;
            }
          }
        }
        if (justUnlockedCoal && nextStock.coal === 0) {
          nextStock.coal = getInitialUnlockedPileCount('coal');
          nextRestock.coal = 0;
          changed = true;
        }

        for (const id of WOOD_TYPE_IDS) {
          const unlocked = id === 'coal' ? xmasCoalUnlockedRef.current : woodUnlockedRef.current;
          if (!unlocked) continue;
          const prof = WOOD_PROFILES[id];
          if (nextStock[id] < prof.pileCapacity) {
            const nextSec = nextRestock[id] + 1;
            if (nextSec >= prof.restockIntervalSec) {
              nextStock[id] = Math.min(prof.pileCapacity, nextStock[id] + 1);
              nextRestock[id] = nextStock[id] >= prof.pileCapacity ? 0 : nextSec - prof.restockIntervalSec;
            } else {
              nextRestock[id] = nextSec;
            }
            changed = true;
          }
        }

        return changed ? { stock: nextStock, restockSec: nextRestock } : prev;
      });

      // Keep Double-Drop Charm countdown ticking cleanly
      const charmSec = Math.max(0, Math.ceil((doubleDropUntilMsRef.current - Date.now()) / 1000));
      setDoubleDropSecLeft((prev) => (prev === charmSec ? prev : charmSec));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [audioEngine, persistNow]);

  // Persist meaningful UI preference, stock, cat favor, streak, and visitor changes cleanly
  useEffect(() => {
    persistNow();
  }, [
    selectedWood,
    woodPiles.stock,
    magicTheme,
    sparklesEnabled,
    decorState,
    decorOffsets,
    decorRespawnAtCare,
    xmasCoalUnlocked,
    lastVisitorSpawnMs,
    pinnedVisitors,
    burnedVisitorsByDate,
    toolStock,
    sackStorage,
    seededConsumables,
    everFoundOneRing,
    extraBags,
    smileCount,
    flameTechnique,
    catFavor,
    catGifts,
    roastStreak,
    bestRoastStreak,
    doubleDropUntilMs,
    persistNow,
  ]);

  // Auto-respawn burned decorations once the 5x care threshold has been earned
  useEffect(() => {
    const entries = Object.entries(decorRespawnAtCare) as Array<[DecorItemId, number | undefined]>;
    const ready: DecorItemId[] = [];
    for (const [id, targetCare] of entries) {
      if (typeof targetCare === 'number' && stats.careScore >= targetCare) {
        ready.push(id);
      }
    }
    if (ready.length === 0) return;

    setDecorRespawnAtCare((prev) => {
      const next = { ...prev };
      for (const id of ready) {
        delete next[id];
      }
      return next;
    });
    setDecorState((prev) => {
      const next = { ...prev };
      for (const id of ready) {
        next[id] = true;
      }
      return next;
    });
    audioEngine.playUnlockFanfare();
  }, [stats.careScore, decorRespawnAtCare, audioEngine]);

  // Detect newly earned unlocks, auto-place each separate seasonal decor item, and play 8-bit unlock fanfare
  useEffect(() => {
    if (stats.careScore - lastSavedCareRef.current >= 1.5) {
      persistNow({ careScore: stats.careScore });
    }

    const newlyUnlocked: UnlockDefinition[] = [];
    for (const id of progression.unlockedIds) {
      if (!knownUnlockedRef.current.has(id)) {
        knownUnlockedRef.current.add(id);
        const def = UNLOCK_CATALOG.find((item) => item.id === id);
        if (def) newlyUnlocked.push(def);
      }
    }

    if (newlyUnlocked.length === 0) return;

    persistNow({ careScore: stats.careScore });

    const latest = newlyUnlocked[newlyUnlocked.length - 1];
    setRecentUnlock(latest);
    setControlsVisible(true);
    audioEngine.playUnlockFanfare();

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setRecentUnlock(null);
    }, 7500);

    // Mark unlocked categories as unseen (unless that drawer is already open)
    setUnseenCategories((prev) => {
      const next = { ...prev };
      for (const item of newlyUnlocked) {
        if (openDrawerRef.current !== item.category) {
          next[item.category] = true;
        }
      }
      return next;
    });

    // Automatically reveal each newly unlocked individual decoration on the fireplace
    const decorUnlocks = newlyUnlocked.filter((u): u is UnlockDefinition & { decorId: DecorItemId } =>
      Boolean(u.decorId)
    );
    if (decorUnlocks.length > 0) {
      setDecorState((prev) => {
        const next = { ...prev };
        for (const item of decorUnlocks) {
          next[item.decorId] = true;
        }
        return next;
      });
    }

    // Grant starting stock of each newly unlocked consumable stick ONCE (never re-granted after burning)
    const STICK_UNLOCK_TO_CONSUMABLE: Partial<Record<string, ConsumableToolId>> = {
      stick_marshmallow: 'marshmallow',
      stick_wiener: 'wiener',
      stick_smores: 'smores',
      stick_chestnut: 'chestnut',
      stick_apple: 'apple',
      stick_bannock: 'bannock',
      stick_rat: 'rat',
      stick_voodoo: 'voodoo',
    };
    const toSeed: ConsumableToolId[] = [];
    for (const item of newlyUnlocked) {
      const kind = STICK_UNLOCK_TO_CONSUMABLE[item.id];
      if (kind && !seededConsumablesRef.current[kind]) {
        toSeed.push(kind);
      }
    }
    if (toSeed.length > 0) {
      setSeededConsumables((prev) => {
        const next = { ...prev };
        for (const kind of toSeed) next[kind] = true;
        return next;
      });
      setToolStock((prev) => {
        const next = { ...prev };
        for (const kind of toSeed) {
          next[kind] = Math.max(STARTING_STOCK_PER_ITEM, next[kind]);
        }
        return next;
      });
    }
  }, [progression.unlockedIds, stats.careScore, audioEngine, persistNow]);

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    setControlsVisible(true);
    hideTimerRef.current = window.setTimeout(() => {
      if (!dockHoveredRef.current && !rackHoveredRef.current) {
        setControlsVisible(false);
        setOpenDrawer(null);
        setToolRackOpen(false);
        setManuallyHidden(true);
      }
    }, 3800);
  }, []);

  // Show controls on pointer movement and gently auto-fade during idle ambiance
  useEffect(() => {
    scheduleAutoHide();

    const handlePointerMove = () => {
      scheduleAutoHide();
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('touchstart', handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('touchstart', handlePointerMove);
    };
  }, [scheduleAutoHide]);

  // Keep fullscreen state synced with browser changes
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Unlock realistic crackling fire sound smoothly on the user's first interaction
  const ensureAudioUnlockedOnFirstGesture = useCallback(async () => {
    if (hasAutoUnlockedRef.current) return;
    hasAutoUnlockedRef.current = true;
    audioEngine.setVolume(volume);
    const active = await audioEngine.setEnabled(true);
    setSoundEnabled(active);
  }, [audioEngine, volume]);

  const handleAddWood = useCallback(() => {
    if (selectedWood !== 'mixed' && woodPiles.stock[selectedWood] <= 0) {
      return;
    }

    void ensureAudioUnlockedOnFirstGesture();
    if (selectedWood !== 'mixed') {
      setWoodPiles((prev) => {
        const cur = prev.stock[selectedWood];
        if (cur <= 0) return prev;
        return {
          stock: { ...prev.stock, [selectedWood]: cur - 1 },
          restockSec: prev.restockSec,
        };
      });
    }

    canvasHandleRef.current?.addWood();
    scheduleAutoHide();

    setWoodPulse(true);
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setWoodPulse(false);
    }, 180);
  }, [ensureAudioUnlockedOnFirstGesture, scheduleAutoHide, selectedWood, woodPiles.stock]);

  const handleToggleFireLit = useCallback(() => {
    void ensureAudioUnlockedOnFirstGesture();
    setFireLit((prev) => {
      const next = !prev;
      audioEngine.playFireToggle(next);
      return next;
    });
    scheduleAutoHide();
  }, [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]);

  const handleSelectWood = useCallback(
    (choice: WoodChoice) => {
      if (choice === 'coal' && (!xmasCoalUnlocked || woodPiles.stock.coal <= 0)) return;
      if (
        choice !== 'mixed' &&
        choice !== 'coal' &&
        (playTimeSec < WOOD_SELECTOR_UNLOCK_SEC || woodPiles.stock[choice] <= 0)
      ) {
        return;
      }
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setSelectedWood(choice);
      scheduleAutoHide();
    },
    [
      audioEngine,
      ensureAudioUnlockedOnFirstGesture,
      playTimeSec,
      scheduleAutoHide,
      woodPiles.stock,
      xmasCoalUnlocked,
    ]
  );

  const handleSpeedChange = useCallback(
    (nextSpeed: number) => {
      const clamped = Math.round(Math.max(0.25, Math.min(2.5, nextSpeed)) * 20) / 20;
      setSpeed(clamped);
      scheduleAutoHide();
    },
    [scheduleAutoHide]
  );

  const handleToggleSound = useCallback(async () => {
    hasAutoUnlockedRef.current = true;
    const next = !soundEnabled;
    audioEngine.setVolume(volume);
    const active = await audioEngine.setEnabled(next);
    setSoundEnabled(active);
    if (active) audioEngine.playUiTick();
    scheduleAutoHide();
  }, [audioEngine, soundEnabled, volume, scheduleAutoHide]);

  const handleVolumeChange = useCallback(
    (nextVol: number) => {
      setVolume(nextVol);
      audioEngine.setVolume(nextVol);
      if (!soundEnabled && nextVol > 0) {
        hasAutoUnlockedRef.current = true;
        void audioEngine.setEnabled(true).then((active) => setSoundEnabled(active));
      }
      scheduleAutoHide();
    },
    [audioEngine, soundEnabled, scheduleAutoHide]
  );

  const handleToggleFullscreen = useCallback(() => {
    audioEngine.playUiTick();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
    scheduleAutoHide();
  }, [audioEngine, scheduleAutoHide]);

  const handleToggleHide = useCallback(() => {
    audioEngine.playUiTick();
    setManuallyHidden((prev) => {
      const next = !prev;
      if (next) {
        setOpenDrawer(null);
      }
      scheduleAutoHide();
      return next;
    });
  }, [audioEngine, scheduleAutoHide]);

  const handleHoverOpenMenu = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    setManuallyHidden(false);
    setControlsVisible(true);
    scheduleAutoHide();
  }, [scheduleAutoHide]);

  const handleDockHoverChange = useCallback(
    (hovered: boolean) => {
      dockHoveredRef.current = hovered;
      if (hovered) {
        if (hideTimerRef.current !== null) {
          window.clearTimeout(hideTimerRef.current);
        }
        setControlsVisible(true);
      } else {
        scheduleAutoHide();
      }
    },
    [scheduleAutoHide]
  );

  const handleToolRackHoverChange = useCallback(
    (hovered: boolean) => {
      rackHoveredRef.current = hovered;
      if (rackCloseTimerRef.current !== null) {
        window.clearTimeout(rackCloseTimerRef.current);
        rackCloseTimerRef.current = null;
      }
      if (hovered) {
        if (hideTimerRef.current !== null) {
          window.clearTimeout(hideTimerRef.current);
        }
        setControlsVisible(true);
      } else {
        rackCloseTimerRef.current = window.setTimeout(() => {
          if (!rackHoveredRef.current) {
            setToolRackOpen(false);
          }
        }, 1100);
        scheduleAutoHide();
      }
    },
    [scheduleAutoHide]
  );

  const handleToolRackHoverOpen = useCallback(() => {
    setControlsVisible(true);
    setToolRackOpen((prev) => {
      if (prev) return prev;
      audioEngine.playRackSlide(true);
      return true;
    });
  }, [audioEngine]);

  const handleToggleDrawer = useCallback(
    (cat: UnlockCategory) => {
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setOpenDrawer((prev) => (prev === cat ? null : cat));
      setUnseenCategories((prev) => (prev[cat] ? { ...prev, [cat]: false } : prev));
      setManuallyHidden(false);
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]
  );

  const handleCloseDrawer = useCallback(() => {
    audioEngine.playUiTick();
    setOpenDrawer(null);
    scheduleAutoHide();
  }, [audioEngine, scheduleAutoHide]);

  const handleToggleDecor = useCallback(
    (id: DecorItemId) => {
      const respawnAt = decorRespawnAtCare[id];
      if (respawnAt !== undefined && stats.careScore < respawnAt) {
        return;
      }
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setDecorState((prev) => ({ ...prev, [id]: !prev[id] }));
      scheduleAutoHide();
    },
    [audioEngine, decorRespawnAtCare, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide, stats.careScore]
  );

  const handleDecorBurned = useCallback(
    (id: DecorItemId) => {
      const respawnTarget = saveSnapshotRef.current.careScore + getBurnedDecorRespawnCost(id);
      audioEngine.playDecorBurnComplete();
      setDecorState((prev) => ({ ...prev, [id]: false }));
      setDecorOffsets((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setDecorRespawnAtCare((prev) => ({
        ...prev,
        [id]: Math.round(respawnTarget * 10) / 10,
      }));
    },
    [audioEngine]
  );

  const handleResetDecorPositions = useCallback(() => {
    audioEngine.playUiTick();
    setDecorOffsets({});
    scheduleAutoHide();
  }, [audioEngine, scheduleAutoHide]);

  const handleVisitorSpawned = useCallback((ts: number) => {
    setLastVisitorSpawnMs(ts);
  }, []);

  const handlePinnedVisitorsChange = useCallback((pinned: PinnedVisitorsMap) => {
    setPinnedVisitors(pinned);
  }, []);

  const handleVisitorBurned = useCallback((id: VisitorId) => {
    const today = getLocalDateKey();
    setBurnedVisitorsByDate((prev) => ({
      ...prev,
      [id]: today,
    }));
    setPinnedVisitors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const handleTossPaper = useCallback(
    (kind: PaperKind) => {
      void ensureAudioUnlockedOnFirstGesture();
      canvasHandleRef.current?.tossPaper(kind);
      scheduleAutoHide();
    },
    [ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]
  );

  const handleToggleToolRack = useCallback(() => {
    setToolRackOpen((prev) => {
      const next = !prev;
      void ensureAudioUnlockedOnFirstGesture().then(() => {
        audioEngine.playRackSlide(next);
      });
      return next;
    });
    scheduleAutoHide();
  }, [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]);

  const activeBagCount =
    (decorState.stocking_left ? 1 : 0) + (decorState.stocking_right ? 1 : 0) + extraBags;
  const maxBagCapacity = activeBagCount * ITEMS_PER_BAG;

  const sackItemCount = useMemo(
    () => STORABLE_ITEM_IDS.reduce((sum, id) => sum + (sackStorage[id] || 0), 0),
    [sackStorage]
  );

  const handleSelectStickTool = useCallback(
    (tool: StickToolKind) => {
      if (isConsumableTool(tool)) {
        const onStick = toolStock[tool] || 0;
        const inBag = sackStorage[tool] || 0;
        if (onStick <= 0 && inBag <= 0) {
          return;
        }
        // Automatically pull 1 item from bag/stocking onto the stick if stick is empty!
        if (onStick <= 0 && inBag > 0) {
          setSackStorage((prev) => ({
            ...prev,
            [tool]: Math.max(0, (prev[tool] || 0) - 1),
          }));
          setToolStock((prev) => ({
            ...prev,
            [tool]: (prev[tool] || 0) + 1,
          }));
        }
      }
      setStickTool(tool);
      scheduleAutoHide();
      void ensureAudioUnlockedOnFirstGesture().then(() => {
        audioEngine.playToolEquip(tool);
      });
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, sackStorage, scheduleAutoHide, toolStock]
  );

  const showBannerToast = useCallback((def: UnlockDefinition, durationMs = 7500) => {
    setRecentUnlock(def);
    setControlsVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setRecentUnlock(null);
    }, durationMs);
  }, []);

  const handleToolBurned = useCallback((tool: ConsumableToolId) => {
    // Burning a smile food resets the active roasting streak!
    if (isSmileFood(tool) && roastStreakRef.current > 0) {
      roastStreakRef.current = 0;
      setRoastStreak(0);
    }

    const remainingOnStick = Math.max(0, (toolStockRef.current[tool] || 0) - 1);
    if (remainingOnStick === 0 && (sackStorageRef.current[tool] || 0) > 0) {
      setSackStorage((prev) => ({
        ...prev,
        [tool]: Math.max(0, (prev[tool] || 0) - 1),
      }));
      setToolStock((prev) => ({ ...prev, [tool]: 1 }));
    } else {
      setToolStock((prev) => ({
        ...prev,
        [tool]: Math.max(0, (prev[tool] || 0) - 1),
      }));
      if (remainingOnStick === 0) {
        setStickTool((cur) => (cur === tool ? 'poker' : cur));
      }
    }
  }, []);

  // Pulling back a perfectly cooked smile food builds Roasting Streak, earns +1 smile (20/35/50 milestones), and consumes 1 item!
  const handlePerfectCook = useCallback(
    (food: SmileFoodId) => {
      const prevSmiles = smileCountRef.current;
      const nextSmiles = prevSmiles + 1;
      smileCountRef.current = nextSmiles;
      setSmileCount(nextSmiles);

      const nextStreak = roastStreakRef.current + 1;
      roastStreakRef.current = nextStreak;
      setRoastStreak(nextStreak);
      setBestRoastStreak((prev) => Math.max(prev, nextStreak));

      const tier = getStreakTier(nextStreak);
      if (tier.careBonus > 0) {
        canvasHandleRef.current?.addCareBonus(tier.careBonus);
      }

      if (prevSmiles < SMILES_TO_UNLOCK_EXTRA_BAGS && nextSmiles >= SMILES_TO_UNLOCK_EXTRA_BAGS) {
        audioEngine.playUnlockFanfare();
        showBannerToast(
          {
            id: 'bags_3_16_unlocked',
            careRequired: 0,
            category: 'stick',
            label: 'Bags & Stockings 3–16 Unlocked!',
            shortLabel: 'BAGS 3–16',
            description:
              '20 smiles earned! Catch Dubbi house-elf drops to hang up to 16 hearth bags (64 items).',
          },
          8000
        );
        setUnseenCategories((u) => (openDrawerRef.current === 'stick' ? u : { ...u, stick: true }));
      } else if (prevSmiles < SMILES_FOR_GILDED_TOOLS && nextSmiles >= SMILES_FOR_GILDED_TOOLS) {
        audioEngine.playUnlockFanfare();
        showBannerToast(
          {
            id: 'gilded_tools_unlocked',
            careRequired: 0,
            category: 'stick',
            label: 'Gilded Wrought-Iron Tools!',
            shortLabel: 'GILDED',
            description:
              '35 smiles earned! Your Fire Poker, Pointy Stick, and Tool Rack gleam with golden filigree.',
          },
          8000
        );
      } else if (prevSmiles < SMILES_FOR_GRAND_MANTEL && nextSmiles >= SMILES_FOR_GRAND_MANTEL) {
        audioEngine.playUnlockFanfare();
        showBannerToast(
          {
            id: 'grand_mantel_unlocked',
            careRequired: 0,
            category: 'decor',
            label: 'Grand Hearth Mantel Unlocked!',
            shortLabel: 'GRAND MANTEL',
            description:
              '50 smiles earned! Ornate golden lintel crest & twin gilded candelabra crown your fireplace.',
          },
          8500
        );
      }

      // Consume 1 of the perfectly roasted food item; auto-pull from bag if stocked
      const remainingOnStick = Math.max(0, (toolStockRef.current[food] || 0) - 1);
      if (remainingOnStick === 0 && (sackStorageRef.current[food] || 0) > 0) {
        setSackStorage((prev) => ({
          ...prev,
          [food]: Math.max(0, (prev[food] || 0) - 1),
        }));
        setToolStock((prev) => ({ ...prev, [food]: 1 }));
      } else {
        setToolStock((prev) => ({
          ...prev,
          [food]: Math.max(0, (prev[food] || 0) - 1),
        }));
        if (remainingOnStick === 0) {
          setStickTool((cur) => (cur === food ? 'poker' : cur));
        }
      }
    },
    [audioEngine, showBannerToast]
  );

  const handleDropStashed = useCallback(
    (kind: StorableItemId, triagedOut?: StorableItemId) => {
      if (kind === 'coal') {
        if (!xmasCoalUnlockedRef.current) {
          xmasCoalUnlockedRef.current = true;
          setXmasCoalUnlocked(true);
        }
        const curTotal = STORABLE_ITEM_IDS.reduce((s, id) => s + (sackStorageRef.current[id] || 0), 0);
        if (triagedOut && (sackStorageRef.current[triagedOut] || 0) > 0) {
          setSackStorage((prev) => ({
            ...prev,
            [triagedOut]: Math.max(0, (prev[triagedOut] || 0) - 1),
            coal: (prev.coal || 0) + 1,
          }));
        } else if (curTotal < maxBagCapacity) {
          setSackStorage((prev) => ({ ...prev, coal: (prev.coal || 0) + 1 }));
        } else {
          setWoodPiles((prev) => ({
            ...prev,
            stock: {
              ...prev.stock,
              coal: Math.min(WOOD_PROFILES.coal.pileCapacity, (prev.stock.coal || 0) + 1),
            },
          }));
        }
        return;
      }

      // Pointy sticks are restocked by adding drops to bags/stockings; Full-Bag Auto-Triage swaps rarer drops when full!
      if ((toolStockRef.current[kind] || 0) <= 0) {
        setToolStock((prev) => ({ ...prev, [kind]: (prev[kind] || 0) + 1 }));
      } else {
        setSackStorage((prev) => {
          const curTotal = STORABLE_ITEM_IDS.reduce((s, id) => s + (prev[id] || 0), 0);
          if (curTotal < maxBagCapacity) {
            return { ...prev, [kind]: (prev[kind] || 0) + 1 };
          }
          if (triagedOut && (prev[triagedOut] || 0) > 0) {
            return {
              ...prev,
              [triagedOut]: Math.max(0, (prev[triagedOut] || 0) - 1),
              [kind]: (prev[kind] || 0) + 1,
            };
          }
          return prev;
        });
      }
      if (kind === 'one_ring') {
        setEverFoundOneRing(true);
        audioEngine.playUnlockFanfare();
        setUnseenCategories((u) => (openDrawerRef.current === 'stick' ? u : { ...u, stick: true }));
      }
    },
    [audioEngine, maxBagCapacity]
  );

  // Cat Favor, Rare Gifts, Spring Toy, and Rat-on-Stick feeding handlers
  const handleCatFavorGain = useCallback((delta: number) => {
    if (delta <= 0) return;
    setCatFavor((prev) => Math.round((prev + delta) * 10) / 10);
  }, []);

  const handleCatGiftReceived = useCallback(
    (gift: CatGiftId) => {
      setCatGifts((prev) => ({
        ...prev,
        [gift]: (prev[gift] || 0) + 1,
      }));
      const meta = CAT_GIFT_META[gift];
      showBannerToast(
        {
          id: `cat_gift_${gift}_${Date.now()}`,
          careRequired: 0,
          category: 'stick',
          label: `Cat Gift: ${meta.label}!`,
          shortLabel: meta.shortLabel,
          description: meta.description,
        },
        7500
      );
      setUnseenCategories((u) => (openDrawerRef.current === 'stick' ? u : { ...u, stick: true }));
    },
    [showBannerToast]
  );

  const handleFeedCatStickRat = useCallback(() => {
    const remainingOnStick = Math.max(0, (toolStockRef.current.rat || 0) - 1);
    if (remainingOnStick === 0 && (sackStorageRef.current.rat || 0) > 0) {
      setSackStorage((prev) => ({
        ...prev,
        rat: Math.max(0, (prev.rat || 0) - 1),
      }));
      setToolStock((prev) => ({ ...prev, rat: 1 }));
    } else {
      setToolStock((prev) => ({
        ...prev,
        rat: Math.max(0, (prev.rat || 0) - 1),
      }));
      if (remainingOnStick === 0) {
        setStickTool((cur) => (cur === 'rat' ? 'poker' : cur));
      }
    }
  }, []);

  const handleTossCatSpring = useCallback(() => {
    void ensureAudioUnlockedOnFirstGesture();
    canvasHandleRef.current?.tossCatSpring();
    scheduleAutoHide();
  }, [ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]);

  const handleUseCatGift = useCallback(
    (gift: CatGiftId) => {
      if ((catGiftsRef.current[gift] || 0) <= 0) return;
      void ensureAudioUnlockedOnFirstGesture();

      if (gift === 'goblin_lure') {
        const summoned = canvasHandleRef.current?.triggerGoblinLure();
        if (!summoned) {
          showBannerToast(
            {
              id: `goblin_busy_${Date.now()}`,
              careRequired: 0,
              category: 'stick',
              label: 'Rolf Is Already Here!',
              shortLabel: 'ROLF BUSY',
              description: 'Rolf the Goblin is already active, pinned, or burned today. Lure kept!',
            },
            4500
          );
          return;
        }
        audioEngine.playGiftChime(0);
      } else if (gift === 'golden_coal') {
        canvasHandleRef.current?.tossGoldenCoal();
      } else if (gift === 'double_drop_charm') {
        audioEngine.playGiftChime(0);
        const nextUntil = Math.max(Date.now(), doubleDropUntilMsRef.current) + 300_000;
        doubleDropUntilMsRef.current = nextUntil;
        setDoubleDropUntilMs(nextUntil);
        setDoubleDropSecLeft(Math.ceil((nextUntil - Date.now()) / 1000));
      }

      setCatGifts((prev) => ({
        ...prev,
        [gift]: Math.max(0, (prev[gift] || 0) - 1),
      }));
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide, showBannerToast]
  );

  // Santa 1-in-5 drop: bag of 16 coal fills 4 regular hearth bags with 4 coal each!
  const handleCoalBundleStashed = useCallback(() => {
    if (!xmasCoalUnlockedRef.current) {
      xmasCoalUnlockedRef.current = true;
      setXmasCoalUnlocked(true);
      audioEngine.playUnlockFanfare();
    }

    const baseBags = (decorState.stocking_left ? 1 : 0) + (decorState.stocking_right ? 1 : 0);
    const curExtra = extraBagsRef.current;
    const curTotal = STORABLE_ITEM_IDS.reduce((s, id) => s + (sackStorageRef.current[id] || 0), 0);
    const curCapacity = (baseBags + curExtra) * ITEMS_PER_BAG;
    const freeSlots = Math.max(0, curCapacity - curTotal);

    let nextExtra = curExtra;
    if (freeSlots < 16 && smileCountRef.current >= SMILES_TO_UNLOCK_EXTRA_BAGS) {
      const bagsNeeded = Math.min(4, Math.ceil((16 - freeSlots) / ITEMS_PER_BAG));
      nextExtra = Math.min(MAX_EXTRA_BAGS, curExtra + bagsNeeded);
      if (nextExtra !== curExtra) {
        extraBagsRef.current = nextExtra;
        setExtraBags(nextExtra);
      }
    }

    const nextCapacity = (baseBags + nextExtra) * ITEMS_PER_BAG;
    const coalForBags = Math.min(16, Math.max(0, nextCapacity - curTotal));
    const coalOverflow = 16 - coalForBags;

    if (coalForBags > 0) {
      setSackStorage((prev) => ({
        ...prev,
        coal: (prev.coal || 0) + coalForBags,
      }));
    }
    if (coalOverflow > 0) {
      setWoodPiles((prev) => ({
        ...prev,
        stock: {
          ...prev.stock,
          coal: Math.min(WOOD_PROFILES.coal.pileCapacity, (prev.stock.coal || 0) + coalOverflow),
        },
      }));
    }
  }, [audioEngine, decorState.stocking_left, decorState.stocking_right]);

  const handleBagHung = useCallback(() => {
    if (smileCountRef.current < SMILES_TO_UNLOCK_EXTRA_BAGS) return;
    setExtraBags((prev) => Math.min(MAX_EXTRA_BAGS, prev + 1));
  }, []);

  const handleTossBagCoal = useCallback(() => {
    if ((sackStorageRef.current.coal || 0) <= 0) return;
    void ensureAudioUnlockedOnFirstGesture();
    setSackStorage((prev) => ({
      ...prev,
      coal: Math.max(0, (prev.coal || 0) - 1),
    }));
    canvasHandleRef.current?.tossCoal(1);
    scheduleAutoHide();
  }, [ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]);

  const handleRetrieveFromSack = useCallback(
    (kind: ConsumableToolId) => {
      if (sackStorage[kind] <= 0) return;
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playSackStash(0);
      setSackStorage((prev) => ({
        ...prev,
        [kind]: Math.max(0, (prev[kind] || 0) - 1),
      }));
      setToolStock((prev) => ({
        ...prev,
        [kind]: (prev[kind] || 0) + 1,
      }));
      setStickTool(kind);
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, sackStorage, scheduleAutoHide]
  );

  const handleStashToSack = useCallback(
    (kind: ConsumableToolId) => {
      if (toolStock[kind] <= 0) return;
      const curTotal = STORABLE_ITEM_IDS.reduce((s, id) => s + (sackStorageRef.current[id] || 0), 0);
      if (curTotal >= maxBagCapacity) return;
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playSackStash(0);
      setToolStock((prev) => {
        const remaining = Math.max(0, (prev[kind] || 0) - 1);
        if (remaining === 0) {
          setStickTool((cur) => (cur === kind ? 'poker' : cur));
        }
        return { ...prev, [kind]: remaining };
      });
      setSackStorage((prev) => ({
        ...prev,
        [kind]: (prev[kind] || 0) + 1,
      }));
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, maxBagCapacity, scheduleAutoHide, toolStock]
  );

  const handleSelectMagicTheme = useCallback(
    (theme: MagicFireTheme) => {
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setMagicTheme(theme);
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]
  );

  const handleSelectFlameTechnique = useCallback(
    (technique: FlameTechniqueId) => {
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setFlameTechnique(technique);
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]
  );

  const handleToggleSparkles = useCallback(() => {
    void ensureAudioUnlockedOnFirstGesture();
    audioEngine.playUiTick();
    setSparklesEnabled((prev) => !prev);
    scheduleAutoHide();
  }, [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]);

  const handleDismissToast = useCallback(() => {
    audioEngine.playUiTick();
    setRecentUnlock(null);
  }, [audioEngine]);

  const hasMovedDecor = Object.keys(decorOffsets).length > 0;
  // Pass mixed fallback to simulation if chosen pile is currently empty so unattended auto-logs never stall
  const effectiveSimWood: WoodChoice =
    selectedWood !== 'mixed' && woodPiles.stock[selectedWood] > 0 ? selectedWood : 'mixed';

  const unlockedRegularConsumables = useMemo(() => {
    const unlocked = new Set(progression.unlockedIds);
    const unlockKeyMap: Record<Exclude<ConsumableToolId, 'one_ring'>, string> = {
      marshmallow: 'stick_marshmallow',
      wiener: 'stick_wiener',
      smores: 'stick_smores',
      chestnut: 'stick_chestnut',
      apple: 'stick_apple',
      bannock: 'stick_bannock',
      rat: 'stick_rat',
      voodoo: 'stick_voodoo',
    };
    return REGULAR_CONSUMABLE_IDS.filter((id) => unlocked.has(unlockKeyMap[id]));
  }, [progression.unlockedIds]);

  const depletedRegularConsumables = useMemo(
    () =>
      unlockedRegularConsumables.filter(
        (id) => (toolStock[id] || 0) + (sackStorage[id] || 0) <= 0
      ),
    [unlockedRegularConsumables, toolStock, sackStorage]
  );

  // Turn off unavailable things on a stick from the sliding Tool Rack if no stock on stick or in bags/stockings!
  const availableTools = useMemo<StickToolKind[]>(() => {
    const unlocked = new Set(progression.unlockedIds);
    const hasStock = (id: ConsumableToolId) => (toolStock[id] || 0) + (sackStorage[id] || 0) > 0;
    const ordered: Array<{ tool: StickToolKind; show: boolean }> = [
      { tool: 'poker', show: true },
      { tool: 'pointy_stick', show: true },
      { tool: 'petting_hand', show: true },
      { tool: 'cat_wand', show: true },
      { tool: 'marshmallow', show: unlocked.has('stick_marshmallow') && hasStock('marshmallow') },
      { tool: 'wiener', show: unlocked.has('stick_wiener') && hasStock('wiener') },
      { tool: 'smores', show: unlocked.has('stick_smores') && hasStock('smores') },
      { tool: 'chestnut', show: unlocked.has('stick_chestnut') && hasStock('chestnut') },
      { tool: 'apple', show: unlocked.has('stick_apple') && hasStock('apple') },
      { tool: 'bannock', show: unlocked.has('stick_bannock') && hasStock('bannock') },
      { tool: 'rat', show: unlocked.has('stick_rat') && hasStock('rat') },
      { tool: 'voodoo', show: unlocked.has('stick_voodoo') && hasStock('voodoo') },
      { tool: 'monkey_hand', show: unlocked.has('stick_monkey_hand') },
      { tool: 'one_ring', show: (everFoundOneRing || hasStock('one_ring')) && hasStock('one_ring') },
    ];
    return ordered.filter((entry) => entry.show).map((entry) => entry.tool);
  }, [progression.unlockedIds, everFoundOneRing, toolStock, sackStorage]);

  const handleCycleTool = useCallback(
    (dir: 1 | -1) => {
      if (availableTools.length <= 1) return;
      const curIdx = availableTools.indexOf(stickTool);
      const nextIdx =
        curIdx < 0
          ? 0
          : (curIdx + dir + availableTools.length) % availableTools.length;
      handleSelectStickTool(availableTools[nextIdx]);
    },
    [availableTools, handleSelectStickTool, stickTool]
  );

  // Keyboard shortcuts: 1-9 (quick-swap tools), Space / W (add wood), L (fire on/off), [ / ] (fire speed), M (mute), H (hide UI), F (fullscreen), V (flame technique), Esc (close drawer)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isRangeInput = target?.tagName === 'INPUT';

      if (e.key === 'Escape' && openDrawerRef.current !== null) {
        e.preventDefault();
        setOpenDrawer(null);
        return;
      }

      if (!isRangeInput && !e.ctrlKey && !e.metaKey && !e.altKey && e.key >= '1' && e.key <= '9') {
        const idx = parseInt(e.key, 10) - 1;
        if (idx >= 0 && idx < availableTools.length) {
          e.preventDefault();
          handleSelectStickTool(availableTools[idx]);
          return;
        }
      }

      if (e.code === 'Space' || e.key === 'w' || e.key === 'W') {
        if (isRangeInput && e.code === 'Space') return;
        e.preventDefault();
        handleAddWood();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleToggleFireLit();
      } else if (e.key === '[' || e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleSpeedChange(speed - 0.15);
      } else if (e.key === ']' || e.key === '=' || e.key === '+') {
        e.preventDefault();
        handleSpeedChange(speed + 0.15);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        void handleToggleSound();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleToggleHide();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        const curIdx = FLAME_TECHNIQUE_IDS.indexOf(flameTechnique);
        const nextTech = FLAME_TECHNIQUE_IDS[(curIdx + 1) % FLAME_TECHNIQUE_IDS.length];
        handleSelectFlameTechnique(nextTech);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    availableTools,
    handleSelectStickTool,
    handleAddWood,
    handleToggleFireLit,
    handleSpeedChange,
    handleToggleSound,
    handleToggleHide,
    handleToggleFullscreen,
    handleSelectFlameTechnique,
    flameTechnique,
    speed,
  ]);

  const gildedTools = smileCount >= SMILES_FOR_GILDED_TOOLS;
  const doubleDropActive = doubleDropSecLeft > 0;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0708]">
      <FireplaceCanvas
        ref={canvasHandleRef}
        speed={speed}
        initialCareScore={initialSave.careScore}
        magicTheme={magicTheme}
        flameTechnique={flameTechnique}
        sparklesEnabled={sparklesEnabled}
        selectedWood={effectiveSimWood}
        decorState={decorState}
        decorOffsets={decorOffsets}
        fireLit={fireLit}
        stickTool={stickTool}
        toolStock={toolStock}
        sackStorage={sackStorage}
        unlockedRegularConsumables={unlockedRegularConsumables}
        depletedRegularConsumables={depletedRegularConsumables}
        sackItemCount={sackItemCount}
        extraBags={extraBags}
        maxBagCapacity={maxBagCapacity}
        smileCount={smileCount}
        catFavor={catFavor}
        roastStreak={roastStreak}
        doubleDropActive={doubleDropActive}
        lastVisitorSpawnMs={lastVisitorSpawnMs}
        pinnedVisitors={pinnedVisitors}
        burnedVisitorsByDate={burnedVisitorsByDate}
        audioEngine={audioEngine}
        onStatsChange={setStats}
        onDecorOffsetsChange={setDecorOffsets}
        onDecorBurned={handleDecorBurned}
        onVisitorSpawned={handleVisitorSpawned}
        onPinnedVisitorsChange={handlePinnedVisitorsChange}
        onVisitorBurned={handleVisitorBurned}
        onToolBurned={handleToolBurned}
        onPerfectCook={handlePerfectCook}
        onDropStashed={handleDropStashed}
        onCoalBundleStashed={handleCoalBundleStashed}
        onBagHung={handleBagHung}
        onCatFavorGain={handleCatFavorGain}
        onCatGiftReceived={handleCatGiftReceived}
        onFeedCatStickRat={handleFeedCatStickRat}
        onCycleTool={handleCycleTool}
        onUserInteract={() => {
          void ensureAudioUnlockedOnFirstGesture();
          scheduleAutoHide();
        }}
      />

      <ToolRack
        availableTools={availableTools}
        activeTool={stickTool}
        toolStock={toolStock}
        sackStorage={sackStorage}
        isOpen={toolRackOpen}
        visible={controlsVisible}
        gildedTools={gildedTools}
        onToggleOpen={handleToggleToolRack}
        onHoverChange={handleToolRackHoverChange}
        onHoverOpen={handleToolRackHoverOpen}
        onSelectTool={handleSelectStickTool}
        onTossSpring={handleTossCatSpring}
      />

      <ControlDock
        fuel={stats.fuel}
        logCount={stats.logCount}
        roastLevel={stats.roastLevel}
        fireLit={fireLit}
        oneRingPower={stats.oneRingPower}
        speed={speed}
        soundEnabled={soundEnabled}
        volume={volume}
        isFullscreen={isFullscreen}
        visible={controlsVisible}
        manuallyHidden={manuallyHidden}
        woodPulse={woodPulse}
        progression={progression}
        playTimeSec={playTimeSec}
        selectedWood={selectedWood}
        xmasCoalUnlocked={xmasCoalUnlocked}
        woodStock={woodPiles.stock}
        woodRestockSec={woodPiles.restockSec}
        decorState={decorState}
        decorRespawnAtCare={decorRespawnAtCare}
        hasMovedDecor={hasMovedDecor}
        magicTheme={magicTheme}
        flameTechnique={flameTechnique}
        sparklesEnabled={sparklesEnabled}
        stickTool={stickTool}
        toolStock={toolStock}
        sackStorage={sackStorage}
        activeBagCount={activeBagCount}
        maxBagCapacity={maxBagCapacity}
        smileCount={smileCount}
        catFavor={catFavor}
        catGifts={catGifts}
        roastStreak={roastStreak}
        bestRoastStreak={bestRoastStreak}
        doubleDropSecLeft={doubleDropSecLeft}
        gildedTools={gildedTools}
        everFoundOneRing={everFoundOneRing}
        pinnedVisitors={pinnedVisitors}
        burnedVisitorsByDate={burnedVisitorsByDate}
        openDrawer={openDrawer}
        unseenCategories={unseenCategories}
        recentUnlock={recentUnlock}
        onAddWood={handleAddWood}
        onToggleFireLit={handleToggleFireLit}
        onSelectWood={handleSelectWood}
        onSpeedChange={handleSpeedChange}
        onToggleSound={() => void handleToggleSound()}
        onVolumeChange={handleVolumeChange}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleHide={handleToggleHide}
        onHoverOpenMenu={handleHoverOpenMenu}
        onDockHoverChange={handleDockHoverChange}
        onToggleDrawer={handleToggleDrawer}
        onCloseDrawer={handleCloseDrawer}
        onToggleDecor={handleToggleDecor}
        onResetDecorPositions={handleResetDecorPositions}
        onTossPaper={handleTossPaper}
        onSelectStickTool={handleSelectStickTool}
        onTossSpring={handleTossCatSpring}
        onUseCatGift={handleUseCatGift}
        onRetrieveFromSack={handleRetrieveFromSack}
        onStashToSack={handleStashToSack}
        onTossBagCoal={handleTossBagCoal}
        onSelectMagicTheme={handleSelectMagicTheme}
        onSelectFlameTechnique={handleSelectFlameTechnique}
        onToggleSparkles={handleToggleSparkles}
        onDismissToast={handleDismissToast}
      />
    </main>
  );
}
