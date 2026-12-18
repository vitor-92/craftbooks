# PDFs and cover

`server/pdf.ts` builds the two files KDP asks for:

- **`buildInterior(p)`**: the interior (manuscript) PDF, one PDF page per book page;
- **`buildCover(p)`**: the full-wrap cover PDF, one page holding back cover, spine and front cover.

Both use **pdf-lib**, with **Poppins** (OFL, `server/fonts/`) **embedded and subset** through `@pdf-lib/fontkit`. Both are triggered synchronously by `POST /api/projects/:id/export { kind }` and written to `data/projects/<id>/exports/`.

All KDP numbers live in `server/kdp.ts`. Units in the code are **inches**, converted to PDF points with `PT = 72`.

## KDP constants (`server/kdp.ts`)

| Constant | Value | Meaning |
|---|---|---|
| `BLEED` | 0.125" | bleed on the outside edges (interior with bleed, and every cover) |
| `COVER_SAFE` | 0.125" | keep important cover content this far inside the trim |
| `FRONT_ART_INSET` | top/right/bottom 0.35", left 0.25" | where AI front art must fit (bleed + safe + 0.1" margin; the left side is the spine fold) |
| `MIN_PAGES` | 24 | KDP paperback minimum |
| `MAX_PAGES_BW_WHITE` | 828 | KDP maximum (declared, not enforced) |
| `SPINE_TEXT_MIN_PAGES` | 80 | KDP allows spine text only for books with more than 79 pages |
| `SPINE_TEXT_MARGIN` | 0.0625" | clearance on each side of the spine text |
| `BARCODE_BOX` | 2" × 1.2" | area left free on the back cover for KDP's barcode |
| `MIN_DPI` | 300 | target and minimum image resolution |
| `PAPER_THICKNESS` | white 0.002252", cream 0.0025" per page | spine width = pages × thickness |
| `TRIM_SIZES` | 8.5×11 (default), 8.5×8.5, 8×10, 8.25×8.25, 7×10, 6×9 | `large: true` for all except 6×9; affects print cost |

Helpers:

- `insideMargin(pages)`: KDP's minimum gutter (≤150 pages 0.375", ≤300 0.5", ≤500 0.625", ≤700 0.75", above that 0.875").
- `outsideMargin(bleed)`: 0.25" without bleed, 0.375" with bleed.
- `interiorPageSize(trim, bleed)`: `trim.w + 0.125` × `trim.h + 0.25` with bleed, else the trim itself.
- `spineWidth`, `coverSize`, `pageAspect`.

KDP changes these values from time to time: check them against the KDP help pages ("Paperback Submission Guidelines", "Set Trim Size, Bleed, and Margins", "Create a Paperback Cover").

## Interior

### Page sequence: `interiorPlan(p)`

Every block is a **pair** of pages, so each drawing lands on a **right-hand (recto, odd) page with a blank back**, which is the convention for single-sided coloring books:

```
1  Title page            ┐ if extras.titlePage (back = copyright page or blank)
2  Copyright page        ┘ (or copyright + blank if there's no title page)
3  "This book belongs to:" ┐ if extras.belongsTo
4  blank back              ┘
5  Drawing 1             ┐ every page with an image and status done or approved,
6  blank back            ┘ in project order
…
   "Test your colors"    ┐ if extras.testColors
   blank back            ┘
   "Thank you!"          ┐ if extras.thankYou
   blank                 ┘
   padding blanks        → up to MIN_PAGES (24), marked pad: true
   one more blank        → if the total is odd
```

- `interiorPageCount(p)` is `interiorPlan(p).length`. That page count drives the gutter, spine width, cover size, print cost and pricing.
- `pageCountForDrawings(p, n)` gives the same count for a hypothetical number of drawings. The "add pages" price simulation in `/summary` uses it.
- `drawingCount(p)` (`counts.ts`) is the number of drawings in the PDF. If none is ready yet, it falls back to the number of planned pages.

With the defaults (all extras on), 30 drawings give **68 pages**.

### Page layout: `buildInterior(p)`

For each page `i` (page 1 is index 0 and a recto):

```
trimX = (bleed && verso) ? BLEED : 0        // bleed sits on the outside edge
trimY = bleed ? BLEED : 0
safe  = max(book.safeMargin, outsideMargin(bleed))
inner = max(insideMargin(totalPages), book.safeMargin)
box.x = trimX + (recto ? inner : safe)
box.y = trimY + safe
box.w = trim.w − inner − safe
box.h = trim.h − 2·safe
```

With the default `safeMargin = 0.5"` on 8.5×11, the drawing box is **7.5 × 10 in**. That's exactly the size `processLineArt()` produces (2250 × 3000 px at 300 DPI).

| Slot | Content |
|---|---|
| `title` | title (Poppins Bold 30 pt) at 62% of the height, subtitle 15 pt, "by <author>" 13 pt at 22% |
| `copyright` | title, `Copyright © <year> <author>`, an all-rights-reserved paragraph, an AI-assistance statement (8.5 pt) |
| `belongs` | "This book belongs to:" 26 pt, a name line and a frame for a drawing |
| `drawing` | the image scaled to fit `box` (minus 0.45" when there is a caption) and centered. Effective DPI is `1/scale`, with a warning under 299. Caption (16 pt bold) only when `extras.captions` is on (off by default). |
| `test` | "Test your colors" and a 4 × 6 grid of empty circles |
| `thanks` | "Thank you!" and a short request for a review |
| `blank` | empty. On backs (`back: true`), `extras.backText` (if set) is printed small (7 pt, gray) near the bottom, so the back pages aren't 100% blank. |

The texts printed inside the book come from the `BOOK_TEXT` table, chosen by `book.language`, which is **always `'en'`**: the PATCH route forces it, and the `pt`/`es` rows are only kept for completeness. They are book content, so they must never go through `t()`.

Images are embedded as 8-bit grayscale PNG (`embedImage()`: flatten, grayscale). PDF metadata: title, author, creator `ColorForge`.

Output file: `exports/interior-<trim>-<N>p[-bleed].pdf`.

Warnings returned (and stored on the `ExportRecord`): no drawings, padding added, missing image file, low DPI.

## Cover

### Geometry

```
            ◄──────────────────────────── coverSize().w ────────────────────────────►
            ┌───────┬───────────────────────────┬────┬───────────────────────────┬───────┐ ▲
            │ bleed │        BACK COVER         │SPI-│        FRONT COVER        │ bleed │ │
            │ 0.125 │         trim.w            │ NE │         trim.w            │ 0.125 │ │ trim.h
            │       │  [thumb][thumb][thumb]    │    │  title …       (AGES 4-8) │       │ │ + 2×0.125
            │       │  back text …              │    │                           │       │ │
            │       │              ┌─────────┐  │    │              (★ 30       ) │       │ │
            │       │              │ barcode │  │    │              ( COLORING  ) │       │ │
            │       │              │ 2"×1.2" │  │    │                           │       │ │
            └───────┴──────────────┴─────────┴──┴────┴───────────────────────────┴───────┘ ▼
                                           spine = pages × paper thickness
```

`coverSize(trim, pageCount, paper)`:

- `spine = pageCount × PAPER_THICKNESS[paper]`
- `w = BLEED + trim.w + spine + trim.w + BLEED`
- `h = BLEED + trim.h + BLEED`

Example: 8.5×11, 68 pages on white paper → spine **0.153"**, cover **17.403" × 11.25"**.

### Front art

`generate-cover` saves `cover/front-<stamp>.jpg` already processed by `processCover(raw, trim.w + BLEED, trim.h + 2·BLEED, FRONT_ART_INSET)` (see [image-generation.md](image-generation.md#cover-art-processcover)):

- the **whole** AI image fits inside the safe box (0.35" from the top, right and bottom outer edges; 0.25" from the spine fold);
- the band between the art and the bleed edge is the art **mirrored and blurred**, so colors continue to the edge without repeating details.

This is what stops KDP's trim from cutting off a title or character the AI drew near the edge. **Don't replace it with a full-bleed "cover" crop of the AI art.** User uploads (`/cover/upload`) are cropped to fill the panel, because the user controls that art.

The prompt side (`composeCoverPrompt`) adds to this: an 8% edge margin, and the badge corners kept free.

### `buildCover(p)` drawing order

1. **Background:** the whole sheet in `cover.backColor` (back cover and spine).
2. **Front art:** `cover.image`, resized to `trim.w + BLEED` × `h` and drawn at `frontX = BLEED + trim.w + spine`.
3. **Title overlay**, only when `cover.overlayTitle` is on or there is no art: a semi-transparent white box with the title (34 pt bold) and subtitle (15 pt) in `textColor`, placed under the age badge when the badge is shown.
4. **Age badge** ("AGES x-y"), when `cover.ageBadge` is on and `book.ageRange` is set: a circle with r = 0.62", its edge 0.4" inside the trim's top-right corner, filled with `badgeColor` with a white border and white text. The range text shrinks from 26 pt to fit. **The age is never in the title**: it goes here, in the subtitle and in the listing's reading age.
5. **Count badge** ("N COLORING PAGES"), when `cover.countBadge !== false` (on by default) and the count is above 0: an 18-point star with r = 0.78", its edge 0.4" inside the trim's bottom-right corner, filled with `countBadgeColor` (default `#FFB020`). The ink is white on dark fills and `#2B2238` on light ones. N is `drawingCount(p)`, so it always matches the book.
6. **Spine text**, only if `pageCount >= 80`: "Title · Author" in bold, rotated −90°, centered, size `min(14 pt, (spine − 2 × 0.0625") × 72 × 0.8)`. Below 80 pages there's a warning and no text.
7. **Back cover:**
   - up to **3 sample drawings** (the first ready pages) as framed thumbnails across the top, rendered at 200 px/in;
   - **back text**: `cover.backText`, or the listing description converted to plain text (`stripHtml`). 12 pt, left-aligned, in `textColor`. Text stops at `BLEED + 0.25 + 1.2 + 0.15` = 1.725" from the bottom edge, so it never reaches the **barcode area** (KDP prints the barcode in the bottom-right 2" × 1.2"). If text was cut, a warning is added.

Characters the embedded font can't draw (emoji, CJK) are replaced by their unaccented form or dropped (`sanitize()`).

Output file: `exports/cover-<trim>-<N>p-spine<W>in.pdf`. Upload it to KDP as a print-ready PDF cover and **use the same paper type and page count** as the interior you upload: the spine width depends on both.

## Fonts: why not `StandardFonts`

The PDF standard fonts (Helvetica and friends) are **not embedded**, and the KDP Previewer rejects such files ("fonts are not properly embedded"). `embedFonts()` registers fontkit and embeds `Poppins-Regular.ttf` and `Poppins-Bold.ttf` with `subset: true`. **Never use `StandardFonts`.** To change the typeface, add an OFL/free TTF to `server/fonts/` with its license and load it the same way.

## Is the PDF up to date?

`pdfSig(p, kind)` in `server/index.ts` hashes what goes into each PDF:

- **interior:** book title, subtitle, author, trim, bleed, paper, year, extras, and the image and caption of every ready page;
- **cover:** the same book fields, the first 3 sample images, age range, cover settings, drawing count and listing description.

`POST /export` stores the signature on the `ExportRecord` (the last 20 are kept), and `/summary` returns the current signatures. When they differ, the Export and Review tabs show the PDF as **out of date**, and its review item un-checks.

## Smoke test and visual check

`scripts/smoke-pdf.ts` creates a throwaway project with N synthetic drawings (SVG shapes, all approved; default **42**), a solid-color cover, title overlay, author, subtitle and a deliberately long back text (to test the barcode cut). It then builds both PDFs and checks:

- the interior page size equals `interiorPageSize(trim, bleed)`;
- the cover size equals `coverSize(trim, pages, paper)`;

and prints the page count, spine width, warnings, file size and the project folder.

> **Always point `COLORFORGE_DATA` at a temporary folder.** Without it, the test writes a "Smoke Test …" project into your real `data/projects/`.

```bash
# Git Bash / macOS / Linux
COLORFORGE_DATA=/tmp/cf-smoke npx tsx scripts/smoke-pdf.ts 42
```

```powershell
# PowerShell
$env:COLORFORGE_DATA = "$env:TEMP\cf-smoke"; npx tsx scripts/smoke-pdf.ts 42; Remove-Item Env:COLORFORGE_DATA
```

The smoke project keeps the default extras (8 extra pages), so try a few counts: `4` (16 pages, padded to 24), `30` (68 pages, no spine text), `42` (92 pages, spine text) and `200` (408 pages, 0.625" gutter).

**When you change the layout, look at the pages:** the size check can't catch overlapping text or badges outside the safe area. For example, with Poppler installed:

```bash
pdftoppm -r 40 -png -f 1 -l 8 <interior.pdf> /tmp/cf-smoke/interior
pdftoppm -r 60 -png <cover.pdf> /tmp/cf-smoke/cover
```

Then open the PNGs (or the PDFs at 100%) and check margins, the blank backs, the badges' distance from the trim, the spine text and the back text above the barcode area. The final check is always **KDP's own Previewer** when you upload.
