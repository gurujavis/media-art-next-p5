"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import type p5Type from "p5";

// The Blooming (개화) — procedural (no external images)
// Concept: "a flower blooming from cracked, barren earth".

type Vec2 = { x: number; y: number };

type CrackPath = {
  points: Vec2[];
  width: number;
  darkness: number; // 0..1
};

type Dust = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
};

const CONTROLS_HIDE_DELAY = 2000;
const LONG_PRESS_DELAY = 500;

export default function BloomingSketch() {
  const containerRef = useRef<HTMLDivElement>(null);
  const p5Ref = useRef<p5Type | null>(null);
  const pausedRef = useRef(false);
  const seedRef = useRef(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [paused, setPaused] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(false);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, CONTROLS_HIDE_DELAY);
  }, []);

  const callRegenerate = useCallback(() => {
    const p = p5Ref.current as any;
    p?.__blooming?.regenerate?.();
  }, []);

  const callTogglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);

  const callSave = useCallback(() => {
    const p = p5Ref.current as any;
    p?.__blooming?.save?.();
  }, []);

  const handlePointerDown = useCallback(
    () => {
      showControls();
      longPressTimerRef.current = setTimeout(() => {
        callRegenerate();
        longPressTimerRef.current = null;
      }, LONG_PRESS_DELAY);
    },
    [showControls, callRegenerate]
  );

  const handlePointerUp = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const handlePointerMove = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length === 2) {
        callTogglePause();
      }
    },
    [callTogglePause]
  );

  // Show controls on first mount + cleanup timers on unmount
  useEffect(() => {
    showControls();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, [showControls]);

  useEffect(() => {
    if (!containerRef.current) return;

    let instance: p5Type | null = null;

    const initP5 = async () => {
      const p5 = (await import("p5")).default;

      const sketch = (p: p5Type) => {
        let ground: p5Type.Graphics | null = null;
        let cracks: CrackPath[] = [];
        let bloomOrigin: Vec2 = { x: 0, y: 0 };
        let dust: Dust[] = [];

        const regenerate = () => {
          // Seed
          if (!seedRef.current) seedRef.current = Math.floor(p.random(1_000_000));
          p.noiseSeed(seedRef.current);
          p.randomSeed(seedRef.current);

          // Ground texture buffer
          ground = p.createGraphics(p.width, p.height);
          ground.pixelDensity(1);
          ground.colorMode(p.HSB, 360, 100, 100, 100);

          // Palette (barren)
          const baseHue = p.random(28, 42); // ochre range
          const baseSat = p.random(30, 48);
          const baseBri = p.random(35, 50);

          ground.noStroke();
          ground.background(baseHue, baseSat, baseBri, 100);

          // Subtle blotchy noise for earth
          ground.push();
          ground.noStroke();
          const blotchCount = Math.floor((p.width * p.height) / 18_000);
          for (let i = 0; i < blotchCount; i++) {
            const x = p.random(p.width);
            const y = p.random(p.height);
            const r = p.random(80, 220);
            const h = baseHue + p.random(-6, 6);
            const s = baseSat + p.random(-10, 10);
            const b = baseBri + p.random(-12, 10);
            const a = p.random(4, 14);
            ground.fill(h, p.constrain(s, 0, 100), p.constrain(b, 0, 100), a);
            ground.ellipse(x, y, r, r);
          }
          ground.pop();

          // Fine grain
          ground.loadPixels();
          for (let i = 0; i < ground.pixels.length; i += 4) {
            const n = (p.random() - 0.5) * 28; // add grain
            ground.pixels[i] = p.constrain(ground.pixels[i] + n, 0, 255);
            ground.pixels[i + 1] = p.constrain(ground.pixels[i + 1] + n, 0, 255);
            ground.pixels[i + 2] = p.constrain(ground.pixels[i + 2] + n, 0, 255);
          }
          ground.updatePixels();

          // Crack network
          cracks = generateCracks();

          // Choose a bloom origin near center on/near a crack
          bloomOrigin = {
            x: p.width * 0.5 + p.random(-p.width * 0.08, p.width * 0.08),
            y: p.height * 0.62 + p.random(-p.height * 0.08, p.height * 0.08),
          };

          // Clear dust
          dust = [];

          // Draw cracks into ground buffer once (baked)
          bakeCracksIntoGround();
        };

        const generateCracks = (): CrackPath[] => {
          const paths: CrackPath[] = [];
          const fieldScale = 0.0018;

          const maxPaths = Math.floor(p.map(Math.min(p.width, p.height), 600, 1400, 55, 120));
          const stepsBase = Math.floor(p.map(Math.min(p.width, p.height), 600, 1400, 90, 170));

          // Start points biased toward lower half (where the flower will emerge)
          for (let i = 0; i < maxPaths; i++) {
            const start: Vec2 = {
              x: p.random(p.width),
              y: p.random(p.height * 0.35, p.height),
            };

            const points: Vec2[] = [start];
            let dir = p.random(p.TWO_PI);
            let x = start.x;
            let y = start.y;

            const steps = Math.floor(stepsBase * p.random(0.75, 1.2));
            const stepLen = p.random(5, 12);

            for (let s = 0; s < steps; s++) {
              const n = p.noise(x * fieldScale, y * fieldScale);
              const target = n * p.TWO_PI * 2.6;
              // Ease direction toward target noise angle
              dir = p.lerp(dir, target, 0.12);

              // Drift downward a bit (gravity-like)
              dir += p.map(p.noise(999 + s * 0.03, x * 0.0007), 0, 1, -0.08, 0.12);

              x += Math.cos(dir) * stepLen;
              y += Math.sin(dir) * stepLen;

              if (x < -50 || x > p.width + 50 || y < -50 || y > p.height + 50) break;
              points.push({ x, y });

              // Occasional small branch
              if (s > 18 && p.random() < 0.015) {
                const branch: Vec2[] = [{ x, y }];
                let bdir = dir + p.random(-1.0, 1.0);
                let bx = x;
                let by = y;
                const bSteps = Math.floor(steps * 0.3);
                const bLen = stepLen * p.random(0.7, 0.95);
                for (let k = 0; k < bSteps; k++) {
                  const bn = p.noise(bx * fieldScale * 1.2, by * fieldScale * 1.2, 12.3);
                  const bt = bn * p.TWO_PI * 2.2;
                  bdir = p.lerp(bdir, bt, 0.14);
                  bx += Math.cos(bdir) * bLen;
                  by += Math.sin(bdir) * bLen;
                  if (bx < -50 || bx > p.width + 50 || by < -50 || by > p.height + 50) break;
                  branch.push({ x: bx, y: by });
                }
                if (branch.length > 6) {
                  paths.push({
                    points: branch,
                    width: p.random(0.7, 1.8),
                    darkness: p.random(0.55, 0.9),
                  });
                }
              }
            }

            if (points.length > 10) {
              paths.push({
                points,
                width: p.random(0.9, 2.6),
                darkness: p.random(0.55, 0.95),
              });
            }
          }

          return paths;
        };

        const bakeCracksIntoGround = () => {
          if (!ground) return;

          ground.push();
          ground.strokeCap(p.ROUND);
          ground.noFill();

          // Dark cracks + faint highlight edge to create depth
          for (const path of cracks) {
            // Shadow
            ground.stroke(30, 55, 10, 88 * path.darkness);
            ground.strokeWeight(path.width * 2.4);
            drawPath(ground, path.points);

            // Core
            ground.stroke(25, 65, 6, 100 * path.darkness);
            ground.strokeWeight(path.width);
            drawPath(ground, path.points);

            // Tiny highlight (raised edge)
            ground.stroke(35, 20, 70, 22);
            ground.strokeWeight(Math.max(0.6, path.width * 0.45));
            drawPathOffset(ground, path.points, 1.2, -0.8);
          }

          // Burn center area slightly (focus)
          const vignette = ground.drawingContext as CanvasRenderingContext2D;
          const cx = p.width * 0.5;
          const cy = p.height * 0.58;
          const r = Math.min(p.width, p.height) * 0.65;
          const grad = vignette.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
          grad.addColorStop(0, "rgba(0,0,0,0.00)");
          grad.addColorStop(1, "rgba(0,0,0,0.25)");
          vignette.fillStyle = grad;
          vignette.fillRect(0, 0, p.width, p.height);

          ground.pop();
        };

        const drawPath = (g: p5Type.Graphics, pts: Vec2[]) => {
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1];
            const b = pts[i];
            g.line(a.x, a.y, b.x, b.y);
          }
        };

        const drawPathOffset = (g: p5Type.Graphics, pts: Vec2[], ox: number, oy: number) => {
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1];
            const b = pts[i];
            g.line(a.x + ox, a.y + oy, b.x + ox, b.y + oy);
          }
        };

        const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
        const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
        const easeOutBack = (t: number): number => {
          const c1 = 1.70158;
          const c3 = c1 + 1;
          return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        };

        const spawnDust = (count: number, strength: number) => {
          for (let i = 0; i < count; i++) {
            const a = p.random(p.TWO_PI);
            const rr = p.random(0, 35);
            const x = bloomOrigin.x + Math.cos(a) * rr;
            const y = bloomOrigin.y + Math.sin(a) * rr;
            dust.push({
              x,
              y,
              vx: p.random(-0.3, 0.3) * strength,
              vy: p.random(-0.8, -0.2) * strength,
              life: 0,
              maxLife: p.random(90, 180),
              size: p.random(1.0, 2.6),
            });
          }
        };

        const drawBud = (budT: number) => {
          const g = easeOutCubic(budT);

          // Short, thin stem
          const stemLen = p.map(g, 0, 1, 0, Math.min(p.height, p.width) * 0.10);
          const stemW = p.map(g, 0, 1, 0.3, 1.8);

          p.push();
          p.strokeCap(p.ROUND);
          p.noFill();
          p.stroke(110, 40, 38, 75);
          p.strokeWeight(stemW);
          p.line(bloomOrigin.x, bloomOrigin.y, bloomOrigin.x, bloomOrigin.y - stemLen);
          p.pop();

          // Bud head
          const bx = bloomOrigin.x;
          const by = bloomOrigin.y - stemLen;
          const budSize = p.map(g, 0, 1, 2, 18);

          p.push();
          p.noStroke();
          // Calyx (green)
          p.fill(105, 55, 42, 80 * g);
          p.ellipse(bx, by, budSize * 0.9, budSize * 1.6);
          // Warm tip
          p.fill(30, 45, 80, 60 * g);
          p.ellipse(bx, by - budSize * 0.3, budSize * 0.55, budSize * 0.8);
          p.pop();
        };

        const drawFlower = (t: number) => {
          // t: pre-eased bloom progress (caller provides easing)
          const g = t;

          // Subtle breathing
          const breathe = 1 + Math.sin(p.millis() * 0.0012) * 0.02;

          const stemLen = p.map(g, 0, 1, 0, Math.min(p.height, p.width) * 0.22) * breathe;
          const stemW = p.map(g, 0, 1, 0.5, 3.2);

          // Warm halo around flower (hope)
          p.push();
          p.noStroke();
          const haloA = p.map(g, 0, 1, 0, 22);
          p.fill(45, 40, 95, haloA);
          p.ellipse(bloomOrigin.x, bloomOrigin.y - stemLen * 0.65, 220 * g, 220 * g);
          p.pop();

          // Stem
          p.push();
          p.strokeCap(p.ROUND);
          p.noFill();
          p.stroke(110, 35, 40, 80);
          p.strokeWeight(stemW);

          const sway = (p.mouseX / p.width - 0.5) * 8 * easeInOutSine(g);
          const x0 = bloomOrigin.x;
          const y0 = bloomOrigin.y;
          const x3 = bloomOrigin.x + sway;
          const y3 = bloomOrigin.y - stemLen;

          const x1 = x0 + sway * 0.25;
          const y1 = y0 - stemLen * 0.25;
          const x2 = x0 + sway * 0.6;
          const y2 = y0 - stemLen * 0.7;

          p.bezier(x0, y0, x1, y1, x2, y2, x3, y3);
          p.pop();

          // Bloom head position
          const hx = x3;
          const hy = y3;

          // Petals
          const petalCount = 9;
          const open = easeInOutSine(g);
          const petalLen = p.map(open, 0, 1, 6, 64);
          const petalWid = p.map(open, 0, 1, 2, 28);

          p.push();
          p.translate(hx, hy);

          // Petal shadows
          p.noStroke();
          p.fill(10, 25, 15, 20);
          for (let i = 0; i < petalCount; i++) {
            const ang = (p.TWO_PI * i) / petalCount + Math.sin(p.millis() * 0.001 + i) * 0.02;
            p.push();
            p.rotate(ang);
            p.translate(2, 3);
            drawPetalShape(petalLen, petalWid);
            p.pop();
          }

          // Petals (warm bright)
          for (let i = 0; i < petalCount; i++) {
            const ang = (p.TWO_PI * i) / petalCount + Math.sin(p.millis() * 0.0011 + i) * 0.03;
            const hue = p.lerp(12, 48, i / (petalCount - 1));
            const sat = 55;
            const bri = p.lerp(78, 98, open);
            const alpha = p.lerp(0, 95, open);

            p.push();
            p.rotate(ang);
            p.fill(hue, sat, bri, alpha);
            drawPetalShape(petalLen, petalWid);
            p.pop();
          }

          // Core
          p.noStroke();
          p.fill(45, 70, 95, p.lerp(0, 90, open));
          p.ellipse(0, 0, 14 + open * 8, 14 + open * 8);

          p.pop();
        };

        const drawPetalShape = (len: number, wid: number) => {
          // A simple leaf/petal with mild curl
          // NOTE: p5 TypeScript defs bundled here are incomplete for some shape APIs.
          // We intentionally cast to `any` to use the runtime p5 methods.
          const pp = p as any;
          pp.beginShape();
          pp.vertex(0, 0);
          pp.bezierVertex(wid * 0.45, -len * 0.25, wid * 0.55, -len * 0.75, 0, -len);
          pp.bezierVertex(-wid * 0.55, -len * 0.75, -wid * 0.45, -len * 0.25, 0, 0);
          pp.endShape(pp.CLOSE);
        };

        const drawDust = (g: number) => {
          // Emit more during the "breaking through" phase
          if (p.frameCount % 2 === 0 && g > 0.12 && g < 0.55) {
            spawnDust(2, 1);
          }
          if (p.mouseIsPressed && g > 0.15) {
            spawnDust(2, 1.2); // sustained drizzle
          }

          for (let i = dust.length - 1; i >= 0; i--) {
            const d = dust[i];
            d.life += 1;
            d.vx *= 0.99;
            d.vy *= 0.99;
            d.x += d.vx;
            d.y += d.vy + p.random(-0.05, 0.05);

            const k = 1 - d.life / d.maxLife;
            const a = 20 * k;

            p.noStroke();
            p.fill(35, 20, 95, a);
            p.circle(d.x, d.y, d.size);

            if (d.life >= d.maxLife) dust.splice(i, 1);
          }
        };

        p.setup = () => {
          p.createCanvas(p.windowWidth, p.windowHeight);
          p.pixelDensity(1);
          p.colorMode(p.HSB, 360, 100, 100, 100);
          p.background(0);
          regenerate();
        };

        p.windowResized = () => {
          p.resizeCanvas(p.windowWidth, p.windowHeight);
          regenerate();
        };

        p.draw = () => {
          if (pausedRef.current) return;

          // Draw ground
          if (ground) p.image(ground, 0, 0);

          // Time: slow bloom loop with long hold
          const seconds = p.millis() / 1000;
          const cycle = 18;
          const phase = (seconds % cycle) / cycle; // 0..1

          // Phase breakdown (18s loop):
          // 0.00~0.08  dormant
          // 0.08~0.35  bud growing (budT 0→1)
          // 0.35~0.60  burst opening (burstT 0→1, easeOutBack)
          // 0.60~1.00  full bloom hold
          let budT = 0;
          let burstT = 0;
          let bloomStage: "dormant" | "bud" | "burst" | "full" = "dormant";

          if (phase < 0.08) {
            bloomStage = "dormant";
          } else if (phase < 0.35) {
            bloomStage = "bud";
            budT = p.map(phase, 0.08, 0.35, 0, 1);
          } else if (phase < 0.60) {
            bloomStage = "burst";
            budT = 1;
            burstT = p.map(phase, 0.35, 0.60, 0, 1);
          } else {
            bloomStage = "full";
            budT = 1;
          }

          // g: actual bloom growth value fed to drawFlower
          let g = 0;
          if (bloomStage === "burst") {
            g = p.constrain(easeOutBack(burstT), 0, 1.12);
          } else if (bloomStage === "full") {
            g = p.constrain(1 + Math.sin(seconds * 0.8) * 0.01, 0, 1.05);
          }

          // Local brightening around bloom (soil warmth)
          p.push();
          const ctx = p.drawingContext as CanvasRenderingContext2D;
          const r = Math.min(p.width, p.height) * 0.32;
          const grad = ctx.createRadialGradient(
            bloomOrigin.x,
            bloomOrigin.y,
            r * 0.05,
            bloomOrigin.x,
            bloomOrigin.y,
            r
          );
          const warmthAlpha = bloomStage === "bud" ? budT * 0.05 : 0.18 * g;
          grad.addColorStop(0, `rgba(255, 224, 120, ${warmthAlpha})`);
          grad.addColorStop(1, `rgba(255, 224, 120, 0)`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, p.width, p.height);
          p.pop();

          // Render based on stage
          if (bloomStage === "bud") {
            drawBud(budT);
          } else if (bloomStage === "burst" || bloomStage === "full") {
            drawFlower(g);
          }
          drawDust(g);

          // Soft vignette to keep it cinematic
          p.push();
          p.noStroke();
          const vctx = p.drawingContext as CanvasRenderingContext2D;
          const vr = Math.min(p.width, p.height) * 0.85;
          const vgrad = vctx.createRadialGradient(p.width / 2, p.height / 2, vr * 0.2, p.width / 2, p.height / 2, vr);
          vgrad.addColorStop(0, "rgba(0,0,0,0)");
          vgrad.addColorStop(1, "rgba(0,0,0,0.35)");
          vctx.fillStyle = vgrad;
          vctx.fillRect(0, 0, p.width, p.height);
          p.pop();
        };

        p.keyPressed = () => {
          if (p.key === " " || p.key === "Spacebar") {
            pausedRef.current = !pausedRef.current;
            setPaused(pausedRef.current);
          }
          if (p.key === "r" || p.key === "R") {
            seedRef.current = Math.floor(p.random(1_000_000));
            regenerate();
          }
          if (p.key === "h" || p.key === "H") {
            setShowInfo((v) => !v);
          }
          if (p.key === "s" || p.key === "S") {
            p.saveCanvas(`the-blooming-${seedRef.current}`, "png");
          }
        };

        p.mousePressed = () => {
          spawnDust(12, 2.2);
        };

        // public API (from React)
        (p as any).__blooming = {
          regenerate: () => {
            seedRef.current = Math.floor(p.random(1_000_000));
            regenerate();
          },
          togglePause: () => {
            pausedRef.current = !pausedRef.current;
            setPaused(pausedRef.current);
          },
          save: () => {
            p.saveCanvas(`the-blooming-${seedRef.current}`, "png");
          },
        };
      };

      instance = new p5(sketch, containerRef.current!);
      p5Ref.current = instance;
    };

    initP5();

    return () => {
      if (instance) {
        instance.remove();
        p5Ref.current = null;
      }
    };
  }, []);

  return (
    <>
      {/* p5 Canvas container */}
      <div
        ref={containerRef}
        className="fixed inset-0 z-0"
        style={{ touchAction: "none" }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerMove={handlePointerMove}
        onTouchStart={handleTouchStart}
      />

      {/* Info panel (상단 좌측, showInfo일 때만) */}
      <div
        className={`fixed top-4 left-4 z-10 transition-opacity duration-500 ${
          showInfo ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="bg-black/50 backdrop-blur-sm rounded-xl p-4 border border-white/10 max-w-xs">
          <p className="text-white font-semibold text-base mb-1">
            The Blooming (개화)
          </p>
          <p className="text-white/60 text-xs leading-relaxed">
            A flower pushing through cracked earth.
          </p>
          <p className="text-white/40 text-xs mt-2 hidden md:block">
            R: regenerate · Space: pause · S: save · H: info
          </p>
        </div>
      </div>

      {/* Controls bar (하단 중앙, auto-hide) */}
      <div
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-20 transition-opacity duration-500 ${
          controlsVisible ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex gap-2 bg-black/50 backdrop-blur-sm rounded-2xl px-3 py-2 border border-white/10">
          <button
            onClick={(e) => { e.stopPropagation(); callRegenerate(); showControls(); }}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/25 active:bg-white/30 transition-colors text-white text-xl cursor-pointer"
            aria-label="Regenerate"
            title="Regenerate (R)"
          >
            ↺
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); callTogglePause(); showControls(); }}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/25 active:bg-white/30 transition-colors text-white text-xl cursor-pointer"
            aria-label={paused ? "Resume" : "Pause"}
            title={paused ? "Resume (Space)" : "Pause (Space)"}
          >
            {paused ? "▶" : "⏸"}
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); callSave(); showControls(); }}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/25 active:bg-white/30 transition-colors text-white text-xl cursor-pointer"
            aria-label="Save snapshot"
            title="Save snapshot (S)"
          >
            ↓
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setShowInfo((v) => !v); showControls(); }}
            onPointerDown={(e) => e.stopPropagation()}
            className={`w-11 h-11 flex items-center justify-center rounded-xl transition-colors text-white text-xl cursor-pointer ${
              showInfo ? "bg-white/25" : "bg-white/10 hover:bg-white/25"
            } active:bg-white/30`}
            aria-label={showInfo ? "Hide info" : "Show info"}
            title="Toggle info (H)"
          >
            ℹ
          </button>
        </div>
      </div>
    </>
  );
}
