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
  HearthDecorState,
  loadSavedCareScore,
  MagicFireTheme,
  PaperKind,
  saveCareScore,
  StickToolKind,
  UNLOCK_CATALOG,
  UnlockCategory,
  UnlockDefinition,
} from './fireplace/progression';

function buildInitialDecorFromUnlocked(unlockedIds: string[]): HearthDecorState {
  const set = new Set(unlockedIds);
  return {
    garland: set.has('decor_garland'),
    stockings: set.has('decor_garland'),
    candles: set.has('decor_candles'),
    lights: set.has('decor_candles'),
    pumpkin: set.has('decor_pumpkin'),
    tinsel: set.has('decor_tinsel'),
    potions: set.has('decor_potions'),
  };
}

export default function App() {
  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const initialCareScore = useMemo(() => loadSavedCareScore(), []);
  const initialProgression = useMemo(() => computeProgression(initialCareScore), [initialCareScore]);

  const audioEngine = useMemo(() => new FireplaceAudioEngine(), []);
  const canvasHandleRef = useRef<FireplaceCanvasHandle | null>(null);

  const [stats, setStats] = useState<FireStats>({
    fuel: 0.64,
    logCount: 6,
    liveHeat: 0.64,
    careScore: initialCareScore,
    roastLevel: 0,
  });
  const [speed, setSpeed] = useState<number>(prefersReducedMotion ? 0.55 : 1.0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.72);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [manuallyHidden, setManuallyHidden] = useState<boolean>(false);
  const [woodPulse, setWoodPulse] = useState<boolean>(false);

  // Unlockable hearth state
  const [decorState, setDecorState] = useState<HearthDecorState>(() =>
    buildInitialDecorFromUnlocked(initialProgression.unlockedIds)
  );
  const [magicTheme, setMagicTheme] = useState<MagicFireTheme>('classic');
  const [sparklesEnabled, setSparklesEnabled] = useState<boolean>(false);
  const [stickTool, setStickTool] = useState<StickToolKind>('poker');
  const [openDrawer, setOpenDrawer] = useState<UnlockCategory | null>(null);
  const [unseenCategories, setUnseenCategories] = useState<Record<UnlockCategory, boolean>>({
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
  const lastSavedCareRef = useRef<number>(initialCareScore);

  openDrawerRef.current = openDrawer;

  // Clean up audio engine & timers on unmount
  useEffect(() => {
    return () => {
      audioEngine.dispose();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, [audioEngine]);

  // Detect newly earned unlocks, auto-place seasonal decor, and play 8-bit unlock fanfare
  useEffect(() => {
    if (stats.careScore - lastSavedCareRef.current >= 1.5) {
      lastSavedCareRef.current = stats.careScore;
      saveCareScore(stats.careScore);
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

    saveCareScore(stats.careScore);
    lastSavedCareRef.current = stats.careScore;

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

    // Automatically reveal newly unlocked seasonal decorations on the fireplace!
    const hasDecorUnlock = newlyUnlocked.some((u) => u.category === 'decor');
    if (hasDecorUnlock) {
      setDecorState((prev) => {
        const next = { ...prev };
        for (const item of newlyUnlocked) {
          if (item.id === 'decor_garland') {
            next.garland = true;
            next.stockings = true;
          } else if (item.id === 'decor_candles') {
            next.candles = true;
            next.lights = true;
          } else if (item.id === 'decor_pumpkin') {
            next.pumpkin = true;
          } else if (item.id === 'decor_tinsel') {
            next.tinsel = true;
          } else if (item.id === 'decor_potions') {
            next.potions = true;
          }
        }
        return next;
      });
    }
  }, [progression.unlockedIds, stats.careScore, audioEngine]);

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
    void ensureAudioUnlockedOnFirstGesture();
    canvasHandleRef.current?.addWood();
    scheduleAutoHide();

    setWoodPulse(true);
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setWoodPulse(false);
    }, 180);
  }, [ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]);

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
      void ensureAudioUnlockedOnFirstGesture();
      audioEngine.playUiTick();
      setDecorState((prev) => ({ ...prev, [id]: !prev[id] }));
      scheduleAutoHide();
    },
    [audioEngine, ensureAudioUnlockedOnFirstGesture, scheduleAutoHide]
  );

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

  // Keyboard shortcuts: Space / W (add wood), [ / ] (fire speed), M (mute), H (hide UI), F (fullscreen), Esc (close drawer)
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
  }, [handleAddWood, handleSpeedChange, handleToggleSound, handleToggleHide, handleToggleFullscreen, speed]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0708]">
      <FireplaceCanvas
        ref={canvasHandleRef}
        speed={speed}
        initialCareScore={initialCareScore}
        magicTheme={magicTheme}
        sparklesEnabled={sparklesEnabled}
        decorState={decorState}
        stickTool={stickTool}
        audioEngine={audioEngine}
        onStatsChange={setStats}
        onUserInteract={() => {
          void ensureAudioUnlockedOnFirstGesture();
          scheduleAutoHide();
        }}
      />

      <ControlDock
        fuel={stats.fuel}
        logCount={stats.logCount}
        roastLevel={stats.roastLevel}
        speed={speed}
        soundEnabled={soundEnabled}
        volume={volume}
        isFullscreen={isFullscreen}
        visible={controlsVisible}
        manuallyHidden={manuallyHidden}
        woodPulse={woodPulse}
        progression={progression}
        decorState={decorState}
        magicTheme={magicTheme}
        sparklesEnabled={sparklesEnabled}
        stickTool={stickTool}
        openDrawer={openDrawer}
        unseenCategories={unseenCategories}
        recentUnlock={recentUnlock}
        onAddWood={handleAddWood}
        onSpeedChange={handleSpeedChange}
        onToggleSound={() => void handleToggleSound()}
        onVolumeChange={handleVolumeChange}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleHide={handleToggleHide}
        onDockHoverChange={handleDockHoverChange}
        onToggleDrawer={handleToggleDrawer}
        onCloseDrawer={handleCloseDrawer}
        onToggleDecor={handleToggleDecor}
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
