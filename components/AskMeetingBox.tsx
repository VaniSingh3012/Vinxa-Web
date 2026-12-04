"use client";

import { useState, type FormEvent } from "react";
import { jumpToTranscriptTime } from "@/components/TimeJumpChip";
import type { Line } from "@/lib/types";

const CITATION_RE = /\[([A-Za-z0-9_-]+)\s*@\s*(\d+):(\d{2})\]/g;

function parseTimeToSeconds(minStr: string, secStr: string): number {
  return Number(minStr) * 60 + Number(secStr);
}

export function AskMeetingBox({
  noteId,
  lines,
}: {
  noteId: string;
  lines: Line[];
}) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, noteId }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error ?? "Failed to get answer.");
      }
      setAnswer(data.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get answer.");
    } finally {
      setLoading(false);
    }
  };

  const renderAnswerWithCitations = (text: string) => {
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    const re = new RegExp(CITATION_RE);

    while ((match = re.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.slice(lastIndex, match.index));
      }
      const [full, citedNoteId, minStr, secStr] = match;
      const seconds = parseTimeToSeconds(minStr, secStr);
      parts.push(
        <button
          key={`${match.index}-${full}`}
          type="button"
          onClick={() => {
            if (citedNoteId === noteId) {
              jumpToTranscriptTime(lines, seconds);
            }
          }}
          className="inline-flex items-center px-2 py-0.5 mx-0.5 rounded-pill bg-accent-tint text-accent text-[12px] font-semibold tabular-nums hover:opacity-80 cursor-pointer"
        >
          {full}
        </button>
      );
      lastIndex = re.lastIndex;
    }
    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex));
    }
    return parts;
  };

  return (
    <section
      aria-label="Ask this meeting"
      className="mt-6 rounded-card border border-border bg-card p-6"
    >
      <h2 className="text-[16px] font-bold text-ink">Ask this meeting</h2>
      <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 flex gap-3">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question about this meeting..."
          className="flex-1 min-h-[44px] px-4 rounded-pill border border-border bg-page text-[14px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="min-h-[44px] px-5 py-2 rounded-pill bg-ink text-white text-[14px] font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
        >
          {loading ? "Asking..." : "Ask"}
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-3 text-[13px] font-medium text-record">
          {error}
        </p>
      )}

      {answer && (
        <div className="mt-4 text-[14px] leading-[1.6] text-ink">
          {renderAnswerWithCitations(answer)}
        </div>
      )}
    </section>
  );
}
