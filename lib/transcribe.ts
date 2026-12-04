import type { Line } from "./types";

export type TranscribeStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "closed"
  | "error";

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

export function groupWordsBySpeaker(
  words: DeepgramWord[],
  timeOffsetSec = 0
): Line[] {
  const lines: Line[] = [];
  for (const w of words) {
    const token = (w.punctuated_word ?? w.word ?? "").trim();
    if (!token) continue;
    const speaker = typeof w.speaker === "number" ? w.speaker : 0;
    const start =
      (typeof w.start === "number" ? w.start : 0) + timeOffsetSec;
    const prev = lines[lines.length - 1];
    if (prev && prev.speaker === speaker) {
      prev.text = `${prev.text} ${token}`;
    } else {
      lines.push({ speaker, start, text: token });
    }
  }
  return lines;
}

async function fetchDeepgramToken(): Promise<{ token: string; scheme: "bearer" | "token" }> {
  const tokenRes = await fetch("/api/dg-token", { cache: "no-store" });
  if (!tokenRes.ok) {
    throw new Error("Failed to get transcription token.");
  }
  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    token_type?: string;
  };
  if (!tokenData.access_token) {
    throw new Error("Invalid transcription token.");
  }
  return {
    token: tokenData.access_token,
    scheme: tokenData.token_type === "token" ? "token" : "bearer",
  };
}

export async function startTranscription(
  stream: MediaStream,
  callbacks: TranscribeCallbacks,
  language = "en"
): Promise<() => Promise<void>> {
  const { onFinal, onInterim, onStatus } = callbacks;
  onStatus?.("connecting");

  const sessionStartMs = Date.now();
  let ws: WebSocket | null = null;
  let keepAliveTimer: number | null = null;
  let reconnectTimer: number | null = null;
  let stopped = false;
  let reconnectAttempt = 0;
  let timeOffsetSec = 0;
  let flushResolve: (() => void) | null = null;

  const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : "audio/webm";
  const recorder = new MediaRecorder(stream, { mimeType });

  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0 && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(event.data);
    }
  });

  const clearKeepAlive = () => {
    if (keepAliveTimer !== null) {
      window.clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
  };

  const connect = async () => {
    if (stopped) return;
    const { token, scheme } = await fetchDeepgramToken();
    if (stopped) return;

    const params = new URLSearchParams({
      model: "nova-3",
      language,
      diarize: "true",
      interim_results: "true",
      smart_format: "true",
      punctuate: "true",
    });

    const socket = new WebSocket(
      `wss://api.deepgram.com/v1/listen?${params.toString()}`,
      [scheme, token]
    );
    ws = socket;

    socket.addEventListener("open", () => {
      if (stopped) {
        socket.close();
        return;
      }
      reconnectAttempt = 0;
      onStatus?.("connected");

      if (recorder.state === "inactive") {
        recorder.start(250);
      }

      clearKeepAlive();
      keepAliveTimer = window.setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "KeepAlive" }));
        }
      }, 5000);
    });

    socket.addEventListener("message", (event) => {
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
          const grouped = groupWordsBySpeaker(words, timeOffsetSec);
          if (grouped.length > 0) {
            onFinal(grouped);
          }
        } else if (alt.transcript && alt.transcript.trim()) {
          onFinal([
            { speaker: 0, start: timeOffsetSec, text: alt.transcript.trim() },
          ]);
        }
        onInterim("");
        if (stopped && flushResolve) {
          flushResolve();
          flushResolve = null;
        }
      } else if (!stopped) {
        onInterim((alt.transcript ?? "").trim());
      }
    });

    socket.addEventListener("error", () => {
      if (!stopped) {
        onStatus?.("error", "Transcription connection error.");
      }
    });

    socket.addEventListener("close", () => {
      clearKeepAlive();
      if (ws === socket) {
        ws = null;
      }

      if (stopped) {
        if (flushResolve) {
          flushResolve();
          flushResolve = null;
        }
        return;
      }

      onInterim("");
      if (reconnectAttempt >= 5) {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
        onStatus?.("error", "Lost connection to transcription service.");
        return;
      }

      reconnectAttempt += 1;
      timeOffsetSec = (Date.now() - sessionStartMs) / 1000;
      onStatus?.("reconnecting");

      const delayMs = 1000 * Math.pow(2, reconnectAttempt - 1);
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        void connect().catch(() => {
          if (!stopped && reconnectAttempt < 5) {
            onStatus?.("reconnecting");
          }
        });
      }, delayMs);
    });
  };

  await connect();

  return async () => {
    if (stopped) return;
    stopped = true;
    clearKeepAlive();
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    if (recorder.state !== "inactive") {
      recorder.stop();
    }

    const activeSocket = ws;
    if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
      await new Promise<void>((resolve) => {
        flushResolve = resolve;
        const timeout = window.setTimeout(() => {
          if (flushResolve) {
            flushResolve = null;
            resolve();
          }
        }, 3000);

        const done = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        flushResolve = done;
        activeSocket.send(JSON.stringify({ type: "CloseStream" }));
      });
      if (activeSocket.readyState === WebSocket.OPEN) {
        activeSocket.close(1000, "Recording stopped");
      }
    } else if (
      activeSocket &&
      activeSocket.readyState === WebSocket.CONNECTING
    ) {
      activeSocket.close();
    }

    onInterim("");
    onStatus?.("closed");
  };
}
