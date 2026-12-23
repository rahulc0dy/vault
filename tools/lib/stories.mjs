import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { esc, fill, formatDate, getMeta, readText, ROOT, sameHtml, unesc } from "./util.mjs";

const WORDS_PER_MINUTE = 200;
const CODE_WORDS_PER_MINUTE = 100;

const countWords = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;

/** Reading time from the article itself. Code is read at half speed; scripts and styles don't count. */
export function readingTime(html) {
  const article = html.match(/<article[\s\S]*?<\/article>/)?.[0] ?? "";
  const visible = article.replace(/<(script|style|template)\b[\s\S]*?<\/\1>/g, " ").replace(/<!--[\s\S]*?-->/g, " ");
  const codePattern = /<(pre|code-block)\b[\s\S]*?<\/\1>/g;
  const code = (visible.match(codePattern) ?? []).reduce((sum, block) => sum + countWords(block), 0);
  const prose = countWords(visible.replace(codePattern, " "));
  return Math.max(1, Math.round(prose / WORDS_PER_MINUTE + code / CODE_WORDS_PER_MINUTE));
}

/**
 * Stories are plain HTML files; everything the lists need is read from the page itself.
 * A story with <meta name="draft" content="true"> is skipped, so an unfinished one can't break anything.
 */
export function loadStories() {
  const dir = path.join(ROOT, "stories");
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(dir, entry.name, "index.html")))
    .map((entry) => {
      const slug = entry.name;
      const file = `stories/${slug}/index.html`;
      const html = readText(file);
      if (getMeta(html, "name", "draft") === "true") return null;
      const need = (value, what) => {
        if (!value) throw new Error(`${file}: ${what} is missing`);
        return value;
      };
      const date = (name) => {
        const value = getMeta(html, "property", name);
        if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value))
          throw new Error(`${file}: ${name} must look like 2025-07-20, not "${value}"`);
        return value;
      };
      const placeholder = html.match(/^[\s\S]*<\/header>/)?.[0].match(/\{\{[^}]*\}\}/);
      if (placeholder) throw new Error(`${file}: ${placeholder[0]} still needs to be filled in`);
      const header = need(
        html.match(/<header class="blog-header">[\s\S]*?<\/header>/)?.[0],
        '<header class="blog-header">'
      );
      return {
        slug,
        file,
        url: `/stories/${slug}/`,
        title: unesc(
          need(header.match(/<h1>([\s\S]*?)<\/h1>/)?.[1], "<h1>")
            .replace(/\s+/g, " ")
            .trim()
        ),
        description: need(getMeta(html, "name", "description"), 'meta "description"'),
        published: need(date("article:published_time"), 'meta "article:published_time"'),
        modified: date("article:modified_time"),
        tags: [...header.matchAll(/<span title="([^"]+)"><\/span>/g)].map((match) => match[1]),
        minutes: readingTime(html),
        thumbnail: `/assets/generated/thumbnails/${slug}.svg`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.published.localeCompare(a.published) || a.slug.localeCompare(b.slug));
}

const time = (iso, cls) => `<time${cls ? ` class="${cls}"` : ""} datetime="${iso}">${formatDate(iso)}</time>`;

const tagList = (tags) =>
  `<span class="tags">${tags.map((tag) => `<span title="${esc(tag)}"></span>`).join(" ")}</span>`;

const row = (story) => `<li>
  <a href="${story.url}">
    <img class="story-thumb" src="${story.thumbnail}" alt="" width="640" height="360" loading="lazy" decoding="async" />
    <span class="story-title">${esc(story.title)}</span>
    ${tagList(story.tags)}
    ${time(story.published, "story-date")}
  </a>
</li>`;

/** The newest stories, for the homepage. */
export const recentRows = (stories, count = 3) => stories.slice(0, count).map(row).join("\n");

/**
 * The full list for /stories: the newest story large, the rest grouped by year. In the browser,
 * <story-list> regroups them by how long ago they were published.
 */
export function storyIndex(stories) {
  const [latest, ...rest] = stories;
  const years = Map.groupBy(rest, (story) => story.published.slice(0, 4));
  return `<a class="story-latest" href="${latest.url}">
  <img src="${latest.thumbnail}" alt="" width="640" height="360" />
  <span class="story-latest-text">
    <span class="release-time">Latest</span>
    <strong>${esc(latest.title)}</strong>
    <span>${esc(latest.description)}</span>
    <span class="story-meta">${time(latest.published)} <time-ago datetime="${latest.published}"></time-ago> ${tagList(latest.tags)}</span>
  </span>
</a>
<story-list>
${[...years].map(([year, items]) => `<h3 class="release-time">${year}</h3>\n<ul class="stories-list">\n${items.map(row).join("\n")}\n</ul>`).join("\n")}
</story-list>`;
}

/** Links to the previous and next story, for the end of each article. */
function storyNav(stories, index) {
  const link = (story, label, cls) =>
    story
      ? `<a class="${cls}" href="${story.url}">
    <img class="story-thumb" src="${story.thumbnail}" alt="" width="640" height="360" loading="lazy" decoding="async" />
    <span>${label}<strong>${esc(story.title)}</strong></span>
  </a>`
      : "";
  const links = [
    link(stories[index + 1], "Older story", "older"),
    link(stories[index - 1], "Newer story", "newer"),
  ].filter(Boolean);
  return `<nav class="story-nav" aria-label="More stories">\n  ${links.join("\n  ")}\n</nav>`;
}

/** Refreshes the generated parts of a story page: date line, reading time and older/newer links. */
export function updateStoryPage(html, stories, index) {
  const story = stories[index];
  const updated = story.modified ? ` <span class="blog-updated">Updated ${time(story.modified)}</span>` : "";
  const line = `<p>\n    ${time(story.published, "blog-date")} <time-ago datetime="${story.published}"></time-ago>${updated} <span class="read-time">${story.minutes} min read</span>\n  </p>`;
  let next = html.replace(
    /(<header class="blog-header">[\s\S]*?<\/h1>)(\s*<p>[\s\S]*?<\/p>)?/,
    (all, heading, current = "") => (sameHtml(current, line) ? all : `${heading}\n  ${line}`)
  );
  if (!next.includes("<!-- story-nav:start -->")) {
    next = next.replace(
      /([ \t]*)<site-footer>/,
      (tag, indent) => `${indent}<!-- story-nav:start -->\n${indent}<!-- story-nav:end -->\n${tag}`
    );
  }
  return fill(next, "story-nav", storyNav(stories, index), story.file);
}
