import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  DropEventPayload,
  FireplaceSimulation,
  FireStats,
  StickFxKind,
} from '../fireplace/fireSimulation';
import { FireplaceAudioEngine } from '../fireplace/audioEngine';
import { VisitorAudioEvent } from '../fireplace/chimneyVisitors';
import { CatAudioEvent } from '../fireplace/hearthCat';
import {
  BagStorage,
  BurnedVisitorsMap,
  CatGiftId,
  ConsumableStock,
  ConsumableToolId,
  DecorItemId,
  DecorOffsets,
  FlameTechniqueId,
  HearthDecorState,
  MagicFireTheme,
  PaperKind,
  PinnedVisitorsMap,
  SmileFoodId,
  StickToolKind,
  StorableItemId,
  VisitorId,
  WoodChoice,
} from '../fireplace/progression';

export interface FireplaceCanvasHandle {
  addWood: () => void;
  tossCoal: (count?: number) => void;
  tossGoldenCoal: () => void;
  tossCatSpring: () => boolean;
  triggerGoblinLure: () => boolean;
  addCareBonus: (delta: number) => void;
  tossPaper: (kind: PaperKind) => void;
  resetStickRoast: () => void;
}

interface FireplaceCanvasProps {
  speed: number;
  initialCareScore: number;
  magicTheme: MagicFireTheme;
  flameTechnique: FlameTechniqueId;
  sparklesEnabled: boolean;
  selectedWood: WoodChoice;
  decorState: HearthDecorState;
  decorOffsets: DecorOffsets;
  fireLit: boolean;
  stickTool: StickToolKind;
  toolStock: ConsumableStock;
  sackStorage: BagStorage;
  unlockedRegularConsumables: Array<Exclude<ConsumableToolId, 'one_ring'>>;
  depletedRegularConsumables: Array<Exclude<ConsumableToolId, 'one_ring'>>;
  sackItemCount: number;
  extraBags: number;
  maxBagCapacity: number;
  smileCount: number;
  catFavor: number;
  roastStreak: number;
  doubleDropActive: boolean;
  lastVisitorSpawnMs: number;
  pinnedVisitors: PinnedVisitorsMap;
  burnedVisitorsByDate: BurnedVisitorsMap;
  audioEngine: FireplaceAudioEngine;
  onStatsChange: (stats: FireStats) => void;
  onDecorOffsetsChange: (offsets: DecorOffsets) => void;
  onDecorBurned: (id: DecorItemId) => void;
  onVisitorSpawned: (ts: number) => void;
  onPinnedVisitorsChange: (pinned: PinnedVisitorsMap) => void;
  onVisitorBurned: (id: VisitorId) => void;
  onToolBurned: (tool: ConsumableToolId) => void;
  onPerfectCook: (food: SmileFoodId) => void;
  onDropStashed: (kind: StorableItemId, triagedOut?: StorableItemId) => void;
  onCoalBundleStashed: () => void;
  onBagHung: () => void;
  onCatFavorGain?: (delta: number) => void;
  onCatGiftReceived?: (gift: CatGiftId) => void;
  onFeedCatStickRat?: () => void;
  onCycleTool?: (dir: 1 | -1) => void;
  onUserInteract?: () => void;
}

interface PointerSession {
  pointerId: number;
  downX: number;
  downY: number;
  downTs: number;
  isDragging: boolean;
  grabbedLog: boolean;
  grabbedDecor: boolean;
  grabbedVisitor: boolean;
  grabbedDrop: boolean;
  grabbedCat: boolean;
  wrongStickVisitor: boolean;
}

