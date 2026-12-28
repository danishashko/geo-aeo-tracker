// Helpers for the markdown Spicrawl returns: the page title is the first line,
// followed by a blank line.
export const stripLinks = (md: string) =>
  md.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[((?:\\.|[^\]\\])*)\]\([^)]*\)/g, "$1");

const unescape = (text: string) => text.replace(/\\([^\p{L}\p{N}\s])/gu, "$1");

export const plainText = (md: string) => unescape(stripLinks(md).replace(/^#{1,6}\s+/gm, ""));

function titleLine(md: string): string {
  const [first = "", second = ""] = md.split("\n", 2);
  const line = first.trim();
  return !second.trim() && !/^([#[!*>|`-]|\d+\. )/.test(line) ? line : "";
}

export function pageTitle(md: string): string {
  const heading = /^#\s+(.+)$/m.exec(stripLinks(md))?.[1] ?? "";
  return unescape((titleLine(md) || heading).trim());
}

/**
 * Almost no text besides the title, as from a page that JavaScript builds.
 * Counted in letters, so languages written without spaces are not rejected.
 */
export function isNearEmpty(md: string): boolean {
  const body = titleLine(md) ? md.slice(md.indexOf("\n") + 1) : md;
  return (plainText(body).match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 40;
}

export const UNREADABLE =
  "Could not read this page: it returned almost no text, as some pages built by JavaScript do.";
