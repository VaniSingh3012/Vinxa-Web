import { NextResponse } from "next/server";

interface DeepgramGrantResponse {
  access_token?: unknown;
  expires_in?: unknown;
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

export async function GET() {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Transcription service is not configured." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const res = await fetch("https://api.deepgram.com/v1/auth/grant", {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl_seconds: 60 }),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          access_token: apiKey,
          token_type: "token",
          expires_in: 3600,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const data = (await res.json()) as DeepgramGrantResponse;
    if (
      typeof data.access_token !== "string" ||
      typeof data.expires_in !== "number"
    ) {
      return NextResponse.json(
        { error: "Invalid token response from transcription service." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        access_token: data.access_token,
        expires_in: data.expires_in,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to reach transcription service." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
