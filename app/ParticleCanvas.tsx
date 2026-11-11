"use client";

import { useEffect, useRef, useState } from "react";

type Mode = "sparkle" | "fireworks" | "vortex";

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number; // remaining frames
  maxLife: number;
  size: number;
  hue: number;
};

const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "sparkle", label: "Sparkle", hint: "Drag to paint a glowing trail" },
  { id: "fireworks", label: "Fireworks", hint: "Tap or click to launch a burst" },
  { id: "vortex", label: "Vortex", hint: "Move your pointer to steer the swirl" },
];

const MAX_PARTICLES = 4000;

export default function ParticleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("sparkle");
  const modeRef = useRef<Mode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const particles: Particle[] = [];
    // Active pointers keyed by pointerId, so multi-touch works.
    const pointers = new Map<number, { x: number; y: number; px: number; py: number }>();
    // Where the vortex swirls. null means the middle of the screen.
    let vortexCenter: { x: number; y: number } | null = null;
    let hue = 0;
    let raf = 0;
    ctx.lineCap = "round";

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
    };
    resize();
    window.addEventListener("resize", resize);

    const spawn = (p: Omit<Particle, "maxLife">) => {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({ ...p, maxLife: p.life });
    };

    const burst = (x: number, y: number) => {
      const count = 120;
      const baseHue = Math.random() * 360;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const speed = 2 + Math.random() * 5;
        spawn({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 60 + Math.random() * 40,
          size: 1.5 + Math.random() * 2,
          hue: baseHue + Math.random() * 40,
        });
      }
    };

    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY });
      if (modeRef.current === "fireworks") burst(e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      // The vortex follows the pointer once it has moved over the canvas.
      vortexCenter = { x: e.clientX, y: e.clientY };
      const p = pointers.get(e.pointerId);
      if (p) {
        p.x = e.clientX;
        p.y = e.clientY;
      } else if (e.pointerType === "mouse" && modeRef.current === "sparkle") {
        // Mouse hover also paints in sparkle mode, for a livelier demo.
        sparkleAt(e.clientX, e.clientY, e.movementX, e.movementY, 3);
      }
    };
    const onUp = (e: PointerEvent) => pointers.delete(e.pointerId);

    const sparkleAt = (x: number, y: number, dx: number, dy: number, n: number) => {
      for (let i = 0; i < n; i++) {
        spawn({
          x,
          y,
          vx: dx * 0.15 + (Math.random() - 0.5) * 3,
          vy: dy * 0.15 + (Math.random() - 0.5) * 3,
          life: 40 + Math.random() * 30,
          size: 1 + Math.random() * 3,
          hue: hue + Math.random() * 30,
        });
      }
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    const tick = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const m = modeRef.current;
      hue = (hue + 0.8) % 360;

      // Clear every frame. Trails come from drawing each particle as a streak
      // (a semi-transparent fade would leave gray ghosts from 8-bit rounding).
      ctx.clearRect(0, 0, w, h);

      const vortex = vortexCenter ?? { x: w / 2, y: h / 2 };

      // The vortex swirls continuously, no pointer press needed.
      if (m === "vortex") {
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = 150 + Math.random() * 100;
          spawn({
            x: vortex.x + Math.cos(a) * r,
            y: vortex.y + Math.sin(a) * r,
            vx: 0,
            vy: 0,
            life: 120,
            size: 1 + Math.random() * 2,
            hue: hue + 180 + Math.random() * 40,
          });
        }
      }

      // Emit from held pointers.
      for (const p of pointers.values()) {
        if (m === "sparkle") {
          sparkleAt(p.x, p.y, p.x - p.px, p.y - p.py, 6);
        }
        p.px = p.x;
        p.py = p.y;
      }

      ctx.globalCompositeOperation = "lighter";
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];

        if (m === "vortex") {
          // Pull toward the vortex center with a tangential spin.
          const dx = vortex.x - pt.x;
          const dy = vortex.y - pt.y;
          const dist = Math.max(Math.hypot(dx, dy), 10);
          pt.vx += (dx / dist) * 0.35 + (-dy / dist) * 0.5;
          pt.vy += (dy / dist) * 0.35 + (dx / dist) * 0.5;
          pt.vx *= 0.95;
          pt.vy *= 0.95;
        } else if (m === "fireworks") {
          pt.vy += 0.06; // gravity
          pt.vx *= 0.98;
          pt.vy *= 0.98;
        } else {
          pt.vx *= 0.96;
          pt.vy *= 0.96;
          pt.vy -= 0.02; // slight float
        }

        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life--;

        if (pt.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        const t = pt.life / pt.maxLife;
        ctx.strokeStyle = `hsla(${pt.hue}, 100%, 60%, ${t})`;
        ctx.lineWidth = pt.size * (0.5 + t);
        ctx.beginPath();
        ctx.moveTo(pt.x - pt.vx * 4, pt.y - pt.vy * 4);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const current = MODES.find((m) => m.id === mode)!;

  return (
    <>
      <canvas ref={canvasRef} className="canvas" />
      <div className="toolbar">
        {MODES.map((m) => (
          <button
            key={m.id}
            className={m.id === mode ? "active" : ""}
            onClick={() => setMode(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="hint">{current.hint}</p>
    </>
  );
}
