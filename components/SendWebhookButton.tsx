"use client";

import { useState } from "react";

export function SendWebhookButton({ noteId }: { noteId: string }) {
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const handleSend = async () => {
    if (status === "sending") return;
    setStatus("sending");
    setMessage("Sending action items...");
    try {
      const res = await fetch("/api/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Failed to send action items.");
      }
      setStatus("success");
      setMessage("Action items sent to Jira / Azure DevOps.");
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof Error ? err.message : "Failed to send action items."
      );
    }
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={() => void handleSend()}
        disabled={status === "sending"}
        className="min-h-[44px] px-4 py-2 rounded-pill border border-border bg-card text-[14px] font-semibold text-ink hover:bg-page transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {status === "sending" ? "Sending..." : "Send to Jira / Azure DevOps"}
      </button>
      {message && (
        <span
          role="status"
          aria-live="polite"
          className={`text-[12px] font-medium ${
            status === "error" ? "text-record" : "text-muted"
          }`}
        >
          {message}
        </span>
      )}
    </div>
  );
}
