export type AudioSource = "mic" | "tab" | "both";

export type CaptureErrorCode =
  | "PERMISSION_DENIED"
  | "NOT_FOUND"
  | "NOT_SUPPORTED"
  | "UNKNOWN";

export class CaptureError extends Error {
  readonly code: CaptureErrorCode;

  constructor(code: CaptureErrorCode, message: string) {
    super(message);
    this.name = "CaptureError";
    this.code = code;
  }
}

export interface AudioCapture {
  stream: MediaStream;
  stop(): void;
}

function mapMediaError(err: unknown): CaptureError {
  if (err instanceof CaptureError) {
    return err;
  }
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return new CaptureError(
        "PERMISSION_DENIED",
        "Microphone permission was denied. Allow microphone access in your browser and try again."
      );
    }
    if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      return new CaptureError(
        "NOT_FOUND",
        "No microphone was found. Connect a microphone and try again."
      );
    }
  }
  const message =
    err instanceof Error ? err.message : "Failed to access microphone.";
  return new CaptureError("UNKNOWN", message);
}

export async function getAudioStream(
  source: AudioSource
): Promise<AudioCapture> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    throw new CaptureError(
      "NOT_SUPPORTED",
      "Audio capture is not supported in this browser."
    );
  }

  if (source !== "mic") {
    throw new CaptureError(
      "NOT_SUPPORTED",
      "Tab audio capture is not implemented yet. Select Microphone to test."
    );
  }

  let micStream: MediaStream;
  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true },
    });
  } catch (err) {
    throw mapMediaError(err);
  }

  const ctx = new AudioContext();
  const destination = ctx.createMediaStreamDestination();
  const micNode = ctx.createMediaStreamSource(micStream);
  micNode.connect(destination);

  let stopped = false;

  return {
    stream: destination.stream,
    stop() {
      if (stopped) return;
      stopped = true;
      for (const track of micStream.getTracks()) {
        track.stop();
      }
      for (const track of destination.stream.getTracks()) {
        track.stop();
      }
      micNode.disconnect();
      void ctx.close();
    },
  };
}
