export const SITE_URL = "https://withnen.com";

export const SITE_STRUCTURED_DATA: Record<string, unknown> = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Nen",
      url: SITE_URL,
      logo: `${SITE_URL}/icon.png`,
      description:
        "Nen builds application-layer payload encryption for APIs using post-quantum cryptography. Nen runs on top of TLS so payloads stay ciphertext past TLS termination.",
      email: "hello@withnen.com",
      sameAs: ["https://github.com/navneet1395/nen"],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "Nen",
      description:
        "Post-quantum payload encryption for APIs using NEN-PROTOCOL-V3, hybrid X25519 + ML-KEM-768, and ChaCha20-Poly1305.",
      publisher: { "@id": `${SITE_URL}/#organization` },
      inLanguage: "en-US",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#software`,
      name: "Nen",
      applicationCategory: "DeveloperApplication",
      softwareVersion: "0.4.0",
      operatingSystem:
        "Next.js, Node.js, Express, Fastify, Python, Edge runtimes, and browsers",
      description:
        "Application-layer payload encryption implementing NEN-PROTOCOL-V3 with hybrid X25519 + ML-KEM-768 and ChaCha20-Poly1305. Includes @withnen/client, @withnen/server, @withnen/ai, @withnen/seal, @withnen/adapters, @withnen/gateway, and withnen-seal. Runs with TLS so endpoints hold plaintext while logs, proxies, and databases hold ciphertext.",
      url: SITE_URL,
      offers: [
        {
          "@type": "Offer",
          name: "Open Source",
          price: "0",
          priceCurrency: "USD",
          url: `${SITE_URL}/docs/quickstart`,
          description:
            "Free MIT-licensed SDKs for @withnen/client, @withnen/server, @withnen/ai, @withnen/seal, @withnen/adapters, and withnen-seal.",
        },
        {
          "@type": "Offer",
          name: "Cloud",
          price: "79",
          priceCurrency: "USD",
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: "79",
            priceCurrency: "USD",
            unitText: "MONTH",
          },
          url: `${SITE_URL}/pricing`,
          description:
            "Monthly Cloud plan at $79/mo with @withnen/gateway license, metrics, and audit log exports.",
        },
      ],
      publisher: { "@id": `${SITE_URL}/#organization` },
      softwareHelp: `${SITE_URL}/docs`,
      featureList: [
        "NEN-PROTOCOL-V3 hybrid X25519 + ML-KEM-768 key exchange",
        "Local HKDF-SHA256 key derivation with zero wire key material",
        "ChaCha20-Poly1305 payload encryption and mandatory HMAC-SHA256",
        "In-session rekey ratchet, resumption tickets, and ML-DSA-65 identity",
        "Express, Fastify, Next.js, Edge, browser, and Python withnen-seal support",
        "@withnen/gateway crypto proxy with Prometheus metrics and hash-chained audit logs",
        "Live TLS 1.3 X25519MLKEM768 scanner with CycloneDX 1.5 CBOM and PDF readiness reports",
        "SBOM, CBOM, QBOM, and HSM assessments covering RSA, ECC, Diffie-Hellman, TLS, SSH, VPN, PKI, and PQC pilot planning",
      ],
    },
  ],
};
