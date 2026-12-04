import type { Line } from "./types";

export type TranscribeStatus = "connecting" | "connected" | "closed" | "error";

export interface TranscribeCallbacks {
  onFinal: (lines: Line[]) => void;
  onInterim: (text: string) => void;
  onStatus?: (status: TranscribeStatus, detail?: string) => void;
}

interface DeepgramWord {
  word?: string;
  punctuated_word?: string;
  start?: number;
  speaker?: number;
}

interface DeepgramAlternative {
  transcript?: string;
  words?: DeepgramWord[];
}

interface DeepgramMessage {
  type?: string;
  is_final?: boolean;
  channel?: {
    alternatives?: DeepgramAlternative[];
  };
}

export function groupWordsBySpeaker(words: DeepgramWord[]): Line[] {
  const lines: Line[] = [];
  for (const w of words) {
    const token = (w.punctuated_word ?? w.word ?? "").trim();
    if (!token) continue;
    const speaker = typeof w.speaker === "number" ? w.speaker : 0;
    const start = typeof w.start === "number" ? w.start : 0;
    const prev = lines[lines.length - 1];
    if (prev && prev.speaker === speaker) {
      prev.text = `${prev.text} ${token}`;
    } else {
      lines.push({ speaker, start, text: token });
    }
  }
  return lines;
}

export async function startTranscription(
  stream: MediaStream,
  callbacks: TranscribeCallbacks
): Promise<() => void> {
  const { onFinal, onInterim, onStatus } = callbacks;
  onStatus?.("connecting");

  const tokenRes = await fetch("/api/dg-token", { cache: "no-store" });
  if (!tokenRes.ok) {
    onStatus?.("error", "Failed to get transcription token.");
    throw new Error("Failed to get transcription token.");
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    onStatus?.("error", "Invalid transcription token.");
    throw new Error("Invalid transcription token.");
  }

  const params = new URLSearchParams({
    model: "nova-3",
    diarize: "true",
    interim_results: "true",
    smart_format: "true",
    punctuate: "true",
  });

  const ws = new WebSocket(
    `wss://api.deepgram.com/v1/listen?${params.toString()}`,
    ["bearer", tokenData.access_token]
  );

  const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : "audio/webm";
  const recorder = new MediaRecorder(stream, { mimeType });

  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "CloseStream" }));
      ws.close(1000, "Recording stopped");
    } else if (ws.readyState === WebSocket.CONNECTING) {
      ws.close();
    }
    onInterim("");
    onStatus?.("closed");
  };

  ws.addEventListener("open", () => {
    if (stopped) return;
    onStatus?.("connected");
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0 && ws.readyState === WebSocket.OPEN) {
        ws.send(event.data);
      }
    });
    recorder.start(250);
  });

  ws.addEventListener("message", (event) => {
    if (typeof event.data !== "string") return;
    let msg: DeepgramMessage;
    try {
      msg = JSON.parse(event.data) as DeepgramMessage;
    } catch {
      return;
    }

    const alt = msg.channel?.alternatives?.[0];
    if (!alt) return;

    if (msg.is_final) {
      const words = alt.words ?? [];
      if (words.length > 0) {
        const grouped = groupWordsBySpeaker(words);
        if (grouped.length > 0) {
          onFinal(grouped);
        }
      } else if (alt.transcript && alt.transcript.trim()) {
        onFinal([{ speaker: 0, start: 0, text: alt.transcript.trim() }]);
      }
      onInterim("");
    } else {
      onInterim((alt.transcript ?? "").trim());
    }
  });

  ws.addEventListener("error", () => {
    if (!stopped) {
      onStatus?.("error", "Transcription connection error.");
    }
  });

  ws.addEventListener("close", () => {
    if (!stopped) {
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      onInterim("");
      onStatus?.("closed");
    }
  });

  return stop;
}
