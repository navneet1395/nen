"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";

const CELL = 12;
const SHADE_GLYPHS = ["@", "#", "%", "*", "+", "=", "-", ":", "."];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function zoneWeight(progress: number, center: number, radius: number): number {
  const d = Math.abs(progress - center) / radius;
  if (d >= 1) return 0;
  const t = 1 - d;
  return t * t * (3 - 2 * t);
}

/** Deterministic hash in [0, 1) per grid cell so glyph texture never flickers. */
function cellHash(gx: number, gy: number, seed: number): number {
  let h = (gx * 374761393 + gy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function paintGridCell(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  r: number,
  g: number,
  b: number,
  bgAlpha: number,
  glyph: string,
  inkColor: string,
  inkAlpha: number,
) {
  const px = gx * CELL;
  const py = gy * CELL;
  if (bgAlpha > 0.01) {
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${bgAlpha.toFixed(3)})`;
    ctx.fillRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
  }
  if (glyph && inkAlpha > 0.02) {
    ctx.fillStyle = inkColor.replace("ALPHA", inkAlpha.toFixed(3));
    ctx.fillText(glyph, px + CELL * 0.5, py + CELL * 0.52);
  }
}

function plotWorldCell(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  cols: number,
  rows: number,
  r: number,
  g: number,
  b: number,
  bgAlpha: number,
  glyph: string,
  inkTemplate: string,
  inkAlpha: number,
) {
  const gx = Math.floor(wx / CELL);
  const gy = Math.floor(wy / CELL);
  if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return;
  paintGridCell(ctx, gx, gy, r, g, b, bgAlpha, glyph, inkTemplate, inkAlpha);
}

interface Creature {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  turnRate: number;
  span: number;
  phase: number;
  seed: number;
  variety: number;
}

interface FrogState {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  heading: number;
  span: number;
  phase: number;
  leaping: boolean;
  s: number;
  dur: number;
  waitUntil: number;
  seed: number;
}

function rasterizeShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  heading: number,
  radiusPx: number,
  cols: number,
  rows: number,
  alphaMul: number,
  isDark: boolean,
  evalCell: (
    lx: number,
    ly: number,
    gx: number,
    gy: number,
  ) => { r: number; g: number; b: number; bgA: number; glyph: string; inkA: number; eye?: boolean } | null,
) {
  const minGx = Math.max(0, Math.floor((cx - radiusPx) / CELL));
  const maxGx = Math.min(cols - 1, Math.ceil((cx + radiusPx) / CELL));
  const minGy = Math.max(0, Math.floor((cy - radiusPx) / CELL));
  const maxGy = Math.min(rows - 1, Math.ceil((cy + radiusPx) / CELL));

  const cos = Math.cos(-heading);
  const sin = Math.sin(-heading);
  const inkTemplate = isDark ? "rgba(232, 244, 252, ALPHA)" : "rgba(15, 23, 42, ALPHA)";

  for (let gy = minGy; gy <= maxGy; gy++) {
    const py = (gy + 0.5) * CELL - cy;
    for (let gx = minGx; gx <= maxGx; gx++) {
      const px = (gx + 0.5) * CELL - cx;
      const lx = (px * cos - py * sin) / radiusPx;
      const ly = (px * sin + py * cos) / radiusPx;
      const res = evalCell(lx, ly, gx, gy);
      if (!res) continue;

      if (res.eye) {
        const px0 = gx * CELL;
        const py0 = gy * CELL;
        ctx.fillStyle = `rgba(248, 250, 252, ${(0.92 * alphaMul).toFixed(3)})`;
        ctx.fillRect(px0 + 0.5, py0 + 0.5, CELL - 1, CELL - 1);
        ctx.fillStyle = `rgba(10, 15, 28, ${(0.95 * alphaMul).toFixed(3)})`;
        ctx.fillText("●", px0 + CELL * 0.5, py0 + CELL * 0.52);
      } else {
        paintGridCell(
          ctx,
          gx,
          gy,
          res.r,
          res.g,
          res.b,
          res.bgA * alphaMul,
          res.glyph,
          inkTemplate,
          res.inkA * alphaMul,
        );
      }
    }
  }
}

function drawCellButterfly(
  ctx: CanvasRenderingContext2D,
  b: Creature,
  t: number,
  cols: number,
  rows: number,
  alphaMul: number,
  isDark: boolean,
) {
  const open = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.cos(t * 7.2 + b.phase), 0.85);
  const wingTilt = b.heading + 0.06 * Math.sin(t * 7.2 + b.phase);

  rasterizeShape(ctx, b.x, b.y, wingTilt, b.span, cols, rows, alphaMul, isDark, (lx, ly, gx, gy) => {
    const ay = Math.abs(ly);
    if (ay < 0.08 && lx > -0.45 && lx < 0.45) {
      return {
        r: 20,
        g: 26,
        b: 54,
        bgA: isDark ? 0.8 : 0.55,
        glyph: lx > 0.25 ? "v" : "│",
        inkA: isDark ? 0.85 : 0.7,
      };
    }

    const wy = ay / Math.max(0.14, open);
    const fore = Math.hypot((lx - 0.14) / 0.42, (wy - 0.46) / 0.44);
    const hind = Math.hypot((lx + 0.24) / 0.34, (wy - 0.32) / 0.34);
    const d = Math.min(fore, hind);
    if (d > 1) return null;

    const h = cellHash(gx, gy, b.seed);
    const rim = d > 0.82;
    const spot = d > 0.82 && d < 0.94 && h > 0.72;
    const glyph = SHADE_GLYPHS[Math.min(SHADE_GLYPHS.length - 1, Math.floor(d * 6 + h * 2))];

    if (spot) {
      return { r: 236, g: 240, b: 255, bgA: isDark ? 0.75 : 0.55, glyph: "o", inkA: 0.7 };
    }
    if (rim) {
      return { r: 22, g: 28, b: 62, bgA: isDark ? 0.75 : 0.48, glyph, inkA: isDark ? 0.75 : 0.55 };
    }
    const blueBoost = b.variety % 2 === 0 ? 0 : 28;
    return {
      r: 50 + Math.round(55 * (1 - d)) + blueBoost,
      g: 130 + Math.round(65 * (1 - d)),
      b: 255,
      bgA: isDark ? 0.52 : 0.36,
      glyph,
      inkA: isDark ? 0.82 : 0.65,
    };
  });
}

function drawCellFrog(
  ctx: CanvasRenderingContext2D,
  f: FrogState,
  t: number,
  cols: number,
  rows: number,
  alphaMul: number,
  isDark: boolean,
) {
  const arc = f.leaping ? 4 * f.s * (1 - f.s) : 0;
  const span = f.span * (1 + 0.32 * arc);
  const stretch = f.leaping ? 1.25 : 1 + 0.04 * Math.sin(t * 5 + f.phase);

  rasterizeShape(ctx, f.x, f.y, f.heading, span, cols, rows, alphaMul, isDark, (lx, ly, gx, gy) => {
    const h = cellHash(gx, gy, f.seed);

    if (Math.hypot(lx - 0.32, Math.abs(ly) - 0.24) < 0.14) {
      return { r: 255, g: 255, b: 255, bgA: 1, glyph: "●", inkA: 1, eye: true };
    }

    const body = Math.hypot(lx / (0.58 * stretch), ly / 0.52);
    const legL = Math.hypot((lx + 0.38) / 0.32, (Math.abs(ly) - 0.44) / 0.26);
    const d = Math.min(body, legL);
    if (d > 1) return null;

    const rim = d > 0.78;
    const glyph = SHADE_GLYPHS[Math.min(SHADE_GLYPHS.length - 1, Math.floor(d * 5 + h * 3))];
    return {
      r: rim ? 62 : 104,
      g: rim ? 128 : 184,
      b: rim ? 48 : 76,
      bgA: isDark ? (rim ? 0.55 : 0.48) : (rim ? 0.42 : 0.36),
      glyph,
      inkA: isDark ? 0.85 : 0.68,
    };
  });
}

function koiHalfWidth(k: number): number {
  if (k < 0.12) return 0.1 * Math.pow(Math.sin((k / 0.12) * (Math.PI / 2)), 0.6);
  if (k < 0.35) return 0.1 + 0.016 * Math.sin(((k - 0.12) / 0.23) * (Math.PI / 2));
  if (k < 0.82) return 0.116 - 0.088 * smoothstep(0.35, 0.82, k);
  return 0.028 + ((k - 0.82) / 0.18) * 0.1;
}

function koiBlotch(k: number, c: number, seed: number): number {
  return (
    Math.sin(k * 11 + seed) * Math.cos(c * 22 + seed * 1.3) +
    0.6 * Math.sin(k * 23 + c * 15 + seed * 2.1) +
    0.35 * Math.sin(k * 5 - seed * 0.7)
  );
}

function drawCellKoi(
  ctx: CanvasRenderingContext2D,
  k: Creature,
  t: number,
  cols: number,
  rows: number,
  alphaMul: number,
  isDark: boolean,
) {
  const finPulse = 0.8 + 0.2 * Math.sin(t * 3.5 + k.phase);
  const cream: readonly [number, number, number] = isDark ? [244, 240, 230] : [222, 217, 206];
  const finCol: readonly [number, number, number] = isDark ? [236, 226, 214] : [206, 196, 182];
  const vermilion: readonly [number, number, number] = [222, 66, 40];
  const sumi: readonly [number, number, number] = [34, 34, 40];
  const ogonGold: readonly [number, number, number] = [238, 182, 64];

  rasterizeShape(ctx, k.x, k.y, k.heading, k.span, cols, rows, alphaMul, isDark, (lx, ly, gx, gy) => {
    const u = 0.48 - lx;
    if (u < 0 || u > 1.0) return null;

    const spineY = 0.055 * Math.pow(u, 1.6) * Math.sin(t * 4.6 - u * 4.5 + k.phase);
    const c = ly - spineY;
    const hAbs = Math.abs(c);
    const halfW = koiHalfWidth(u);

    if (Math.hypot(u - 0.09, hAbs - halfW * 0.56) < 0.045) {
      return { r: 255, g: 255, b: 255, bgA: 1, glyph: "●", inkA: 1, eye: true };
    }

    const pecFin =
      u > 0.17 &&
      u < 0.34 &&
      hAbs > halfW &&
      hAbs < halfW + 0.095 * finPulse * Math.sin(((u - 0.17) / 0.17) * Math.PI);
    const pelFin =
      u > 0.48 &&
      u < 0.6 &&
      hAbs > halfW &&
      hAbs < halfW + 0.048 * Math.sin(((u - 0.48) / 0.12) * Math.PI);

    if (hAbs > halfW) {
      if (pecFin || pelFin) {
        return {
          r: finCol[0],
          g: finCol[1],
          b: finCol[2],
          bgA: isDark ? 0.36 : 0.32,
          glyph: "-",
          inkA: isDark ? 0.72 : 0.55,
        };
      }
      return null;
    }

    if (u > 0.82) {
      if (u > 0.93 && hAbs < ((u - 0.93) / 0.07) * 0.06) return null;
      return {
        r: finCol[0],
        g: finCol[1],
        b: finCol[2],
        bgA: isDark ? 0.44 : 0.38,
        glyph: u > 0.9 ? "/" : "=",
        inkA: isDark ? 0.78 : 0.62,
      };
    }

    const h = cellHash(gx, gy, k.seed);
    const glyph = SHADE_GLYPHS[Math.min(SHADE_GLYPHS.length - 1, Math.floor((hAbs / halfW) * 5 + h * 3))];
    const hasRed = koiBlotch(u, c, k.seed * 0.37) > 0.25;

    if (k.variety === 2) {
      return {
        r: ogonGold[0],
        g: ogonGold[1],
        b: ogonGold[2],
        bgA: isDark ? 0.58 : 0.44,
        glyph,
        inkA: isDark ? 0.86 : 0.68,
      };
    }
    if (k.variety === 1 && cellHash(Math.round(u * 26), Math.round(c * 48), k.seed) > 0.88 && u > 0.15) {
      return {
        r: sumi[0],
        g: sumi[1],
        b: sumi[2],
        bgA: isDark ? 0.78 : 0.62,
        glyph: "@",
        inkA: isDark ? 0.85 : 0.72,
      };
    }
    if (hasRed && u < 0.8) {
      return {
        r: vermilion[0],
        g: vermilion[1],
        b: vermilion[2],
        bgA: isDark ? 0.66 : 0.52,
        glyph,
        inkA: isDark ? 0.88 : 0.72,
      };
    }
    return {
      r: cream[0],
      g: cream[1],
      b: cream[2],
      bgA: isDark ? 0.54 : 0.44,
      glyph,
      inkA: isDark ? 0.82 : 0.65,
    };
  });
}

function drawCellJellyfish(
  ctx: CanvasRenderingContext2D,
  j: Creature,
  t: number,
  cols: number,
  rows: number,
  alphaMul: number,
  isDark: boolean,
) {
  // Upright, unmistakably recognizable pixelated moon jellyfish
  const phase = t * 0.55 * Math.PI * 2 + j.phase;
  const cycle = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
  // Smooth bell contraction / relaxation pulse
  const squeeze = cycle < 0.24 ? smoothstep(0, 0.24, cycle) : 1 - smoothstep(0.24, 1, cycle);
  const pulseGlow = cycle < 0.18 ? smoothstep(0, 0.18, cycle) : Math.exp(-(cycle - 0.18) * 4.2);

  // Bell dimensions (wider & slightly flatter on relaxation, taller & narrower on pulse)
  const bellRx = 0.34 * (1 - 0.12 * squeeze);
  const bellRy = 0.26 * (1 + 0.14 * squeeze);
  const bellCy = -0.22; // Bell sits cleanly at top; arms & tentacles hang DOWN

  // Gentle natural upright tilt only (never sideways/mangled)
  const tilt = Math.max(-0.18, Math.min(0.18, j.vx * 0.008 + Math.sin(t * 0.45 + j.phase) * 0.06));
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const toWorldX = (lx: number, ly: number) => j.x + (lx * cos - ly * sin) * j.span;
  const toWorldY = (lx: number, ly: number) => j.y + (lx * sin + ly * cos) * j.span;

  // Cohesive bioluminescent ice-cyan / soft periwinkle palette (variety alternates tint)
  const isLavender = j.variety === 1;
  const bellBase: readonly [number, number, number] = isLavender ? [126, 168, 240] : [56, 189, 248];
  const bellTip: readonly [number, number, number] = isLavender ? [196, 224, 255] : [186, 238, 255];
  const rimCol: readonly [number, number, number] = isLavender ? [220, 235, 255] : [224, 246, 255];
  const gonadCol: readonly [number, number, number] = isLavender ? [196, 181, 253] : [165, 243, 252];
  const armCol: readonly [number, number, number] = isLavender ? [147, 185, 245] : [103, 212, 245];
  const tentacleCol: readonly [number, number, number] = isLavender ? [165, 198, 250] : [125, 211, 252];

  const inkTemplate = isDark ? "rgba(232, 248, 255, ALPHA)" : "rgba(12, 74, 110, ALPHA)";

  // 1. 7 delicate trailing tentacles hanging vertically below the scalloped rim
  const rimY = bellCy + 0.04;
  for (let m = 0; m < 7; m++) {
    const frac = m / 6 - 0.5; // -0.5 .. 0.5
    const anchorX = frac * 2 * bellRx * 0.88;
    const len = (0.72 + (1 - Math.abs(frac) * 1.1) * 0.34) * (0.9 + 0.16 * cellHash(j.seed, m, 4));
    const steps = 11;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const lx =
        anchorX * (1 - 0.14 * u) +
        Math.sin(phase - u * 4.2 + m * 1.15) * (0.045 * u);
      const ly = rimY + u * len * (1 + 0.08 * squeeze);
      const fade = (1 - u * 0.65) * alphaMul;
      plotWorldCell(
        ctx,
        toWorldX(lx, ly),
        toWorldY(lx, ly),
        cols,
        rows,
        tentacleCol[0],
        tentacleCol[1],
        tentacleCol[2],
        (isDark ? 0.22 : 0.18) * fade,
        u > 0.72 ? "." : u > 0.35 ? ":" : "|",
        inkTemplate,
        (isDark ? 0.72 : 0.58) * fade,
      );
    }
  }

  // 2. 4 central ruffled oral arms (thicker ribbons hanging straight down)
  for (let m = 0; m < 4; m++) {
    const anchorX = (m / 3 - 0.5) * bellRx * 0.72;
    const len = (0.56 + (m === 1 || m === 2 ? 0.16 : 0)) * (0.92 + 0.12 * cellHash(j.seed, m, 9));
    const steps = 9;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const lx =
        anchorX * (1 - 0.25 * u) +
        Math.sin(phase * 0.9 - u * 3.8 + m * 1.6) * (0.038 * u);
      const ly = rimY + u * len;
      const fade = (1 - u * 0.42) * alphaMul;
      plotWorldCell(
        ctx,
        toWorldX(lx, ly),
        toWorldY(lx, ly),
        cols,
        rows,
        armCol[0],
        armCol[1],
        armCol[2],
        (isDark ? 0.44 : 0.34) * fade,
        "{}~|"[k % 4],
        inkTemplate,
        (isDark ? 0.86 : 0.68) * fade,
      );
    }
  }

  // 3. Translucent hemispherical umbrella bell (upright dome + scalloped lower edge)
  const minGx = Math.max(0, Math.floor((j.x - j.span * 0.5) / CELL));
  const maxGx = Math.min(cols - 1, Math.ceil((j.x + j.span * 0.5) / CELL));
  const minGy = Math.max(0, Math.floor((j.y - j.span * 0.6) / CELL));
  const maxGy = Math.min(rows - 1, Math.ceil((j.y + j.span * 0.15) / CELL));
  const invCos = Math.cos(-tilt);
  const invSin = Math.sin(-tilt);

  for (let gy = minGy; gy <= maxGy; gy++) {
    const py = (gy + 0.5) * CELL - j.y;
    for (let gx = minGx; gx <= maxGx; gx++) {
      const px = (gx + 0.5) * CELL - j.x;
      const lx = (px * invCos - py * invSin) / j.span;
      const ly = (px * invSin + py * invCos) / j.span;

      const nx = lx / bellRx;
      const ny = (ly - bellCy) / bellRy;

      // Only upper hemisphere + gentle scalloped skirt right under the midline
      if (Math.abs(nx) > 1.12 || ny < -1.12 || ny > 0.24) continue;

      const d2 = nx * nx + ny * ny;
      const scallop = 0.09 + 0.06 * Math.cos(nx * Math.PI * 5);

      if (ny > scallop || d2 > 1.0) {
        // Soft faint outer bioluminescent rim halo
        if (ny <= scallop + 0.06 && d2 <= 1.18) {
          paintGridCell(
            ctx,
            gx,
            gy,
            rimCol[0],
            rimCol[1],
            rimCol[2],
            (isDark ? 0.12 : 0.08) * alphaMul,
            ".",
            inkTemplate,
            (isDark ? 0.42 : 0.3) * alphaMul,
          );
        }
        continue;
      }

      const d = Math.sqrt(d2);
      const isScallopEdge = ny > scallop - 0.16;
      const isOuterRim = d > 0.84;

      // Signature Moon Jellyfish horseshoe gonads inside the dome
      const gonadDist = Math.min(
        Math.hypot(nx + 0.32, ny + 0.24),
        Math.hypot(nx - 0.32, ny + 0.24),
      );
      const isGonad = gonadDist > 0.11 && gonadDist < 0.24 && ny < -0.05;

      // Radial ribs
      const isRib = !isOuterRim && ny < 0 && Math.abs(Math.sin(nx * Math.PI * 3.5)) < 0.14;

      if (isScallopEdge || isOuterRim) {
        paintGridCell(
          ctx,
          gx,
          gy,
          rimCol[0],
          rimCol[1],
          rimCol[2],
          (isDark ? 0.62 : 0.44) * alphaMul,
          isScallopEdge ? "o" : "=",
          inkTemplate,
          (isDark ? 0.92 : 0.72) * alphaMul,
        );
        continue;
      }

      if (isGonad) {
        paintGridCell(
          ctx,
          gx,
          gy,
          gonadCol[0],
          gonadCol[1],
          gonadCol[2],
          (isDark ? 0.68 : 0.5) * alphaMul,
          "%",
          inkTemplate,
          (isDark ? 0.92 : 0.72) * alphaMul,
        );
        continue;
      }

      const h = cellHash(gx, gy, j.seed);
      const topHighlight = clamp01(-ny);
      const glow = 1 + 0.18 * pulseGlow;
      const r = Math.min(255, Math.round((bellBase[0] + (bellTip[0] - bellBase[0]) * topHighlight) * glow));
      const g = Math.min(255, Math.round((bellBase[1] + (bellTip[1] - bellBase[1]) * topHighlight) * glow));
      const b = Math.min(255, Math.round((bellBase[2] + (bellTip[2] - bellBase[2]) * topHighlight) * glow));
      const glyph = isRib ? "|" : topHighlight > 0.62 ? "*" : h > 0.5 ? "+" : ":";

      paintGridCell(
        ctx,
        gx,
        gy,
        r,
        g,
        b,
        (isDark ? (isRib ? 0.56 : 0.44) : (isRib ? 0.42 : 0.3)) * alphaMul,
        glyph,
        inkTemplate,
        (isDark ? 0.86 : 0.64) * alphaMul,
      );
    }
  }
}

function advanceCreature(
  c: Creature,
  dt: number,
  t: number,
  width: number,
  height: number,
  pointer: { x: number; y: number },
  speedMul: number,
) {
  const prevHeading = c.heading;
  const wobble = Math.sin(t * 0.8 + c.phase) * 10;
  c.x += (c.vx + wobble * 0.35) * speedMul * dt;
  c.y += (c.vy + Math.cos(t * 0.6 + c.phase) * 4) * speedMul * dt;
  const targetHeading = Math.atan2(c.vy, c.vx + wobble * 0.35);
  c.turnRate = dt > 0 ? (targetHeading - prevHeading) / dt : 0;
  c.heading = targetHeading;

  const dx = c.x - pointer.x;
  const dy = c.y - pointer.y;
  const distSq = dx * dx + dy * dy;
  if (distSq < 150 * 150 && distSq > 1) {
    const dist = Math.sqrt(distSq);
    const push = ((150 - dist) / 150) * 45 * dt;
    c.x += (dx / dist) * push;
    c.y += (dy / dist) * push;
  }

  const pad = c.span * 1.4;
  if (c.y < -pad) c.y = height + pad;
  if (c.y > height + pad) c.y = -pad;
  if (c.x < -pad) c.x = width + pad;
  if (c.x > width + pad) c.x = -pad;
}

/** Computes responsive count & scale using viewport area (like ascii-animals-extension). */
function buildResponsivePopulation(width: number, height: number) {
  const area = width * height;
  const scale = clamp01((width - 360) / 1080) * 0.32 + 0.72; // ~0.72 on mobile -> ~1.04 on desktop

  const countFor = (areaPerUnit: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(area / (areaPerUnit * 3.8))));

  const butterflyCount = countFor(48000, 2, 6);
  const frogCount = countFor(65000, 2, 5);
  const koiCount = countFor(75000, 2, 6);
  const jellyCount = countFor(95000, 2, 5);

  const butterflies: Creature[] = Array.from({ length: butterflyCount }, (_, i) => {
    const right = i % 2 === 0;
    return {
      x: (right ? 0.1 + (i * 0.08) : 0.88 - (i * 0.08)) * width,
      y: (0.18 + ((i * 0.23) % 0.68)) * height,
      vx: (right ? 1 : -1) * (18 + (i % 3) * 3),
      vy: -(11 + (i % 3) * 2),
      heading: right ? -0.55 : -2.55,
      turnRate: 0,
      span: (58 + (i % 3) * 6) * scale,
      phase: i * 1.65,
      seed: 11 + i * 13,
      variety: i % 2,
    };
  });

  const frogs: FrogState[] = Array.from({ length: frogCount }, (_, i) => {
    const left = i % 2 === 0;
    const fx = (left ? 0.09 + (i * 0.03) : 0.90 - (i * 0.03)) * width;
    const fy = (0.28 + ((i * 0.22) % 0.56)) * height;
    return {
      x: fx,
      y: fy,
      fromX: fx,
      fromY: fy,
      toX: fx,
      toY: fy,
      heading: left ? -0.52 : -2.55,
      span: (52 + (i % 2) * 5) * scale,
      phase: i * 1.4,
      leaping: false,
      s: 0,
      dur: 0.55,
      waitUntil: 0.9 + i * 0.7,
      seed: 51 + i * 17,
    };
  });

  const koi: Creature[] = Array.from({ length: koiCount }, (_, i) => {
    const right = i % 2 === 0;
    return {
      x: (right ? 0.12 + (i * 0.06) : 0.86 - (i * 0.06)) * width,
      y: (0.22 + ((i * 0.21) % 0.64)) * height,
      vx: (right ? 1 : -1) * (22 + (i % 3) * 3),
      vy: -(10 + (i % 2) * 3),
      heading: right ? -0.45 : -2.65,
      turnRate: 0,
      span: (116 + (i % 3) * 10) * scale,
      phase: i * 1.8,
      seed: 91 + i * 19,
      variety: i % 3,
    };
  });

  const jellies: Creature[] = Array.from({ length: jellyCount }, (_, i) => {
    const right = i % 2 === 0;
    return {
      x: (right ? 0.13 + (i * 0.07) : 0.85 - (i * 0.07)) * width,
      y: (0.26 + ((i * 0.24) % 0.58)) * height,
      vx: (right ? 1 : -1) * (13 + (i % 3) * 2),
      vy: -(15 + (i % 3) * 2),
      heading: right ? -0.82 : -2.32,
      turnRate: 0,
      span: (158 + (i % 3) * 14) * scale,
      phase: i * 1.5,
      seed: 141 + i * 23,
      variety: i % 2,
    };
  });

  return { butterflies, frogs, koi, jellies };
}

export function AsciiWildlifeBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(1.5, window.devicePixelRatio || 1);
    let maxScrollCached = Math.max(1, document.documentElement.scrollHeight - height);
    let pop = buildResponsivePopulation(width, height);

    // Offscreen static grid cache (avoids stroking 200+ full-screen lines per frame)
    const gridCanvas = document.createElement("canvas");
    const gridCtx = gridCanvas.getContext("2d");

    const rebuildGridCache = () => {
      gridCanvas.width = Math.round(width * dpr);
      gridCanvas.height = Math.round(height * dpr);
      if (!gridCtx) return;
      gridCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gridCtx.clearRect(0, 0, width, height);
      const cols = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);
      gridCtx.strokeStyle = isDark
        ? "rgba(178, 213, 229, 0.014)"
        : "rgba(15, 23, 42, 0.018)";
      gridCtx.lineWidth = 1;
      gridCtx.beginPath();
      for (let x = 0; x <= cols; x++) {
        const px = x * CELL + 0.5;
        gridCtx.moveTo(px, 0);
        gridCtx.lineTo(px, height);
      }
      for (let y = 0; y <= rows; y++) {
        const py = y * CELL + 0.5;
        gridCtx.moveTo(0, py);
        gridCtx.lineTo(width, py);
      }
      gridCtx.stroke();
    };

    const resize = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      const crossedBreakpoint = Math.abs(nextW - width) > 140;
      width = nextW;
      height = nextH;
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      maxScrollCached = Math.max(1, document.documentElement.scrollHeight - height);
      rebuildGridCache();
      if (crossedBreakpoint) {
        pop = buildResponsivePopulation(width, height);
      }
    };

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    rebuildGridCache();

    const pointer = { x: -9999, y: -9999 };
    const onMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const onMouseLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave, { passive: true });

    const drawFrame = (t: number, dt: number) => {
      const cols = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(gridCanvas, 0, 0, width, height);

      ctx.font = `600 ${CELL - 2}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const progress = clamp01(window.scrollY / maxScrollCached);

      const wButterfly = zoneWeight(progress, 0.08, 0.34);
      const wFrog = zoneWeight(progress, 0.36, 0.28);
      const wKoi = zoneWeight(progress, 0.64, 0.28);
      const wJelly = zoneWeight(progress, 0.90, 0.34);

      if (wButterfly > 0.02) {
        for (const b of pop.butterflies) {
          if (!reduceMotion) advanceCreature(b, dt, t, width, height, pointer, 1.0);
          drawCellButterfly(ctx, b, t, cols, rows, wButterfly, isDark);
        }
      }

      if (wFrog > 0.02) {
        for (const f of pop.frogs) {
          if (!reduceMotion) {
            if (!f.leaping) {
              if (t >= f.waitUntil) {
                f.leaping = true;
                f.s = 0;
                f.fromX = f.x;
                f.fromY = f.y;
                const dist = 75 + (f.seed % 35);
                f.heading += Math.sin(t + f.phase) * 0.35;
                f.toX = f.x + Math.cos(f.heading) * dist;
                f.toY = f.y + Math.sin(f.heading) * dist;
              }
            } else {
              f.s += dt / f.dur;
              if (f.s >= 1) {
                f.leaping = false;
                f.x = f.toX;
                f.y = f.toY;
                f.waitUntil = t + 1.4 + (f.seed % 3) * 0.5;
                const pad = 80;
                if (f.y < -pad) f.y = height + pad;
                if (f.y > height + pad) f.y = -pad;
                if (f.x < -pad) f.x = width + pad;
                if (f.x > width + pad) f.x = -pad;
              } else {
                f.x = f.fromX + (f.toX - f.fromX) * f.s;
                f.y = f.fromY + (f.toY - f.fromY) * f.s;
              }
            }
          }
          drawCellFrog(ctx, f, t, cols, rows, wFrog, isDark);
        }
      }

      if (wKoi > 0.02) {
        for (const k of pop.koi) {
          if (!reduceMotion) advanceCreature(k, dt, t, width, height, pointer, 1.0);
          drawCellKoi(ctx, k, t, cols, rows, wKoi, isDark);
        }
      }

      if (wJelly > 0.02) {
        for (const j of pop.jellies) {
          const cycle = (((t * 0.6 + j.phase / (Math.PI * 2)) % 1) + 1) % 1;
          const thrust = cycle < 0.22 ? 1.65 : 0.65;
          if (!reduceMotion) advanceCreature(j, dt, t, width, height, pointer, thrust);
          drawCellJellyfish(ctx, j, t, cols, rows, wJelly, isDark);
        }
      }
    };

    if (reduceMotion) {
      drawFrame(0, 0);
      return () => {
        window.removeEventListener("resize", resize);
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseleave", onMouseLeave);
      };
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const frameInterval = 1000 / 20;
    let accumulator = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      const rawDt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      accumulator += rawDt * 1000;
      if (accumulator < frameInterval) return;
      const stepDt = accumulator / 1000;
      accumulator = 0;
      elapsed += stepDt;
      drawFrame(elapsed, stepDt);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [isDark]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 select-none v2-wildlife-mask opacity-[0.68] dark:opacity-[0.8] transition-opacity duration-500"
    />
  );
}

// Alias export so imports referencing AmbientWildlifeBackdrop resolve cleanly
export { AsciiWildlifeBackdrop as AmbientWildlifeBackdrop };
