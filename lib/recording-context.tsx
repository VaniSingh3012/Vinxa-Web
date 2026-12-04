"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type { AudioSource } from "./capture";
import type { TranscribeStatus } from "./transcribe";
import type { Highlight, Line, RollingDraft } from "./types";

interface RecordingContextValue {
  isRecording: boolean;
  source: AudioSource;
  elapsed: number;
  lines: Line[];
  highlights: Highlight[];
  interim: string;
  transcribeStatus: TranscribeStatus;
  rollingDraft: RollingDraft | null;
  lastRollingIndex: number;
  lastRollingAt: number | null;
  setSource: (source: AudioSource) => void;
  setIsRecording: (recording: boolean) => void;
  setElapsed: (elapsed: number | ((prev: number) => number)) => void;
  appendLines: (newLines: Line[]) => void;
  setInterim: (text: string) => void;
  setTranscribeStatus: (status: TranscribeStatus) => void;
  setRollingState: (draft: RollingDraft, index: number) => void;
  addHighlight: (t: number) => void;
  resetSession: () => void;
}

const RecordingContext = createContext<RecordingContextValue | null>(null);

export function RecordingProvider({ children }: { children: ReactNode }) {
  const [isRecording, setIsRecording] = useState(false);
  const [source, setSource] = useState<AudioSource>("both");
  const [elapsed, setElapsed] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [interim, setInterim] = useState("");
  const [transcribeStatus, setTranscribeStatus] =
    useState<TranscribeStatus>("closed");
  const [rollingDraft, setRollingDraft] = useState<RollingDraft | null>(null);
  const [lastRollingIndex, setLastRollingIndex] = useState(0);
  const [lastRollingAt, setLastRollingAt] = useState<number | null>(null);

  const appendLines = useCallback((newLines: Line[]) => {
    if (newLines.length === 0) return;
    setLines((prev) => [...prev, ...newLines]);
  }, []);

  const setRollingState = useCallback((draft: RollingDraft, index: number) => {
    setRollingDraft(draft);
    setLastRollingIndex(index);
    setLastRollingAt(Date.now());
  }, []);

  const addHighlight = useCallback((t: number) => {
    setHighlights((prev) => [...prev, { t }]);
  }, []);

  const resetSession = useCallback(() => {
    setElapsed(0);
    setLines([]);
    setHighlights([]);
    setInterim("");
    setRollingDraft(null);
    setLastRollingIndex(0);
    setLastRollingAt(null);
  }, []);

  return (
    <RecordingContext.Provider
      value={{
        isRecording,
        source,
        elapsed,
        lines,
        highlights,
        interim,
        transcribeStatus,
        rollingDraft,
        lastRollingIndex,
        lastRollingAt,
        setSource,
        setIsRecording,
        setElapsed,
        appendLines,
        setInterim,
        setTranscribeStatus,
        setRollingState,
        addHighlight,
        resetSession,
      }}
    >
      {children}
    </RecordingContext.Provider>
  );
}

export function useRecording() {
  const ctx = useContext(RecordingContext);
  if (!ctx) {
    throw new Error("useRecording must be used within a RecordingProvider");
  }
  return ctx;
}
