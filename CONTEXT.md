# FamTree — Project Context

Kid-friendly family tree web app ("Pohon Keluarga Shio Ceria"). Each person gets an avatar of their Chinese zodiac animal (shio) and element, derived from their birth date. All UI text is **Indonesian**. No build step, no backend: plain HTML/CSS/JS, data saved in the browser.

## Running it

- Serve the folder over HTTP (`npx serve` or `python -m http.server 8000`) and open `http://localhost:<port>`.
- Opening `index.html` directly (`file://`) works for everything **except "Unduh Gambar"**: browsers treat local images as cross-origin, taint the canvas, and block the PNG export (the app shows an explanatory message).
- `html2canvas` is loaded from cdnjs, so image export needs an internet connection.
- `slice.js` (Node + PowerShell, Windows only) was a one-off script that cut `shio.png` into `images/shio/shio_<row>_<col>.png`. The app uses the sliced files, not `shio.png`.

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | Layout: header toolbar, canvas, popover menu, add/edit modal, statistics modal (its CSS is an inline `<style>` block in the head), toast container. Scripts load in order: `shio.js`, `tree.js`, `storage.js`, `export-image.js`, `layout-centering.js`, `statistics.js`, `app.js`. |
| `css/style.css` | Pastel kid-friendly theme (Fredoka font), cards, modal, popover, animations. |
| `js/shio.js` | Shio/element maths, sprite paths, birth-date parsing/formatting, Imlek detection. Exposes `window.ShioModule`. |
| `js/tree.js` | `FamilyTree` class: persons, relations (spouse/child/parent), delete cleanup, generation levels, base collision-free layout (`calculateLayout`). Exposes `window.FamilyTree`. |
| `js/layout-centering.js` | IIFE that **wraps `FamilyTree.prototype.calculateLayout`**: overrides unit/card sizes with the real CSS sizes (180×185 cards, 436×209 couples) and re-centres every parent unit over its actual child card(s), bottom-up. Must load after `tree.js` and before `app.js`. |
| `js/storage.js` | localStorage autosave, JSON export/import, sample family. Exposes `window.StorageModule`. |
| `js/export-image.js` | PNG export via html2canvas (see below). Also hosts `showToast`. Exposes `window.ExportImageModule`. |
| `js/statistics.js` | "Statistik" modal: shio × element count table built from localStorage data (re-normalised through `FamilyTree`). Self-contained (`DOMContentLoaded` listener), no exports. |
| `js/app.js` | Controller: rendering, SVG connectors, drag-and-drop of cards, pan/zoom/fit, popover, modal form, header buttons. |

## Data model (`Person`)

```json
{
  "id": "p_xxx",
  "name": "Budi",
  "gender": "male | female",
  "birthDate": "1990-04-12",
  "birthYear": 1990,
  "birthMonth": 4,
  "shio": { "year": 1990, "animalIndex": 6, "animalName": "Kuda", "elementIndex": 3, "elementName": "Logam", "elementColor": "...", "elementBg": "...", "elementBorder": "...", "elementIcon": "..." },
  "spouseId": "p_yyy | null",
  "parentIds": [],
  "childrenIds": []
}
```

- `birthDate` (`YYYY-MM-DD`) is the source of truth. `birthYear`/`birthMonth` are derived from it and kept for compatibility.
- **Legacy data** (older JSON/localStorage) only has `birthYear` + `birthMonth` and `birthDate: null`. It still loads; the card shows "Tahun YYYY". When such a person is edited, the date field is pre-filled with the 15th as an *approximation* and is **not** saved as a real birth date unless the user changes it.
- `shio` is stored per person so a manual Imlek choice survives reloads. `FamilyTree.load()` rebuilds the full shio object from the stored `animalIndex`/`elementIndex`. Sprite helpers are not part of the shio object; use `ShioModule.getSpriteStyle(animalIndex, elementIndex)`.
- Storage key: `famtree_data_v1`.

## Shio rules

- Animal index = `((chineseYear - 4) mod 12 + 12) mod 12` → rows of the sprites (0 Tikus … 11 Babi).
- Element from the last digit of the Chinese year: 4/5 Kayu(col 0), 6/7 Api(1), 8/9 Tanah(2), 0/1 Logam(3), 2/3 Air(4).
- The **Chinese year starts at Imlek (Lunar New Year)**, not on 1 January, so people born in Jan/Feb may belong to the previous year's shio.

