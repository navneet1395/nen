declare module "ascii-magic-art/runtime/player.js" {
  export interface AsciiMagicPalette {
    [key: string]: string;
  }

  export interface AsciiMagicMeta {
    slug: string;
    name: string;
    category?: string;
    note?: string;
    tags?: string[];
    cols: number;
    rows: number;
    fps: number;
    cell?: "square" | "text";
    look?: string;
    palette?: AsciiMagicPalette;
    still?: boolean;
    dots?: Record<string, number>;
    params?: Record<string, unknown>;
  }

  export type AsciiMagicFrame =
    | string
    | {
        text: string;
        color?: string;
        palette?: AsciiMagicPalette;
      };

  export interface AsciiMagicPieceModule {
    meta: AsciiMagicMeta;
    default: (params?: Record<string, unknown>) => (t: number) => AsciiMagicFrame;
  }

  export interface AsciiMagicLookOptions {
    look?:
      | "original"
      | "dots"
      | "ascii"
      | "dense"
      | "numbers"
      | "binary"
      | "letters"
      | "blocks"
      | "squares"
      | "lines"
      | "dither";
    chars?: string;
    all?: boolean;
    mono?: boolean;
    gamma?: number;
    lift?: boolean;
    contrast?: number;
    size?: number;
    density?: number;
    steps?: number;
  }

  export interface AsciiMagicPlayOptions {
    speed?: number;
    still?: boolean;
    t0?: number;
    maxFps?: number;
    dom?: boolean;
    look?: AsciiMagicLookOptions;
    onFrame?: (frame: AsciiMagicFrame, t: number) => void;
  }

  export function play(
    pre: HTMLElement,
    mod: AsciiMagicPieceModule,
    opts?: AsciiMagicPlayOptions,
  ): () => void;

  export function frameText(frame: AsciiMagicFrame): string;
  export function frameHTML(
    frame: AsciiMagicFrame,
    palette?: AsciiMagicPalette,
    ink?: string,
  ): string;
}

declare module "ascii-magic-art/pieces/*.js" {
  import type { AsciiMagicMeta, AsciiMagicFrame } from "ascii-magic-art/runtime/player.js";
  export const meta: AsciiMagicMeta;
  export default function create(
    params?: Record<string, unknown>,
  ): (t: number) => AsciiMagicFrame;
}
