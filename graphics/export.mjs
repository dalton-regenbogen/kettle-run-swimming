// Saves the graphics in graphics/studio.html as full-size PNGs in graphics/out/.
//
//   npm run graphics                     → everything (mockups, backgrounds, elements)
//   npm run graphics -- backgrounds      → plain backgrounds only (post, story, square)
//   npm run graphics -- overlays         → transparent pieces in place on full-size canvases
//   npm run graphics -- elements         → transparent pieces, cropped tight (incl. slanted bars)
//   npm run graphics -- bands            → only the slanted bars (PNG + SVG)
//   npm run graphics -- chips            → only the W / L chips
//   npm run graphics -- mockups          → mockups only
//
// How it works: Chrome can run "headless" (no window) and take a screenshot of a page.
// For each graphic we open studio.html with settings in the address (?bg=…, ?el=…, ?export=…),
// which shows just that one graphic at its real size, and ask Chrome to save a screenshot exactly
// that big. Elements use a see-through page background so the PNG is transparent.
// Nothing new is installed; it uses the Google Chrome already on this Mac.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const STUDIO = pathToFileURL(path.join(HERE, "studio.html")).href;

// Keep these lists in step with studio.html
const LOOKS = ["stencil", "scoreboard", "speed"];
const TEMPLATES = ["results", "meetday", "senior"];
const SIZES = { post: 1350, story: 1920, square: 1080 };
const BACKGROUNDS = [
  "stencil-paper", "stencil-stroke-left", "stencil-stroke-right", "stencil-stroke-band", "stencil-watermark",
  "scoreboard-corners", "scoreboard-bands", "scoreboard-watermark",
  "speed-full", "speed-double", "speed-clean",
];
const OVERLAYS = [
  "paint-stroke-left-orange", "paint-stroke-left-white", "paint-stroke-right-orange", "paint-stroke-right-white",
  "paint-band-orange", "paint-band-white", "crinkle-shadows", "speckle-corners", "speckle-full",
  "hazard-corners", "hazard-bands", "speed-slashes", "halftone-bottom-left", "halftone-both-corners",
  "outline-words", "logo-watermark",
];
const ELEMENTS = {
  "paint-stroke-orange": [1080, 1080], "paint-stroke-white": [1080, 1080],
  "paint-band-orange": [1080, 420], "paint-band-white": [1080, 420],
  "crinkle-shadows": [1080, 1920], "speckle-white": [1080, 1920],
  "speckle-corners-post": [1080, 1350], "speckle-corners-story": [1080, 1920],
  "speckle-corners-square": [1080, 1080], "speckle-corner-single": [600, 600],
  "hazard-corner": [520, 520], "halftone-orange": [640, 640], "halftone-white": [640, 640],
  "outline-words": [1080, 1920], "logo-watermark-white": [1080, 1080],
};

// Slanted bars (Speed look): keep these lists in step with BAND_COLORS / BAND_SIZES in studio.html.
// Each bar is saved as a PNG and as an SVG (a tiny text file describing the shape, which stays sharp at any size).
const BAND_COLORS = { black: ["#000000", 1], white: ["#ffffff", 1], orange: ["#f37322", 1], "black-45": ["#000000", 0.45] };
const BAND_SIZES = [[480, 66], [720, 66], [960, 66], [600, 110], [960, 110]];
const bandSvg = (w, h, fill, opacity) => {
  const off = Math.round(h * Math.tan((12 * Math.PI) / 180) * 10) / 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polygon points="${off},0 ${w},0 ${w - off},${h} 0,${h}" fill="${fill}" fill-opacity="${opacity}"/></svg>\n`;
};

// W / L chips (Speed results), 2× the mockup size. Keep CHIP_COLORS in step with studio.html.
const CHIP_COLORS = { white: ["#ffffff", 1], "black-45": ["#000000", 0.45], black: ["#000000", 1], orange: ["#f37322", 1], green: ["#005130", 1] };

function shoot(query, width, height, file, transparent = false) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  execFileSync(CHROME, [
    "--headless",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--window-size=${width},${height}`,
    "--virtual-time-budget=6000", // give the web fonts time to load before the screenshot
    ...(transparent ? ["--default-background-color=00000000"] : []),
    `--screenshot=${file}`,
    `${STUDIO}?${query}`,
  ], { stdio: "ignore" });
  console.log("Saved", path.relative(process.cwd(), file));
}

const only = process.argv[2];

if (!only || only === "mockups") {
  for (const look of LOOKS)
    for (const mode of ["mock", "bg"])
      for (const tpl of TEMPLATES)
        shoot(`export=${tpl}&look=${look}&mode=${mode}`, 1080, 1350,
          path.join(HERE, "out", "mockups", look, `${tpl}-${mode === "bg" ? "background" : "mockup"}.png`));
}

if (!only || only === "backgrounds") {
  for (const id of BACKGROUNDS)
    for (const [size, height] of Object.entries(SIZES))
      shoot(`bg=${id}&size=${size}`, 1080, height, path.join(HERE, "out", "backgrounds", size, `${id}.png`));
}

if (!only || only === "overlays") {
  for (const id of OVERLAYS)
    for (const [size, height] of Object.entries(SIZES))
      shoot(`ov=${id}&size=${size}`, 1080, height, path.join(HERE, "out", "overlays", size, `${id}.png`), true);
}

if (!only || only === "elements") {
  for (const [id, [w, h]] of Object.entries(ELEMENTS))
    shoot(`el=${id}`, w, h, path.join(HERE, "out", "elements", `${id}.png`), true);
}

if (!only || only === "elements" || only === "chips") {
  const dir = path.join(HERE, "out", "elements", "wl-chips");
  for (const id of ["chip-W", "chip-L"]) shoot(`el=${id}`, 172, 128, path.join(dir, `${id}.png`), true);
  for (const [color, [fill, opacity]] of Object.entries(CHIP_COLORS)) {
    const id = `chip-blank-${color}`;
    shoot(`el=${id}`, 172, 128, path.join(dir, `${id}.png`), true);
    fs.writeFileSync(path.join(dir, `${id}.svg`), bandSvg(172, 128, fill, opacity));
  }
}

if (!only || only === "elements" || only === "bands") {
  const dir = path.join(HERE, "out", "elements", "slanted-bars");
  for (const [color, [fill, opacity]] of Object.entries(BAND_COLORS))
    for (const [w, h] of BAND_SIZES) {
      const id = `band-${color}-${w}x${h}`;
      shoot(`el=${id}`, w, h, path.join(dir, `${id}.png`), true);
      fs.writeFileSync(path.join(dir, `${id}.svg`), bandSvg(w, h, fill, opacity));
    }
}
