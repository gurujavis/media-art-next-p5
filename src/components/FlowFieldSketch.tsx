"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import type p5Type from "p5";

const PARTICLE_COUNT = 1200;
const NOISE_SCALE = 0.003;
const FADE_ALPHA = 12;
const MAX_SPEED = 3;
const MOUSE_RADIUS = 150;
const MOUSE_FORCE = 0.8;

interface Particle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  hue: number;
}

export default function FlowFieldSketch() {
  const containerRef = useRef<HTMLDivElement>(null);
  const p5Ref = useRef<p5Type | null>(null);
  const pausedRef = useRef(false);
  const seedRef = useRef(0);
  const [paused, setPaused] = useState(false);
  const [showUI, setShowUI] = useState(true);

  const randomizeSeed = useCallback(() => {
    seedRef.current = Math.floor(Math.random() * 100000);
    if (p5Ref.current) {
      p5Ref.current.noiseSeed(seedRef.current);
    }
  }, []);

  const togglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;

    let instance: p5Type | null = null;

    const initP5 = async () => {
      const p5 = (await import("p5")).default;

      const sketch = (p: p5Type) => {
        let particles: Particle[] = [];
        let zOffset = 0;

        const createParticle = (): Particle => ({
          x: p.random(p.width),
          y: p.random(p.height),
          prevX: 0,
          prevY: 0,
          vx: 0,
          vy: 0,
          hue: p.random(360),
        });

        const resetParticles = () => {
          particles = [];
          for (let i = 0; i < PARTICLE_COUNT; i++) {
            particles.push(createParticle());
          }
        };

        p.setup = () => {
          p.createCanvas(p.windowWidth, p.windowHeight);
          p.colorMode(p.HSB, 360, 100, 100, 100);
          p.background(0);
          seedRef.current = Math.floor(p.random(100000));
          p.noiseSeed(seedRef.current);
          resetParticles();
        };

        p.windowResized = () => {
          p.resizeCanvas(p.windowWidth, p.windowHeight);
          p.background(0);
          resetParticles();
        };

        p.draw = () => {
          if (pausedRef.current) return;

          // Fade trail
          p.noStroke();
          p.fill(0, 0, 0, FADE_ALPHA);
          p.rect(0, 0, p.width, p.height);

          zOffset += 0.002;

          for (const particle of particles) {
            particle.prevX = particle.x;
            particle.prevY = particle.y;

            // Flow field angle from 2D noise
            const angle =
              p.noise(
                particle.x * NOISE_SCALE,
                particle.y * NOISE_SCALE,
                zOffset
              ) *
              p.TWO_PI *
              4;

            // Apply flow force
            particle.vx += Math.cos(angle) * 0.2;
            particle.vy += Math.sin(angle) * 0.2;

            // Mouse interaction
            if (p.mouseX > 0 && p.mouseX < p.width && p.mouseY > 0 && p.mouseY < p.height) {
              const dx = particle.x - p.mouseX;
              const dy = particle.y - p.mouseY;
              const dist = Math.sqrt(dx * dx + dy * dy);

              if (dist < MOUSE_RADIUS && dist > 1) {
                const force = (1 - dist / MOUSE_RADIUS) * MOUSE_FORCE;
                if (p.mouseIsPressed) {
                  // Attract on click
                  particle.vx -= (dx / dist) * force;
                  particle.vy -= (dy / dist) * force;
                } else {
                  // Repel on hover
                  particle.vx += (dx / dist) * force * 0.4;
                  particle.vy += (dy / dist) * force * 0.4;
                }
              }
            }

            // Damping
            particle.vx *= 0.95;
            particle.vy *= 0.95;

            // Clamp speed
            const speed = Math.sqrt(
              particle.vx * particle.vx + particle.vy * particle.vy
            );
            if (speed > MAX_SPEED) {
              particle.vx = (particle.vx / speed) * MAX_SPEED;
              particle.vy = (particle.vy / speed) * MAX_SPEED;
            }

            // Update position
            particle.x += particle.vx;
            particle.y += particle.vy;

            // Wrap around edges
            if (particle.x < 0) particle.x = p.width;
            if (particle.x > p.width) particle.x = 0;
            if (particle.y < 0) particle.y = p.height;
            if (particle.y > p.height) particle.y = 0;

            // Neon gradient coloring based on position + speed
            const hue = (particle.x * 0.15 + particle.y * 0.1 + zOffset * 200) % 360;
            const brightness = p.map(speed, 0, MAX_SPEED, 60, 100);
            const alpha = p.map(speed, 0, MAX_SPEED, 30, 90);

            // Draw line from previous to current position
            p.strokeWeight(1.2);
            p.stroke(hue, 80, brightness, alpha);
            const dx = particle.x - particle.prevX;
            const dy = particle.y - particle.prevY;
            // Only draw if not wrapping
            if (Math.abs(dx) < 50 && Math.abs(dy) < 50) {
              p.line(particle.prevX, particle.prevY, particle.x, particle.y);
            }
          }
        };

        p.keyPressed = () => {
          if (p.key === " " || p.key === "Spacebar") {
            pausedRef.current = !pausedRef.current;
            setPaused(pausedRef.current);
          }
          if (p.key === "r" || p.key === "R") {
            seedRef.current = Math.floor(p.random(100000));
            p.noiseSeed(seedRef.current);
            p.background(0);
            resetParticles();
          }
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
      <div ref={containerRef} className="fixed inset-0 z-0" />

      {/* UI Overlay */}
      <div
        className={`fixed top-0 left-0 z-10 p-5 transition-opacity duration-500 ${
          showUI ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="bg-black/50 backdrop-blur-sm rounded-xl p-4 max-w-xs border border-white/10">
          <h1 className="text-lg font-bold text-white mb-2">Flow Field</h1>
          <p className="text-xs text-white/60 leading-relaxed mb-3">
            Generative particle flow driven by 2D Perlin noise.
          </p>
          <ul className="text-xs text-white/50 space-y-1 mb-3">
            <li><span className="text-white/80 font-mono">Hover</span> &mdash; repel particles</li>
            <li><span className="text-white/80 font-mono">Click</span> &mdash; attract particles</li>
            <li><span className="text-white/80 font-mono">Space</span> &mdash; pause / resume</li>
            <li><span className="text-white/80 font-mono">R</span> &mdash; randomize seed</li>
          </ul>
          <div className="flex gap-2">
            <button
              onClick={randomizeSeed}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs rounded-lg transition-colors cursor-pointer"
            >
              Randomize
            </button>
            <button
              onClick={togglePause}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs rounded-lg transition-colors cursor-pointer"
            >
              {paused ? "Resume" : "Pause"}
            </button>
          </div>
        </div>
      </div>

      {/* Toggle UI button */}
      <button
        onClick={() => setShowUI(!showUI)}
        className="fixed top-4 right-4 z-20 w-8 h-8 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center text-white/60 text-xs transition-colors cursor-pointer"
        title={showUI ? "Hide UI" : "Show UI"}
      >
        {showUI ? "x" : "?"}
      </button>
    </>
  );
}
