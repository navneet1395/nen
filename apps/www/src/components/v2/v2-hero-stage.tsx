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
    <section className="w-full relative pt-14 pb-20 md:pt-24 md:pb-28 overflow-hidden flex flex-col items-center text-center px-4">
      {/* Subtle radial reading halo so hero copy stays crisp over the drifting jellyfish */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_55%_48%_at_50%_36%,hsl(var(--background)_/_0.82)_0%,hsl(var(--background)_/_0.32)_58%,transparent_100%)]"
      />

      <div className="relative w-full max-w-6xl flex flex-col items-center justify-center mx-auto z-10">
        {/* Top pill bar: PQC badge, System Scan link, and Decode replay */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mb-8">
          <div className="inline-flex items-center rounded-full border border-primary/30 px-4 py-1.5 text-xs font-semibold bg-background/85 text-primary shadow-[0_0_24px_-6px_rgba(126,200,227,0.28)] backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Post-quantum key exchange
            (ML-KEM-768, FIPS 203)
          </div>
          <Link
            href="/scan"
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-300 hover:border-emerald-500/50 transition-all duration-200"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live PQC Scan &amp; CBOM
          </Link>
          <button
            type="button"
            onClick={replayHeroDecode}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/85 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-mono text-foreground/80 hover:text-primary hover:border-primary/40 transition-all duration-200 v2-ease-out active:scale-[0.97]"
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
          {/* Desktop H1 */}
          <h1 className="hidden md:block text-5xl lg:text-7xl font-bold tracking-tight max-w-4xl mb-7 leading-[1.06] text-balance">
            Your API data lies exposed the{" "}
            <span className="gradient-text-hero glow-text">
              moment TLS ends
            </span>
          </h1>

          {/* Mobile H1 */}
          <div className="block md:hidden w-full relative z-10" data-ascii="skip">
            <MobileAnalogiesTicker />
          </div>

          <p className="text-lg md:text-xl text-foreground/80 max-w-2xl mb-10 leading-relaxed text-pretty">
            HTTPS protects your data in transit. Yet the instant TLS terminates,
            your JSON body sits in plaintext across logs, databases, CDNs, and
            proxies.{" "}
            <strong className="text-foreground">
              Nen keeps it encrypted the whole way.
            </strong>{" "}
            One line of code. Same TLS you already trust.
          </p>
        </AsciiDecode>

        {/* Non-overlapping editorial question strip */}
        <div className="hidden md:grid grid-cols-3 gap-3 max-w-4xl w-full mb-10 text-left">
          {ANALOGIES.slice(1).map((prompt) => (
            <div
              key={prompt}
              className="rounded-xl border border-border/80 bg-background/85 px-4 py-3 text-xs text-foreground/80 leading-relaxed shadow-sm"
            >
              {prompt}
            </div>
          ))}
        </div>
      </div>

      {/* Payload Demo inside Double-Bezel shimmer frame */}
      <div className="w-full max-w-4xl mb-12 z-10 relative px-1" data-ascii="skip">
        <div className="rounded-[1.6rem] p-1.5 v2-bezel-shell shimmer-border">
          <div className="rounded-[calc(1.6rem-0.375rem)] overflow-hidden">
            <PayloadDemo />
          </div>
        </div>
      </div>

      {/* Tactile Island CTAs */}
      <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto mb-10 relative z-10">
        <Link
          href="/docs/quickstart"
          className="group inline-flex items-center justify-between gap-3 h-12 pl-6 pr-2.5 rounded-full bg-primary text-primary-foreground font-semibold text-base glow-blue hover:glow-blue-sm transition-all duration-300 v2-ease-out active:scale-[0.97]"
        >
          <span>Start Building</span>
          <span className="w-8 h-8 rounded-full bg-primary-foreground/15 flex items-center justify-center transition-transform duration-300 v2-ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:scale-105">
            <ArrowRight className="h-4 w-4" />
          </span>
        </Link>

        <Link
          href="/why-not-cloudflare"
          className="inline-flex items-center justify-center h-12 px-7 rounded-full border border-primary/30 bg-background/85 backdrop-blur-md font-semibold text-base text-foreground hover:border-primary/50 hover:bg-primary/5 hover:text-primary transition-all duration-300 v2-ease-out active:scale-[0.97]"
        >
          &ldquo;Why not just use Cloudflare?&rdquo;
        </Link>
      </div>

      {/* Copyable CLI pill */}
      <button
        type="button"
        onClick={copyInstallCommand}
        className="group inline-flex items-center justify-center gap-3 h-12 px-6 rounded-full border border-border/80 bg-background/85 backdrop-blur-md text-muted-foreground font-mono text-sm shadow-xl relative z-10 hover:border-primary/45 transition-all duration-200 active:scale-[0.97]"
        aria-label="Copy npx create-nen-app command"
      >
        <span className="text-muted-foreground/70">$</span>
        <span>
          <span className="text-primary font-semibold mr-1.5">npx</span>
          <span className="text-foreground">create-nen-app</span>
        </span>
        <span className="ml-1 inline-flex items-center gap-1 text-[11px] text-primary">
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
            </>
          ) : (
            <Copy className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition-opacity" />
          )}
        </span>
      </button>
    </section>
  );
}
