/**
 * Builds the generated parts of the site. Run it after adding or changing a story or project:
 *
 *   npm install --prefix tools     (once)
 *   npm run build --prefix tools
 *
 * It reads stories/<slug>/index.html and projects/<slug>/project.json, and writes project pages,
 * story lists, thumbnails, covers, social images and the sitemap. Files that wouldn't change are
 * left alone. Everything in assets/generated belongs to this script, so don't keep your own files
 * there.
 */
import { readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { iconSheet, projectCover, socialImage, storyThumbnail } from "./lib/art.mjs";
import { featuredCards, loadProjects, projectIndex, projectPage } from "./lib/projects.mjs";
import { measure, toPng } from "./lib/raster.mjs";
import { loadStories, recentRows, storyIndex, updateStoryPage } from "./lib/stories.mjs";
import { changed, esc, fill, getMeta, readText, ROOT, setMeta, SITE, write, written } from "./lib/util.mjs";

/** Hand-written pages. Their social images use the page's own description and the site's pixel art. */
const PAGES = [
  {
    file: "index.html",
    url: "/",
    image: "home",
    title: "Rahul Chakraborty",
    sprite: "assets/images/running-sprite-sheet.png",
  },
  { file: "about/index.html", url: "/about/", image: "about", title: "About me", sprite: "assets/icons/me-icon.png" },
  {
    file: "stories/index.html",
    url: "/stories/",
    image: "stories",
    title: "Stories",
    sprite: "assets/icons/stories-icon.png",
  },
  { file: "art/index.html", url: "/art/", image: "art", title: "Art", sprite: "assets/icons/art-icon.png" },
  {
    file: "quests/index.html",
    url: "/quests/",
    image: "quests",
    title: "Side quests",
    sprite: "assets/icons/stick-figure-icon.png",
  },
];

/** Loads a PNG for a social image. For a sprite sheet, only its first square frame is shown. */
function sprite(file) {
  const png = readFileSync(path.join(ROOT, file));
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const side = Math.min(width, height);
  return { href: `data:image/png;base64,${png.toString("base64")}`, width, height, frame: [0, 0, side, side] };
}

const social = (name, options) => write(`assets/generated/og/${name}.png`, toPng(socialImage(options, measure)));

function withSocialImage(html, name, alt) {
  const url = `${SITE}/assets/generated/og/${name}.png`;
  html = setMeta(html, "property", "og:image", url);
  html = setMeta(html, "property", "og:image:width", "1200");
  html = setMeta(html, "property", "og:image:height", "630");
  html = setMeta(html, "property", "og:image:alt", alt);
  return setMeta(html, "name", "twitter:image", url);
}

/** Adds the tags a story doesn't have yet, so a new one only needs a title, description and date. */
function withStoryTags(html, story) {
  const title = `${story.title} — Vault`;
  const url = SITE + story.url;
  const tags = [
    ["property", "og:type", "article"],
    ["property", "og:title", title],
    ["property", "og:description", story.description],
    ["property", "og:url", url],
    ["property", "og:site_name", "Vault"],
    ["property", "article:author", "Rahul Chakraborty"],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", story.description],
  ];
  if (!html.includes('rel="canonical"')) {
    html = html.replace(
      /([ \t]*)<\/head>/,
      (_, indent) => `${indent}  <link rel="canonical" href="${url}" />\n${indent}</head>`
    );
  }
  for (const [attr, name, content] of tags) {
    if (getMeta(html, attr, name) === null) html = setMeta(html, attr, name, content);
  }
  return html;
}

/** Removes pictures that belonged to a story or project that was renamed or deleted. */
function removeLeftovers() {
  for (const entry of readdirSync(path.join(ROOT, "assets/generated"), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.relative(ROOT, path.join(entry.parentPath, entry.name)).split(path.sep).join("/");
    if (written.has(file)) continue;
    rmSync(path.join(ROOT, file));
    changed.push(`${file} (removed)`);
  }
}

function build() {
  const projects = loadProjects();
  const stories = loadStories();

  for (const [i, project] of projects.entries()) {
    try {
      write(`projects/${project.slug}/index.html`, projectPage(project, projects[(i + 1) % projects.length]));
      write(project.cover.slice(1), projectCover(project));
      social(`project-${project.slug}`, { title: project.title, text: project.summary, art: { project } });
    } catch (error) {
      throw new Error(`projects/${project.slug}/project.json: ${error.message}`);
    }
  }
  write("projects/index.html", projectIndex(projects));
  social("projects", {
    title: "Projects",
    text: "Things I’ve built, each explained in a single picture.",
    art: { sprite: sprite("assets/icons/potion-icon.png") },
  });

  for (const [i, story] of stories.entries()) {
    write(story.thumbnail.slice(1), storyThumbnail(story));
    social(`story-${story.slug}`, { title: story.title, text: story.description, art: { story } });
    const html = withStoryTags(updateStoryPage(readText(story.file), stories, i), story);
    write(story.file, withSocialImage(html, `story-${story.slug}`, story.title));
  }

  for (const page of PAGES) {
    let html = readText(page.file);
    if (page.url === "/") {
      html = fill(html, "recent-stories", recentRows(stories), page.file);
      html = fill(html, "featured-projects", featuredCards(projects), page.file);
    }
    if (page.url === "/stories/") html = fill(html, "stories", storyIndex(stories), page.file);
    const text = getMeta(html, "property", "og:description");
    if (!text) throw new Error(`${page.file}: og:description is missing`);
    social(page.image, { title: page.title, text, art: { sprite: sprite(page.sprite) } });
    write(page.file, withSocialImage(html, page.image, page.title));
  }

  write("assets/generated/icons.svg", iconSheet());

  const urls = [
    ...PAGES.map(({ url }) => ({ url })),
    { url: "/projects/" },
    ...projects.map(({ url }) => ({ url })),
    ...stories.map(({ url, published, modified }) => ({ url, lastmod: modified ?? published })),
  ];
  write(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        ({ url, lastmod }) =>
          `  <url>\n    <loc>${esc(SITE + url)}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ""}  </url>`
      )
      .join("\n")}\n</urlset>\n`
  );

  removeLeftovers();

  console.log(`${projects.length} projects, ${stories.length} stories.`);
  console.log(
    changed.length ? `Updated:\n${changed.map((file) => `  ${file}`).join("\n")}` : "Everything was already up to date."
  );
}

try {
  build();
} catch (error) {
  console.error(`Build failed. ${error.message}`);
  process.exitCode = 1;
}
