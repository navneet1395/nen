import Link from "next/link";
import Image from "next/image";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { MobileNav } from "@/components/mobile-nav";
import { FeedbackMetrics } from "@/components/feedback-metrics";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 w-full px-3 sm:px-5 pt-3 sm:pt-4 pointer-events-none">
      {/* Floating machined glass nav pill (light blur for smooth compositing) */}
      <div className="pointer-events-auto max-w-6xl mx-auto rounded-full glass-nav border border-border/80 shadow-[0_10px_36px_-18px_rgba(15,23,42,0.22),inset_0_1px_0_0_rgba(255,255,255,0.22)] dark:shadow-[0_16px_44px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_0_rgba(178,213,229,0.14)]">
        <div className="flex items-center justify-between px-4 sm:px-5 py-2.5">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-bold text-base tracking-tight group shrink-0"
          >
            <div className="relative">
              <Image
                src="/Logo.svg"
                alt="Nen Logo"
                width={26}
                height={26}
                className="h-6.5 w-auto relative z-10"
              />
              <div className="absolute inset-0 bg-primary/25 blur-lg rounded-full" />
            </div>
            <span className="gradient-text">Nen</span>
          </Link>

          <nav className="flex items-center gap-0.5 sm:gap-1 text-[13px] font-medium">
            {[
              { href: "/scan", label: "PQC Scan", hidden: "hidden sm:inline-flex" },
              { href: "/pqc-migration", label: "Migration", hidden: "hidden lg:inline-flex" },
              { href: "/performance", label: "Performance", hidden: "hidden xl:inline-flex" },
              { href: "/why-not-cloudflare", label: "TLS + Nen", hidden: "hidden xl:inline-flex" },
              { href: "/ai", label: "Secure AI", hidden: "hidden md:inline-flex" },
              { href: "/pricing", label: "Pricing", hidden: "hidden sm:inline-flex" },
              { href: "/docs", label: "Docs", hidden: "hidden sm:inline-flex" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${item.hidden} items-center px-3 py-1.5 rounded-full transition-all duration-200 text-muted-foreground hover:text-foreground hover:bg-primary/10`}
              >
                {item.label}
              </Link>
            ))}
            <a
              href="https://github.com/navneet1395/nen"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:inline-flex items-center px-3 py-1.5 rounded-full transition-all duration-200 text-muted-foreground hover:text-foreground hover:bg-primary/10"
            >
              GitHub
            </a>
            <Link
              href="/docs/quickstart"
              className={`hidden sm:inline-flex ml-1.5 ${buttonVariants({
                variant: "default",
                size: "sm",
              })} !rounded-full !px-4 glow-blue-sm hover:glow-blue transition-all duration-300`}
            >
              Get Started
            </Link>
            <ThemeToggle />
            <MobileNav />
          </nav>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="w-full relative mt-20">
      {/* Top glow line */}
      <div className="h-px w-full bg-gradient-to-r from-transparent via-candy-blue/30 to-transparent" />

      <div className="max-w-6xl mx-auto px-6 py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5 mb-1">
              <div className="relative">
                <Image
                  src="/Logo.svg"
                  alt="Nen Logo"
                  width={22}
                  height={22}
                  className="h-5.5 w-auto relative z-10"
                />
                <div className="absolute inset-0 bg-primary/15 blur-md rounded-full" />
              </div>
              <span className="font-semibold text-foreground gradient-text">
                Nen
              </span>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground/80">
              End-to-end encrypted APIs for modern web apps. Uses post-quantum
              cryptography.
            </p>
            <FeedbackMetrics />
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="font-semibold text-sm text-foreground/90 mb-1">
              Product
            </span>
            {[
              { href: "/scan", label: "PQC Scan" },
              { href: "/pqc-migration", label: "PQC Migration" },
              { href: "/performance", label: "Performance" },
              { href: "/why-not-cloudflare", label: "Why not Cloudflare?" },
              { href: "/ai", label: "Secure AI" },
              { href: "/faq", label: "FAQ" },
              { href: "/pricing", label: "Pricing" },
              { href: "/roadmap", label: "Roadmap" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-sm text-muted-foreground/80 hover:text-primary transition-colors duration-300"
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="font-semibold text-sm text-foreground/90 mb-1">
              Developers
            </span>
            {[
              { href: "/docs", label: "Documentation" },
              { href: "/docs/quickstart", label: "Quickstart" },
              { href: "/docs/gateway", label: "Gateway" },
              { href: "/docs/python", label: "Python SDK" },
              { href: "/docs/changelog", label: "Changelog" },
              { href: "/docs/error-codes", label: "Error codes" },
              { href: "/blog", label: "Blog" },
              {
                href: "https://github.com/navneet1395/nen",
                label: "GitHub",
                external: true,
              },
              {
                href: "https://www.npmjs.com/org/withnen",
                label: "npm",
                external: true,
              },
            ].map((item) =>
              item.external ? (
                <a
                  key={item.href}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-muted-foreground/80 hover:text-primary transition-colors duration-300"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className="text-sm text-muted-foreground/80 hover:text-primary transition-colors duration-300"
                >
                  {item.label}
                </Link>
              )
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="font-semibold text-sm text-foreground/90 mb-1">
              Security &amp; Compliance
            </span>
            {[
              { href: "/solutions/hipaa-healthtech", label: "HIPAA HealthTech" },
              { href: "/solutions/pci-fintech", label: "PCI FinTech" },
              { href: "/solutions/private-ai", label: "Private AI" },
              { href: "/docs/protocol", label: "Protocol spec" },
              { href: "/docs/threat-model", label: "Threat model" },
              { href: "/docs/audit-readiness", label: "Audit readiness" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-sm text-muted-foreground/80 hover:text-primary transition-colors duration-300"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground/60">
            © 2026 Nen. We encrypt the payload, not the channel — TLS already
            does that.
          </p>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground/60">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            All systems operational
          </div>
        </div>
      </div>
    </footer>
  );
}
