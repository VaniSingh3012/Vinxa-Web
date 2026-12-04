"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import type { AudioSource } from "./capture";
import type { Line } from "./types";

interface RecordingContextValue {
  isRecording: boolean;
  source: AudioSource;
  elapsed: number;
  lines: Line[];
  interim: string;
  setSource: (source: AudioSource) => void;
  setIsRecording: (recording: boolean) => void;
  setElapsed: (elapsed: number | ((prev: number) => number)) => void;
  appendLines: (newLines: Line[]) => void;
  setInterim: (text: string) => void;
  resetSession: () => void;
}

const RecordingContext = createContext<RecordingContextValue | null>(null);

export function RecordingProvider({ children }: { children: ReactNode }) {
  const [isRecording, setIsRecording] = useState(false);
  const [source, setSource] = useState<AudioSource>("both");
  const [elapsed, setElapsed] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [interim, setInterim] = useState("");

  const appendLines = useCallback((newLines: Line[]) => {
    if (newLines.length === 0) return;
    setLines((prev) => [...prev, ...newLines]);
  }, []);

  const resetSession = useCallback(() => {
    setElapsed(0);
    setLines([]);
    setInterim("");
  }, []);

  return (
    <RecordingContext.Provider
      value={{
        isRecording,
        source,
        elapsed,
        lines,
        interim,
        setSource,
        setIsRecording,
        setElapsed,
        appendLines,
        setInterim,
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
