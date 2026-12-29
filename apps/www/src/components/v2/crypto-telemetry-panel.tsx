"use client";

import { useEffect, useRef, useState } from "react";
import { Radio, RefreshCw, Terminal } from "lucide-react";
import {
  AsciiArtStage,
  CURATED_ASCII_PIECES,
  type AsciiPieceSlug,
} from "./ascii-art-stage";
import { AsciiDecode, AsciiStreamSkeleton } from "./ascii-decode";
import { cn } from "@/lib/utils";

type MonitorChannel = Extract<
  AsciiPieceSlug,
  "holo-grid-sphere" | "network-topology" | "consistent-hash-ring" | "flow-field"
>;

type LookPreset = "original" | "dots" | "ascii" | "binary" | "lines";

const CHANNELS: Array<{
  slug: MonitorChannel;
  tag: string;
  spec: string;
  note: string;
}> = [
  {
    slug: "holo-grid-sphere",
    tag: "KEM-768",
    spec: "Hybrid X25519 + ML-KEM-768",
    note: "Client and server derive shared keys locally through HKDF-SHA256. No secret key ever crosses the wire.",
  },
  {
    slug: "network-topology",
    tag: "HOP-MESH",
    spec: "TLS Channel + Nen Payload",
    note: "Load balancers, CDNs, and proxies forward base64 ciphertext. Only your terminating endpoint reads plaintext.",
  },
  {
    slug: "consistent-hash-ring",
    tag: "KEY-RING",
    spec: "30s Replay Window + Rotation",
    note: "Each request signs METHOD, PATH, TIMESTAMP, and X-Nen-Nonce with HMAC-SHA256 before decryption runs.",
  },
  {
    slug: "flow-field",
    tag: "AEAD-256",
    spec: "ChaCha20-Poly1305 Stream",
    note: "SSE chunks encrypt with XOR-counter nonces so tokens stay ciphertext through every intermediate buffer.",
  },
];

const LOOKS: Array<{ id: LookPreset; label: string }> = [
  { id: "original", label: "Color" },
  { id: "dots", label: "Halftone" },
  { id: "ascii", label: "ASCII" },
  { id: "binary", label: "Binary" },
  { id: "lines", label: "Lines" },
];

export function CryptoTelemetryPanel() {
  const [channel, setChannel] = useState<MonitorChannel>("holo-grid-sphere");
  const [look, setLook] = useState<LookPreset>("original");
  const [switching, setSwitching] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeChannel =
    CHANNELS.find((c) => c.slug === channel) ?? CHANNELS[0];
  const pieceInfo = CURATED_ASCII_PIECES[channel];

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerDecode = (nextSlug: MonitorChannel, nextLook: LookPreset) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setChannel(nextSlug);
    setLook(nextLook);
    setSwitching(true);
    timerRef.current = setTimeout(() => {
      setSwitching(false);
    }, 260);
  };

  return (
    <div className="w-full rounded-[2rem] p-1.5 sm:p-2 v2-bezel-shell">
      <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core overflow-hidden">
        {/* Top control strip */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 border-b border-border/80 bg-muted/20">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary">
              <Radio className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-primary">
                <span>Protocol Topology</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Canvas
                </span>
              </div>
              <p className="text-sm font-semibold text-foreground mt-0.5">
                {pieceInfo.label}
              </p>
            </div>
          </div>

          {/* Channel selector pills */}
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Topology views">
            {CHANNELS.map((item) => {
              const selected = item.slug === channel;
              return (
                <button
                  key={item.slug}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => triggerDecode(item.slug, look)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-mono transition-all duration-200 v2-ease-out active:scale-[0.97]",
                    selected
                      ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                      : "bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/70 border border-border/60",
                  )}
                >
                  {item.tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual stage + side telemetry */}
        <div className="grid lg:grid-cols-12 items-stretch">
          {/* Animated ASCII art canvas inside obsidian cryptographic viewport */}
          <div className="lg:col-span-8 relative p-4 sm:p-6 bg-[#060911] border-b lg:border-b-0 lg:border-r border-border/80 flex items-center justify-center min-h-[280px]">
            <div className="relative w-full max-w-2xl mx-auto v2-dissolve-radial">
              <AsciiArtStage
                piece={channel}
                mode="panel"
                speed={0.78}
                maxFps={24}
                minFontSize={9}
                maxFontSize={14}
                inkColor="#9bd4ea"
                look={
                  look === "original"
                    ? undefined
                    : {
                        look,
                        mono: look !== "dots",
                      }
                }
              />
            </div>

            {/* Subtle glass corner telemetry pill */}
            <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-mono bg-[#0b111d]/85 backdrop-blur-md border border-white/10 text-slate-300">
                <Terminal className="w-3 h-3 text-[#7ec8e3]" />
                {channel}.js · {look}
              </span>
              <span className="rounded-full px-2.5 py-1 text-[10px] font-mono bg-[#0b111d]/85 backdrop-blur-md border border-white/10 text-slate-300">
                {pieceInfo.subtitle}
              </span>
            </div>
          </div>

          {/* Decoded spec details & look switcher */}
          <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-6 bg-muted/10">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-muted-foreground">
                  Active Stage
                </span>
                <button
                  type="button"
                  onClick={() => triggerDecode(channel, look)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-primary hover:opacity-80 transition-opacity active:scale-[0.97]"
                >
                  <RefreshCw className="w-3 h-3" /> Replay decode
                </button>
              </div>

              <AsciiDecode
                preset="terminal"
                duration="fast"
                loading={switching}
                revealOnMount={false}
                revealOnHydrate={false}
              >
                {switching ? (
                  <div className="space-y-3 py-1">
                    <AsciiStreamSkeleton lines={3} widths={["72%", "95%", "84%"]} />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-base font-semibold text-foreground tracking-tight">
                      {activeChannel.spec}
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {activeChannel.note}
                    </p>
                  </div>
                )}
              </AsciiDecode>
            </div>

            {/* Look switcher */}
            <div className="pt-4 border-t border-border/70">
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-muted-foreground mb-2.5">
                Glyph Render Mode
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LOOKS.map((item) => {
                  const active = look === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => triggerDecode(channel, item.id)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all duration-200 active:scale-[0.97]",
                        active
                          ? "bg-primary/15 text-primary border border-primary/40 font-semibold"
                          : "bg-background/50 text-muted-foreground border border-border/60 hover:text-foreground hover:border-primary/25",
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
