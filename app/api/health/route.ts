import { NextResponse } from "next/server";

export async function GET() {
  const keys = {
    deepgram: Boolean(process.env.DEEPGRAM_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    mongodb: Boolean(process.env.MONGODB_URI),
  };

  const ok = keys.deepgram && keys.anthropic && keys.mongodb;

  return NextResponse.json(
    { ok, keys },
    {
      status: ok ? 200 : 500,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
