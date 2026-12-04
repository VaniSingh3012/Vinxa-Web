import { NextResponse } from "next/server";
import { z } from "zod";
import { fmtTime } from "@/lib/format";

const LineSchema = z.object({
  speaker: z.number(),
  start: z.number(),
  text: z.string(),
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
  previousDraft: DraftSchema.nullable().optional(),
});

const SYSTEM_PROMPT = `You are a live meeting notes assistant. Update the rolling draft using the new transcript lines.
Return ONLY valid JSON matching this exact shape (no markdown, no code fences):
{
  "summary": "2-3 sentence summary of the meeting so far",
  "decisions": [{ "text": "decision made", "sourceTime": 123 }],
  "actionItems": [{ "task": "action to take", "owner": "Name or null", "due": "Day/date or null", "sourceTime": 123 }]
}
Keep existing decisions and action items unless superseded, and set sourceTime to the exact seconds number of the transcript line.`;

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured" },
      { status: 500 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = RequestBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { lines, previousDraft } = parsed.data;
  if (lines.length === 0 && previousDraft) {
    return NextResponse.json(previousDraft);
  }

  const transcript = lines
    .map((l) => `[${fmtTime(l.start)}] Speaker ${l.speaker + 1}: ${l.text}`)
    .join("\n");

  const userContent = previousDraft
    ? `Previous draft:\n${JSON.stringify(previousDraft)}\n\nNew transcript lines:\n${transcript}`
    : `Transcript lines:\n${transcript}`;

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
          contents: [{ role: "user", parts: [{ text: userContent }] }],
          generationConfig: {
            maxOutputTokens: 1000,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { error: "Rolling summary request failed" },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const draft = DraftSchema.parse(JSON.parse(stripCodeFences(rawText)));

    return NextResponse.json(draft);
  } catch {
    return NextResponse.json(
      { error: "Failed to parse rolling summary" },
      { status: 502 }
    );
  }
}
