# Instagram graphics

Sports-style Instagram graphics for Kettle Run Swimming, in school green, orange, black, and white. This
folder is **not** part of the website: the build only publishes `src/`, so nothing here goes live.

| File | What it is |
| --- | --- |
| `studio.html` | The graphics themselves, plus a preview page to compare them. Open it in Chrome. |
| `export.mjs` | Saves every graphic as a full-size PNG in `graphics/out/` (not saved in git). |

## Looks and templates

Three looks (Stencil, Scoreboard, Speed), each with three templates (Meet results, Meet day, Senior
spotlight), at Instagram's feed post size, 1080 × 1350, in `graphics/out/mockups/`. Each comes filled
in (`-mockup`) and with the names, scores, and photo hidden (`-background`; shapes and headings kept).

Fonts (free, Google Fonts): Saira Stencil One (stencil headlines), Anton (tall heavy type), Barlow
Condensed (everything else). Textures are SVG filters drawn by the browser, not image files; see the
comment at the top of `studio.html`.

## Plain backgrounds and elements (for layering in Canva)

- **Backgrounds** (`graphics/out/backgrounds/post|story|square/`): texture only, no words. 11 designs
  (5 Stencil, 3 Scoreboard, 3 Speed), each at post 1080 × 1350, story 1080 × 1920, and square 1080 × 1080.
- **Overlays** (`graphics/out/overlays/post|story|square/`): each piece already in place on an empty,
  see-through canvas the same size as the post, so it lines up when dropped on top. Full strength
  (fade with Transparency), except the Stencil speckle corners, which match the mockups.
- **Elements** (`graphics/out/elements/`): the same pieces cropped tight, for placing anywhere:
  paint strokes and bands (orange, white), paper crinkle shadows, white speckles (full frame, or the
  Stencil look's two speckled corners in post/story/square size, or one corner to flip), a hazard-stripe
  corner, halftone dots (orange, white), outline "Kettle Run Swimming" text, and a white logo silhouette.
  In Canva, drop one on top and use Transparency to soften it; flip or rotate to use other corners.
- **Slanted bars** (`graphics/out/elements/slanted-bars/`): the Speed look's 12° bars in black, white,
  orange, and see-through black (`black-45`, the Combined bar), 66px tall (480/720/960 wide) and 110px tall
  (600/960 wide), as PNG and SVG. Pick the width that fits instead of stretching sideways, which changes
  the slant; scaling from a corner keeps it.
- **W / L chips** (`graphics/out/elements/wl-chips/`): the Speed results' little slanted tags, 172 × 128
  (2× the mockup, so they stay sharp). `chip-W` and `chip-L` come with the letter already in the mockup
  font; `chip-blank-…` (white, black-45, black, orange, green) are empty shapes, PNG and SVG.

## Making graphics

1. Open `graphics/studio.html` in Chrome. The **View** switch shows Mockups, Backgrounds, or Elements.
   "Full size ↗" opens one at its real size.
2. To change the mockups' words or scores, edit the `DATA` object near the bottom of `studio.html`.
   Backgrounds are in `BACKGROUNDS` and elements in `ELEMENTS` (add a new one there and in `export.mjs`).
3. Save PNGs: `npm run graphics` (everything, about 6 minutes), or only one group:
   `npm run graphics -- backgrounds`, `-- overlays`, `-- elements`, or `-- mockups`.

How the export works: Chrome can run "headless" (no window) and save a screenshot of a page.
`export.mjs` opens addresses like `studio.html?bg=stencil-paper&size=story` (the part after `?` is the
"query string", the settings the page reads) and saves a screenshot exactly that size. For elements it
tells Chrome to use a see-through page background, which makes the PNG transparent.
