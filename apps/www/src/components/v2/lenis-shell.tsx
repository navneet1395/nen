"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { ReactLenis, useLenis } from "lenis/react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function ScrollProgressHairline() {
  const barRef = useRef<HTMLDivElement>(null);

  useLenis((lenis) => {
    const bar = barRef.current;
    if (!bar) return;
    const progress = Math.min(1, Math.max(0, lenis.progress || 0));
    bar.style.transform = `scaleX(${progress})`;
  });

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[60] h-[2px] pointer-events-none bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-primary/50 via-primary to-emerald-400/80 transition-opacity duration-300"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}

export function LenisShell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );

  useEffect(() => {
    const html = document.documentElement;
    if (reduceMotion) {
      html.classList.remove("lenis", "lenis-smooth");
      return;
    }
    html.classList.add("lenis", "lenis-smooth");
    return () => {
      html.classList.remove("lenis", "lenis-smooth", "lenis-stopped");
    };
  }, [reduceMotion]);

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <ReactLenis
      root
      options={{
        lerp: 0.085,
        duration: 1.15,
        smoothWheel: true,
        wheelMultiplier: 0.95,
        touchMultiplier: 1.4,
        anchors: true,
      }}
    >
      <ScrollProgressHairline />
      <div className={className}>{children}</div>
    </ReactLenis>
  );
}
