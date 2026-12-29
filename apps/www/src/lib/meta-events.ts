export type MetaEventName =
  | "ScanCompleted"
  | "DemoInteracted"
  | "AssessmentBooked"
  | "CheckoutStarted";

export interface TrackMetaEventOptions {
  eventId?: string;
  customData?: Record<string, string | number | boolean>;
  userData?: { email?: string; externalId?: string };
}

declare global {
  interface Window {
    fbq?: (
      command: string,
      eventName: string,
      params?: Record<string, unknown>,
      options?: { eventID?: string },
    ) => void;
  }
}

/**
 * Send a custom Meta Pixel event and a matching Conversions API request.
 */
export async function trackMetaEvent(
  eventName: MetaEventName,
  options?: TrackMetaEventOptions,
): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  const eventId = options?.eventId || crypto.randomUUID();

  if (typeof window.fbq === "function") {
    try {
      window.fbq(
        "trackCustom",
        eventName,
        options?.customData ?? {},
        { eventID: eventId },
      );
    } catch {
      // Ignore pixel script errors so tracking does not block UI actions.
    }
  }

  try {
    await fetch("/api/meta-capi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventName,
        eventId,
        eventSourceUrl: window.location.href,
        customData: options?.customData,
        userData: options?.userData,
      }),
      keepalive: true,
    });
  } catch {
    // Ignore network errors so missing keys never block product flows.
  }
}
