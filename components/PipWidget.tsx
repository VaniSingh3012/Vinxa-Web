"use client";

import { useEffect, useRef } from "react";
import { fmtTime } from "@/lib/format";
import type { Line } from "@/lib/types";

interface PipWidgetProps {
  isRecording: boolean;
  elapsed: number;
  lines: Line[];
  interim: string;
  showTranscript: boolean;
  onToggleTranscript: () => void;
  onStart?: () => void;
  onStop: () => void;
  onHighlight?: () => void;
  isGenerating?: boolean;
}

export function PipWidget({
  isRecording,
  elapsed,
  lines,
  interim,
  showTranscript,
  onToggleTranscript,
  onStart,
  onStop,
  onHighlight,
  isGenerating = false,
}: PipWidgetProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [lines, interim, showTranscript]);

  // State 1: Idle (76px circle with Rec)
  if (!isRecording) {
    return (
      <div className="flex items-center justify-center p-2">
        <button
          type="button"
          onClick={onStart}
          className="w-[76px] h-[76px] rounded-full bg-card border-2 border-border shadow-lg flex flex-col items-center justify-center text-[14px] font-bold text-ink hover:bg-page transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Rec
        </button>
      </div>
    );
  }

  // State 2 & 3: Recording (circle with timer + red ring, optional 300px translucent panel)
  return (
    <div className="flex items-start gap-3 p-2 select-none">
      <div className="flex flex-col items-center gap-2 shrink-0">
        <div
          className="w-[76px] h-[76px] rounded-full bg-card border-2 border-record ring-4 ring-record/30 shadow-lg flex flex-col items-center justify-center"
          aria-label={`Recording ${fmtTime(elapsed)}`}
        >
          <span className="w-2 h-2 rounded-full bg-live-dot mb-1" aria-hidden="true" />
          <span className="text-[13px] font-bold text-ink tabular-nums">
            {fmtTime(elapsed)}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={showTranscript}
          aria-label="Toggle live transcript"
          onClick={onToggleTranscript}
          className={`px-2.5 py-1 rounded-pill text-[11px] font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            showTranscript
              ? "bg-ink text-white border-ink"
              : "bg-card text-muted border-border hover:text-ink"
          }`}
        >
          {showTranscript ? "Hide" : "Transcript"}
        </button>
      </div>

      {showTranscript && (
        <div className="w-[300px] max-h-[196px] rounded-card border border-border bg-card/85 backdrop-blur-md shadow-lg p-3 flex flex-col gap-2">
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto pr-1 space-y-2 text-[12px] leading-snug min-h-[100px] max-h-[124px]"
          >
            {lines.length === 0 && !interim ? (
              <p className="text-muted">Listening…</p>
            ) : (
              <>
                {lines.slice(-12).map((line, idx) => (
                  <div key={`${line.start}-${idx}`} className="text-ink">
                    <span
                      className={`font-semibold mr-1.5 ${
                        line.speaker % 2 === 0 ? "text-s1" : "text-s2"
                      }`}
                    >
                      S{line.speaker + 1}:
                    </span>
                    <span>{line.text}</span>
                  </div>
                ))}
                {interim && (
                  <p className="text-muted italic">{interim}</p>
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1 border-t border-border/60">
            <button
              type="button"
              onClick={onHighlight}
              className="px-3 py-1 rounded-pill border border-border bg-card text-[12px] font-semibold text-ink hover:bg-page transition-colors cursor-pointer"
            >
              Highlight
            </button>
            <button
              type="button"
              onClick={onStop}
              disabled={isGenerating}
              className="px-3 py-1 rounded-pill bg-ink text-white text-[12px] font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
            >
              {isGenerating ? "Stopping…" : "Stop"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
