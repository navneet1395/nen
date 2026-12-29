"use client";

import { useEffect, useState } from "react";

/**
 * Lightweight, anatomically clear ambient wildlife framing the page margins.
 * Uses pure inline SVG + GPU-only CSS transform animations (zero canvas loops,
 * zero fillText rasterization, zero Retina buffer lag).
 */
export function AmbientWildlifeBackdrop() {
  const [scrollZone, setScrollZone] = useState(0);

  useEffect(() => {
    let ticking = false;
    const updateZone = () => {
      ticking = false;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const p = window.scrollY / maxScroll;
      setScrollZone(p);
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateZone);
      }
    };

    updateZone();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Gentle scroll-band weights (butterflies -> frog -> koi -> jellyfish)
  const w = (center: number, radius: number) => {
    const d = Math.abs(scrollZone - center) / radius;
    if (d >= 1) return 0;
    const t = 1 - d;
    return t * t * (3 - 2 * t);
  };

  const wButterfly = Math.max(0.18, w(0.1, 0.34));
  const wFrog = w(0.36, 0.28);
  const wKoi = w(0.62, 0.28);
  const wJelly = w(0.9, 0.32);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none v2-wildlife-mask"
    >
      {/* ── 1. Morpho Butterfly (fine symmetrical veined engraving) ── */}
      <div
        className="hidden sm:block absolute top-[18%] right-[4%] w-32 h-32 md:w-40 md:h-40 transition-opacity duration-700"
        style={{ opacity: (wButterfly * 0.52).toFixed(3) }}
      >
        <svg
          viewBox="0 0 160 160"
          className="w-full h-full v2-float-slow text-[#0369a1] dark:text-[#7ec8e3]"
          fill="none"
        >
          <g className="origin-[80px_82px] v2-wing-flap">
            {/* Left forewing */}
            <path
              d="M78 76 C58 46, 20 34, 16 58 C12 78, 36 88, 76 86 Z"
              fill="currentColor"
              fillOpacity="0.08"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            {/* Right forewing */}
            <path
              d="M82 76 C102 46, 140 34, 144 58 C148 78, 124 88, 84 86 Z"
              fill="currentColor"
              fillOpacity="0.08"
              stroke="currentColor"
              strokeWidth="1.2"
            />
            {/* Left hindwing */}
            <path
              d="M77 88 C50 88, 30 106, 40 124 C50 138, 72 124, 78 98 Z"
              fill="currentColor"
              fillOpacity="0.06"
              stroke="currentColor"
              strokeWidth="1.1"
            />
            {/* Right hindwing */}
            <path
              d="M83 88 C110 88, 130 106, 120 124 C110 138, 88 124, 82 98 Z"
              fill="currentColor"
              fillOpacity="0.06"
              stroke="currentColor"
              strokeWidth="1.1"
            />
            {/* Wing veins */}
            <path
              d="M76 78 C55 62, 34 55, 19 56 M76 81 C52 72, 31 72, 22 75 M84 78 C105 62, 126 55, 141 56 M84 81 C108 72, 129 72, 138 75 M76 92 C60 101, 48 111, 42 120 M84 92 C100 101, 112 111, 118 120"
              stroke="currentColor"
              strokeWidth="0.7"
              strokeOpacity="0.55"
            />
            {/* Delicate eye spots */}
            <circle cx="34" cy="59" r="3" fill="currentColor" fillOpacity="0.22" />
            <circle cx="126" cy="59" r="3" fill="currentColor" fillOpacity="0.22" />
            <circle cx="49" cy="111" r="2.2" fill="currentColor" fillOpacity="0.2" />
            <circle cx="111" cy="111" r="2.2" fill="currentColor" fillOpacity="0.2" />
          </g>
          {/* Thorax, abdomen & antennae */}
          <ellipse cx="80" cy="88" rx="3.2" ry="18" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1" />
          <circle cx="80" cy="67" r="3.2" fill="currentColor" fillOpacity="0.4" />
          <path
            d="M78.5 64 C74 52, 69 44, 65 40 M81.5 64 C86 52, 91 44, 95 40"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx="64.5" cy="39.5" r="1.4" fill="currentColor" />
          <circle cx="95.5" cy="39.5" r="1.4" fill="currentColor" />
        </svg>
      </div>

      {/* ── 2. Tree Frog (unmistakable side-top perched silhouette) ── */}
      <div
        className="hidden sm:block absolute bottom-[22%] left-[3.5%] w-32 h-32 md:w-36 md:h-36 transition-opacity duration-700"
        style={{ opacity: (wFrog * 0.56).toFixed(3) }}
      >
        <svg
          viewBox="0 0 160 160"
          className="w-full h-full v2-float-gentle text-[#0f766e] dark:text-[#5eead4]"
          fill="none"
        >
          {/* Lily pad subtle contour underneath */}
          <path
            d="M126 112 A46 20 0 1 1 116 96 L80 108 Z"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {/* Hind folded leg left */}
          <path
            d="M58 92 C36 86, 28 102, 42 114 C50 120, 62 116, 66 108"
            fill="currentColor"
            fillOpacity="0.09"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          {/* Hind webbed toes left */}
          <path
            d="M42 114 L31 118 M44 115 L36 123 M48 116 L45 124"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* Hind folded leg right */}
          <path
            d="M102 92 C124 86, 132 102, 118 114 C110 120, 98 116, 94 108"
            fill="currentColor"
            fillOpacity="0.09"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M118 114 L129 118 M116 115 L124 123 M112 116 L115 124"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* Front legs */}
          <path
            d="M64 72 C52 76, 46 86, 48 94 M48 94 L40 97 M48 94 L46 102 M48 94 L53 100"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          <path
            d="M96 72 C108 76, 114 86, 112 94 M112 94 L120 97 M112 94 L114 102 M112 94 L107 100"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          {/* Rounded dorsal body & snout */}
          <path
            d="M80 42 C64 42, 54 58, 56 76 C58 98, 66 112, 80 112 C94 112, 102 98, 104 76 C106 58, 96 42, 80 42 Z"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          {/* Subtle spine line */}
          <path
            d="M80 46 L80 108"
            stroke="currentColor"
            strokeOpacity="0.32"
            strokeWidth="0.9"
            strokeDasharray="2 3"
          />
          {/* Prominent raised frog eyes */}
          <circle cx="64" cy="52" r="7" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
          <ellipse cx="64" cy="52" rx="3.4" ry="2" fill="currentColor" fillOpacity="0.65" />
          <circle cx="96" cy="52" r="7" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
          <ellipse cx="96" cy="52" rx="3.4" ry="2" fill="currentColor" fillOpacity="0.65" />
          {/* Smile & nostrils */}
          <path d="M74 44.5 Q80 42.5 86 44.5" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" opacity="0.6" />
          <circle cx="76" cy="48" r="0.9" fill="currentColor" opacity="0.6" />
          <circle cx="84" cy="48" r="0.9" fill="currentColor" opacity="0.6" />
        </svg>
      </div>

      {/* ── 3. Koi Fish (graceful S-curve top-down engraving) ── */}
      <div
        className="hidden sm:block absolute top-[40%] right-[3%] w-40 h-44 md:w-48 md:h-52 transition-opacity duration-700"
        style={{ opacity: (wKoi * 0.54).toFixed(3) }}
      >
        <svg
          viewBox="0 0 180 200"
          className="w-full h-full v2-koi-swim text-[#0369a1] dark:text-[#9bd4ea]"
          fill="none"
        >
          {/* Ripples */}
          <ellipse cx="90" cy="70" rx="52" ry="18" stroke="currentColor" strokeOpacity="0.16" strokeWidth="0.9" />
          <ellipse cx="92" cy="118" rx="38" ry="12" stroke="currentColor" strokeOpacity="0.12" strokeWidth="0.8" />
          {/* Pectoral fins */}
          <path
            d="M72 68 C46 66, 30 82, 34 98 C44 100, 62 90, 74 84 Z"
            fill="currentColor"
            fillOpacity="0.07"
            stroke="currentColor"
            strokeWidth="1.1"
          />
          <path
            d="M108 68 C134 66, 150 82, 146 98 C136 100, 118 90, 106 84 Z"
            fill="currentColor"
            fillOpacity="0.07"
            stroke="currentColor"
            strokeWidth="1.1"
          />
          {/* Pelvics */}
          <path
            d="M80 116 C64 120, 56 130, 60 138 C68 136, 78 130, 84 124 Z"
            fill="currentColor"
            fillOpacity="0.06"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M100 116 C116 120, 124 130, 120 138 C112 136, 102 130, 96 124 Z"
            fill="currentColor"
            fillOpacity="0.06"
            stroke="currentColor"
            strokeWidth="1"
          />
          {/* Forked flowing caudal tail */}
          <path
            d="M90 152 C74 166, 56 176, 58 190 C70 186, 82 178, 90 168 C98 178, 110 186, 122 190 C124 176, 106 166, 90 152 Z"
            fill="currentColor"
            fillOpacity="0.09"
            stroke="currentColor"
            strokeWidth="1.15"
          />
          {/* Fin rays */}
          <path
            d="M72 72 L40 88 M72 78 L46 93 M108 72 L140 88 M108 78 L134 93 M90 156 L66 184 M90 156 L114 184"
            stroke="currentColor"
            strokeOpacity="0.38"
            strokeWidth="0.7"
          />
          {/* Streamlined koi body */}
          <path
            d="M90 22 C74 22, 64 46, 68 82 C72 114, 82 136, 90 154 C98 136, 108 114, 112 82 C116 46, 106 22, 90 22 Z"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="1.35"
          />
          {/* Subtle koi scale markings */}
          <path
            d="M84 44 C90 48, 96 44, 101 52 C94 60, 82 58, 84 44 Z M78 86 C88 82, 98 92, 92 104 C82 106, 74 96, 78 86 Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeOpacity="0.3"
            strokeWidth="0.8"
          />
          {/* Dorsal ridge */}
          <path
            d="M90 36 Q93 74 89 114 Q87 136 90 150"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* Barbels (whiskers) */}
          <path
            d="M80 26 C72 22, 68 18, 66 15 M100 26 C108 22, 112 18, 114 15"
            stroke="currentColor"
            strokeWidth="1"
            strokeLinecap="round"
          />
          {/* Eyes */}
          <circle cx="77" cy="36" r="2.6" fill="currentColor" fillOpacity="0.72" />
          <circle cx="103" cy="36" r="2.6" fill="currentColor" fillOpacity="0.72" />
        </svg>
      </div>

      {/* ── 4. Moon Jellyfish (vertical translucent dome, radial gonads, frilled oral arms, delicate tentacles) ── */}
      <div
        className="hidden sm:block absolute bottom-[8%] right-[4%] w-40 h-56 md:w-48 md:h-64 transition-opacity duration-700"
        style={{ opacity: (wJelly * 0.65).toFixed(3) }}
      >
        <svg
          viewBox="0 0 180 240"
          className="w-full h-full v2-jelly-pulse text-[#0284c7] dark:text-[#7ec8e3]"
          fill="none"
        >
          {/* Outer delicate halo ring */}
          <path
            d="M36 86 C34 38, 62 18, 90 18 C118 18, 146 38, 144 86"
            stroke="currentColor"
            strokeOpacity="0.18"
            strokeWidth="0.9"
          />

          {/* 8 ultra-fine curving trailing tentacles */}
          <g stroke="currentColor" strokeLinecap="round" fill="none">
            <path d="M48 92 C42 126, 56 154, 44 196 C40 208, 42 218, 46 226" strokeWidth="0.8" strokeOpacity="0.42" />
            <path d="M60 94 C64 130, 50 162, 62 204 C65 214, 60 222, 58 230" strokeWidth="0.9" strokeOpacity="0.48" />
            <path d="M74 96 C68 134, 82 164, 72 208 C69 218, 74 226, 72 234" strokeWidth="0.75" strokeOpacity="0.38" />
            <path d="M86 96 C92 138, 78 168, 88 210 C90 220, 86 226, 84 236" strokeWidth="0.7" strokeOpacity="0.34" />
            <path d="M98 96 C92 136, 108 168, 98 206 C95 216, 100 224, 102 232" strokeWidth="0.75" strokeOpacity="0.38" />
            <path d="M110 95 C118 132, 104 162, 116 202 C119 212, 114 222, 112 230" strokeWidth="0.9" strokeOpacity="0.46" />
            <path d="M122 94 C116 128, 130 156, 120 198 C118 208, 124 218, 126 224" strokeWidth="0.8" strokeOpacity="0.4" />
            <path d="M134 91 C140 124, 126 152, 136 188 C139 198, 136 208, 132 216" strokeWidth="0.7" strokeOpacity="0.35" />
          </g>

          {/* 4 graceful ruffled oral arms (central ribbons) */}
          <path
            d="M72 90 C64 112, 78 124, 68 144 C62 156, 72 168, 66 184"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeOpacity="0.28"
            strokeLinecap="round"
          />
          <path
            d="M84 92 C92 114, 76 130, 86 152 C92 166, 82 180, 88 198"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeOpacity="0.34"
            strokeLinecap="round"
          />
          <path
            d="M96 92 C88 114, 104 130, 94 152 C88 166, 98 180, 92 198"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeOpacity="0.34"
            strokeLinecap="round"
          />
          <path
            d="M108 90 C116 112, 102 124, 112 144 C118 156, 108 168, 114 184"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeOpacity="0.28"
            strokeLinecap="round"
          />

          {/* Dome bell outer body */}
          <path
            d="M42 84 C40 42, 64 26, 90 26 C116 26, 140 42, 138 84 C138 92, 130 94, 122 90 C114 86, 108 94, 98 92 C92 90, 88 90, 82 92 C72 94, 66 86, 58 90 C50 94, 42 92, 42 84 Z"
            fill="currentColor"
            fillOpacity="0.11"
            stroke="currentColor"
            strokeWidth="1.35"
          />

          {/* Inner subumbrella rim curve */}
          <path
            d="M48 82 C60 72, 120 72, 132 82"
            stroke="currentColor"
            strokeOpacity="0.4"
            strokeWidth="1"
          />

          {/* Radial translucent dome ribs */}
          <path
            d="M90 27 L90 74 M90 27 C76 34, 64 54, 60 79 M90 27 C104 34, 116 54, 120 79 M90 27 C81 39, 75 56, 74 76 M90 27 C99 39, 105 56, 106 76"
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeWidth="0.85"
          />

          {/* Signature Moon Jellyfish horseshoe gonads */}
          <path
            d="M72 58 C68 50, 76 44, 82 50 C86 54, 80 62, 74 60"
            stroke="currentColor"
            strokeOpacity="0.58"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M108 58 C112 50, 104 44, 98 50 C94 54, 100 62, 106 60"
            stroke="currentColor"
            strokeOpacity="0.58"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M84 64 C84 56, 96 56, 96 64"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.3"
            strokeLinecap="round"
          />

          {/* Top specular highlight arc */}
          <path
            d="M64 42 C72 34, 84 32, 92 33"
            stroke="currentColor"
            strokeOpacity="0.62"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

// Keep alias export so existing imports continue working seamlessly
export { AmbientWildlifeBackdrop as AsciiWildlifeBackdrop };
