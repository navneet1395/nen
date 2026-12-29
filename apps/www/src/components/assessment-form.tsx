"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Calendar, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackMetaEvent } from "@/lib/meta-events";

interface AssessmentFormProps {
  calEmbedUrl: string | null;
}

interface AssessmentApiResponse {
  ok?: boolean;
  configured?: boolean;
  delivered?: boolean;
  error?: string;
}

export function AssessmentForm({ calEmbedUrl }: AssessmentFormProps) {
  const [mode, setMode] = useState<"calendar" | "form">(
    calEmbedUrl ? "calendar" : "form",
  );
  const [name, setName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [company, setCompany] = useState("");
  const [stack, setStack] = useState("");
  const [timeline, setTimeline] = useState("This quarter (1-3 months)");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/assessment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          workEmail,
          company,
          stack,
          timeline,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as AssessmentApiResponse;
      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error ||
            "Assessment submission failed. Check your inputs and server sink configuration.",
        );
        return;
      }

      setSubmitted(true);
      void trackMetaEvent("AssessmentBooked", {
        customData: { stack, timeline },
      });
    } catch {
      setErrorMsg("Network error. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-muted/20 p-6 md:p-8">
      {calEmbedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-border">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Calendar className="h-4 w-4 text-primary" />
            <span>
              {mode === "calendar"
                ? "Pick a time on our engineering calendar."
                : "Send your architecture details by form."}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMode(mode === "calendar" ? "form" : "calendar")}
            className="cursor-pointer"
          >
            {mode === "calendar"
              ? "Use assessment form instead"
              : "Switch to Cal.com calendar"}
          </Button>
        </div>
      )}

      {mode === "calendar" && calEmbedUrl ? (
        <iframe
          src={calEmbedUrl}
          title="Schedule PQC Migration Assessment"
          className="w-full h-[640px] rounded-xl border border-border bg-background"
        />
      ) : submitted ? (
        <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-5 text-sm text-foreground">
          <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">Assessment request sent</p>
            <p className="text-muted-foreground">
              We recorded your migration details and send our reply to {workEmail}.
            </p>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground"
            >
              <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
              <p>{errorMsg}</p>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="assessment-name"
                className="block text-xs font-medium text-muted-foreground mb-1.5"
              >
                Full name
              </label>
              <input
                id="assessment-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full rounded-lg border border-border bg-background/80 px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div>
              <label
                htmlFor="assessment-email"
                className="block text-xs font-medium text-muted-foreground mb-1.5"
              >
                Work email
              </label>
              <input
                id="assessment-email"
                type="email"
                required
                value={workEmail}
                onChange={(e) => setWorkEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full rounded-lg border border-border bg-background/80 px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="assessment-company"
                className="block text-xs font-medium text-muted-foreground mb-1.5"
              >
                Company
              </label>
              <input
                id="assessment-company"
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Health"
                className="w-full rounded-lg border border-border bg-background/80 px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div>
              <label
                htmlFor="assessment-timeline"
                className="block text-xs font-medium text-muted-foreground mb-1.5"
              >
                Target timeline
              </label>
              <select
                id="assessment-timeline"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                className="w-full rounded-lg border border-border bg-background/80 px-3.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="Immediate (0-30 days)">
                  Immediate (0-30 days)
                </option>
                <option value="This quarter (1-3 months)">
                  This quarter (1-3 months)
                </option>
                <option value="This year (3-12 months)">
                  This year (3-12 months)
                </option>
                <option value="Evaluation only">Evaluation only</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="assessment-stack"
              className="block text-xs font-medium text-muted-foreground mb-1.5"
            >
              API and AI stack
            </label>
            <input
              id="assessment-stack"
              type="text"
              required
              value={stack}
              onChange={(e) => setStack(e.target.value)}
              placeholder="Next.js, Express, Python FastAPI, OpenAI"
              className="w-full rounded-lg border border-border bg-background/80 px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div>
            <label
              htmlFor="assessment-notes"
              className="block text-xs font-medium text-muted-foreground mb-1.5"
            >
              Architecture notes (optional)
            </label>
            <textarea
              id="assessment-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="List gateways, compliance frameworks, or endpoints."
              className="w-full rounded-lg border border-border bg-background/80 px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto font-semibold cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Sending...
              </>
            ) : (
              "Request PQC Migration Assessment"
            )}
          </Button>
        </form>
      )}
    </div>
  );
}
