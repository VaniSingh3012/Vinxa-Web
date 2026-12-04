"use client";

import { useEffect, useRef, useState } from "react";
import { PipWidget } from "@/components/PipWidget";
import { fmtTime } from "@/lib/format";
import { useRecording } from "@/lib/recording-context";
import type { AudioSource } from "@/lib/capture";

const SOURCE_LABELS: Record<AudioSource, string> = {
  mic: "Mic only",
  tab: "Meet tab",
  both: "Mic + Meet tab",
};

function speakerColorClass(speaker: number): string {
  return speaker % 2 === 0 ? "text-s1" : "text-s2";
}

interface RecordingScreenProps {
  onStop: () => void;
  isGenerating: boolean;
  notesError: string | null;
  onRetry: () => void;
  pipFallback?: boolean;
  showPipTranscript?: boolean;
  onTogglePipTranscript?: () => void;
}

export function RecordingScreen({
  onStop,
  isGenerating,
  notesError,
  onRetry,
  pipFallback = false,
  showPipTranscript = true,
  onTogglePipTranscript = () => {},
}: RecordingScreenProps) {
  const {
    source,
    elapsed,
    lines,
    interim,
    transcribeStatus,
    rollingDraft,
    lastRollingAt,
    addHighlight,
  } = useRecording();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [highlightNotice, setHighlightNotice] = useState<string | null>(null);

  const handleHighlight = () => {
    addHighlight(elapsed);
    setHighlightNotice(`Highlighted at ${fmtTime(elapsed)}`);
    window.setTimeout(() => {
      setHighlightNotice((prev) =>
        prev === `Highlighted at ${fmtTime(elapsed)}` ? null : prev
      );
    }, 2500);
  };

  useEffect(() => {
    if (!lastRollingAt) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [lastRollingAt]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [isScrolledUp, setIsScrolledUp] = useState(false);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsScrolledUp(distanceFromBottom > 24);
  };

  const jumpToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setIsScrolledUp(false);
  };

  useEffect(() => {
    if (isScrolledUp) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [lines, interim, isScrolledUp]);

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col">
      <header className="w-full max-w-[1200px] mx-auto px-6 sm:px-10 pt-6 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="inline-block w-3 h-3 rounded-full bg-live-dot shrink-0"
            aria-hidden="true"
          />
          <span className="text-[20px] font-bold tracking-tight text-ink tabular-nums">
            Recording {fmtTime(elapsed)}
          </span>
          <span className="px-3 py-1 rounded-pill border border-border bg-card text-[13px] font-medium text-muted">
            {SOURCE_LABELS[source]}
          </span>
          {transcribeStatus === "reconnecting" && (
            <span
              role="status"
              className="px-3 py-1 rounded-pill bg-accent-tint text-accent text-[13px] font-medium"
            >
              Reconnecting
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {highlightNotice && (
            <span
              role="status"
              className="px-3 py-1 rounded-pill bg-accent-tint text-accent text-[13px] font-medium"
            >
              {highlightNotice}
            </span>
          )}
          <button
            type="button"
            onClick={handleHighlight}
            className="min-h-[44px] px-5 py-2 rounded-pill border border-border bg-card text-[14px] font-semibold text-ink hover:bg-page transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page"
          >
            Highlight
          </button>
          <button
            type="button"
            onClick={onStop}
            disabled={isGenerating}
            className="min-h-[44px] px-6 py-2 rounded-pill bg-ink text-white text-[14px] font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page"
          >
            {isGenerating ? "Generating notes..." : "Stop and get notes"}
          </button>
        </div>
      </header>

      {(isGenerating || notesError || pipFallback) && (
        <div className="w-full max-w-[1200px] mx-auto px-6 sm:px-10 pb-4 space-y-3">
          {pipFallback && (
            <div
              role="status"
              className="rounded-card border border-border bg-card px-5 py-3 text-[13px] font-medium text-muted"
            >
              Document Picture-in-Picture is unavailable in this browser. Using
              the in-page floating widget instead.
            </div>
          )}
          {isGenerating && (
            <div
              role="status"
              className="rounded-card border border-border bg-card px-5 py-3 text-[14px] font-medium text-ink"
            >
              Generating notes... Summarizing transcript and extracting
              decisions and action items.
            </div>
          )}
          {notesError && (
            <div
              role="alert"
              className="rounded-card border border-record/40 bg-card px-5 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <span className="text-[14px] font-medium text-record">
                {notesError}
              </span>
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[44px] px-5 py-2 rounded-pill bg-ink text-white text-[14px] font-semibold hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      )}

      <main className="w-full max-w-[1200px] mx-auto px-6 sm:px-10 pb-10 flex-1 grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-6 items-stretch">
        <section
          aria-label="Live transcript"
          className="relative rounded-card border border-border bg-card p-6 flex flex-col min-h-[480px] max-h-[calc(100vh-140px)]"
        >
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted mb-4">
            Live transcript
          </h2>

          <div
            ref={scrollRef}
            onScroll={handleScroll}
            aria-live="polite"
            className="flex-1 overflow-y-auto pr-2 space-y-5"
          >
            {lines.length === 0 && !interim ? (
              <p className="text-[15px] text-muted">
                Listening… start speaking to see the live transcript.
              </p>
            ) : (
              <>
                {lines.map((line, idx) => (
                  <div key={`${line.start}-${idx}`} className="flex gap-4">
                    <span className="text-[13px] text-muted tabular-nums pt-0.5 w-11 shrink-0">
                      {fmtTime(line.start)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[14px] font-semibold ${speakerColorClass(
                          line.speaker
                        )}`}
                      >
                        Speaker {line.speaker + 1}
                      </div>
                      <p className="mt-1 text-[15px] leading-[1.5] text-ink">
                        {line.text}
                      </p>
                    </div>
                  </div>
                ))}

                {interim && (
                  <div className="flex gap-4">
                    <span className="text-[13px] text-muted tabular-nums pt-0.5 w-11 shrink-0">
                      {fmtTime(elapsed)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] leading-[1.5] text-muted">
                        {interim}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {isScrolledUp && (
            <button
              type="button"
              onClick={jumpToLatest}
              className="absolute bottom-5 left-1/2 -translate-x-1/2 min-h-[44px] px-4 py-2 rounded-pill bg-ink text-white text-[13px] font-semibold shadow-md hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Jump to latest
            </button>
          )}
        </section>

        <aside
          aria-label="Catch me up"
          className="rounded-card border border-border bg-card p-6 flex flex-col min-h-[480px] max-h-[calc(100vh-140px)] overflow-y-auto"
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
              Catch me up
            </h2>
            {lastRollingAt && (
              <span className="text-[12px] text-muted tabular-nums">
                Updated {Math.max(0, Math.floor((nowMs - lastRollingAt) / 1000))}s ago
              </span>
            )}
          </div>
          {rollingDraft ? (
            <div className="space-y-4 text-[14px] leading-[1.5]">
              <p className="text-ink">{rollingDraft.summary}</p>
              {rollingDraft.decisions.length > 0 && (
                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-muted mb-1.5">
                    Decisions
                  </h3>
                  <ul className="space-y-1 text-ink list-disc pl-4">
                    {rollingDraft.decisions.map((d, i) => (
                      <li key={i}>{d.text}</li>
                    ))}
                  </ul>
                </div>
              )}
              {rollingDraft.actionItems.length > 0 && (
                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.05em] text-muted mb-1.5">
                    Action items
                  </h3>
                  <ul className="space-y-1 text-ink list-disc pl-4">
                    {rollingDraft.actionItems.map((a, i) => (
                      <li key={i}>
                        {a.task}
                        {a.owner ? ` (${a.owner})` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <p className="text-[14px] leading-[1.5] text-muted">
              Summary, decisions, and action items will appear here as the
              meeting progresses.
            </p>
          )}
        </aside>
      </main>

      {pipFallback && (
        <div className="fixed bottom-4 right-4 z-50">
          <PipWidget
            isRecording={true}
            elapsed={elapsed}
            lines={lines}
            interim={interim}
            showTranscript={showPipTranscript}
            onToggleTranscript={onTogglePipTranscript}
            onHighlight={handleHighlight}
            onStop={onStop}
            isGenerating={isGenerating}
          />
        </div>
      )}
    </div>
  );
}
