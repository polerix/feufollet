import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FireplaceSimulation, FireStats, StickFxKind } from '../fireplace/fireSimulation';
import { FireplaceAudioEngine } from '../fireplace/audioEngine';
import {
  HearthDecorState,
  MagicFireTheme,
  PaperKind,
  StickToolKind,
} from '../fireplace/progression';

export interface FireplaceCanvasHandle {
  addWood: () => void;
  tossPaper: (kind: PaperKind) => void;
  resetStickRoast: () => void;
}

interface FireplaceCanvasProps {
  speed: number;
  initialCareScore: number;
  magicTheme: MagicFireTheme;
  sparklesEnabled: boolean;
  decorState: HearthDecorState;
  stickTool: StickToolKind;
  audioEngine: FireplaceAudioEngine;
  onStatsChange: (stats: FireStats) => void;
  onUserInteract?: () => void;
}

interface PointerSession {
  pointerId: number;
  downX: number;
  downY: number;
  downTs: number;
  isDragging: boolean;
  grabbedLog: boolean;
}

export const FireplaceCanvas = React.forwardRef<FireplaceCanvasHandle, FireplaceCanvasProps>(
  (
    {
      speed,
      initialCareScore,
      magicTheme,
      sparklesEnabled,
      decorState,
      stickTool,
      audioEngine,
      onStatsChange,
      onUserInteract,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const simRef = useRef<FireplaceSimulation | null>(null);
    const speedRef = useRef(speed);
    const initialCareRef = useRef(initialCareScore);
    const magicThemeRef = useRef(magicTheme);
    const sparklesRef = useRef(sparklesEnabled);
    const decorRef = useRef(decorState);
    const stickToolRef = useRef(stickTool);
    const onStatsChangeRef = useRef(onStatsChange);
    const pointerSessionRef = useRef<PointerSession | null>(null);
    const holdTimerRef = useRef<number | null>(null);

    const [cursorMode, setCursorMode] = useState<'pointer' | 'grab' | 'grabbing' | 'crosshair'>('pointer');

    speedRef.current = speed;
    magicThemeRef.current = magicTheme;
    sparklesRef.current = sparklesEnabled;
    decorRef.current = decorState;
    stickToolRef.current = stickTool;
    onStatsChangeRef.current = onStatsChange;

    useEffect(() => {
      simRef.current?.setSpeed(speed);
    }, [speed]);

    useEffect(() => {
      simRef.current?.setMagicTheme(magicTheme);
    }, [magicTheme]);

    useEffect(() => {
      simRef.current?.setSparklesEnabled(sparklesEnabled);
    }, [sparklesEnabled]);

    useEffect(() => {
      simRef.current?.setDecorState(decorState);
    }, [decorState]);

    useEffect(() => {
      simRef.current?.setStickTool(stickTool);
      if (stickTool !== 'poker') {
        setCursorMode('crosshair');
      } else {
        setCursorMode('pointer');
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
        } else if (kind === 'voodoo') {
          audioEngine.playVoodooSpark(pan);
        } else if (kind === 'one_ring') {
          audioEngine.playOneRingHum(pan);
        }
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
          sim.setSparklesEnabled(sparklesRef.current);
          sim.setDecorState(decorRef.current);
          sim.setStickTool(stickToolRef.current);
          sim.setStickFxCallback(handleStickFx);
          simRef.current = sim;
        } else {
          simRef.current.setAutoLogCallback(() => {
            audioEngine.playLogDrop();
          });
          simRef.current.setStickFxCallback(handleStickFx);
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

          // Feed live heat & speed into audio engine continuously
          audioEngine.setParameters(stats.liveHeat, speedRef.current);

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
        isDragging: false,
        grabbedLog: res.grabbedLog,
      };
      pointerSessionRef.current = session;

      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }

      // Holding briefly engages click-and-hold log moving mode (poker only)
      if (res.grabbedLog) {
        holdTimerRef.current = window.setTimeout(() => {
          const cur = pointerSessionRef.current;
          if (cur && cur.pointerId === e.pointerId && !cur.isDragging) {
            cur.isDragging = true;
            setCursorMode('grabbing');
            const pan = (normX - 0.5) * 1.3;
            audioEngine.playDragRustle(pan);
          }
        }, 145);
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
          if (session.grabbedLog) {
            setCursorMode('grabbing');
          }
        }

        const dragRes = sim.dragPokerTo(normX, normY, session.isDragging);
        if (dragRes.movedLog) {
          const pan = (normX - 0.5) * 1.3;
          audioEngine.playDragRustle(pan);
        }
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

      if (stickToolRef.current === 'poker') {
        if (!session.isDragging && res.insideFirebox) {
          audioEngine.playStoke(pan, res.hitWood);
          if (res.crackedWood) {
            audioEngine.playWoodCrack(pan);
          }
        } else if (session.isDragging && session.grabbedLog) {
          audioEngine.playStoke(pan, true);
        }
        const overWood = sim.isPointOverWood(normX, normY);
        setCursorMode(overWood ? 'grab' : 'pointer');
      } else {
        setCursorMode('crosshair');
      }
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
        aria-label="Procedural pixel art fireplace. Click to poke and nudge burning wood with the iron poker, hold and drag to move logs, or hold roasting sticks in the flames."
        className={`fixed inset-0 block w-full h-full touch-none ${cursorClass}`}
      />
    );
  }
);

FireplaceCanvas.displayName = 'FireplaceCanvas';
