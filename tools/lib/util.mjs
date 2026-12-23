import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const SITE = "https://rahulc0dy.is-a.dev";

/** Files whose content changed during this run, relative to the repo root. */
export const changed = [];

/** Every file this run produced, changed or not. */
export const written = new Set();

export const esc = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const unesc = (value) =>
  value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

export const readText = (file) => readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");

/**
 * Writes a file only when its content differs, so an unchanged build leaves git clean.
 * Text keeps the line endings the file already has; new files use CRLF like the rest of the repo.
 */
export function write(file, content) {
  written.add(file);
  const target = path.join(ROOT, file);
  const previous = existsSync(target) ? readFileSync(target) : null;
  let next = content;
  if (typeof content === "string") {
    const crlf = previous === null || previous.includes("\r\n");
    next = Buffer.from(crlf ? content.replace(/\r?\n/g, "\r\n") : content);
  }
  if (previous?.equals(next)) return;
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, next);
  changed.push(file);
}

const compact = (html) =>
  html
    .replace(/\s+/g, " ")
    .replace(/ ?([<>]) ?/g, "$1")
    .trim();

/**
 * Whether two pieces of HTML differ in line breaks and indentation at most. Those are left alone, so
 * the build and an editor that formats on save don't keep undoing each other.
 */
export const sameHtml = (a, b) => compact(a) === compact(b);

/** Replaces what sits between <!-- name:start --> and <!-- name:end -->. */
export function fill(html, name, inner, file) {
  const pattern = new RegExp(`([ \\t]*)<!-- ${name}:start -->([\\s\\S]*?)<!-- ${name}:end -->`);
  if (!pattern.test(html)) throw new Error(`${file}: missing <!-- ${name}:start --> / <!-- ${name}:end --> markers`);
  return html.replace(pattern, (all, indent, current) => {
    if (sameHtml(current, inner)) return all;
    const body = inner
      .trim()
      .split("\n")
      .map((line) => (line ? indent + line : line))
      .join("\n");
    return `${indent}<!-- ${name}:start -->\n${body}\n${indent}<!-- ${name}:end -->`;
  });
}

const attrPattern = (attr, name) => new RegExp(`<meta\\s+${attr}="${name}"\\s+content="([^"]*)"\\s*/?>`);

/** Blanks out comments without moving anything, so commented-out tags are never matched. */
const withoutComments = (html) => html.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, " "));

export const getMeta = (html, attr, name) => {
  const match = withoutComments(html).match(attrPattern(attr, name));
  return match ? unesc(match[1]) : null;
};

/** Updates a <meta> tag in place, or adds it before </head>. */
export function setMeta(html, attr, name, content) {
  const tag = `<meta ${attr}="${name}" content="${esc(content)}" />`;
  const visible = withoutComments(html);
  const existing = visible.match(attrPattern(attr, name));
  if (existing) {
    if (unesc(existing[1]) === String(content)) return html;
    return html.slice(0, existing.index) + tag + html.slice(existing.index + existing[0].length);
  }
  // Keep social tags together: add next to the last tag of the same family.
  const family = [...visible.matchAll(new RegExp(`([ \\t]*)<meta\\s+${attr}="${name.split(":")[0]}:[^>]*>`, "g"))].at(
    -1
  );
  if (family) {
    const end = family.index + family[0].length;
    return `${html.slice(0, end)}\n${family[1]}${tag}${html.slice(end)}`;
  }
  return html.replace(/([ \t]*)<\/head>/, (_, indent) => `${indent}  ${tag}\n${indent}</head>`);
}

/** Small seeded random generator: the same seed always draws the same picture. */
export function seeded(text) {
  let h = 1779033703 ^ text.length;
  for (const ch of text) {
    h = Math.imul(h ^ ch.codePointAt(0), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const formatDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** Breaks text into lines of at most `max` characters. */
export function wrap(text, max) {
  const lines = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}
