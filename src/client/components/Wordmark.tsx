import { cn } from "cn";
import wordmarkBlackUrl from "@/client/assets/openseo-wordmark-black.png";
import wordmarkWhiteUrl from "@/client/assets/openseo-wordmark-white.png";

export const WORDMARK_SRC = {
  black: wordmarkBlackUrl,
  white: wordmarkWhiteUrl,
} as const;

/**
 * `<link rel="preload">` entries for routes that display the wordmark. Put in a
 * route's `head()` so both shades download while the HTML parses — before the
 * client-only app shell mounts.
 */
export const wordmarkPreloadLinks = [
  {
    rel: "preload",
    as: "image",
    href: wordmarkBlackUrl,
    fetchPriority: "high" as const,
  },
  {
    rel: "preload",
    as: "image",
    href: wordmarkWhiteUrl,
    fetchPriority: "high" as const,
  },
];

/**
 * Fork addition (FORK-CHANGES.md): the app is shown as Seenly, a text
 * wordmark in the ink colour (so it follows the theme), sized by the same
 * container height as upstream's image wordmark. Upstream's two-shade
 * image version stays in git history; WORDMARK_SRC still serves Wrapped.
 */
export function Wordmark({
  className,
  alt = "Seenly",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <span
      className={cn("o-wordmark o-wordmark-seenly", className)}
      role="img"
      aria-label={alt}
    >
      <svg viewBox="0 0 28 28" fill="none" aria-hidden>
        <path
          d="M2 16C6 6 14 2 25 6L21 11C14 8 8 10 2 16Z"
          fill="currentColor"
        />
        <circle cx="14" cy="14" r="3.25" fill="currentColor" />
        <path
          d="M26 12C22 22 14 26 3 22L7 17C14 20 20 18 26 12Z"
          fill="currentColor"
        />
      </svg>
      Seenly
    </span>
  );
}
