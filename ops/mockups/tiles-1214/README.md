# No-photo tile looks, 2026-12-14 (mockups only)

What the owner was shown on 12-14 for cars with no photo: looks A–G. Nothing
here runs on the site. See `ops/design.md`, "2026-12-14 (hub) No-photo tiles:
five more looks".

- `tiles.js`: one renderer per look (`MK.RENDER.A` … `G`) plus the CSS. It
  draws from the page's old body shapes (`#illo-<body>`, saved in `illo_symbols.svg.html`; index.html dropped them when E shipped)
  and the published body and colour. Drawings and lettering only.
- `build_lab.py` → `lab.html`: every look on sample cars.
  `node shoot.cjs board.png "" 2` screenshots it (`?only=CE`, `?set=2`).
- `live.cjs`: opens yardscout.io in a test browser and swaps the photo-less
  tiles for a look, then screenshots: `node live.cjs <outdir> EC Hazleton`.
  One page load per city; counter calls are blocked.

Screenshots: `ops/screens/tiles-1214-looks-board.jpg`,
`ops/screens/tiles-1214-in-app-today-E-C.jpg`.
