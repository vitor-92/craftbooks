# Contributing to ColorForge

Thanks for helping! This page covers setup, the conventions the code follows, and recipes for the most common changes. Read [docs/developer/architecture.md](docs/developer/architecture.md) first for the big picture.

## Setup

1. Install **Node.js 22+**, the **Codex** app (Microsoft Store, logged in with ChatGPT), and the **Claude Code** CLI (`npm i -g @anthropic-ai/claude-code`, then run `claude` once to log in). See the [README](README.md#requirements).
2. Then:
   ```bash
   npm install
   npm run dev        # UI http://localhost:5177, API http://127.0.0.1:5178
   ```
3. To work without touching your real books, point the data folder somewhere else:
   ```bash
   COLORFORGE_DATA=/tmp/cf-dev npm run dev              # Git Bash / macOS / Linux
   ```
   ```powershell
   $env:COLORFORGE_DATA = "$env:TEMP\cf-dev"; npm run dev   # PowerShell
   ```

You can work on most of the UI, the PDFs and the pricing without Codex or Claude: upload images by hand (page → upload) and type prompts and listing text yourself.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | API (`tsx watch server/index.ts`, :5178) + Vite (:5177), through `concurrently` |
| `npm run dev:api` / `npm run dev:web` | one side only |
| `npm run typecheck` | `tsc --noEmit` for the server and scripts (`tsconfig.json`), then for the web (`web/tsconfig.json`) |
| `npm run smoke` | `tsx scripts/smoke-pdf.ts`: builds test PDFs. **Set `COLORFORGE_DATA` to a temp folder first**, or it creates a project in your real `data/`. |
| `npm run build` | Vite production build → `web/dist` |
| `npm start` | `tsx server/index.ts`: API plus the built UI on :5178 (what `ColorForge.cmd` runs) |

There's no test suite or linter yet. Before opening a PR, at least run `npm run typecheck`, plus the smoke test if you touched PDFs, images or `kdp.ts`.

## Conventions

### Language

- **Code, identifiers, comments and commit messages: English.**
- **UI text goes through `t()`** with the English text as the key. Add the Portuguese translation to the matching dictionary in the same change:
  - server: `server/i18n/pt-core.ts` (API, jobs, store…) or `server/i18n/pt-pipeline.ts` (images, Claude, PDF…);
  - web: `web/src/i18n/pt-core.ts`, `pt-project.ts` or `pt-publish.ts` (see the comment at the top of each file).
  - Use `{name}` placeholders, never string concatenation: `t('{n} pages', { n })`.
- **Never wrap book content in `t()`.** Prompts, captions, interior page texts, cover and listing are always English for amazon.com. See [docs/developer/i18n.md](docs/developer/i18n.md).
- Text Claude writes *for the user* (notes, explanations) is requested in `uiLanguageName()`.

### KDP and publishing rules

- **All KDP numbers and rules live in `server/kdp.ts`**: trims, margins, bleed, spine, page limits, print cost, royalty, `suggestPrice` / `bookSuggestedPrice`. Don't hard-code them elsewhere. Print costs are also user-editable on the Config page (`data/config.json`).
- **Fonts:** embed TTFs with `@pdf-lib/fontkit` (Poppins in `server/fonts/`). **Never use `StandardFonts`**: the KDP Previewer rejects non-embedded fonts.
- **Cover art from AI always goes through `processCover(..., FRONT_ART_INSET)`**, which fits it inside the safe area and fills the bleed with a mirrored blur. Don't go back to a full-bleed crop: KDP's trim cuts off titles and characters.
- **The age never goes in the title.** It goes in the subtitle, in `listing.readingAge` and in the "AGES x-y" badge.
- **Never trust a count written by the AI.** `syncProjectCounts()` keeps "N coloring pages" in sync. If you add a new text field that may contain a count, add it there.
- **IP safety:** new Claude prompts that produce book content must include `IP_RULES`, and new image prompts must include `IP_IMAGE_EN`. Add newly reported risky terms to `TERMS` in `server/ip-safety.ts`. Never use "zentangle" in prompts or metadata (it's a trademark).
- Claude answers are parsed with `extractJson()` and then validated field by field. Never assume the shape.

### Server and jobs

- Every change to a project goes through **`mutateProject(id, fn)`** (per-project lock and atomic write). Don't write `project.json` directly.
- Paths from requests go through `insideProject()` / `safeId()`.
- Slow work (anything that spawns Claude or Codex) belongs in a **job** (`server/jobs.ts`), not in an HTTP handler. The two sync exceptions (`suggest-book`, page `rewrite`) are short, interactive calls.
- **Editing any file under `server/` restarts the dev server and kills running jobs.** They're marked "interrupted (server restarted)" and must be requeued from the UI. Check `GET /api/jobs` (or the Queue screen) before you save a server file in the middle of a long generation.

### Data

- `data/` holds the user's real projects. It's gitignored: **never commit it, never delete it**, and never paste its content into issues or docs.
- Don't commit `.env`, Codex/Claude credentials or anything from `%USERPROFILE%\.codex`.

## Visual checks for PDF and cover changes

The smoke test checks sizes, not looks. After changing the layout:

```bash
COLORFORGE_DATA=/tmp/cf-smoke npx tsx scripts/smoke-pdf.ts 42
pdftoppm -r 40 -png -f 1 -l 8 <printed interior path> /tmp/cf-smoke/interior   # needs Poppler
pdftoppm -r 60 -png <printed cover path> /tmp/cf-smoke/cover
```

Open the images and check margins, blank backs, badges inside the safe area, spine text, and that the back text stays clear of the barcode area. Details: [docs/developer/pdf-and-cover.md](docs/developer/pdf-and-cover.md#smoke-test-and-visual-check).

## Recipes

### Add a style preset

Style presets are the main lever on what the drawings look like and which niche the theme suggestions target.

1. Add an entry to `STYLE_PRESETS` in `server/styles.ts`:
   ```ts
   {
     id: 'kawaii-food',                 // stable id, stored in projects
     label: 'Kawaii food',              // English; shown in the UI
     audience: 'kids/teens',            // informational
     prompt: 'kawaii food characters with tiny faces, thick rounded outlines, simple shapes, minimal background',
     niche: 'Kawaii food: smiling desserts, fruit, snacks and drinks…',   // used by suggestBookPrompt
     titleKeyword: 'Kawaii',            // optional: keyword suggestBookPrompt puts in the title
   },
   ```
   `prompt` is appended to every page prompt, and `COLORING_BASE` is added automatically. Don't mention colors (it's line art). Leave it empty for a "references only" style.
2. Add the Portuguese `label` to the **server** dictionary (`server/i18n/pt-core.ts`). Labels are translated in `GET /api/meta`.
3. Add the id to the `suggestedPreset` list in `analyzeRefsPrompt()` (`server/prompts.ts`).
4. Check the new-book modal and the project-list grouping in `web/src/App.tsx` (style order and labels come from `meta.styles`).
5. Generate a few pages with it and look at them before opening the PR.

### Add a book category

Categories (`server/categories.ts`) are meant to reuse the same pipeline: project → pages → image generator → KDP PDF. `activity` and `journal` already exist as disabled ("coming soon").

1. Add or enable a `CategoryDef`:
   ```ts
   {
     id: 'activity',
     label: 'Activity books', short: 'Activities',
     enabled: true,
     description: 'Mazes, dot-to-dot, word search…',
     defaults: { trim: '8.5x11', targetPages: 50, style: 'kids-cartoon', audience: 'kids' },
   }
   ```
   A new id also has to be added to `CategoryId` in `server/types.ts`. Translate `label`, `short` and `description` in the server dictionary.
2. `createProject()` uses `defaults` for trim, page count, style and audience.
3. Then add whatever the category needs on top of the coloring pipeline. Typical changes:
   - **prompts:** a category-specific `COLORING_BASE` and planning prompt (`prompts.ts`), chosen by `p.category`;
   - **PDF:** a different `interiorPlan()` if pages aren't "one drawing per right-hand page" (e.g. puzzles with answer keys, journals with lined pages generated in code);
   - **pricing:** `suggestPrice()` market tiers;
   - **UI:** tabs or fields only that category uses (`ProjectView.tsx`, gated on `p.category`).
4. Keep book content English and the KDP rules in `kdp.ts`.

### Add a job kind

1. Add it to `JobKind` in `server/types.ts`.
2. Add a handler to `HANDLERS` in `server/jobs.ts`: `(job, log, signal) => Promise<result>`. Use `log(t('…'))` for progress, pass `signal` to `runClaude` / `runCodexImage`, and write through `mutateProject`.
3. Add a `case` to `POST /api/projects/:id/jobs` in `server/index.ts`, with a translated label.
4. Trigger it from the UI with `startJob(kind, extra, toast)` from `useProject()`.

### Add an API route

Add it in `server/index.ts` (wrap async handlers with `wrap()`, throw `httpError(status, t('…'))` for client errors), then add a typed method to `api` in `web/src/api.ts`. Document it in [docs/developer/jobs-and-api.md](docs/developer/jobs-and-api.md).

## Pull requests

- Keep PRs focused, and describe what changed and how you tested it (typecheck, smoke test, screenshots of UI or PDF pages).
- If you change behavior described in `docs/developer/` or the in-app guide (`docs/en/`, `docs/pt/`), update them, keeping the same file names in both languages.
- Don't include generated books, `data/` content or credentials.
