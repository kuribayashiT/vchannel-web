import type { GuideHeading } from "@/lib/guide";

const MIN_HEADINGS = 3;

export function GuideToc({ headings }: { headings: GuideHeading[] }) {
  if (headings.length < MIN_HEADINGS) return null;

  return (
    <nav
      aria-label="目次"
      className="mb-8 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <p className="mb-2 text-base font-bold">目次</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm leading-6">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className="text-blue-700 underline-offset-2 hover:underline dark:text-blue-300"
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
