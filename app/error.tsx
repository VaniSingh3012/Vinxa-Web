"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-page text-ink flex items-center justify-center px-6">
      <div className="max-w-[460px] w-full rounded-card border border-border bg-card p-8 text-center">
        <h1 className="text-[22px] font-bold text-ink">
          Something went wrong
        </h1>
        <p className="mt-2 text-[14px] leading-[1.5] text-muted">
          {error.message || "An unexpected error occurred. Please try again."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 min-h-[44px] px-6 py-2 rounded-pill bg-ink text-white text-[14px] font-semibold hover:opacity-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