## Imlek detection (birth date → shio)

- `ShioModule.getShioForDate('YYYY-MM-DD')` returns `{ shio, imlek, isBeforeImlek, nearImlek }`.
- Dates from March to December use the calendar year. For Jan/Feb, `getImlekDate(year)` finds the day when the Chinese calendar shows month 1, day 1, using the browser's built-in `Intl.DateTimeFormat('en-u-ca-chinese')` (timezone Asia/Shanghai, noon timestamps). Born before that day → previous year's shio; on/after → this year's.
- ICU can be off by one day when the new moon falls within minutes of midnight (China time). Known cases are patched in `IMLEK_OVERRIDES` (2027-02-06, 2030-02-03, confirmed against Hong Kong Observatory). Other years may still be wrong by a day.
- Safety net: for Jan/Feb the form shows the Imlek date and the detected shio automatically, with a gentle reminder when the birth date is within 1 day of Imlek (no choice is asked). The two clickable cards (before / after Imlek) only appear when auto-detection is impossible: legacy approximate date (data with only year + month) or Imlek could not be computed.
- If `Intl` has no Chinese calendar, `getShioForDate` returns `null` for Jan/Feb and the form falls back to the two manual cards.

## Rendering & interaction

- `tree.calculateLayout()` builds "units" (a couple or a single person), assigns generation levels, sizes subtrees bottom-up, places children under their parents, then pushes cousins apart. `layout-centering.js` then post-processes the result (real card geometry, parents centred over the real child card). The geometry constants in `tree.js` (e.g. couple width/offsets) are therefore superseded by the ones in `layout-centering.js`.
- `app.js#renderTree()` draws units as absolutely positioned DOM nodes, measures real card sizes from the DOM, draws orthogonal connectors in `#tree-svg-layer` (from the heart of a couple down to each child), and finishes with `fitTreeToCanvas()`. Connectors are redrawn live while dragging.
- Pan/zoom is a CSS transform on `#tree-viewport`; the `scale`/`panX`/`panY` state lives in `app.js`. Wheel/buttons clamp scale to 0.35–2.5, but `fitTreeToCanvas()` may go below 0.35 so very large trees fit (it writes the same state, so later pan/zoom stay in sync). Mouse events only; there is no touch support yet.
- The 🎯 button re-fits the view (`fitTreeToCanvas()`); `renderTree()` also fits automatically after every change. There is no "Rapikan Otomatis" button and no manual-position state: layout is always automatic.
- Dragging a card/couple is temporary: on release it springs back (elastic ease, ~500ms) to its auto-layout position (`unit.homeX/homeY`). Positions are never saved; `customX/customY` in old saved data/JSON are simply ignored. `moveUnitTo()` moves a unit and redraws connectors, `snapBack()` animates the return.
- The first launch with empty storage loads `StorageModule.getSampleData()`; there is no "Contoh Pohon" button any more.

## Image export (`export-image.js`)

1. Bounding box of all cards from `offsetLeft/Top/Width/Height` (independent of pan/zoom) + 48px padding.
2. Builds a hidden off-screen "stage" containing a clone of the SVG connector layer (viewBox = the box, stroke styles written as attributes because CSS classes are lost when the SVG is rasterised) and a clone of the node layer shifted to (0, 0).
3. `html2canvas` photographs the stage at up to 2x (capped by canvas size limits), then downloads `pohon-keluarga-<date>.png`.

## Conventions

- Modules are globals on `window` (no bundler/ES modules); keep the script order in `index.html`.
- Comments and UI strings are Indonesian; keep that style.
- Keep new person fields backward compatible in `FamilyTree.load()` so old saved data and JSON files still open.

## Known limitations / ideas

- No touch/mobile gestures; no undo/redo; no search.
- Imlek table may be a day off in rare edge years (see above).
- Geometry constants are duplicated between `tree.js` and `layout-centering.js`; merging the patch into `tree.js` would remove the monkey-patch.
- Statistics CSS lives inline in `index.html` rather than in `css/style.css`.
