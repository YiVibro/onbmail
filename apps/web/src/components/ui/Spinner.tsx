export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      role="progressbar"
      aria-label="Loading"
      className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-brand ${className}`}
    />
  );
}

export function FullScreenSpinner() {
  return (
    <div className="flex h-screen items-center justify-center">
      <Spinner className="h-8 w-8" />
    </div>
  );
}
