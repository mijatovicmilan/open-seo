import type { ReactNode } from "react";
import { sort } from "remeda";
import { MARKDOWN_COMPONENTS } from "@/client/components/Markdown";
import { Favicon } from "@/client/components/optic";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import {
  aiBrandLabel,
  type AiBrandResult,
  type AiSource,
} from "@/shared/ai-visibility";
import { safeHostname, safeHttpUrl } from "@/shared/safe-url";

type HastNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

/**
 * A rehype plugin that wraps each brand name the answer mentions in a <mark>,
 * so you can see where you and your competitors come up while reading. It
 * leaves links and code alone.
 */
const escapeName = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");

export function highlightBrands(brands: AiBrandResult[]) {
  const names = brands.flatMap((brand) =>
    [aiBrandLabel(brand), brand.domain]
      .filter((name) => name.trim().length >= 2)
      .map((name) => ({ name, own: brand.own })),
  );
  if (!names.length) return () => () => undefined;
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(${sort(names, (a, b) => b.name.length - a.name.length)
      .map((item) => escapeName(item.name))
      .join("|")})(?![\\p{L}\\p{N}_])`,
    "giu",
  );
  const ownNames = new Set(
    names.filter((item) => item.own).map((item) => item.name.toLowerCase()),
  );
  const split = (value: string): HastNode[] => {
    const out: HastNode[] = [];
    let last = 0;
    for (const match of value.matchAll(pattern)) {
      const start = match.index;
      if (start > last)
        out.push({ type: "text", value: value.slice(last, start) });
      out.push({
        type: "element",
        tagName: "mark",
        properties: {
          className: ownNames.has(match[0].toLowerCase())
            ? ["av-hl", "av-hl-own"]
            : ["av-hl"],
        },
        children: [{ type: "text", value: match[0] }],
      });
      last = start + match[0].length;
    }
    if (last < value.length)
      out.push({ type: "text", value: value.slice(last) });
    return out;
  };
  const walk = (node: HastNode) => {
    if (!node.children || node.tagName === "a" || node.tagName === "code")
      return;
    node.children = node.children.flatMap((child) => {
      if (child.type === "text" && child.value) return split(child.value);
      walk(child);
      return [child];
    });
  };
  return () => (tree: HastNode) => {
    walk(tree);
  };
}

/** A URL without its utm_* tags, so a cited link matches its stored source. */
function withoutTracking(value: string) {
  const url = new URL(value);
  url.search = new URLSearchParams(
    [...url.searchParams].filter(([key]) => !key.startsWith("utm_")),
  ).toString();
  url.hash = "";
  return url.toString();
}

export function answerComponents(sources: AiSource[], ownDomains: string[]) {
  const titles = new Map(
    sources.flatMap((source) =>
      safeHttpUrl(source.url)
        ? [[withoutTracking(source.url), source.title] as const]
        : [],
    ),
  );
  return {
    ...MARKDOWN_COMPONENTS,
    a: ({ href, children }: { href?: string; children?: ReactNode }) => {
      const url = safeHttpUrl(href);
      // Answers mark their sources inline as [1], [2]; show those as small
      // numbered chips so they don't read as part of the sentence.
      const ref =
        typeof children === "string" && /^\[?(\d{1,3})\]?$/.exec(children);
      if (ref)
        return url ? (
          <a
            className="av-cite"
            href={url}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`Source ${ref[1]}`}
          >
            {ref[1]}
          </a>
        ) : (
          <span className="av-cite">{ref[1]}</span>
        );
      // ChatGPT cites a page inline as a link whose text is its domain, often
      // several in a row; show each as its own chip.
      const host = url ? safeHostname(url) : null;
      const label =
        typeof children === "string"
          ? children
              .trim()
              .toLowerCase()
              .replace(/^www\./, "")
          : null;
      if (!url || !host || label !== host)
        return MARKDOWN_COMPONENTS.a({ href, children });
      const own = ownDomains.some(
        (domain) => host === domain || host.endsWith(`.${domain}`),
      );
      const title = titles.get(withoutTracking(url));
      return (
        <Tooltip>
          <TooltipTrigger
            delay={100}
            render={
              <a
                className="av-src-chip"
                data-own={own ? "" : undefined}
                href={url}
                target="_blank"
                rel="noreferrer noopener"
              />
            }
          >
            <Favicon domain={host} />
            <span className="av-src-chip-domain">{host}</span>
            {own ? <span className="av-src-chip-own">Yours</span> : null}
          </TooltipTrigger>
          <TooltipContent className="max-w-sm flex-col items-start gap-0.5">
            {title ? <b>{title}</b> : null}
            <span className="break-all">{url}</span>
          </TooltipContent>
        </Tooltip>
      );
    },
    img: ({ alt }: { alt?: string }) => (
      <span className="av-img">{alt ? `[Image: ${alt}]` : "[Image]"}</span>
    ),
  };
}
