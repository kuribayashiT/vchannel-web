export default function Loading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 md:px-6 md:py-8"
    >
      <div className="mb-4 h-8 w-2/3 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="mb-2 h-4 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="mb-6 h-4 w-5/6 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="space-y-2">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-900"
          />
        ))}
      </div>
    </main>
  );
}
