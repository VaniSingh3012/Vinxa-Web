import { NextResponse } from "next/server";
import { z } from "zod";
import { getNotesCollection } from "@/lib/db";

const RequestSchema = z.object({
  noteId: z.string().trim().min(1).max(32),
});

// Refuse duplicate sends for the same note within 30 seconds
const COOLDOWN_MS = 30_000;
const recentSends = new Map<string, number>();

export async function POST(req: Request) {
  const webhookUrl = process.env.WEBHOOK_URL;
  if (!webhookUrl) {
    return NextResponse.json(
      { error: "WEBHOOK_URL is not configured." },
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
    return NextResponse.json({ error: "Invalid noteId." }, { status: 400 });
  }

  const { noteId } = parsed.data;
  const now = Date.now();
  const lastSent = recentSends.get(noteId);
  if (lastSent && now - lastSent < COOLDOWN_MS) {
    const waitSec = Math.ceil((COOLDOWN_MS - (now - lastSent)) / 1000);
    return NextResponse.json(
      { error: `Already sent recently. Please wait ${waitSec}s before resending.` },
      { status: 429 }
    );
  }

  try {
    const collection = await getNotesCollection();
    const note = await collection.findOne({ id: noteId }, { projection: { _id: 0 } });
    if (!note) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    const origin = new URL(req.url).origin;
    const payload = {
      title: note.title,
      shareUrl: `${origin}/n/${note.id}`,
      actionItems: note.actionItems.map((item) => ({
        task: item.task,
        owner: item.owner,
        due: item.due,
        sourceTime: item.sourceTime,
      })),
    };

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Webhook returned ${res.status}.` },
        { status: 502 }
      );
    }

    recentSends.set(noteId, now);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to deliver webhook (timeout or network error)." },
      { status: 502 }
    );
  }
}
