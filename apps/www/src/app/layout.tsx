import type { Metadata } from "next";
import Script from "next/script";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { NenFeedbackWidget } from "@/components/nen-feedback-widget";
import { SITE_STRUCTURED_DATA, SITE_URL } from "@/lib/seo-schema";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Nen — Post-Quantum Payload Encryption for Modern APIs",
    template: "%s | Nen",
  },
  description:
    "End-to-end encrypted API payloads powered by ML-KEM-768 (FIPS 203). TLS encrypts the channel; Nen encrypts the payload that survives TLS termination — logs, DBs, CDN nodes, third-party hops. Drop-in SDK for Next.js.",
  keywords: [
    "post-quantum cryptography",
    "ML-KEM",
    "FIPS 203",
    "payload encryption",
    "end-to-end encryption",
    "API security",
    "Next.js encryption",
    "ChaCha20-Poly1305",
    "harvest now decrypt later",
    "quantum safe",
    "PQC SDK",
    "secure AI",
  ],
  authors: [{ name: "Nen" }],
  creator: "Nen",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "Nen",
    title: "Nen — Post-Quantum Payload Encryption for Modern APIs",
    description:
      "TLS encrypts the channel; Nen encrypts the payload that survives TLS termination. ML-KEM-768 + ChaCha20-Poly1305, drop-in SDK for Next.js.",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Nen — Post-Quantum Payload Encryption",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Nen — Post-Quantum Payload Encryption for Modern APIs",
    description:
      "TLS encrypts the channel; Nen encrypts the payload that survives TLS termination. ML-KEM-768 + ChaCha20-Poly1305, drop-in SDK for Next.js.",
    images: ["/og.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  // Relative on purpose: each route resolves to its own URL. An absolute URL here
  // makes every page without its own canonical declare itself a copy of the homepage.
  alternates: {
    canonical: "./",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const rawMetaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const metaPixelId =
    rawMetaPixelId && /^[0-9]{5,30}$/.test(rawMetaPixelId)
      ? rawMetaPixelId
      : null;

  return (
    <html lang="en" suppressHydrationWarning className="scroll-smooth">
      <body className={`${spaceGrotesk.variable} font-sans antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_STRUCTURED_DATA) }}
        />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <NenFeedbackWidget />
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
        {metaPixelId && (
          <>
            <Script id="meta-pixel" strategy="afterInteractive">
              {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${metaPixelId}');fbq('track','PageView');`}
            </Script>
            <noscript>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                height="1"
                width="1"
                style={{ display: "none" }}
                src={`https://www.facebook.com/tr?id=${metaPixelId}&ev=PageView&noscript=1`}
                alt=""
              />
            </noscript>
          </>
        )}
      </body>
    </html>
  );
}
