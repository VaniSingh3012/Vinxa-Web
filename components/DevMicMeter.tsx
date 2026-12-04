"use client";

import { useEffect, useRef, useState } from "react";
import { CaptureError, getAudioStream, type AudioCapture } from "@/lib/capture";

export function DevMicMeter() {
  const [status, setStatus] = useState<"idle" | "loading" | "active" | "error">(
    "idle"
  );
  const [level, setLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const captureRef = useRef<AudioCapture | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    captureRef.current?.stop();
    captureRef.current = null;
    if (meterCtxRef.current) {
      void meterCtxRef.current.close();
      meterCtxRef.current = null;
    }
    setLevel(0);
    setStatus("idle");
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      captureRef.current?.stop();
      if (meterCtxRef.current) {
        void meterCtxRef.current.close();
      }
    };
  }, []);

  const startMeter = async () => {
    setErrorMsg(null);
    setStatus("loading");
    try {
      const capture = await getAudioStream("mic");
      captureRef.current = capture;

      const ctx = new AudioContext();
      meterCtxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const source = ctx.createMediaStreamSource(capture.stream);
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      setStatus("active");

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = Math.abs(data[i] - 128) / 128;
          if (v > peak) peak = v;
        }
        setLevel(Math.min(100, Math.round(peak * 180)));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      const msg =
        err instanceof CaptureError
          ? err.message
          : "Could not start microphone.";
      setErrorMsg(msg);
      setStatus("error");
    }
  };

  return (
    <div className="mt-10 max-w-[420px] rounded-card border border-border bg-card px-4 py-3 text-[13px]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-muted">Dev mic meter</span>
        {status === "active" ? (
          <button
            type="button"
            onClick={stopMeter}
            className="min-h-[44px] px-4 rounded-pill border border-border bg-page text-ink font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Stop mic
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startMeter()}
            disabled={status === "loading"}
            className="min-h-[44px] px-4 rounded-pill border border-border bg-page text-ink font-medium cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {status === "loading" ? "Starting..." : "Test mic"}
          </button>
        )}
      </div>

      <div
        className="mt-2 h-2 w-full rounded-pill bg-page overflow-hidden"
        role="progressbar"
        aria-label="Microphone input level"
        aria-valuenow={level}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full bg-accent transition-[width] duration-75"
          style={{ width: `${level}%` }}
        />
      </div>

      {errorMsg && (
        <p className="mt-2 text-[13px] text-record" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
