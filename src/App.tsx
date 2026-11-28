/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FireplaceCanvas, FireplaceCanvasHandle } from './components/FireplaceCanvas';
import { ControlDock } from './components/ControlDock';
import { FireplaceAudioEngine } from './fireplace/audioEngine';
import { FireStats } from './fireplace/fireSimulation';
import {
  computeProgression,
  DecorItemId,
  DecorOffsets,
  DecorRespawnMap,
  getBurnedDecorRespawnCost,
  getInitialUnlockedPileCount,
  HearthDecorState,
  isChristmasDay,
  loadSavedProgress,
  MagicFireTheme,
  PaperKind,
  REGULAR_WOOD_TYPE_IDS,
  SavedProgress,
  saveProgress,
  StickToolKind,
  UNLOCK_CATALOG,
  UnlockCategory,
  UnlockDefinition,
  WOOD_PROFILES,
  WOOD_SELECTOR_UNLOCK_SEC,
  WOOD_TYPE_IDS,
  WoodChoice,
  WoodPileStock,
  WoodRestockProgress,
} from './fireplace/progression';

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
    () => initialSave.xmasCoalUnlocked || isChristmasDay()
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
  const [sparklesEnabled, setSparklesEnabled] = useState<boolean>(initialSave.sparklesEnabled);
  const [stickTool, setStickTool] = useState<StickToolKind>('poker');
  const [openDrawer, setOpenDrawer] = useState<UnlockCategory | null>(null);
  const [unseenCategories, setUnseenCategories] = useState<Record<UnlockCategory, boolean>>({
    wood: false,
    decor: false,
    kindling: false,
    stick: false,
    magic: false,
  });
  const [recentUnlock, setRecentUnlock] = useState<UnlockDefinition | null>(null);

  const progression = useMemo(() => computeProgression(stats.careScore), [stats.careScore]);

  const dockHoveredRef = useRef<boolean>(false);
  const openDrawerRef = useRef<UnlockCategory | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const hasAutoUnlockedRef = useRef<boolean>(false);
  const knownUnlockedRef = useRef<Set<string>>(new Set(initialProgression.unlockedIds));
  const lastSavedCareRef = useRef<number>(initialSave.careScore);
  const lastSavedPlaySecRef = useRef<number>(initialSave.playTimeSec);
  const woodUnlockedRef = useRef<boolean>(initialSave.playTimeSec >= WOOD_SELECTOR_UNLOCK_SEC);
  const xmasCoalUnlockedRef = useRef<boolean>(initialSave.xmasCoalUnlocked || isChristmasDay());

  const saveSnapshotRef = useRef<SavedProgress>({
    v: 2,
    careScore: initialSave.careScore,
    playTimeSec: initialSave.playTimeSec,
    selectedWood: initialSave.selectedWood,
    xmasCoalUnlocked: initialSave.xmasCoalUnlocked || isChristmasDay(),
    woodStock: initialSave.woodStock,
    woodRestockSec: initialSave.woodRestockSec,
    savedAtMs: Date.now(),
    magicTheme: initialSave.magicTheme,
    sparklesEnabled: initialSave.sparklesEnabled,
    decorState,
    decorOffsets,
    decorRespawnAtCare,
  });

  openDrawerRef.current = openDrawer;
  woodUnlockedRef.current = playTimeSec >= WOOD_SELECTOR_UNLOCK_SEC;
  xmasCoalUnlockedRef.current = xmasCoalUnlocked;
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

      if (isChristmasDay() && !xmasCoalUnlockedRef.current) {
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
    }, 1000);

    return () => window.clearInterval(timer);
  }, [audioEngine, persistNow]);

  // Persist meaningful UI preference & stock changes cleanly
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
  }, [progression.unlockedIds, stats.careScore, audioEngine, persistNow]);

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    setControlsVisible(true);
    hideTimerRef.current = window.setTimeout(() => {
      if (!dockHoveredRef.current && openDrawerRef.current === null) {
        setControlsVisible(false);
      }
    }, 4800);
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
      } else {
        scheduleAutoHide();
      }
      return next;
    });
  }, [audioEngine, scheduleAutoHide]);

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

  const handleTossPaper = useCallback(
    (kind: PaperKind) => {
      void ensureAudioUnlockedOnFirstGesture();
      canvasHandleRef.current?.tossPaper(kind);
      scheduleAutoHide();
    },
    [ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]
  );

  const handleSelectStickTool = useCallback(
    (tool: StickToolKind) => {
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setStickTool(tool);
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]
  );

  const handleResetStickRoast = useCallback(() => {
    audioEngine.playUiTick();
    canvasHandleRef.current?.resetStickRoast();
    scheduleAutoHide();
  }, [audioEngine, scheduleAutoHide]);

  const handleSelectMagicTheme = useCallback(
    (theme: MagicFireTheme) => {
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setMagicTheme(theme);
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

  // Keyboard shortcuts: Space / W (add wood), L (fire on/off), [ / ] (fire speed), M (mute), H (hide UI), F (fullscreen), Esc (close drawer)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isRangeInput = target?.tagName === 'INPUT';

      if (e.key === 'Escape' && openDrawerRef.current !== null) {
        e.preventDefault();
        setOpenDrawer(null);
        return;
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
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleAddWood,
    handleToggleFireLit,
    handleSpeedChange,
    handleToggleSound,
    handleToggleHide,
    handleToggleFullscreen,
    speed,
  ]);

  const hasMovedDecor = Object.keys(decorOffsets).length > 0;
  // Pass mixed fallback to simulation if chosen pile is currently empty so unattended auto-logs never stall
  const effectiveSimWood: WoodChoice =
    selectedWood !== 'mixed' && woodPiles.stock[selectedWood] > 0 ? selectedWood : 'mixed';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0708]">
      <FireplaceCanvas
        ref={canvasHandleRef}
        speed={speed}
        initialCareScore={initialSave.careScore}
        magicTheme={magicTheme}
        sparklesEnabled={sparklesEnabled}
        selectedWood={effectiveSimWood}
        decorState={decorState}
        decorOffsets={decorOffsets}
        fireLit={fireLit}
        stickTool={stickTool}
        audioEngine={audioEngine}
        onStatsChange={setStats}
        onDecorOffsetsChange={setDecorOffsets}
        onDecorBurned={handleDecorBurned}
        onUserInteract={() => {
          void ensureAudioUnlockedOnFirstGesture();
          scheduleAutoHide();
        }}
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
        sparklesEnabled={sparklesEnabled}
        stickTool={stickTool}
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
        onDockHoverChange={handleDockHoverChange}
        onToggleDrawer={handleToggleDrawer}
        onCloseDrawer={handleCloseDrawer}
        onToggleDecor={handleToggleDecor}
        onResetDecorPositions={handleResetDecorPositions}
        onTossPaper={handleTossPaper}
        onSelectStickTool={handleSelectStickTool}
        onResetStickRoast={handleResetStickRoast}
        onSelectMagicTheme={handleSelectMagicTheme}
        onToggleSparkles={handleToggleSparkles}
        onDismissToast={handleDismissToast}
      />
    </main>
  );
}
