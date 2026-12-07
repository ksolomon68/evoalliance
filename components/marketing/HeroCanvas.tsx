"use client";

import { useEffect, useRef } from "react";

interface Node {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  depth: number;
  phase: number;
}

interface Pulse {
  fromIdx: number;
  toIdx: number;
  progress: number;
  speed: number;
}

/**
 * High-DPI, pointer-reactive architectural constellation canvas.
 * Pauses automatically when scrolled out of view or when prefers-reduced-motion is enabled.
 */
export function HeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isVisible = true;
    let frameCount = 0;

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    let nodes: Node[] = [];
    const pulses: Pulse[] = [];

    const seedNodes = (w: number, h: number) => {
      const area = w * h;
      const count = Math.max(24, Math.min(64, Math.floor(area / 22000)));
      const next: Node[] = [];
      for (let i = 0; i < count; i++) {
        const depth = 0.45 + Math.random() * 0.55;
        next.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.28 * depth,
          vy: (Math.random() - 0.5) * 0.28 * depth,
          radius: (1.1 + Math.random() * 1.35) * depth,
          depth,
          phase: Math.random() * Math.PI * 2,
        });
      }
      nodes = next;
      pulses.length = 0;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (nodes.length === 0) {
        seedNodes(width, height);
      } else {
        for (const n of nodes) {
          n.x = Math.min(width, Math.max(0, n.x));
          n.y = Math.min(height, Math.max(0, n.y));
        }
      }
    };

    const drawGrid = () => {
      const step = 64;
      ctx.save();
      ctx.strokeStyle = "rgba(86, 218, 240, 0.032)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = step; x < width; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = step; y < height; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // Subtle architectural crosshairs at every 4th intersection
      ctx.strokeStyle = "rgba(34, 200, 229, 0.11)";
      ctx.beginPath();
      for (let x = step * 2; x < width; x += step * 4) {
        for (let y = step * 2; y < height; y += step * 4) {
          ctx.moveTo(x - 3.5, y + 0.5);
          ctx.lineTo(x + 4.5, y + 0.5);
          ctx.moveTo(x + 0.5, y - 3.5);
          ctx.lineTo(x + 0.5, y + 4.5);
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    const renderFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      drawGrid();

      const maxLinkDist = width < 640 ? 115 : 155;
      const pointerRadius = 210;

      if (animate) {
        frameCount++;
        for (const n of nodes) {
          n.x += n.vx;
          n.y += n.vy;

          if (n.x < -12) n.x = width + 12;
          if (n.x > width + 12) n.x = -12;
          if (n.y < -12) n.y = height + 12;
          if (n.y > height + 12) n.y = -12;

          if (pointer.active) {
            const dx = pointer.x - n.x;
            const dy = pointer.y - n.y;
            const distSq = dx * dx + dy * dy;
            if (distSq > 900 && distSq < pointerRadius * pointerRadius) {
              const dist = Math.sqrt(distSq);
              const pull = (1 - dist / pointerRadius) * 0.018 * n.depth;
              n.x += (dx / dist) * pull * 8;
              n.y += (dy / dist) * pull * 8;
            }
          }
        }
      }

      // Draw network edges
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxLinkDist) {
            const proximity = 1 - dist / maxLinkDist;
            let boost = 0;
            if (pointer.active) {
              const midX = (a.x + b.x) * 0.5;
              const midY = (a.y + b.y) * 0.5;
              const pDist = Math.hypot(pointer.x - midX, pointer.y - midY);
              if (pDist < pointerRadius) {
                boost = (1 - pDist / pointerRadius) * 0.28;
              }
            }

            const alpha = proximity * 0.14 + boost;
            ctx.strokeStyle =
              boost > 0.05
                ? `rgba(86, 218, 240, ${Math.min(0.5, alpha)})`
                : `rgba(34, 200, 229, ${alpha})`;
            ctx.lineWidth = boost > 0.08 ? 1.1 : 0.75;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();

            // Occasionally spawn a traveling signal packet along a connected edge
            if (
              animate &&
              pulses.length < 7 &&
              frameCount % 22 === 0 &&
              Math.random() < 0.04
            ) {
              pulses.push({
                fromIdx: i,
                toIdx: j,
                progress: 0,
                speed: 0.012 + Math.random() * 0.014,
              });
            }
          }
        }
      }

      // Pointer radial links
      if (pointer.active) {
        for (const n of nodes) {
          const dist = Math.hypot(pointer.x - n.x, pointer.y - n.y);
          if (dist < 150) {
            const alpha = (1 - dist / 150) * 0.24;
            ctx.strokeStyle = `rgba(117, 223, 234, ${alpha})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(pointer.x, pointer.y);
            ctx.lineTo(n.x, n.y);
            ctx.stroke();
          }
        }
      }

      // Draw traveling signal pulses
      if (animate) {
        for (let k = pulses.length - 1; k >= 0; k--) {
          const p = pulses[k];
          p.progress += p.speed;
          if (p.progress >= 1) {
            pulses.splice(k, 1);
            continue;
          }
          const from = nodes[p.fromIdx];
          const to = nodes[p.toIdx];
          if (!from || !to) {
            pulses.splice(k, 1);
            continue;
          }
          const px = from.x + (to.x - from.x) * p.progress;
          const py = from.y + (to.y - from.y) * p.progress;
          const glow = ctx.createRadialGradient(px, py, 0, px, py, 8);
          glow.addColorStop(0, "rgba(117, 223, 234, 0.95)");
          glow.addColorStop(0.4, "rgba(34, 200, 229, 0.35)");
          glow.addColorStop(1, "rgba(34, 200, 229, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(px, py, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw nodes
      const time = frameCount * 0.025;
      for (const n of nodes) {
        const twinkle = animate ? 0.65 + 0.35 * Math.sin(time + n.phase) : 0.85;
        let highlight = 0;
        if (pointer.active) {
          const dist = Math.hypot(pointer.x - n.x, pointer.y - n.y);
          if (dist < pointerRadius) {
            highlight = 1 - dist / pointerRadius;
          }
        }

        const r = n.radius + highlight * 1.25;
        ctx.fillStyle =
          highlight > 0.2
            ? `rgba(117, 223, 234, ${0.55 + highlight * 0.45})`
            : `rgba(86, 218, 240, ${0.22 + twinkle * 0.32 * n.depth})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = () => {
      if (isVisible) {
        renderFrame(true);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
        pointer.x = x;
        pointer.y = y;
        pointer.active = true;
      } else {
        pointer.active = false;
      }
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    resize();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion) renderFrame(false);
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(canvas);

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);

    if (reducedMotion) {
      renderFrame(false);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="hero-canvas"
      aria-hidden="true"
    />
  );
}
