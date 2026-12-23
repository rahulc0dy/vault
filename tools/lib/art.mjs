import { icons, pixelsToPath } from "./icons.mjs";
import { drawSilhouette, PALETTE } from "./diagram.mjs";
import { esc, seeded } from "./util.mjs";

export const TAG_COLORS = {
  html: "#fcbe03",
  css: "#b07fe0",
  js: "#f7df1e",
  rust: "#f46623",
  c: "#e2bb9e",
  cpp: "#659ad2",
  android: "#3ddc84",
  games: "#5cf25c",
  art: "#ff88bb",
  algo: "#00ffff",
  keyboard: "#77ccff",
  ffmpeg: "#6abf6e",
  graphics: "#f0508a",
  go: "#5fd0e6",
  python: "#ffd75e",
};

export const tagColor = (tags) => tags.map((tag) => TAG_COLORS[tag]).find(Boolean) ?? PALETTE.signal;

/** The same rounded shapes as components/backdrop-tiles. */
const TILES = [
  "M0 122C0 108.745 10.7452 98 24 98H250C263.255 98 274 87.2548 274 74V24C274 10.7452 284.745 0 298 0H492C505.255 0 516 10.7452 516 24V74C516 87.2548 526.745 98 540 98H608C621.255 98 632 108.745 632 122V176C632 189.255 621.255 200 608 200H430H250H24C10.7452 200 0 189.255 0 176V122Z",
  "M0 122C0 108.745 10.7452 98 24 98H250C263.255 98 274 87.2548 274 74V24C274 10.7452 284.745 0 298 0H654.5C667.755 0 678.5 10.7452 678.5 24V74C678.5 87.2548 667.755 98 654.5 98H589C575.745 98 565 108.745 565 122V176C565 189.255 554.255 200 541 200H428H250H24C10.7452 200 0 189.255 0 176V122Z",
  "M0 122C0 108.745 10.7452 98 24 98H250C263.255 98 274 87.2548 274 74V24C274 10.7452 284.745 0 298 0H492C505.255 0 516 10.7452 516 24V74C516 87.2548 526.745 98 540 98H608C621.255 98 632 108.745 632 122V176C632 189.255 621.255 200 608 200H452C438.745 200 428 210.745 428 224V278C428 291.255 417.255 302 404 302H274C260.745 302 250 291.255 250 278V224C250 210.745 239.255 200 226 200H24C10.7452 200 0 189.255 0 176V122Z",
];

const tile = (n, x, y, scale, color, opacity) =>
  `<path transform="translate(${x} ${y}) scale(${scale})" d="${TILES[n % TILES.length]}" fill="${color}" fill-opacity="${opacity}"/>`;

const COLS = 11;
const ROWS = 9;

/**
 * Every story gets its own alien, grown from its slug: a random half, mirrored, with everything
 * that isn't attached to the body removed. The same slug always grows the same alien.
 */
export function alien(seed) {
  const random = seeded(seed);
  const half = Math.ceil(COLS / 2);
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const set = (r, c, on) => {
    grid[r][c] = on;
    grid[r][COLS - 1 - c] = on;
  };
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < half; c++) {
      const fromCentre = (half - 1 - c) / (half - 1);
      const fromMiddle = Math.abs(r - 3.5) / 5;
      set(r, c, random() < 1.12 - fromCentre * 0.62 - fromMiddle * 0.55);
    }
  }
  // A solid head to look out of, two eyes, and at least one pair of legs.
  for (let c = 2; c < half; c++) [2, 3, 4].forEach((r) => set(r, c, true));
  const eye = random() < 0.5 ? 3 : 4;
  set(3, eye, false);
  if (random() < 0.4) set(2, eye, false);
  const leg = 1 + Math.floor(random() * 3);
  for (let r = 5; r < ROWS; r++) set(r, leg, true);
  set(5, leg + 1, true);
  set(ROWS - 1, half - 1, false);

  const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const queue = [[2, half - 1]];
  while (queue.length) {
    const [r, c] = queue.pop();
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS || seen[r][c] || !grid[r][c]) continue;
    seen[r][c] = true;
    queue.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
  }
  return seen.map((row) => row.map((on) => (on ? "#" : ".")).join(""));
}

const drawAlien = (rows, cx, cy, unit, color, opacity = 1) =>
  `<path d="${pixelsToPath(rows, unit, cx - (COLS * unit) / 2, cy - (ROWS * unit) / 2)}" fill="${color}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ""}/>`;

