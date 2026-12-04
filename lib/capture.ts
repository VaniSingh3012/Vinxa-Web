export type AudioSource = "mic" | "tab" | "both";

export type CaptureErrorCode =
  | "PERMISSION_DENIED"
  | "NOT_FOUND"
  | "NOT_SUPPORTED"
  | "NO_TAB_AUDIO"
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

export interface GetAudioStreamOptions {
  onEnded?: () => void;
}

function stopTracks(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

function mapMediaError(err: unknown, fallback: string): CaptureError {
  if (err instanceof CaptureError) {
    return err;
  }
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return new CaptureError(
        "PERMISSION_DENIED",
        "Permission was denied. Allow access in your browser and try again."
      );
    }
    if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      return new CaptureError(
        "NOT_FOUND",
        "No audio device was found. Check your microphone and try again."
      );
    }
  }
  const message = err instanceof Error ? err.message : fallback;
  return new CaptureError("UNKNOWN", message);
}

export async function getAudioStream(
  source: AudioSource,
  options?: GetAudioStreamOptions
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

  const needsMic = source === "mic" || source === "both";
  const needsTab = source === "tab" || source === "both";

  if (needsTab && typeof navigator.mediaDevices.getDisplayMedia !== "function") {
    throw new CaptureError(
      "NOT_SUPPORTED",
      "Tab audio capture is not supported in this browser."
    );
  }

  let micStream: MediaStream | null = null;
  let displayStream: MediaStream | null = null;

  try {
    if (needsTab) {
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });

      if (displayStream.getAudioTracks().length === 0) {
        stopTracks(displayStream);
        throw new CaptureError(
          "NO_TAB_AUDIO",
          'Pick a Chrome tab and tick "Also share tab audio"'
        );
      }
    }

    if (needsMic) {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true },
      });
    }
  } catch (err) {
    stopTracks(displayStream);
    stopTracks(micStream);
    throw mapMediaError(err, "Failed to start audio capture.");
  }

  const ctx = new AudioContext();
  const destination = ctx.createMediaStreamDestination();
  const nodes: MediaStreamAudioSourceNode[] = [];

  if (micStream) {
    const micNode = ctx.createMediaStreamSource(micStream);
    micNode.connect(destination);
    nodes.push(micNode);
  }

  if (displayStream) {
    const tabAudioStream = new MediaStream(displayStream.getAudioTracks());
    const tabNode = ctx.createMediaStreamSource(tabAudioStream);
    tabNode.connect(destination);
    nodes.push(tabNode);
  }

  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    stopTracks(micStream);
    stopTracks(displayStream);
    stopTracks(destination.stream);
    for (const node of nodes) {
      node.disconnect();
    }
    void ctx.close();
  };

  if (displayStream) {
    const handleEnded = () => {
      if (stopped) return;
      stop();
      options?.onEnded?.();
    };
    for (const track of displayStream.getTracks()) {
      track.addEventListener("ended", handleEnded, { once: true });
    }
  }

  return {
    stream: destination.stream,
    stop,
  };
}
