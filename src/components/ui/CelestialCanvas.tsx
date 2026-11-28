'use client';

import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  baseAlpha: number;
  color: string;
  hasGlow: boolean;
}

export function CelestialCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFinePointer =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    let animationFrameId = 0;
    let isRunning = false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const setupSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    setupSize();

    // Richer, tastefully vibrant cosmic starlight palette
    const colors = [
      'rgba(99, 102, 241, ',  // Electric Indigo
      'rgba(6, 182, 212, ',   // Neon Cyan
      'rgba(244, 63, 94, ',   // Sakura Rose
      'rgba(251, 191, 36, ',  // Solar Amber
      'rgba(167, 139, 250, ', // Orchid Violet
      'rgba(248, 250, 252, '  // Pure Starlight
    ];

    // Keep particle count light on mobile/low-power screens
    const divisor = width < 768 ? 26000 : 18000;
    const maxParticles = width < 768 ? 36 : 68;
    const particleCount = Math.min(Math.floor((width * height) / divisor), maxParticles);
    const particles: Particle[] = [];

    for (let i = 0; i < particleCount; i++) {
      const baseAlpha = Math.random() * 0.45 + 0.18;
      const size = Math.random() * 1.7 + 0.6;
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.22,
        size,
        alpha: baseAlpha,
        baseAlpha,
        color: colors[Math.floor(Math.random() * colors.length)],
        hasGlow: size > 1.65
      });
    }

    let mouseX = -1000;
    let mouseY = -1000;

    const handleMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };

    const handleResize = () => {
      setupSize();
      if (prefersReducedMotion) drawFrame(0);
    };

    if (isFinePointer && !prefersReducedMotion) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
    }
    window.addEventListener('resize', handleResize);

    let time = 0;

    const drawFrame = (dtStep: number) => {
      time += dtStep;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (dtStep > 0) {
          p.x += p.vx;
          p.y += p.vy;

          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;

          p.alpha = p.baseAlpha + Math.sin(time + i) * 0.18;

          if (isFinePointer && mouseX > 0) {
            const dx = mouseX - p.x;
            const dy = mouseY - p.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 12000 && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const force = (110 - dist) / 110;
              p.x -= (dx / dist) * force * 1.1;
              p.y -= (dy / dist) * force * 1.1;
            }
          }
        }

        const clampedAlpha = Math.max(0.08, Math.min(0.85, p.alpha));

        // Soft outer halo without expensive canvas shadowBlur
        if (p.hasGlow) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = `${p.color}${(clampedAlpha * 0.22).toFixed(2)})`;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `${p.color}${clampedAlpha.toFixed(2)})`;
        ctx.fill();
      }
    };

    if (prefersReducedMotion) {
      drawFrame(0);
      return () => {
        window.removeEventListener('resize', handleResize);
      };
    }

    const render = () => {
      if (!isRunning) return;
      drawFrame(0.025);
      animationFrameId = requestAnimationFrame(render);
    };

    const startLoop = () => {
      if (isRunning || document.hidden) return;
      isRunning = true;
      animationFrameId = requestAnimationFrame(render);
    };

    const stopLoop = () => {
      isRunning = false;
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = 0;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (isFinePointer) {
        window.removeEventListener('mousemove', handleMouseMove);
      }
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0 opacity-75"
      aria-hidden="true"
    />
  );
}