export const FireplaceCanvas = React.forwardRef<FireplaceCanvasHandle, FireplaceCanvasProps>(
  (
    {
      speed,
      initialCareScore,
      magicTheme,
      flameTechnique,
      sparklesEnabled,
      selectedWood,
      decorState,
      decorOffsets,
      fireLit,
      stickTool,
      toolStock,
      sackStorage,
      unlockedRegularConsumables,
      depletedRegularConsumables,
      sackItemCount,
      extraBags,
      maxBagCapacity,
      smileCount,
      catFavor,
      roastStreak,
      doubleDropActive,
      lastVisitorSpawnMs,
      pinnedVisitors,
      burnedVisitorsByDate,
      audioEngine,
      onStatsChange,
      onDecorOffsetsChange,
      onDecorBurned,
      onVisitorSpawned,
      onPinnedVisitorsChange,
      onVisitorBurned,
      onToolBurned,
      onPerfectCook,
      onDropStashed,
      onCoalBundleStashed,
      onBagHung,
      onCatFavorGain,
      onCatGiftReceived,
      onFeedCatStickRat,
      onCycleTool,
      onUserInteract,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const simRef = useRef<FireplaceSimulation | null>(null);
    const speedRef = useRef(speed);
    const initialCareRef = useRef(initialCareScore);
    const magicThemeRef = useRef(magicTheme);
    const flameTechniqueRef = useRef(flameTechnique);
    const sparklesRef = useRef(sparklesEnabled);
    const selectedWoodRef = useRef(selectedWood);
    const decorRef = useRef(decorState);
    const decorOffsetsRef = useRef(decorOffsets);
    const fireLitRef = useRef(fireLit);
    const stickToolRef = useRef(stickTool);
    const toolStockRef = useRef(toolStock);
    const sackStorageRef = useRef(sackStorage);
    const unlockedConsumablesRef = useRef(unlockedRegularConsumables);
    const depletedConsumablesRef = useRef(depletedRegularConsumables);
    const sackItemCountRef = useRef(sackItemCount);
    const extraBagsRef = useRef(extraBags);
    const maxBagCapacityRef = useRef(maxBagCapacity);
    const smileCountRef = useRef(smileCount);
    const catFavorRef = useRef(catFavor);
    const roastStreakRef = useRef(roastStreak);
    const doubleDropActiveRef = useRef(doubleDropActive);
    const lastVisitorSpawnMsRef = useRef(lastVisitorSpawnMs);
    const pinnedVisitorsRef = useRef(pinnedVisitors);
    const burnedVisitorsRef = useRef(burnedVisitorsByDate);
    const onStatsChangeRef = useRef(onStatsChange);
    const onDecorOffsetsChangeRef = useRef(onDecorOffsetsChange);
    const onDecorBurnedRef = useRef(onDecorBurned);
    const onVisitorSpawnedRef = useRef(onVisitorSpawned);
    const onPinnedVisitorsChangeRef = useRef(onPinnedVisitorsChange);
    const onVisitorBurnedRef = useRef(onVisitorBurned);
    const onToolBurnedRef = useRef(onToolBurned);
    const onPerfectCookRef = useRef(onPerfectCook);
    const onDropStashedRef = useRef(onDropStashed);
    const onCoalBundleStashedRef = useRef(onCoalBundleStashed);
    const onBagHungRef = useRef(onBagHung);
    const onCatFavorGainRef = useRef(onCatFavorGain);
    const onCatGiftReceivedRef = useRef(onCatGiftReceived);
    const onFeedCatStickRatRef = useRef(onFeedCatStickRat);
    const onCycleToolRef = useRef(onCycleTool);
    const pointerSessionRef = useRef<PointerSession | null>(null);
    const holdTimerRef = useRef<number | null>(null);
    const lastWheelTsRef = useRef<number>(0);

    const [cursorMode, setCursorMode] = useState<'pointer' | 'grab' | 'grabbing' | 'crosshair'>('pointer');

    speedRef.current = speed;
    magicThemeRef.current = magicTheme;
    flameTechniqueRef.current = flameTechnique;
    sparklesRef.current = sparklesEnabled;
    selectedWoodRef.current = selectedWood;
    decorRef.current = decorState;
    decorOffsetsRef.current = decorOffsets;
    fireLitRef.current = fireLit;
    stickToolRef.current = stickTool;
    toolStockRef.current = toolStock;
    sackStorageRef.current = sackStorage;
    unlockedConsumablesRef.current = unlockedRegularConsumables;
    depletedConsumablesRef.current = depletedRegularConsumables;
    sackItemCountRef.current = sackItemCount;
    extraBagsRef.current = extraBags;
    maxBagCapacityRef.current = maxBagCapacity;
    smileCountRef.current = smileCount;
    catFavorRef.current = catFavor;
    roastStreakRef.current = roastStreak;
    doubleDropActiveRef.current = doubleDropActive;
    lastVisitorSpawnMsRef.current = lastVisitorSpawnMs;
    pinnedVisitorsRef.current = pinnedVisitors;
    burnedVisitorsRef.current = burnedVisitorsByDate;
    onStatsChangeRef.current = onStatsChange;
    onDecorOffsetsChangeRef.current = onDecorOffsetsChange;
    onDecorBurnedRef.current = onDecorBurned;
    onVisitorSpawnedRef.current = onVisitorSpawned;
    onPinnedVisitorsChangeRef.current = onPinnedVisitorsChange;
    onVisitorBurnedRef.current = onVisitorBurned;
    onToolBurnedRef.current = onToolBurned;
    onPerfectCookRef.current = onPerfectCook;
    onDropStashedRef.current = onDropStashed;
    onCoalBundleStashedRef.current = onCoalBundleStashed;
    onBagHungRef.current = onBagHung;
    onCatFavorGainRef.current = onCatFavorGain;
    onCatGiftReceivedRef.current = onCatGiftReceived;
    onFeedCatStickRatRef.current = onFeedCatStickRat;
    onCycleToolRef.current = onCycleTool;

    useEffect(() => {
      simRef.current?.setSpeed(speed);
    }, [speed]);

    useEffect(() => {
      simRef.current?.setMagicTheme(magicTheme);
    }, [magicTheme]);

    useEffect(() => {
      simRef.current?.setFlameTechnique(flameTechnique);
    }, [flameTechnique]);

    useEffect(() => {
      simRef.current?.setSparklesEnabled(sparklesEnabled);
    }, [sparklesEnabled]);

    useEffect(() => {
      simRef.current?.setSelectedWood(selectedWood);
    }, [selectedWood]);

    useEffect(() => {
      simRef.current?.setDecorState(decorState);
    }, [decorState]);

    useEffect(() => {
      simRef.current?.setDecorOffsets(decorOffsets);
    }, [decorOffsets]);

    useEffect(() => {
      simRef.current?.setFireLit(fireLit);
    }, [fireLit]);

    useEffect(() => {
      simRef.current?.setConsumableState(
        unlockedRegularConsumables,
        depletedRegularConsumables,
        sackItemCount,
        toolStock,
        extraBags,
        maxBagCapacity,
        smileCount,
        sackStorage
      );
    }, [
      unlockedRegularConsumables,
      depletedRegularConsumables,
      sackItemCount,
      toolStock,
      extraBags,
      maxBagCapacity,
      smileCount,
      sackStorage,
    ]);

    useEffect(() => {
      simRef.current?.setCatFavor(catFavor);
    }, [catFavor]);

    useEffect(() => {
      simRef.current?.setRoastStreak(roastStreak);
    }, [roastStreak]);

    useEffect(() => {
      simRef.current?.setDoubleDropActive(doubleDropActive);
    }, [doubleDropActive]);

    useEffect(() => {
      simRef.current?.setVisitorPersistedState(
        lastVisitorSpawnMs,
        pinnedVisitors,
        burnedVisitorsByDate
      );
    }, [lastVisitorSpawnMs, pinnedVisitors, burnedVisitorsByDate]);

    useEffect(() => {
      simRef.current?.setStickTool(stickTool);
      if (stickTool === 'poker' || stickTool === 'petting_hand') {
        setCursorMode('pointer');
      } else {
        setCursorMode('crosshair');
      }
    }, [stickTool]);

    useImperativeHandle(
      ref,
      () => ({
        addWood: () => {
          if (!simRef.current) return;
          const stats = simRef.current.addWood(false);
          onStatsChangeRef.current(stats);
          audioEngine.playLogDrop();
        },
        tossCoal: (count = 1) => {
          if (!simRef.current) return;
          const stats = simRef.current.tossCoalFromBag(count);
          onStatsChangeRef.current(stats);
          audioEngine.playLogDrop();
        },
        tossGoldenCoal: () => {
          if (!simRef.current) return;
          const stats = simRef.current.tossGoldenCoal();
          onStatsChangeRef.current(stats);
          audioEngine.playGiftChime(0);
          audioEngine.playLogDrop();
        },
        tossCatSpring: () => {
          if (!simRef.current) return false;
          const res = simRef.current.tossCatSpring();
          return res.tossed;
        },
        triggerGoblinLure: () => {
          if (!simRef.current) return false;
          return simRef.current.triggerGoblinLure();
        },
        addCareBonus: (delta: number) => {
          simRef.current?.addCareBonus(delta);
        },
        tossPaper: (kind: PaperKind) => {
          if (!simRef.current) return;
          const { pan, stats } = simRef.current.tossPaper(kind);
          onStatsChangeRef.current(stats);
          audioEngine.playPaperBurn(pan);
        },
        resetStickRoast: () => {
          simRef.current?.resetStickRoast();
        },
      }),
      [audioEngine]
    );

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      const handleStickFx = (kind: StickFxKind, pan: number) => {
        if (kind === 'sizzle') {
          audioEngine.playRoastSizzle(pan);
        } else if (kind === 'burn') {
          audioEngine.playBurn(pan, 0.85);
        } else if (kind === 'voodoo') {
          audioEngine.playVoodooSpark(pan);
        } else if (kind === 'one_ring') {
          audioEngine.playOneRingHum(pan);
        }
      };

      const handleVisitorAudio = (event: VisitorAudioEvent, pan: number) => {
        if (event === 'fart') {
          audioEngine.playSantaFart(pan);
        } else if (event === 'laugh') {
          audioEngine.playSantaLaugh(pan);
        } else if (event === 'arrive') {
          audioEngine.playVisitorArrival(pan);
        } else if (event === 'dodge') {
          audioEngine.playVisitorDodge(pan);
        } else if (event === 'catch') {
          audioEngine.playVisitorCatch(pan);
        } else if (event === 'pin') {
          audioEngine.playStick(pan, 'pin');
        } else if (event === 'burn') {
          audioEngine.playDecorBurnComplete();
        } else if (event === 'explode') {
          audioEngine.playCockroachExplode(pan);
        }
      };

      const handleVisitorSpawned = (ts: number) => {
        onVisitorSpawnedRef.current(ts);
      };

      const handlePinnedVisitorsChange = (pinned: PinnedVisitorsMap) => {
        onPinnedVisitorsChangeRef.current(pinned);
      };

      const handleVisitorBurned = (id: VisitorId) => {
        onVisitorBurnedRef.current(id);
      };

      const handleDecorOffsets = (offsets: DecorOffsets) => {
        onDecorOffsetsChangeRef.current(offsets);
      };

      const handleDecorBurned = (id: DecorItemId) => {
        onDecorBurnedRef.current(id);
      };

      const handleToolBurned = (tool: ConsumableToolId) => {
        audioEngine.playDecorBurnComplete();
        onToolBurnedRef.current(tool);
      };

      const handleDropEvent = (ev: DropEventPayload) => {
        if (ev.type === 'landed') {
          audioEngine.playDropLand(ev.pan, ev.kind === 'one_ring' || ev.kind === 'coal_bundle_16');
        } else if (ev.type === 'stashed_coal_bundle') {
          audioEngine.playSackStash(ev.pan);
          onCoalBundleStashedRef.current();
        } else if (ev.type === 'stashed' && ev.kind !== 'bag' && ev.kind !== 'coal_bundle_16') {
          audioEngine.playSackStash(ev.pan);
          onDropStashedRef.current(ev.kind, ev.triagedOut);
        } else if (ev.type === 'hung_bag') {
          audioEngine.playBagHang(ev.pan);
          onBagHungRef.current();
        } else if (ev.type === 'burned') {
          if (ev.kind === 'coal' || ev.kind === 'coal_bundle_16') {
            audioEngine.playLogDrop();
          } else {
            audioEngine.playBurn(ev.pan, 1.0);
          }
        }
      };

      const handleVoodooGhost = (pan: number) => {
        audioEngine.playVoodooGhost(pan);
      };

      const handlePerfectCook = (food: SmileFoodId, pan: number) => {
        audioEngine.playYumSound(pan);
        onPerfectCookRef.current(food);
      };

      const handleCatAudio = (event: CatAudioEvent, pan: number) => {
        if (event === 'purr') {
          audioEngine.playCatPurr(pan);
        } else if (event === 'snatch') {
          audioEngine.playCatSnatch(pan);
        } else if (event === 'hiss') {
          audioEngine.playCatHiss(pan);
        } else if (event === 'meow') {
          audioEngine.playCatMeow(pan, true);
        } else if (event === 'leave') {
          audioEngine.playCatMeow(pan, false);
        } else if (event === 'boing') {
          audioEngine.playSpringBoing(pan);
        } else if (event === 'bell') {
          audioEngine.playWandBell(pan);
        } else if (event === 'gift') {
          audioEngine.playGiftChime(pan);
        }
      };

      const handleCatFavorGain = (delta: number) => {
        onCatFavorGainRef.current?.(delta);
      };
      const handleCatGiftReceived = (gift: CatGiftId) => {
        onCatGiftReceivedRef.current?.(gift);
      };
      const handleFeedCatStickRat = () => {
        onFeedCatStickRatRef.current?.();
      };

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const syncSize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;

        if (!simRef.current) {
          const sim = new FireplaceSimulation(w, h, () => {
            audioEngine.playLogDrop();
          });
          sim.setCareScore(initialCareRef.current);
          sim.setSpeed(speedRef.current);
          sim.setMagicTheme(magicThemeRef.current);
          sim.setFlameTechnique(flameTechniqueRef.current);
          sim.setSparklesEnabled(sparklesRef.current);
          sim.setSelectedWood(selectedWoodRef.current);
          sim.setDecorState(decorRef.current);
          sim.setDecorOffsets(decorOffsetsRef.current);
          sim.setFireLit(fireLitRef.current);
          sim.setStickTool(stickToolRef.current);
          sim.setConsumableState(
            unlockedConsumablesRef.current,
            depletedConsumablesRef.current,
            sackItemCountRef.current,
            toolStockRef.current,
            extraBagsRef.current,
            maxBagCapacityRef.current,
            smileCountRef.current,
            sackStorageRef.current
          );
          sim.setCatFavor(catFavorRef.current);
          sim.setRoastStreak(roastStreakRef.current);
          sim.setDoubleDropActive(doubleDropActiveRef.current);
          sim.setVisitorPersistedState(
            lastVisitorSpawnMsRef.current,
            pinnedVisitorsRef.current,
            burnedVisitorsRef.current
          );
          sim.setStickFxCallback(handleStickFx);
          sim.setWoodBreakCallback((pan) => audioEngine.playWoodCrack(pan));
          sim.setDecorCallbacks(handleDecorOffsets, handleDecorBurned);
          sim.setDropCallbacks(
            handleToolBurned,
            handleDropEvent,
            handleVoodooGhost,
            handlePerfectCook
          );
          sim.setVisitorCallbacks(
            handleVisitorAudio,
            handleVisitorSpawned,
            handlePinnedVisitorsChange,
            handleVisitorBurned
          );
          sim.setCatAudioCallback(handleCatAudio);
          sim.setCatMetaCallbacks(
            handleCatFavorGain,
            handleCatGiftReceived,
            handleFeedCatStickRat
          );
          simRef.current = sim;
        } else {
          simRef.current.setAutoLogCallback(() => {
            audioEngine.playLogDrop();
          });
          simRef.current.setStickFxCallback(handleStickFx);
          simRef.current.setWoodBreakCallback((pan) => audioEngine.playWoodCrack(pan));
          simRef.current.setDecorCallbacks(handleDecorOffsets, handleDecorBurned);
          simRef.current.setDropCallbacks(
            handleToolBurned,
            handleDropEvent,
            handleVoodooGhost,
            handlePerfectCook
          );
          simRef.current.setVisitorCallbacks(
            handleVisitorAudio,
            handleVisitorSpawned,
            handlePinnedVisitorsChange,
            handleVisitorBurned
          );
          simRef.current.setCatAudioCallback(handleCatAudio);
          simRef.current.setCatMetaCallbacks(
            handleCatFavorGain,
            handleCatGiftReceived,
            handleFeedCatStickRat
          );
          simRef.current.resize(w, h);
        }
      };

      syncSize();
      window.addEventListener('resize', syncSize);

      let rafId = 0;
      let lastTs = performance.now();
      let lastUiSync = 0;

      const frame = (ts: number) => {
        const dt = Math.min(0.08, Math.max(0.001, (ts - lastTs) / 1000));
        lastTs = ts;

        const sim = simRef.current;
        if (sim) {
          const stats = sim.update(dt);
          sim.render(ctx, canvas.width, canvas.height);

          // Feed live heat, speed, wood crackle density, and fire-lit status into audio engine
          audioEngine.setParameters(stats.liveHeat, speedRef.current, stats.crackleMult, stats.fireLit);

          // Throttle React HUD state updates cleanly (~8Hz)
          if (ts - lastUiSync > 125) {
            lastUiSync = ts;
            onStatsChangeRef.current(stats);
          }
        }

        rafId = window.requestAnimationFrame(frame);
      };

      rafId = window.requestAnimationFrame(frame);

      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', syncSize);
        if (holdTimerRef.current !== null) {
          window.clearTimeout(holdTimerRef.current);
          holdTimerRef.current = null;
        }
      };
    }, [audioEngine]);

    const getNormalizedCoords = (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { normX: 0.5, normY: 0.5 };
      const rect = canvas.getBoundingClientRect();
      return {
        normX: (clientX - rect.left) / Math.max(1, rect.width),
        normY: (clientY - rect.top) / Math.max(1, rect.height),
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      onUserInteract?.();

      const canvas = canvasRef.current;
      const sim = simRef.current;
      if (!canvas || !sim) return;

      canvas.setPointerCapture?.(e.pointerId);
      const { normX, normY } = getNormalizedCoords(e.clientX, e.clientY);
      const res = sim.beginPokerInteraction(normX, normY);

      const session: PointerSession = {
        pointerId: e.pointerId,
        downX: e.clientX,
        downY: e.clientY,
        downTs: performance.now(),
        isDragging:
          res.grabbedDecor ||
          res.grabbedVisitor ||
          Boolean(res.grabbedDrop) ||
          Boolean(res.grabbedCat),
        grabbedLog: res.grabbedLog,
        grabbedDecor: res.grabbedDecor,
        grabbedVisitor: res.grabbedVisitor,
        grabbedDrop: Boolean(res.grabbedDrop),
        grabbedCat: Boolean(res.grabbedCat),
        wrongStickVisitor: Boolean(res.wrongStickVisitor),
      };
      pointerSessionRef.current = session;

      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }

      const pan = (normX - 0.5) * 1.3;

      if (res.grabbedCat) {
        setCursorMode('grabbing');
      } else if (res.grabbedDrop) {
        setCursorMode('grabbing');
        audioEngine.playStick(pan, 'jab');
      } else if (res.grabbedVisitor) {
        setCursorMode('grabbing');
      } else if (res.grabbedDecor) {
        setCursorMode('grabbing');
        audioEngine.playDrag(pan, 'decor');
      } else if (res.grabbedLog) {
        // Holding briefly engages click-and-hold log moving mode (poker only)
        holdTimerRef.current = window.setTimeout(() => {
          const cur = pointerSessionRef.current;
          if (cur && cur.pointerId === e.pointerId && !cur.isDragging) {
            cur.isDragging = true;
            setCursorMode('grabbing');
            audioEngine.playDrag(pan, 'wood');
          }
        }, 145);
      } else if (
        !res.wrongStickVisitor &&
        stickToolRef.current !== 'poker' &&
        stickToolRef.current !== 'monkey_hand' &&
        res.insideFirebox
      ) {
        // Tactile stick jab sound when thrusting a roasting stick / voodoo doll / One Ring into the fire
        audioEngine.playStick(pan, 'jab');
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const sim = simRef.current;
      if (!sim) return;

      const { normX, normY } = getNormalizedCoords(e.clientX, e.clientY);
      const session = pointerSessionRef.current;

      if (session && session.pointerId === e.pointerId) {
        const moveDist = Math.hypot(e.clientX - session.downX, e.clientY - session.downY);
        const heldMs = performance.now() - session.downTs;

        if (!session.isDragging && (moveDist > 6 || (session.grabbedLog && heldMs > 145))) {
          session.isDragging = true;
          if (
            session.grabbedLog ||
            session.grabbedDecor ||
            session.grabbedVisitor ||
            session.grabbedDrop ||
            session.grabbedCat
          ) {
            setCursorMode('grabbing');
          }
        }

        const dragRes = sim.dragPokerTo(normX, normY, session.isDragging);
        if (dragRes.pettedCat) {
          return;
        }
        const pan = (normX - 0.5) * 1.3;
        if (dragRes.movedDrop) {
          audioEngine.playDrag(pan, 'decor');
        } else if (dragRes.movedLog) {
          audioEngine.playDrag(pan, 'wood');
          if (normY > 0.72) {
            audioEngine.playScrape(pan);
          }
        } else if (dragRes.scrapedFirebox) {
          audioEngine.playScrape(pan);
        } else if (dragRes.movedDecor) {
          audioEngine.playDrag(pan, 'decor');
        } else if (dragRes.movedVisitor) {
          audioEngine.playDrag(pan, 'visitor');
        }
        return;
      }

      // Hovering over the prowling fat cat along the bottom edge invites petting (grab & stroke)!
      if (sim.isPointOverCat(normX, normY)) {
        setCursorMode((prev) => (prev === 'grab' ? prev : 'grab'));
        return;
      }

      // Hovering over any fallen item drop shows grab affordance when holding Pointy Stick!
      if (stickToolRef.current === 'pointy_stick' && sim.isPointOverDrop(normX, normY)) {
        setCursorMode((prev) => (prev === 'grab' ? prev : 'grab'));
        return;
      }

      // Hovering over any active or pinned chimney visitor shows grab affordance
      if (sim.isPointOverVisitor(normX, normY)) {
        setCursorMode((prev) => (prev === 'grab' ? prev : 'grab'));
        return;
      }

      if (stickToolRef.current === 'monkey_hand') {
        const overDecor = sim.isPointOverDecor(normX, normY);
        setCursorMode((prev) => {
          const next = overDecor ? 'grab' : 'crosshair';
          return prev === next ? prev : next;
        });
        return;
      }

      if (stickToolRef.current !== 'poker') {
        setCursorMode((prev) => (prev === 'crosshair' ? prev : 'crosshair'));
        return;
      }

      // Hover feedback when over a log or log part hitbox
      const overWood = sim.isPointOverWood(normX, normY);
      setCursorMode((prev) => {
        const next = overWood ? 'grab' : 'pointer';
        return prev === next ? prev : next;
      });
    };

    const finishPointerSession = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const session = pointerSessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;

      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }

      const canvas = canvasRef.current;
      const sim = simRef.current;
      canvas?.releasePointerCapture?.(e.pointerId);
      pointerSessionRef.current = null;

      if (!sim) {
        setCursorMode(stickToolRef.current === 'poker' ? 'pointer' : 'crosshair');
        return;
      }

      const { normX, normY } = getNormalizedCoords(e.clientX, e.clientY);
      const res = sim.endPokerInteraction(normX, normY, session.isDragging);
      const pan = (normX - 0.5) * 1.3;

      if (
        session.grabbedCat ||
        session.grabbedDrop ||
        session.grabbedVisitor ||
        session.wrongStickVisitor
      ) {
        const overGrab =
          sim.isPointOverCat(normX, normY) ||
          (stickToolRef.current === 'pointy_stick' && sim.isPointOverDrop(normX, normY)) ||
          sim.isPointOverVisitor(normX, normY);
        if (overGrab) {
          setCursorMode('grab');
        } else if (stickToolRef.current === 'poker') {
          setCursorMode(sim.isPointOverWood(normX, normY) ? 'grab' : 'pointer');
        } else if (stickToolRef.current === 'monkey_hand') {
          setCursorMode(sim.isPointOverDecor(normX, normY) ? 'grab' : 'crosshair');
        } else {
          setCursorMode('crosshair');
        }
        return;
      }

      if (stickToolRef.current === 'poker') {
        if (!session.isDragging && res.insideFirebox) {
          audioEngine.playPoke(pan, res.hitWood);
          if (res.crackedWood) {
            audioEngine.playWoodCrack(pan);
          }
        } else if (session.isDragging && session.grabbedLog) {
          audioEngine.playPoke(pan, true);
        }
        const overTarget =
          sim.isPointOverCat(normX, normY) ||
          sim.isPointOverVisitor(normX, normY) ||
          sim.isPointOverWood(normX, normY);
        setCursorMode(overTarget ? 'grab' : 'pointer');
      } else if (stickToolRef.current === 'monkey_hand') {
        if (session.grabbedDecor) {
          audioEngine.playStick(pan, 'place');
        }
        const overTarget =
          sim.isPointOverCat(normX, normY) ||
          sim.isPointOverVisitor(normX, normY) ||
          sim.isPointOverDecor(normX, normY);
        setCursorMode(overTarget ? 'grab' : 'crosshair');
      } else {
        setCursorMode(
          sim.isPointOverCat(normX, normY) ||
            (stickToolRef.current === 'pointy_stick' && sim.isPointOverDrop(normX, normY)) ||
            sim.isPointOverVisitor(normX, normY)
            ? 'grab'
            : 'crosshair'
        );
      }
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      if (Math.abs(e.deltaY) < 4) return;
      const now = performance.now();
      if (now - lastWheelTsRef.current < 110) return;
      lastWheelTsRef.current = now;
      onCycleToolRef.current?.(e.deltaY > 0 ? 1 : -1);
    };

    const cursorClass =
      cursorMode === 'grabbing'
        ? 'cursor-grabbing'
        : cursorMode === 'grab'
        ? 'cursor-grab'
        : cursorMode === 'crosshair'
        ? 'cursor-crosshair'
        : 'cursor-pointer';

    return (
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerSession}
        onPointerCancel={finishPointerSession}
        onWheel={handleWheel}
        aria-label="Procedural pixel art fireplace. Click to poke and nudge burning wood with the iron poker, use the Petting Hand or Monkey Paw to pet the fat cat, wave the Cat Wand, or hold roasting sticks in the flames."
        className={`fixed inset-0 block w-full h-full touch-none ${cursorClass}`}
      />
    );
  }
);

FireplaceCanvas.displayName = 'FireplaceCanvas';
