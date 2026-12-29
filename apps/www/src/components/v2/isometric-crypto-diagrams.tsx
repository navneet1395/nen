"use client";

import { useState } from "react";
import { Layers, Lock, Radio, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type DiagramMode = "hops" | "stack";

const HOP_STOPS = [
  {
    id: "client",
    label: "Browser / Client",
    short: "01 CLIENT",
    tls: "TLS 1.3 started",
    payload: "Plaintext -> ML-KEM-768 seal",
    visible: '{ "ssn": "•••", "prompt": "..." } -> base64 { ct }',
    note: "Plaintext exists here by design before nenFetch encrypts the body with ChaCha20-Poly1305 and signs headers with HMAC-SHA256.",
    tone: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  {
    id: "cdn",
    label: "CDN / Edge Node",
    short: "02 EDGE",
    tls: "TLS terminates here",
    payload: "Ciphertext only",
    visible: '{ "ct": "k9Q3/vP2...x7w==" }',
    note: "TLS decrypts the channel at the edge worker, but the API body stays sealed under your session key.",
    tone: "text-sky-600 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  {
    id: "logs",
    label: "Proxy / Logs / DB",
    short: "03 HOPS",
    tls: "Internal HTTP / queue",
    payload: "Ciphertext only",
    visible: 'POST /api/claims  body={ "ct": "k9Q3..." }',
    note: "Load balancers, observability indexes, and queues record base64 ciphertext with zero plaintext PII, PHI, or LLM prompts.",
    tone: "text-sky-600 dark:text-sky-400",
    dot: "bg-sky-500",
  },
  {
    id: "api",
    label: "Your API Endpoint",
    short: "04 ORIGIN",
    tls: "Endpoint boundary",
    payload: "HKDF-SHA256 open -> Plaintext",
    visible: '{ "claimId": "clm_94a", "verified": true }',
    note: "withNen verifies the 30s replay window, X-Nen-Nonce, and HMAC signature, then decrypts the payload for your handler.",
    tone: "text-emerald-600 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
] as const;

const STACK_LAYERS = [
  {
    id: "infra",
    label: "IT Infrastructure",
    short: "L1 INFRA",
    detail: "RSA · ECC · Diffie-Hellman · TLS · SSH · VPN · PKI",
    status: "Discovery scope",
    note: "Map existing classical algorithms, key sizes, digital certificates, TLS/SSH/VPN configs, and PKI hierarchies.",
  },
  {
    id: "probe",
    label: "Discovery Engine",
    short: "L2 SCAN",
    detail: "TLS 1.3 X25519MLKEM768 · OpenAPI · Log analyzer",
    status: "Live at /scan",
    note: "Live HTTPS probe and static/log exposure checks ship today in the browser workbench and withnen-scan CI action.",
  },
  {
    id: "boms",
    label: "BOM Inventories",
    short: "L3 BOMS",
    detail: "CBOM (CycloneDX 1.5) · SBOM · QBOM reports",
    status: "CBOM live · SBOM/QBOM active",
    note: "Export living cryptographic inventories (CBOM) alongside ongoing SBOM dependency and QBOM quantum-risk mapping.",
  },
  {
    id: "hsm",
    label: "HSM & PQC Pilots",
    short: "L4 CUSTODY",
    detail: "HSM / KMS reviews · @withnen/gateway pilots",
    status: "Active work",
    note: "Assess hardware key custody and run phased post-quantum migration pilots with measurable readiness reports.",
  },
] as const;

/** Unified isometric projection helper (2:1 axonometric plane). */
function iso(x: number, y: number, z: number, ox = 360, oy = 186): [number, number] {
  return [ox + (x - y) * 0.92, oy + (x + y) * 0.44 - z];
}

function pts(coords: Array<[number, number, number]>, ox = 360, oy = 186): string {
  return coords.map(([x, y, z]) => iso(x, y, z, ox, oy).join(",")).join(" ");
}

/** Draw an opaque shaded isometric slab with distinct top, left, and right values. */
function IsoSlab({
  x,
  y,
  w,
  d,
  h,
  z,
  active,
  ox = 360,
  oy = 186,
  label,
  sublabel,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  z: number;
  active: boolean;
  ox?: number;
  oy?: number;
  label: string;
  sublabel?: string;
}) {
  const top = pts(
    [
      [x, y, z + h],
      [x + w, y, z + h],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ],
    ox,
    oy,
  );
  const left = pts(
    [
      [x, y + d, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ],
    ox,
    oy,
  );
  const right = pts(
    [
      [x + w, y, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x + w, y, z + h],
    ],
    ox,
    oy,
  );

  const [lx, ly] = iso(x + w * 0.5, y + d * 0.5, z + h, ox, oy);

  return (
    <g className="transition-all duration-300 ease-out">
      {/* Left face (darker shaded side) */}
      <polygon
        points={left}
        className={cn(
          "transition-colors duration-300",
          active
            ? "fill-[#0284c7]/25 stroke-[#0284c7] dark:fill-[#7ec8e3]/25 dark:stroke-[#7ec8e3]"
            : "fill-slate-200/90 stroke-slate-400/50 dark:fill-[#0f172a] dark:stroke-[#94a3b8]/30",
        )}
        strokeWidth={active ? "1.35" : "0.9"}
        strokeLinejoin="round"
      />
      {/* Right face (mid shaded side) */}
      <polygon
        points={right}
        className={cn(
          "transition-colors duration-300",
          active
            ? "fill-[#0369a1]/30 stroke-[#0284c7] dark:fill-[#38bdf8]/22 dark:stroke-[#7ec8e3]"
            : "fill-slate-300/80 stroke-slate-400/50 dark:fill-[#0b1220] dark:stroke-[#94a3b8]/28",
        )}
        strokeWidth={active ? "1.35" : "0.9"}
        strokeLinejoin="round"
      />
      {/* Top deck face (brightest face) */}
      <polygon
        points={top}
        className={cn(
          "transition-colors duration-300",
          active
            ? "fill-[#e0f2fe] stroke-[#0284c7] dark:fill-[#112437] dark:stroke-[#7ec8e3]"
            : "fill-white stroke-slate-300 dark:fill-[#131b2b] dark:stroke-[#94a3b8]/35",
        )}
        strokeWidth={active ? "1.5" : "0.95"}
        strokeLinejoin="round"
      />
      {/* Fastener / corner alignment ticks on top */}
      {([
        [x + 6, y + 6],
        [x + w - 6, y + 6],
        [x + w - 6, y + d - 6],
        [x + 6, y + d - 6],
      ] as const).map(([cx, cy], i) => {
        const [px, py] = iso(cx, cy, z + h, ox, oy);
        return (
          <circle
            key={i}
            cx={px}
            cy={py}
            r={active ? "1.6" : "1.1"}
            className={
              active
                ? "fill-[#0284c7] dark:fill-[#7ec8e3]"
                : "fill-slate-400/60 dark:fill-slate-500/50"
            }
          />
        );
      })}
      {/* Crisp isometric plane label */}
      <text
        x={lx}
        y={ly - (sublabel ? 2 : -3)}
        textAnchor="middle"
        className={cn(
          "font-mono text-[10px] font-semibold tracking-[0.06em]",
          active
            ? "fill-[#0c4a6e] dark:fill-[#e0f2fe]"
            : "fill-slate-600 dark:fill-slate-300",
        )}
      >
        {label}
      </text>
      {sublabel && (
        <text
          x={lx}
          y={ly + 10}
          textAnchor="middle"
          className="font-mono text-[8.5px] fill-slate-500 dark:fill-slate-400"
        >
          {sublabel}
        </text>
      )}
    </g>
  );
}

/**
 * Crisp, zero-lag interactive isometric line cutaway diagrams replacing heavy
 * multi-canvas ascii-magic-art loops.
 */
export function IsometricCryptoDiagrams() {
  const [mode, setMode] = useState<DiagramMode>("hops");
  // Normalized 0..100 control tied to a real physical quantity in each diagram
  const [hopValue, setHopValue] = useState(38);
  const [explodeValue, setExplodeValue] = useState(55);

  const activeHopIndex = Math.min(3, Math.floor((hopValue / 100) * 4));
  const activeHop = HOP_STOPS[activeHopIndex];

  const activeLayerIndex = Math.min(3, Math.floor((explodeValue / 100) * 4));
  const activeLayer = STACK_LAYERS[activeLayerIndex];

  // Interpolate packet position across the 4 hop stations along isometric X axis
  const packetNorm = hopValue / 100;
  const packetX = -195 + packetNorm * 390;
  const [pkX, pkY] = iso(packetX, 0, 52, 360, 178);
  const [pkShadowX, pkShadowY] = iso(packetX, 0, 14, 360, 178);
  const isCiphertextHop = packetNorm > 0.18 && packetNorm < 0.82;

  // Dynamic Z-gap between exploded isometric infrastructure plates
  const zStep = 22 + (explodeValue / 100) * 34;

  return (
    <div className="w-full rounded-[2rem] p-2 v2-bezel-shell">
      <div className="rounded-[calc(2rem-0.5rem)] v2-bezel-core overflow-hidden">
        {/* Top control bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 border-b border-border/70 bg-muted/15">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary">
              <Radio className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-primary">
                Interactive Isometric Cutaway
              </div>
              <p className="text-sm font-semibold text-foreground">
                {mode === "hops"
                  ? "TLS channel vs. Nen payload boundary"
                  : "Discovery, BOM & HSM layer stack"}
              </p>
            </div>
          </div>

          <div
            className="inline-flex rounded-full border border-border/80 bg-background/70 p-1 w-fit"
            role="tablist"
            aria-label="Isometric diagram selector"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "hops"}
              onClick={() => setMode("hops")}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-mono transition-colors",
                mode === "hops"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Payload Hops
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "stack"}
              onClick={() => setMode("stack")}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-mono transition-colors",
                mode === "stack"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              BOM / HSM Stack
            </button>
          </div>
        </div>

        {/* Diagram viewport + calibrated inspector side panel */}
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-4 sm:p-6 bg-slate-50/70 dark:bg-[#060a12] border-b lg:border-b-0 lg:border-r border-border/70 flex flex-col justify-between gap-4">
            {mode === "hops" ? (
              <svg
                viewBox="0 0 720 320"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Isometric cutaway showing API payload staying ciphertext between browser and API origin even after TLS terminates."
              >
                {/* Faint isometric base datum lines */}
                {[-200, -100, 0, 100, 200].map((v) => {
                  const [a, b] = iso(v, -95, 0, 360, 178);
                  const [c, d] = iso(v, 95, 0, 360, 178);
                  return (
                    <line
                      key={v}
                      x1={a}
                      y1={b}
                      x2={c}
                      y2={d}
                      className="stroke-slate-300/60 dark:stroke-slate-700/45"
                      strokeWidth="0.7"
                    />
                  );
                })}

                {/* Outer dashed Nen end-to-end envelope rail */}
                {(() => {
                  const [sx, sy] = iso(-195, 0, 52, 360, 178);
                  const [ex, ey] = iso(195, 0, 52, 360, 178);
                  return (
                    <line
                      x1={sx}
                      y1={sy}
                      x2={ex}
                      y2={ey}
                      className="stroke-[#0284c7] dark:stroke-[#7ec8e3]"
                      strokeWidth="1.5"
                      strokeDasharray="5 4"
                      opacity="0.7"
                    />
                  );
                })()}

                {/* 4 Isometric Station Plates painted back-to-front */}
                <IsoSlab
                  x={-230}
                  y={-52}
                  w={74}
                  d={104}
                  h={12}
                  z={2}
                  ox={360}
                  oy={178}
                  active={activeHopIndex === 0}
                  label="CLIENT"
                  sublabel="nenFetch"
                />
                <IsoSlab
                  x={-104}
                  y={-52}
                  w={74}
                  d={104}
                  h={12}
                  z={2}
                  ox={360}
                  oy={178}
                  active={activeHopIndex === 1}
                  label="CDN / EDGE"
                  sublabel="TLS ends"
                />
                <IsoSlab
                  x={22}
                  y={-52}
                  w={74}
                  d={104}
                  h={12}
                  z={2}
                  ox={360}
                  oy={178}
                  active={activeHopIndex === 2}
                  label="PROXY / LOG"
                  sublabel="{ ct } only"
                />
                <IsoSlab
                  x={148}
                  y={-52}
                  w={74}
                  d={104}
                  h={12}
                  z={2}
                  ox={360}
                  oy={178}
                  active={activeHopIndex === 3}
                  label="YOUR API"
                  sublabel="withNen"
                />

                {/* Ground drop shadow under moving payload capsule */}
                <ellipse
                  cx={pkShadowX}
                  cy={pkShadowY}
                  rx="16"
                  ry="7"
                  className="fill-slate-900/15 dark:fill-black/55"
                />
                {/* Guide vertical plumb line */}
                <line
                  x1={pkX}
                  y1={pkY + 12}
                  x2={pkShadowX}
                  y2={pkShadowY}
                  className="stroke-[#0284c7]/60 dark:stroke-[#7ec8e3]/60"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />

                {/* Moving Isometric Packet Cube */}
                <g transform={`translate(${pkX - 18}, ${pkY - 20})`}>
                  <polygon
                    points="18,0 36,9 18,18 0,9"
                    className={
                      isCiphertextHop
                        ? "fill-[#7ec8e3] stroke-[#0369a1] dark:fill-[#7ec8e3] dark:stroke-[#e0f2fe]"
                        : "fill-emerald-300 stroke-emerald-700 dark:fill-emerald-400 dark:stroke-emerald-100"
                    }
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="0,9 18,18 18,34 0,25"
                    className={
                      isCiphertextHop
                        ? "fill-[#0284c7] stroke-[#0369a1] dark:fill-[#0284c7] dark:stroke-[#e0f2fe]"
                        : "fill-emerald-500 stroke-emerald-700 dark:fill-emerald-600 dark:stroke-emerald-100"
                    }
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="36,9 18,18 18,34 36,25"
                    className={
                      isCiphertextHop
                        ? "fill-[#0369a1] stroke-[#0369a1] dark:fill-[#0369a1] dark:stroke-[#e0f2fe]"
                        : "fill-emerald-600 stroke-emerald-800 dark:fill-emerald-700 dark:stroke-emerald-100"
                    }
                    strokeWidth="1.2"
                  />
                </g>

                {/* Legend tag at bottom left */}
                <g transform="translate(22, 286)">
                  <rect width="10" height="10" rx="2" className="fill-emerald-500" />
                  <text x="16" y="9" className="font-mono text-[10px] fill-slate-600 dark:fill-slate-400">
                    Endpoint plaintext (by design)
                  </text>
                  <rect x="210" width="10" height="10" rx="2" className="fill-[#0284c7] dark:fill-[#7ec8e3]" />
                  <text x="226" y="9" className="font-mono text-[10px] fill-slate-600 dark:fill-slate-400">
                    Nen ciphertext {`{ ct }`} across hops
                  </text>
                </g>
              </svg>
            ) : (
              <svg
                viewBox="0 0 720 340"
                className="w-full h-auto max-h-[340px]"
                role="img"
                aria-label="Exploded isometric stack diagram showing IT infrastructure, discovery engine, BOM inventories, and HSM pilot layer."
              >
                {/* Vertical guide axes */}
                {[
                  [-105, -75],
                  [105, -75],
                  [105, 75],
                  [-105, 75],
                ].map(([gx, gy], idx) => {
                  const [x1, y1] = iso(gx, gy, 0, 360, 260);
                  const [x2, y2] = iso(gx, gy, zStep * 3 + 28, 360, 260);
                  return (
                    <line
                      key={idx}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      className="stroke-slate-300/70 dark:stroke-slate-700/60"
                      strokeWidth="0.9"
                      strokeDasharray="3 3"
                    />
                  );
                })}

                {/* 4 Exploded Isometric Plates bottom -> top */}
                <IsoSlab
                  x={-110}
                  y={-72}
                  w={220}
                  d={144}
                  h={12}
                  z={0}
                  ox={360}
                  oy={260}
                  active={activeLayerIndex === 0}
                  label="L1 · IT INFRASTRUCTURE"
                  sublabel="RSA · ECC · DH · TLS · SSH · VPN · PKI"
                />
                <IsoSlab
                  x={-110}
                  y={-72}
                  w={220}
                  d={144}
                  h={12}
                  z={zStep}
                  ox={360}
                  oy={260}
                  active={activeLayerIndex === 1}
                  label="L2 · DISCOVERY ENGINE"
                  sublabel="X25519MLKEM768 · OpenAPI · Logs"
                />
                <IsoSlab
                  x={-110}
                  y={-72}
                  w={220}
                  d={144}
                  h={12}
                  z={zStep * 2}
                  ox={360}
                  oy={260}
                  active={activeLayerIndex === 2}
                  label="L3 · BOM INVENTORIES"
                  sublabel="CBOM (CycloneDX 1.5) · SBOM · QBOM"
                />
                <IsoSlab
                  x={-110}
                  y={-72}
                  w={220}
                  d={144}
                  h={12}
                  z={zStep * 3}
                  ox={360}
                  oy={260}
                  active={activeLayerIndex === 3}
                  label="L4 · HSM & PQC PILOTS"
                  sublabel="Key Custody · Migration Planning"
                />
              </svg>
            )}

            {/* Single Working Control Slider tied to the physical quantity */}
            <div className="pt-2 border-t border-border/60 flex flex-col sm:flex-row sm:items-center gap-3">
              <label
                htmlFor={mode === "hops" ? "iso-hop-slider" : "iso-explode-slider"}
                className="text-[11px] font-mono uppercase tracking-[0.14em] text-muted-foreground whitespace-nowrap"
              >
                {mode === "hops" ? "Request travel" : "Layer separation"}
              </label>
              <input
                id={mode === "hops" ? "iso-hop-slider" : "iso-explode-slider"}
                type="range"
                min={0}
                max={100}
                value={mode === "hops" ? hopValue : explodeValue}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (mode === "hops") setHopValue(val);
                  else setExplodeValue(val);
                }}
                className="w-full accent-[#0284c7] dark:accent-[#7ec8e3] cursor-pointer"
              />
              <span className="text-[11px] font-mono tabular-nums text-primary w-10 text-right">
                {mode === "hops" ? `${hopValue}%` : `${explodeValue}%`}
              </span>
            </div>
          </div>

          {/* Inspector Readout Panel */}
          <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-6 bg-muted/10">
            {mode === "hops" ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                    {activeHop.short}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-foreground">
                    <span className={`h-2 w-2 rounded-full ${activeHop.dot}`} />
                    {activeHop.label}
                  </span>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-border/60 text-xs font-mono">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Channel:</span>
                    <span className="text-foreground text-right">{activeHop.tls}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Payload:</span>
                    <span className={cn("font-semibold text-right", activeHop.tone)}>
                      {activeHop.payload}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-border/70 bg-background/80 p-3 font-mono text-[11px] text-foreground/85 break-all">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground mb-1.5">
                    <Lock className="w-3 h-3 text-primary" /> Observed body
                  </div>
                  {activeHop.visible}
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  {activeHop.note}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                    {activeLayer.short}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-primary">
                    <Layers className="w-3.5 h-3.5" />
                    {activeLayer.status}
                  </span>
                </div>

                <h4 className="text-base font-semibold text-foreground">
                  {activeLayer.label}
                </h4>

                <div className="rounded-xl border border-border/70 bg-background/80 p-3 font-mono text-[11px] text-primary">
                  {activeLayer.detail}
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  {activeLayer.note}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-border/60 flex items-center gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <span>Pure vector isometric SVG · zero canvas lag</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
