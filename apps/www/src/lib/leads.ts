import { createClient } from "redis";

export interface LeadInput {
  source: "pqc-migration" | "scan-report" | "checkout";
  workEmail: string;
  name?: string;
  company?: string;
  role?: string;
  stack?: string;
  timeline?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface LeadResult {
  ok: boolean;
  configured: boolean;
  delivered: boolean;
  sinks?: Array<"webhook" | "resend" | "redis">;
  error?: string;
}

const EMAIL_SYNTAX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const CONSUMER_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "icloud.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
]);

export function validateWorkEmail(email: string): {
  ok: boolean;
  normalized?: string;
  error?: string;
} {
  if (typeof email !== "string") {
    return { ok: false, error: "Enter a valid work email address." };
  }

  const normalized = email.trim().toLowerCase();
  if (!EMAIL_SYNTAX.test(normalized)) {
    return { ok: false, error: "Enter a valid work email address." };
  }

  const atIndex = normalized.lastIndexOf("@");
  const domain = atIndex >= 0 ? normalized.slice(atIndex + 1) : "";
  if (CONSUMER_EMAIL_DOMAINS.has(domain)) {
    return { ok: false, error: "Use a work email address." };
  }

  return { ok: true, normalized };
}

function formatLeadText(input: LeadInput, recordedAt: string): string {
  const lines = [
    `Source: ${input.source}`,
    `Work email: ${input.workEmail}`,
    input.name ? `Name: ${input.name}` : null,
    input.company ? `Company: ${input.company}` : null,
    input.role ? `Role: ${input.role}` : null,
    input.stack ? `Stack: ${input.stack}` : null,
    input.timeline ? `Timeline: ${input.timeline}` : null,
    `Recorded at: ${recordedAt}`,
  ].filter(Boolean);

  if (input.metadata && Object.keys(input.metadata).length > 0) {
    lines.push(`Metadata: ${JSON.stringify(input.metadata)}`);
  }

  return lines.join("\n");
}

export async function recordLead(input: LeadInput): Promise<LeadResult> {
  const webhookUrl = process.env.LEADS_WEBHOOK_URL?.trim();
  const webhookToken = process.env.LEADS_WEBHOOK_TOKEN?.trim();
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const leadsToEmail = process.env.LEADS_TO_EMAIL?.trim();
  const leadsFromEmail =
    process.env.LEADS_FROM_EMAIL?.trim() || "Nen <noreply@withnen.com>";
  const redisUrl = process.env.REDIS_URL?.trim();

  const hasWebhook = Boolean(webhookUrl);
  const hasResend = Boolean(resendApiKey && leadsToEmail);
  const hasRedis = Boolean(redisUrl);

  if (!hasWebhook && !hasResend && !hasRedis) {
    return {
      ok: false,
      configured: false,
      delivered: false,
      error:
        "Lead delivery requires LEADS_WEBHOOK_URL, RESEND_API_KEY + LEADS_TO_EMAIL, or REDIS_URL.",
    };
  }

  const recordedAt = new Date().toISOString();
  const payload = { ...input, recordedAt };
  const sinks: Array<"webhook" | "resend" | "redis"> = [];
  const errors: string[] = [];

  if (hasWebhook && webhookUrl) {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (webhookToken) {
        headers.Authorization = `Bearer ${webhookToken}`;
      }
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        sinks.push("webhook");
      } else {
        errors.push(`Webhook returned HTTP ${res.status}.`);
      }
    } catch {
      errors.push("Webhook request failed.");
    }
  }

  if (hasResend && resendApiKey && leadsToEmail) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: leadsFromEmail,
          to: [leadsToEmail],
          subject: `Nen lead (${input.source}): ${input.workEmail}`,
          text: formatLeadText(input, recordedAt),
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        sinks.push("resend");
      } else {
        errors.push(`Resend returned HTTP ${res.status}.`);
      }
    } catch {
      errors.push("Resend request failed.");
    }
  }

  if (hasRedis && redisUrl) {
    const client = createClient({ url: redisUrl });
    try {
      await client.connect();
      await client.rPush("nen_leads", JSON.stringify(payload));
      sinks.push("redis");
    } catch {
      errors.push("Redis write failed.");
    } finally {
      await client.disconnect().catch(() => {});
    }
  }

  if (sinks.length > 0) {
    return {
      ok: true,
      configured: true,
      delivered: true,
      sinks,
    };
  }

  return {
    ok: false,
    configured: true,
    delivered: false,
    error: errors.join(" ") || "Lead delivery failed.",
  };
}
