"use client";

import { useEffect, useRef } from "react";
import type {
  AsciiMagicLookOptions,
  AsciiMagicPieceModule,
} from "ascii-magic-art/runtime/player.js";
import { cn } from "@/lib/utils";

/**
 * Curated static map of ascii-magic-art pieces used in /v2.
 * Keeps bundle size minimal by never pulling in the full 734-piece catalog.
 */
export const CURATED_ASCII_PIECES = {
  "holo-grid-sphere": {
    label: "ML-KEM Lattice Sphere",
    subtitle: "Hybrid X25519 + ML-KEM-768 encapsulation field",
    cols: 84,
    rows: 34,
    load: () => import("ascii-magic-art/pieces/holo-grid-sphere.js"),
  },
  "network-topology": {
    label: "Zero-Trust Mesh",
    subtitle: "Ciphertext packets across CDN, edge & origin hops",
    cols: 84,
    rows: 26,
    load: () => import("ascii-magic-art/pieces/network-topology.js"),
  },
  "consistent-hash-ring": {
    label: "Session Key Ring",
    subtitle: "HKDF-SHA256 session rotation & shard handoff",
    cols: 96,
    rows: 32,
    load: () => import("ascii-magic-art/pieces/consistent-hash-ring.js"),
  },
  "flow-field": {
    label: "AEAD Entropy Field",
    subtitle: "ChaCha20-Poly1305 continuous stream trajectories",
    cols: 92,
    rows: 36,
    load: () => import("ascii-magic-art/pieces/flow-field.js"),
  },
  "wave-interference": {
    label: "Lattice Interference",
    subtitle: "Superposition ripples across network boundaries",
    cols: 96,
    rows: 34,
    load: () => import("ascii-magic-art/pieces/wave-interference.js"),
  },
  "pulse-line": {
    label: "Boundary Pulse",
    subtitle: "HMAC-authenticated bidirectional carrier line",
    cols: 96,
    rows: 3,
    load: () => import("ascii-magic-art/pieces/pulse-line.js"),
  },
  "circuit-trace": {
    label: "Wire Signal Trace",
    subtitle: "Hardware-accelerated base64 wire frame pulses",
    cols: 96,
    rows: 8,
    load: () => import("ascii-magic-art/pieces/circuit-trace.js"),
  },
  jellyfish: {
    label: "Bioluminescent Drift",
    subtitle: "Slow-moving deep ASCII jellyfish field",
    cols: 84,
    rows: 38,
    load: () => import("ascii-magic-art/pieces/jellyfish.js"),
  },
} as const;

export type AsciiPieceSlug = keyof typeof CURATED_ASCII_PIECES;

type PreWithCanvas = HTMLPreElement & { _canvas?: HTMLCanvasElement | null };

export interface AsciiArtStageProps {
  piece: AsciiPieceSlug;
  mode?: "backdrop" | "panel" | "divider";
  look?: AsciiMagicLookOptions;
  speed?: number;
  maxFps?: number;
  minFontSize?: number;
  maxFontSize?: number;
  /** Explicit #rrggbb or CSS var resolving to #rrggbb (player.js cannot parse oklab/oklch). */
  inkColor?: string;
  className?: string;
  preClassName?: string;
}

const CELL_W = 0.602;

export function AsciiArtStage({
  piece,
  mode = "panel",
  look,
  speed = 0.7,
  maxFps = 22,
  minFontSize = 10,
  maxFontSize = 20,
  inkColor = "var(--v2-ascii-ink, #7ec8e3)",
  className,
  preClassName,
}: AsciiArtStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const preRef = useRef<PreWithCanvas>(null);

  const meta = CURATED_ASCII_PIECES[piece];
  const lookKey = JSON.stringify(look ?? {});
  const aspectRatio = `${(meta.cols * CELL_W).toFixed(2)} / ${meta.rows}`;

  useEffect(() => {
    const container = containerRef.current;
    const pre = preRef.current;
    if (!container || !pre) return;

    let cancelled = false;
    let stopPlayer: (() => void) | undefined;
    let resizeObserver: ResizeObserver | undefined;

    const parsedLook = JSON.parse(lookKey) as AsciiMagicLookOptions;

    const mountPiece = async () => {
      const [{ play }, mod] = await Promise.all([
        import("ascii-magic-art/runtime/player.js"),
        CURATED_ASCII_PIECES[piece].load() as Promise<AsciiMagicPieceModule>,
      ]);

      if (cancelled || !preRef.current || !containerRef.current) return;

      const updateResponsiveSize = () => {
        const width = containerRef.current?.clientWidth || 720;
        const cols = mod.meta.cols || 80;
        const targetPx = Math.max(
          minFontSize,
          Math.min(maxFontSize, width / (cols * CELL_W)),
        );
        pre.style.fontSize = `${targetPx.toFixed(2)}px`;
      };

      updateResponsiveSize();

      if (pre._canvas) {
        pre._canvas.remove();
        pre._canvas = null;
      }

      stopPlayer = play(pre, mod, {
        speed,
        maxFps,
        look: parsedLook,
      });

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (!cancelled) updateResponsiveSize();
        });
        resizeObserver.observe(container);
      }
    };

    void mountPiece();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      stopPlayer?.();
      if (pre._canvas) {
        pre._canvas.remove();
        pre._canvas = null;
      }
      pre.style.display = "";
    };
  }, [piece, mode, lookKey, speed, maxFps, minFontSize, maxFontSize]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={mode === "backdrop" ? undefined : { aspectRatio }}
      className={cn(
        "relative overflow-hidden select-none",
        mode === "backdrop" ? "v2-canvas-cover" : "v2-canvas-contain",
        className,
      )}
    >
      <pre
        ref={preRef}
        style={{ color: inkColor }}
        className={cn(
          "m-0 p-0 font-mono leading-none whitespace-pre",
          preClassName,
        )}
      />
    </div>
  );
}
