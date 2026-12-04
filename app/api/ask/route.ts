import { NextResponse } from "next/server";
import { z } from "zod";
import { getNotesCollection } from "@/lib/db";
import { fmtTime } from "@/lib/format";
import type { Notes } from "@/lib/types";

const RequestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  noteId: z.string().trim().min(1).max(32).optional(),
});

// In-memory IP rate limiter: 10 requests per 60s window
const RATE_LIMIT = 10;
const WINDOW_MS = 60_000;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return false;
}

const SYSTEM_PROMPT = `You answer questions about meeting notes and transcripts.
Cite every fact with the exact format [noteId @ m:ss] using the note id and [m:ss] timestamps from the provided data.
If the answer is not in the provided meeting data, say that it was not discussed.`;

export async function POST(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { error: "Rate limit exceeded (10 requests per minute)." },
      { status: 429 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Ask service is not configured." },
      { status: 500 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a valid question." },
      { status: 400 }
    );
  }

  const { question, noteId } = parsed.data;

  let notesList: Notes[] = [];
  try {
    const collection = await getNotesCollection();
    if (noteId) {
      const note = await collection.findOne({ id: noteId }, { projection: { _id: 0 } });
      if (note) notesList = [note];
    } else {
      notesList = await collection
        .find({}, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .limit(5)
        .toArray();
    }
  } catch {
    return NextResponse.json(
      { error: "Failed to load meeting notes." },
      { status: 500 }
    );
  }

  if (notesList.length === 0) {
    return NextResponse.json({
      answer: "It was not discussed (no matching meeting notes found).",
    });
  }

  const context = notesList
    .map((n) => {
      const decisions = n.decisions
        .map(
          (d) =>
            `- ${d.text}${d.sourceTime !== null ? ` [${fmtTime(d.sourceTime)}]` : ""}`
        )
        .join("\n");
      const transcript = n.lines
        .map((l) => `[${fmtTime(l.start)}] Speaker ${l.speaker + 1}: ${l.text}`)
        .join("\n");
      return `=== Note ID: ${n.id} | Title: ${n.title} ===\nSummary: ${n.summary}\nDecisions:\n${decisions || "(none)"}\nTranscript:\n${transcript}`;
    })
    .join("\n\n");

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Meeting data:\n${context}\n\nQuestion: ${question}`,
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 1000,
          },
        }),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to get answer from AI." },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const answer =
      data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ??
      "It was not discussed.";

    return NextResponse.json({ answer });
  } catch {
    return NextResponse.json(
      { error: "Failed to process question." },
      { status: 502 }
    );
  }
}
