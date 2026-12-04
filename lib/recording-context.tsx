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
import type { Highlight, Line } from "./types";

interface RecordingContextValue {
  isRecording: boolean;
  source: AudioSource;
  elapsed: number;
  lines: Line[];
  highlights: Highlight[];
  interim: string;
  transcribeStatus: TranscribeStatus;
  setSource: (source: AudioSource) => void;
  setIsRecording: (recording: boolean) => void;
  setElapsed: (elapsed: number | ((prev: number) => number)) => void;
  appendLines: (newLines: Line[]) => void;
  setInterim: (text: string) => void;
  setTranscribeStatus: (status: TranscribeStatus) => void;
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

  const appendLines = useCallback((newLines: Line[]) => {
    if (newLines.length === 0) return;
    setLines((prev) => [...prev, ...newLines]);
  }, []);

  const resetSession = useCallback(() => {
    setElapsed(0);
    setLines([]);
    setHighlights([]);
    setInterim("");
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
        setSource,
        setIsRecording,
        setElapsed,
        appendLines,
        setInterim,
        setTranscribeStatus,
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
