"use client";

import { fmtTime } from "@/lib/format";
import type { Line } from "@/lib/types";

export function jumpToTranscriptTime(lines: Line[], targetSeconds: number) {
  if (lines.length === 0) return;
  let bestIdx = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].start <= targetSeconds) {
      bestIdx = i;
    } else {
      break;
    }
  }
  const el = document.getElementById(`line-${bestIdx}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("bg-accent-tint", "ring-2", "ring-accent/40", "rounded-lg");
  window.setTimeout(() => {
    el.classList.remove("bg-accent-tint", "ring-2", "ring-accent/40", "rounded-lg");
  }, 1500);
}

export function TimeJumpChip({
  seconds,
  lines,
  label,
}: {
  seconds: number;
  lines: Line[];
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => jumpToTranscriptTime(lines, seconds)}
      className="px-2.5 py-0.5 rounded-pill bg-accent-tint text-accent text-[12px] font-semibold tabular-nums hover:opacity-80 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {label ? `${label} · ${fmtTime(seconds)}` : fmtTime(seconds)}
    </button>
  );
}