/** One large alien with its fleet behind it. */
function alienScene(story, { x, y, w, h, unit }) {
  const rows = alien(story.slug);
  const color = tagColor(story.tags);
  const random = seeded(`${story.slug}/tiles`);
  const small = Math.round(unit / 4);
  const step = { x: COLS * small * 1.7, y: ROWS * small * 1.9 };
  const fleet = [];
  const across = Math.floor(w / step.x);
  const down = Math.floor(h / step.y);
  for (let r = 0; r < down; r++) {
    for (let c = 0; c < across; c++) {
      const cx = Math.round(x + w / 2 + (c - (across - 1) / 2) * step.x);
      const cy = Math.round(y + h / 2 + (r - (down - 1) / 2) * step.y);
      const near =
        Math.abs(cx - (x + w / 2)) < (COLS * unit) / 2 + small * 6 &&
        Math.abs(cy - (y + h / 2)) < (ROWS * unit) / 2 + small * 5;
      if (!near) fleet.push(drawAlien(rows, cx, cy, small, color, 0.2));
    }
  }
  return [
    tile(Math.floor(random() * 3), x - w * 0.12, y + h * (0.05 + random() * 0.2), w / 900, color, 0.07),
    tile(Math.floor(random() * 3), x + w * 0.42, y + h * (0.55 + random() * 0.15), w / 900, color, 0.07),
    ...fleet,
    drawAlien(rows, x + w / 2, y + h / 2, unit, color),
  ].join("\n");
}

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n${body}\n</svg>\n`;

export const storyThumbnail = (story) =>
  svg(
    640,
    360,
    `<rect width="640" height="360" fill="${PALETTE.surface}"/>\n${alienScene(story, { x: 0, y: 0, w: 640, h: 360, unit: 24 })}`
  );

/**
 * The background reaches past the edges, so a card with another shape shows more background
 * instead of cropping the drawing.
 */
export function projectCover(project) {
  const random = seeded(project.slug);
  const pick = () => Math.floor(random() * 3);
  return svg(
    640,
    360,
    [
      `<rect x="-640" y="-360" width="1920" height="1080" fill="${PALETTE.panel}"/>`,
      tile(pick(), 220 + random() * 160, -40 + random() * 50, 0.6, PALETTE.tile, 0.06),
      tile(pick(), -160 + random() * 160, 190 + random() * 60, 0.6, PALETTE.tile, 0.06),
      drawSilhouette(project.diagram, { x: 36, y: 36, w: 568, h: 288 }, PALETTE.panel),
    ].join("\n")
  );
}

/** Every diagram icon with its name, shown in the README. */
export function iconSheet() {
  const columns = 8;
  const cell = { w: 110, h: 104 };
  const names = Object.keys(icons);
  const width = columns * cell.w + 20;
  const height = Math.ceil(names.length / columns) * cell.h + 20;
  return svg(
    width,
    height,
    [
      `<rect width="${width}" height="${height}" rx="24" fill="${PALETTE.panel}"/>`,
      ...names.map((name, i) => {
        const x = 10 + (i % columns) * cell.w + cell.w / 2;
        const y = 24 + Math.floor(i / columns) * cell.h;
        return (
          `<path transform="translate(${x - 27.5} ${y}) scale(5)" d="${icons[name]}" fill="${PALETTE.text}"/>` +
          `<text x="${x}" y="${y + 76}" font-family="monospace" font-size="14" text-anchor="middle" fill="#ffffff">${name}</text>`
        );
      }),
    ].join("\n")
  );
}

const drawSprite = ({ href, width, height, frame }, x, y, size) =>
  `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${frame.join(" ")}"><image href="${href}" width="${width}" height="${height}" image-rendering="optimizeSpeed"/></svg>`;

/**
 * Social image, 1200x630. `measure(text, size)` returns the width of display text.
 * art: { story } | { project } | { sprite: { href, width, height, frame } }, where frame is the
 * part of the picture to show: [x, y, width, height] in its own pixels.
 */
export function socialImage({ title, text, art }, measure) {
  const W = 1200;
  const H = 630;
  const pad = 72;
  const wide = Boolean(art.project);
  const column = wide ? W - pad * 2 : 640;

  const heading = title.toUpperCase();
  let size = wide ? 92 : 100;
  let lines;
  for (; size >= 40; size -= 4) {
    lines = [];
    for (const word of heading.split(" ")) {
      const candidate = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && measure(candidate, size) <= column) lines[lines.length - 1] = candidate;
      else lines.push(word);
    }
    const fits = lines.every((line) => measure(line, size) <= column);
    if (fits && lines.length <= (wide ? 1 : 4)) break;
  }

  const small = 25;
  const perLine = Math.floor(column / (small * 0.612));
  const body = [];
  for (const word of text.split(/\s+/)) {
    if (body.length && body.at(-1).length + 1 + word.length <= perLine) body[body.length - 1] += ` ${word}`;
    else body.push(word);
  }
  const maxLines = wide ? 2 : 4;
  if (body.length > maxLines) {
    body.length = maxLines;
    body[maxLines - 1] = `${body[maxLines - 1].slice(0, perLine - 1).replace(/[\s,.;:—-]+$/, "")}…`;
  }

  const lineHeight = Math.round(size * 1.02);
  const textHeight = lines.length * lineHeight + 26 + body.length * 36;
  const top = wide ? H - pad - textHeight : (H - textHeight) / 2;

  const picture = art.project
    ? drawSilhouette(art.project.diagram, { x: pad, y: 56, w: W - pad * 2, h: top - 56 - 44 }, PALETTE.ink)
    : art.story
      ? alienScene(art.story, { x: 760, y: 0, w: 440, h: H, unit: 26 })
      : drawSprite(art.sprite, 806, (H - 340) / 2, 340);

  return svg(
    W,
    H,
    [
      `<rect width="${W}" height="${H}" fill="${PALETTE.ink}"/>`,
      tile(0, 640, -40, 0.8, PALETTE.tile, 0.07),
      tile(2, -160, 380, 0.8, PALETTE.tile, 0.07),
      picture,
      ...lines.map(
        (line, i) =>
          `<text x="${pad - size * 0.05}" y="${top + size * 0.8 + i * lineHeight}" font-family="Basement Grotesque" font-weight="900" font-size="${size}" fill="${PALETTE.text}">${esc(line)}</text>`
      ),
      ...body.map(
        (line, i) =>
          `<text x="${pad}" y="${top + lines.length * lineHeight + 26 + small * 0.8 + i * 36}" font-family="Space Mono" font-size="${small}" fill="#e5ecea">${esc(line)}</text>`
      ),
    ].join("\n")
  );
}
