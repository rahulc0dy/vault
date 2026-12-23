import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { ROOT } from "./util.mjs";

const font = {
  loadSystemFonts: false,
  fontFiles: ["BasementGrotesque-Black_v1.202.otf", "SpaceMono-Regular.ttf"].map((file) =>
    path.join(ROOT, "assets/fonts", file)
  ),
  defaultFontFamily: "Space Mono",
};

export const toPng = (svg) => Buffer.from(new Resvg(svg, { font }).render().asPng());

const perEm = new Map();

/** Width of a line of display text, measured once at 100px and scaled. */
export function measure(text, size) {
  if (!perEm.has(text)) {
    const probe = `<svg xmlns="http://www.w3.org/2000/svg" width="6000" height="200"><text y="120" font-family="Basement Grotesque" font-weight="900" font-size="100">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text></svg>`;
    perEm.set(text, (new Resvg(probe, { font }).getBBox()?.width ?? 0) / 100);
  }
  return perEm.get(text) * size;
}
