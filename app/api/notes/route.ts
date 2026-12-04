import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { getNotesCollection } from "@/lib/db";
import { fmtTime } from "@/lib/format";
import type { Notes } from "@/lib/types";

const LineSchema = z.object({
  speaker: z.number(),
  start: z.number(),
  text: z.string(),
});

const HighlightSchema = z.object({
  t: z.number(),
  label: z.string().optional(),
});

const DraftSchema = z.object({
  summary: z.string(),
  decisions: z.array(
    z.object({
      text: z.string(),
      sourceTime: z.number().nullable(),
    })
  ),
  actionItems: z.array(
    z.object({
      task: z.string(),
      owner: z.string().nullable(),
      due: z.string().nullable(),
      sourceTime: z.number().nullable(),
    })
  ),
});

const RequestBodySchema = z.object({
  lines: z.array(LineSchema),
  highlights: z.array(HighlightSchema).default([]),
  draft: DraftSchema.nullable().optional(),
  draftFromIndex: z.number().int().min(0).optional(),
  language: z.string().optional(),
});

const LlmNotesSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  decisions: z.array(
    z.object({
      text: z.string().min(1),
      sourceTime: z.number().nullable(),
    })
  ),
  actionItems: z.array(
    z.object({
      task: z.string().min(1),
      owner: z.string().nullable(),
      due: z.string().nullable(),
      sourceTime: z.number().nullable(),
    })
  ),
});

type LlmNotes = z.infer<typeof LlmNotesSchema>;

const SYSTEM_PROMPT = `You are a precise meeting notes assistant.
Return ONLY valid JSON matching this exact shape (no markdown, no code fences, no extra text):
{
  "title": "short meeting title",
  "summary": "2-3 sentence summary of the meeting",
  "decisions": [{ "text": "decision made", "sourceTime": 123 }],
  "actionItems": [{ "task": "action to take", "owner": "Name or null", "due": "Day/date or null", "sourceTime": 123 }]
}
For every decision and action item, set sourceTime to the exact seconds number of the transcript line it came from, or null if unclear.`;

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

async function callClaude(
  apiKey: string,
  transcript: string,
  highlightsText: string
): Promise<string> {
  const userContent = highlightsText
    ? `Transcript:\n${transcript}\n\nHighlights:\n${highlightsText}`
    : `Transcript:\n${transcript}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: userContent }] }],
        generationConfig: {
          maxOutputTokens: 1500,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini API error (${res.status})`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const textBlock = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!textBlock) {
    throw new Error("Empty response from notes model.");
  }
  return textBlock;
}

async function generateNotesWithRetry(
  apiKey: string,
  transcript: string,
  highlightsText: string
): Promise<LlmNotes> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await callClaude(apiKey, transcript, highlightsText);
    const cleaned = stripCodeFences(raw);
    try {
      const parsed: unknown = JSON.parse(cleaned);
      return LlmNotesSchema.parse(parsed);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Failed to parse notes JSON.");
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Notes service is not configured." },
      { status: 500 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = RequestBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const { lines, highlights, draft, draftFromIndex, language } = parsed.data;
  const wordCount = lines
    .map((l) => l.text.trim())
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;

  if (wordCount < 10) {
    return NextResponse.json(
      { error: "Transcript is too short (minimum 10 words required)." },
      { status: 400 }
    );
  }

  const linesForPrompt =
    draft && typeof draftFromIndex === "number"
      ? lines.slice(draftFromIndex)
      : lines;

  const transcriptBody = linesForPrompt
    .map(
      (l) =>
        `[${fmtTime(l.start)}] (${Math.floor(l.start)}s) Speaker ${l.speaker + 1}: ${l.text}`
    )
    .join("\n");

  const languageNote =
    language && language !== "en"
      ? `\n\nWrite the title, summary, decisions, and action items in the meeting's main language (selected: ${language}).`
      : "";

  const transcript = draft
    ? `Previous rolling draft:\n${JSON.stringify(draft)}\n\nRemaining transcript lines:\n${transcriptBody || "(none)"}${languageNote}`
    : `${transcriptBody}${languageNote}`;

  const highlightsText = highlights
    .map((h) => `[${fmtTime(h.t)}]${h.label ? ` ${h.label}` : ""}`)
    .join("\n");

  try {
    const generated = await generateNotesWithRetry(
      apiKey,
      transcript,
      highlightsText
    );
    const id = nanoid(10);
    const doc: Notes = {
      id,
      title: generated.title,
      lines,
      highlights,
      summary: generated.summary,
      decisions: generated.decisions,
      actionItems: generated.actionItems,
      createdAt: Date.now(),
    };

    const collection = await getNotesCollection();
    await collection.insertOne(doc);

    return NextResponse.json({ id }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate and save notes." },
      { status: 500 }
    );
  }
}
