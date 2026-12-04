"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { DevMicMeter } from "@/components/DevMicMeter";
import { RecordingScreen } from "@/components/RecordingScreen";
import { PipWidget } from "@/components/PipWidget";
import {
  CaptureError,
  getAudioStream,
  type AudioCapture,
  type AudioSource,
} from "@/lib/capture";
import { useRecording } from "@/lib/recording-context";
import { startTranscription } from "@/lib/transcribe";

const SOURCE_OPTIONS: {
  id: AudioSource;
  title: string;
  description: string;
}[] = [
  {
    id: "mic",
    title: "Microphone",
    description: "Your voice only",
  },
  {
    id: "tab",
    title: "Meeting tab",
    description: "Everyone else on the call",
  },
  {
    id: "both",
    title: "Both",
    description: "You and the meeting tab",
  },
];

export default function SetupPage() {
  const router = useRouter();
  const {
    isRecording,
    source,
    elapsed,
    lines,
    interim,
    highlights,
    rollingDraft,
    lastRollingIndex,
    setSource,
    setIsRecording,
    setElapsed,
    appendLines,
    setInterim,
    setTranscribeStatus,
    setRollingState,
    addHighlight,
    resetSession,
  } = useRecording();

  const [language, setLanguage] = useState<string>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("vinxa-language");
      if (saved && ["en", "hi", "es", "multi"].includes(saved)) {
        setLanguage(saved);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const handleLanguageChange = (next: string) => {
    setLanguage(next);
    try {
      window.localStorage.setItem("vinxa-language", next);
    } catch {
      // Ignore localStorage errors
    }
  };
  const [starting, setStarting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const [pipFallback, setPipFallback] = useState(false);
  const [showPipTranscript, setShowPipTranscript] = useState(true);

  const captureRef = useRef<AudioCapture | null>(null);
  const stopTranscribeRef = useRef<(() => Promise<void>) | null>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const linesRef = useRef(lines);
  const highlightsRef = useRef(highlights);
  const rollingDraftRef = useRef(rollingDraft);
  const lastRollingIndexRef = useRef(lastRollingIndex);
  linesRef.current = lines;
  highlightsRef.current = highlights;
  rollingDraftRef.current = rollingDraft;
  lastRollingIndexRef.current = lastRollingIndex;

  const generateNotes = async () => {
    setNotesError(null);
    setIsGenerating(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: linesRef.current,
          highlights: highlightsRef.current,
          draft: rollingDraftRef.current,
          draftFromIndex: lastRollingIndexRef.current,
          language,
        }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        throw new Error(data.error ?? "Failed to generate notes.");
      }
      router.push(`/n/${data.id}`);
    } catch (err) {
      setNotesError(
        err instanceof Error ? err.message : "Failed to generate notes."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const stopAll = async () => {
    const stopFn = stopTranscribeRef.current;
    stopTranscribeRef.current = null;
    if (stopFn) {
      await stopFn();
    }
    captureRef.current?.stop();
    captureRef.current = null;
    await generateNotes();
  };

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording, setElapsed]);

  useEffect(() => {
    if (!isRecording) return;
    const interval = window.setInterval(async () => {
      const currentLines = linesRef.current;
      const fromIndex = lastRollingIndexRef.current;
      if (currentLines.length <= fromIndex) return;

      try {
        const res = await fetch("/api/rolling", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: currentLines.slice(fromIndex),
            previousDraft: rollingDraftRef.current,
          }),
        });
        if (!res.ok) return;
        const draft = (await res.json()) as {
          summary: string;
          decisions: { text: string; sourceTime: number | null }[];
          actionItems: {
            task: string;
            owner: string | null;
            due: string | null;
            sourceTime: number | null;
          }[];
        };
        setRollingState(draft, currentLines.length);
      } catch {
        // Silent failure; retried on next tick
      }
    }, 60_000);
    return () => window.clearInterval(interval);
  }, [isRecording, setRollingState]);

  useEffect(() => {
    return () => {
      stopTranscribeRef.current?.();
      captureRef.current?.stop();
    };
  }, []);

  const openPipWindow = async () => {
    const pipApi = (
      window as Window & {
        documentPictureInPicture?: {
          requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;

    if (!pipApi) {
      setPipFallback(true);
      return;
    }

    try {
      const pipWin = await pipApi.requestWindow({ width: 400, height: 220 });
      pipWindowRef.current = pipWin;
      setPipFallback(false);

      for (const sheet of Array.from(document.styleSheets)) {
        try {
          const cssRules = Array.from(sheet.cssRules)
            .map((rule) => rule.cssText)
            .join("\n");
          const style = pipWin.document.createElement("style");
          style.textContent = cssRules;
          pipWin.document.head.appendChild(style);
        } catch {
          if (sheet.href) {
            const link = pipWin.document.createElement("link");
            link.rel = "stylesheet";
            link.href = sheet.href;
            pipWin.document.head.appendChild(link);
          }
        }
      }

      pipWin.document.body.className = "bg-page text-ink m-0 overflow-hidden";
      const container = pipWin.document.createElement("div");
      pipWin.document.body.appendChild(container);
      setPipContainer(container);

      pipWin.addEventListener("pagehide", () => {
        pipWindowRef.current = null;
        setPipContainer(null);
      });
    } catch {
      setPipFallback(true);
    }
  };

  const handleTogglePipTranscript = () => {
    setShowPipTranscript((prev) => {
      const next = !prev;
      const pipWin = pipWindowRef.current;
      if (pipWin && !pipWin.closed) {
        try {
          pipWin.resizeTo(next ? 400 : 120, next ? 220 : 120);
        } catch {
          // Ignore resize restrictions
        }
      }
      return next;
    });
  };

  const handleStart = async () => {
    setCaptureError(null);
    setStarting(true);
    void openPipWindow();
    try {
      const capture = await getAudioStream(source, {
        onEnded: () => stopAll(),
      });
      captureRef.current = capture;
      resetSession();

      const stopTranscribe = await startTranscription(
        capture.stream,
        {
          onFinal: (newLines) => appendLines(newLines),
          onInterim: (text) => setInterim(text),
          onStatus: (status, detail) => {
            setTranscribeStatus(status);
            if (status === "error" && detail) {
              setCaptureError(detail);
            }
          },
        },
        language
      );
      stopTranscribeRef.current = stopTranscribe;
      setIsRecording(true);
    } catch (err) {
      captureRef.current?.stop();
      captureRef.current = null;
      setCaptureError(
        err instanceof CaptureError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not start recording. Please try again."
      );
    } finally {
      setStarting(false);
    }
  };

  if (isRecording) {
    return (
      <>
        <RecordingScreen
          onStop={() => void stopAll()}
          isGenerating={isGenerating}
          notesError={notesError}
          onRetry={() => void generateNotes()}
          pipFallback={pipFallback}
          showPipTranscript={showPipTranscript}
          onTogglePipTranscript={handleTogglePipTranscript}
        />
        {pipContainer &&
          createPortal(
            <PipWidget
              isRecording={isRecording}
              elapsed={elapsed}
              lines={lines}
              interim={interim}
              showTranscript={showPipTranscript}
              onToggleTranscript={handleTogglePipTranscript}
              onStop={() => void stopAll()}
              onHighlight={() => addHighlight(elapsed)}
              isGenerating={isGenerating}
            />,
            pipContainer
          )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col">
      <header className="w-full max-w-[1120px] mx-auto px-6 sm:px-10 pt-8 pb-4 flex items-center justify-between gap-4">
        <span className="text-[18px] font-bold tracking-tight text-ink">
          Vinxa
        </span>
        <span className="text-[14px] text-muted">
          Works in Chrome and Edge on desktop
        </span>
      </header>

      <main className="w-full max-w-[1120px] mx-auto px-6 sm:px-10 pt-8 pb-16 flex-1">
        <div className="max-w-[780px]">
          <h1 className="text-[40px] sm:text-[52px] font-bold leading-[1.1] tracking-[-0.025em] text-ink">
            Hit record. Get notes before your next meeting.
          </h1>
          <p className="mt-4 text-[18px] leading-[1.5] text-muted max-w-[600px]">
            No bot joins your call. Vinxa listens through your browser and writes
            the notes as you talk.
          </p>
        </div>

        <fieldset className="mt-10 border-0 p-0 m-0">
          <legend className="sr-only">Select audio source</legend>
          <div
            role="radiogroup"
            aria-label="Audio source"
            className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-[960px]"
          >
            {SOURCE_OPTIONS.map((option) => {
              const selected = source === option.id;
              return (
                <label
                  key={option.id}
                  className={[
                    "cursor-pointer rounded-card border px-6 py-5 min-h-[100px] flex flex-col justify-center transition-colors",
                    "focus-within:outline-none focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2 focus-within:ring-offset-page",
                    selected
                      ? "border-accent bg-accent-tint"
                      : "border-border bg-card hover:border-muted/50",
                  ].join(" ")}
                >
                  <input
                    type="radio"
                    name="audio-source"
                    value={option.id}
                    checked={selected}
                    onChange={() => setSource(option.id)}
                    className="sr-only"
                  />
                  <span className="text-[16px] font-semibold text-ink">
                    {option.title}
                  </span>
                  <span className="mt-1 text-[15px] text-ink/85">
                    {option.description}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-6 max-w-[820px] rounded-card border border-border bg-card px-6 py-4 text-[15px] leading-[1.5] text-ink">
          Chrome will ask what to share. Pick your Google Meet tab and tick{" "}
          <strong className="font-semibold">Also share tab audio.</strong>
          <br />
          There is no link to paste.
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-6">
          <button
            type="button"
            onClick={() => void handleStart()}
            disabled={starting || isGenerating}
            className="min-h-[44px] px-8 py-3 rounded-pill bg-record text-white text-[16px] font-semibold hover:opacity-95 active:opacity-90 transition-opacity cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page"
          >
            {starting ? "Starting..." : "Start recording"}
          </button>

          <div className="flex items-center gap-2 text-[15px] text-muted">
            <label htmlFor="language-select" className="text-muted">
              Language:
            </label>
            <select
              id="language-select"
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="min-h-[44px] bg-transparent text-ink font-medium rounded-pill px-2 py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="es">Spanish</option>
              <option value="multi">Auto (multilingual)</option>
            </select>
          </div>
        </div>

        {captureError && (
          <p
            role="alert"
            className="mt-4 max-w-[600px] text-[14px] font-medium text-record"
          >
            {captureError}
          </p>
        )}

        {process.env.NODE_ENV === "development" && <DevMicMeter />}
      </main>
    </div>
  );
}
