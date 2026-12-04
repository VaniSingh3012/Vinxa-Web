import Link from "next/link";

export default function NotesNotFound() {
  return (
    <div className="min-h-screen bg-page text-ink flex items-center justify-center px-6">
      <div className="max-w-[440px] w-full rounded-card border border-border bg-card p-8 text-center">
        <h1 className="text-[22px] font-bold text-ink">Notes not found</h1>
        <p className="mt-2 text-[15px] text-muted">
          This meeting link may be invalid or the notes may have been removed.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center min-h-[44px] px-6 py-2 rounded-pill bg-ink text-white text-[14px] font-semibold hover:opacity-90"
        >
          Back to Vinxa
        </Link>
      </div>
    </div>
  );
}
