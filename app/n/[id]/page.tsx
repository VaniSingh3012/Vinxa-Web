import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { getNotesCollection } from "@/lib/db";
import { fmtTime } from "@/lib/format";
import type { Notes } from "@/lib/types";

async function loadNotes(id: string): Promise<Notes | null> {
  if (!id || id.length > 32) return null;
  try {
    const collection = await getNotesCollection();
    return await collection.findOne({ id }, { projection: { _id: 0 } });
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const notes = await loadNotes(id);
  if (!notes) {
    return {
      title: "Notes not found — Vinxa",
      description: "Read-only meeting notes on Vinxa.",
    };
  }
  return {
    title: `${notes.title} — Vinxa`,
    description: notes.summary,
    openGraph: {
      title: notes.title,
      description: notes.summary,
    },
  };
}

function formatDateLabel(createdAt: number): string {
  const d = new Date(createdAt);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return "Today";
  }
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function SharedNotesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-page text-ink flex items-center justify-center">
          <p className="text-[15px] text-muted">Loading notes...</p>
        </div>
      }
    >
      <SharedNotesContent params={params} />
    </Suspense>
  );
}

async function SharedNotesContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const notes = await loadNotes(id);
  if (!notes) {
    notFound();
  }

  const lastStart =
    notes.lines.length > 0 ? notes.lines[notes.lines.length - 1].start : 0;
  const durationMin = Math.max(1, Math.round(lastStart / 60));
  const speakerCount = new Set(notes.lines.map((l) => l.speaker)).size || 1;

  return (
    <div className="min-h-screen bg-page text-ink">
      <div className="w-full max-w-[1040px] mx-auto px-6 sm:px-10 py-10">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[32px] font-bold tracking-tight text-ink">
              {notes.title}
            </h1>
            <p className="mt-1 text-[15px] text-muted">
              {formatDateLabel(notes.createdAt)} · {durationMin} min ·{" "}
              {speakerCount} {speakerCount === 1 ? "speaker" : "speakers"} ·
              Read-only
            </p>
          </div>
          <CopyLinkButton />
        </header>

        <section
          aria-label="Summary"
          className="mt-8 rounded-card border border-border bg-card p-6"
        >
          <h2 className="text-[16px] font-bold text-ink">Summary</h2>
          <p className="mt-2 text-[15px] leading-[1.6] text-ink">
            {notes.summary}
          </p>
        </section>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          <section
            aria-label="Decisions"
            className="rounded-card border border-border bg-card p-6"
          >
            <h2 className="text-[16px] font-bold text-ink">Decisions</h2>
            {notes.decisions.length === 0 ? (
              <p className="mt-3 text-[14px] text-muted">
                No decisions recorded.
              </p>
            ) : (
              <ul className="mt-3 space-y-3 text-[14px] leading-[1.5]">
                {notes.decisions.map((item, idx) => (
                  <li key={idx} className="text-ink">
                    {item.text}{" "}
                    {item.sourceTime !== null && (
                      <a
                        href={`#t-${Math.floor(item.sourceTime)}`}
                        className="text-accent font-medium hover:underline"
                      >
                        at {fmtTime(item.sourceTime)}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-label="Action items"
            className="rounded-card border border-border bg-card p-6"
          >
            <h2 className="text-[16px] font-bold text-ink">Action items</h2>
            {notes.actionItems.length === 0 ? (
              <p className="mt-3 text-[14px] text-muted">
                No action items recorded.
              </p>
            ) : (
              <ul className="mt-3 space-y-3 text-[14px] leading-[1.5]">
                {notes.actionItems.map((item, idx) => (
                  <li key={idx} className="text-ink">
                    {item.owner ? `${item.owner}: ` : ""}
                    {item.task}
                    {item.due ? `, due ${item.due}` : ""}{" "}
                    {item.sourceTime !== null && (
                      <a
                        href={`#t-${Math.floor(item.sourceTime)}`}
                        className="text-accent font-medium hover:underline"
                      >
                        at {fmtTime(item.sourceTime)}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-label="Highlights"
            className="rounded-card border border-border bg-card p-6"
          >
            <h2 className="text-[16px] font-bold text-ink">Highlights</h2>
            {notes.highlights.length === 0 ? (
              <p className="mt-3 text-[14px] text-muted">
                No highlights marked.
              </p>
            ) : (
              <ul className="mt-3 space-y-3 text-[14px] leading-[1.5]">
                {notes.highlights.map((h, idx) => (
                  <li key={idx} className="text-ink">
                    <a
                      href={`#t-${Math.floor(h.t)}`}
                      className="text-accent font-medium hover:underline"
                    >
                      at {fmtTime(h.t)}
                    </a>{" "}
                    {h.label ?? "Highlight"}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section
          aria-label="Transcript"
          className="mt-8 rounded-card border border-border bg-card p-6"
        >
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted mb-5">
            Transcript
          </h2>
          <div className="space-y-4">
            {notes.lines.map((line, idx) => (
              <div
                key={`${line.start}-${idx}`}
                id={`t-${Math.floor(line.start)}`}
                className="flex gap-4 scroll-mt-6"
              >
                <span className="text-[13px] text-muted tabular-nums pt-0.5 w-11 shrink-0">
                  {fmtTime(line.start)}
                </span>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-[14px] font-semibold ${
                      line.speaker % 2 === 0 ? "text-s1" : "text-s2"
                    }`}
                  >
                    Speaker {line.speaker + 1}
                  </div>
                  <p className="mt-1 text-[15px] leading-[1.5] text-ink">
                    {line.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
