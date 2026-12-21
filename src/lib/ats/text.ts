/**
 * Shared text helpers for turning ATS HTML payloads into clean, normalized
 * plain text without pulling in a DOM or sanitizer dependency.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  times: "×",
  divide: "÷",
  deg: "°",
  laquo: "«",
  raquo: "»",
  shy: "",
  zwnj: "",
  zwj: "",
};

function codePointToString(codePoint: number): string | null {
  if (
    !Number.isInteger(codePoint) ||
    codePoint <= 0 ||
    codePoint > 0x10ffff ||
    (codePoint >= 0xd800 && codePoint <= 0xdfff)
  ) {
    return null;
  }
  try {
    return String.fromCodePoint(codePoint);
  } catch {
    return null;
  }
}

export function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(?:#x([0-9a-fA-F]+)|#(\d+)|([a-zA-Z][a-zA-Z0-9]+));/g,
    (
      match,
      hex: string | undefined,
      decimal: string | undefined,
      named: string | undefined,
    ) => {
      if (hex !== undefined) {
        return codePointToString(Number.parseInt(hex, 16)) ?? match;
      }
      if (decimal !== undefined) {
        return codePointToString(Number.parseInt(decimal, 10)) ?? match;
      }
      if (named !== undefined) {
        const key = named.toLowerCase();
        return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key)
          ? NAMED_ENTITIES[key]
          : match;
      }
      return match;
    },
  );
}

export function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/[ \t\f\v\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]+/g, " ")
        .replace(/[\u200b-\u200d\ufeff]/g, "")
        .trim(),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function htmlToPlainText(html: string): string {
  if (!html) return "";

  let text = html;

  // Some ATS payloads (notably Greenhouse) return entity-escaped HTML.
  if (/&lt;\s*\/?[a-z][a-z0-9]*/i.test(text)) {
    text = decodeHtmlEntities(text);
  }

  text = text.replace(
    /<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    " ",
  );
  text = text.replace(/<!--[\s\S]*?-->/g, " ");
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(
    /<\/(?:p|div|section|article|header|footer|main|li|ul|ol|dl|dt|dd|h[1-6]|tr|blockquote|pre|table)>/gi,
    "\n",
  );
  text = text.replace(/<li\b[^>]*>/gi, "\n- ");
  text = text.replace(/<\/?(?:td|th)\b[^>]*>/gi, " ");
  text = text.replace(
    /<(?:p|div|section|article|header|footer|main|ul|ol|dl|dt|dd|h[1-6]|tr|blockquote|pre|table)\b[^>]*>/gi,
    "\n",
  );
  text = text.replace(/<[^>]*>/g, " ");
  text = decodeHtmlEntities(text);

  return normalizeWhitespace(text);
}

export function firstNonEmptyString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) return trimmed;
    }
  }
  return undefined;
}
