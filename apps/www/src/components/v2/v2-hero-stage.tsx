"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { AsciiRevealHandle } from "ascii-reveal";
import { ArrowRight, Check, Copy, RefreshCw, Sparkles } from "lucide-react";
import { ANALOGIES, MobileAnalogiesTicker } from "@/components/hero-analogies";
import { PayloadDemo } from "@/components/payload-demo";
import { AsciiDecode } from "./ascii-decode";

export function V2HeroStage() {
  const revealRef = useRef<AsciiRevealHandle>(null);
  const [copied, setCopied] = useState(false);

  const replayHeroDecode = async () => {
    const handle = revealRef.current;
    if (!handle) return;
    await handle.hide({ speed: 1.6 });
    await handle.reveal({ preset: "decode", duration: "cinematic" });
  };

  const copyInstallCommand = async () => {
    try {
      await navigator.clipboard.writeText("npx create-nen-app");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="w-full relative pt-14 pb-20 md:pt-24 md:pb-28 overflow-hidden flex flex-col items-center text-center px-4 sm:px-6">
      {/* Layered radial spotlight & soft center reading wash (no hard boxes) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[680px] v2-hero-spotlight"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] v2-reading-scrim opacity-75"
      />

      <div className="relative w-full max-w-6xl flex flex-col items-center justify-center mx-auto z-10">
        {/* Refined top pill cluster */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mb-9">
          <div className="inline-flex items-center rounded-full border border-primary/25 px-4 py-1.5 text-[11px] font-mono tracking-[0.06em] uppercase bg-background/70 text-primary shadow-[0_0_28px_-8px_rgba(126,200,227,0.38)] backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> ML-KEM-768 · FIPS 203
          </div>
          <Link
            href="/scan"
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-300 hover:border-emerald-500/55 hover:bg-emerald-500/15 transition-all duration-300 v2-ease-out active:scale-[0.98]"
          >
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
            </span>
            Live PQC Scan &amp; CBOM
          </Link>
          <button
            type="button"
            onClick={replayHeroDecode}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/60 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-mono text-muted-foreground hover:text-primary hover:border-primary/40 transition-all duration-300 v2-ease-out active:scale-[0.97]"
          >
            <RefreshCw className="w-3 h-3" /> Decode Wave
          </button>
        </div>

        <AsciiDecode
          ref={revealRef}
          preset="decode"
          duration="cinematic"
          revealOnHydrate
          lazy={false}
          className="w-full flex flex-col items-center"
        >
          {/* Desktop Display H1 */}
          <h1 className="hidden md:block text-5xl lg:text-[4.5rem] font-bold tracking-[-0.035em] max-w-4xl mb-7 leading-[1.03] text-balance">
            Your API data lies exposed the{" "}
            <span className="gradient-text-hero glow-text">
              moment TLS ends
            </span>
          </h1>

          {/* Mobile H1 */}
          <div className="block md:hidden w-full relative z-10" data-ascii="skip">
            <MobileAnalogiesTicker />
          </div>

          <p className="text-base md:text-xl text-muted-foreground max-w-[60ch] mb-11 leading-[1.6] text-pretty">
            HTTPS protects your data in transit. The instant TLS terminates,
            your JSON body sits in plaintext across logs, databases, CDNs, and
            proxies.{" "}
            <strong className="text-foreground font-semibold">
              Nen keeps it encrypted end to end.
            </strong>{" "}
            One line of code. Same TLS you already trust.
          </p>
        </AsciiDecode>

        {/* Tactile Island CTAs placed cleanly above the demo stage */}
        <div className="flex flex-col sm:flex-row items-center gap-3.5 w-full sm:w-auto mb-10 relative z-10">
          <Link
            href="/docs/quickstart"
            className="group inline-flex items-center justify-between gap-3.5 h-12 pl-6 pr-2 rounded-full bg-primary text-primary-foreground font-semibold text-sm sm:text-base glow-blue hover:glow-blue-sm transition-all duration-300 v2-ease-out active:scale-[0.98]"
          >
            <span>Start Building</span>
            <span className="w-8 h-8 rounded-full bg-primary-foreground/15 flex items-center justify-center transition-transform duration-300 v2-ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:scale-105">
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link
            href="/scan"
            className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full border border-primary/25 bg-background/70 backdrop-blur-md font-semibold text-sm sm:text-base text-foreground hover:border-primary/45 hover:bg-primary/5 hover:text-primary transition-all duration-300 v2-ease-out active:scale-[0.98]"
          >
            <span>Run System Scan</span>
          </Link>

          <Link
            href="/why-not-cloudflare"
            className="inline-flex items-center justify-center h-12 px-4 text-sm font-medium text-muted-foreground hover:text-primary transition-colors duration-200 underline-offset-4 hover:underline"
          >
            Why not Cloudflare?
          </Link>
        </div>

        {/* Copyable CLI pill */}
        <button
          type="button"
          onClick={copyInstallCommand}
          className="group inline-flex items-center justify-center gap-3 h-10 px-5 rounded-full border border-border/70 bg-background/65 backdrop-blur-md text-muted-foreground font-mono text-xs shadow-lg mb-12 relative z-10 hover:border-primary/45 transition-all duration-300 v2-ease-out active:scale-[0.98]"
          aria-label="Copy npx create-nen-app command"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-primary/70" />
          <span className="text-muted-foreground/70">$</span>
          <span>
            <span className="text-primary font-semibold mr-1.5">npx</span>
            <span className="text-foreground">create-nen-app</span>
          </span>
          <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-primary">
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  Copied
                </span>
              </>
            ) : (
              <Copy className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition-opacity" />
            )}
          </span>
        </button>
      </div>

      {/* Payload Demo inside Machined Double-Bezel Stage */}
      <div
        className="w-full max-w-5xl mb-12 z-10 relative px-1"
        data-ascii="skip"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-10 -top-6 bottom-6 bg-[radial-gradient(ellipse_60%_50%_at_50%_50%,rgba(126,200,227,0.14)_0%,transparent_70%)] blur-2xl -z-10"
        />
        <div className="rounded-[2rem] p-2 v2-bezel-shell shimmer-border">
          <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core overflow-hidden">
            <PayloadDemo />
          </div>
        </div>
      </div>

      {/* Hairline-divided editorial inquiry strip (replaces chunky boxes) */}
      <div className="hidden md:grid grid-cols-3 max-w-5xl w-full border-y border-border/70 divide-x divide-border/70 text-left relative z-10 v2-reading-scrim">
        {ANALOGIES.slice(1).map((prompt, idx) => (
          <div
            key={prompt}
            className="px-6 py-5 flex flex-col gap-2"
          >
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-primary/80">
              0{idx + 1} / Question
            </span>
            <p className="text-[13px] text-foreground/80 leading-relaxed">
              {prompt}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
