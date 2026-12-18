# Architecture

ColorForge is a single-user app that runs on your own machine. It has three parts:

1. an **Express API** (`server/`, TypeScript run directly by `tsx`), which owns all state and does every piece of work;
2. a **React UI** (`web/`, built with Vite), a thin client that polls the API;
3. **external CLIs**, which the server spawns as child processes: the **Codex** CLI for images, and the **Claude Code** CLI for text, vision and (optionally) EveryGen.

There is no database and no cloud backend: state is JSON files plus images under `data/`.

## Components

```mermaid
flowchart LR
  subgraph Browser
    UI["React UI<br/>web/src (Vite)"]
  end
  subgraph Server["Node process: server/index.ts (port 5178)"]
    API["HTTP routes<br/>index.ts"]
    Q["Job queue<br/>jobs.ts"]
    ST["Storage<br/>store.ts"]
    PDF["PDF builder<br/>pdf.ts"]
    IMG["Image processing<br/>images.ts (sharp)"]
    KDP["KDP rules<br/>kdp.ts / money.ts"]
    PR["Prompts<br/>prompts.ts / styles.ts / ip-safety.ts"]
  end
  subgraph CLIs["Child processes"]
    CX["codex exec<br/>(Codex app, ChatGPT login)"]
    CL["claude -p<br/>(Claude Code login)"]
  end
  EG["EveryGen MCP<br/>(optional, OAuth)"]
  FS[("data/<br/>JSON + images + PDFs")]

  UI -- "fetch /api/*" --> API
  API --> ST
  API --> Q
  API --> PDF
  API --> KDP
  Q --> PR
  Q -- "codex.ts" --> CX
  Q -- "claude.ts" --> CL
  CL -. "mcp__everygen" .-> EG
  Q --> IMG
  ST --> FS
  PDF --> FS
  IMG --> FS
```

| Module | Responsibility |
|---|---|
| `server/index.ts` | All HTTP routes, the KDP pre-check `summary()`, the PDF freshness signature `pdfSig()`, serving `web/dist` in production. See [jobs-and-api.md](jobs-and-api.md). |
| `server/jobs.ts` | Background queue and the handler for each `JobKind` (plan pages, generate pages and cover, listing, and so on). |
| `server/codex.ts` | Finds `codex.exe`, runs `codex exec`, picks up the PNG, handles multiple accounts. See [image-generation.md](image-generation.md). |
| `server/claude.ts` | Spawns `claude -p --output-format stream-json`, parses events, `extractJson()`. See [claude-integration.md](claude-integration.md). |
| `server/prompts.ts` | Every prompt text: image prompts (`composeImagePrompt`, `composeCoverPrompt`) and Claude prompts. |
| `server/styles.ts` | `STYLE_PRESETS`, `COLORING_BASE` (the shared line-art instructions), `AUDIENCE_EN`. |
| `server/ip-safety.ts` | IP rules injected into prompts, and the `scanText` / `scanProject` term scanner. |
| `server/images.ts` | `processLineArt` (grayscale, contrast, threshold, 300 DPI), `processCover` (safe-area fit with a mirrored-blur fill), `thumb`, `download`. |
| `server/pdf.ts` | `interiorPlan`, `buildInterior`, `buildCover`, embedded fonts. See [pdf-and-cover.md](pdf-and-cover.md). |
| `server/kdp.ts` | KDP constants, trims, margins, spine, print cost, royalty, `suggestPrice`. See [pricing-and-money.md](pricing-and-money.md). |
| `server/money.ts` | Tax withholding, USD→BRL rate, the `earnings()` breakdown. |
| `server/counts.ts` | `drawingCount()` and `syncProjectCounts()`: rewrites "49 coloring pages"-style numbers in the texts to the real count. |
| `server/store.ts` | Config, project CRUD, `mutateProject()` (per-project lock and atomic write), migrations in `readProject()`. |
| `server/paths.ts` | `ROOT`, `DATA` (`COLORFORGE_DATA`), `projectDir`, `safeId`, `insideProject` (stops paths from escaping the project folder), `docsDir`. |
| `server/categories.ts` | `CategoryDef` list. Only `coloring` is enabled. |
| `server/i18n.ts` | Server-side `t()` and the UI language. See [i18n.md](i18n.md). |
| `web/src/App.tsx` | Shell, sidebar, project list, new-book modal, language toggle, hash router (`useRoute`/`go` in `appState.ts`). Routes: `#/` home, `#/b/<id>/<tab>` with tab = `book`, `references`, `pages`, `cover`, `listing`, `review` or `export` (the old Portuguese tab names redirect), `#/docs/<slug>`, `#/queue`, `#/config`. |
| `web/src/views/*` | `HomeView`, `ProjectView` (tabs Book / References), `PagesTab`, `PublishTabs` (Cover / Listing / Export), `ReviewTab`, `QueueView`, `ConfigView`, `DocsView`. |
| `web/src/api.ts` | Typed fetch wrapper for every route. It imports the types straight from `server/types.ts` and `server/kdp.ts`. |

## Process model

- **Development:** `npm run dev` runs two processes through `concurrently`:
  - `dev:api`: `tsx watch server/index.ts` on **127.0.0.1:5178**. It **restarts whenever a server file changes**, and a restart kills every running job (see [jobs-and-api.md](jobs-and-api.md#server-restarts)).
  - `dev:web`: Vite on **:5177**, which proxies `/api` to :5178 (`web/vite.config.ts`).
- **Production / daily use:** `npm run build` writes `web/dist`, and `npm start` (`tsx server/index.ts`) serves both the API and the static UI on :5178. `ColorForge.cmd` wraps this for Windows.
- The server binds to **127.0.0.1 only** and has no authentication. It is meant for one local user. Set `PORT` to change the port.
- **Child processes:** every image is one `codex exec` process, and every Claude task is one `claude -p` process. They run with `windowsHide: true`, get the prompt on stdin, and are killed on timeout or cancel through an `AbortSignal`.
- **Concurrency:** the queue runs up to `config.concurrency` jobs at once (default 1). Inside a Codex page job, up to `config.codexParallel` images are generated at the same time (default 3, at most 6).

## End-to-end data flow

```mermaid
sequenceDiagram
  actor U as User
  participant UI as React UI
  participant API as Express API
  participant Q as Job queue
  participant C as claude -p
  participant X as codex exec
  participant D as data/projects/:id

  U->>UI: New book (audience, style, theme)
  UI->>API: POST /api/suggest-book (optional)
  API->>C: suggestBookPrompt
  C-->>API: {theme, name, subtitle, why}
  UI->>API: POST /api/projects + PATCH book settings
  API->>D: project.json

  opt Style references
    UI->>API: upload refs / job generate-refs (Codex)
    UI->>API: job analyze-refs
    Q->>C: analyzeRefsPrompt (Read tool on refs/)
    C-->>Q: styleNotes
  end

  UI->>API: POST /jobs {kind: plan-pages, thenGenerate}
  Q->>C: planPagesPrompt
  C-->>Q: pages[] + coverPrompt
  Q->>D: pages (status draft)
  Q->>Q: enqueuePageGeneration (batches of batchSize)
  loop each page (codexParallel at a time)
    Q->>X: composeImagePrompt + refs (-i)
    X-->>Q: PNG in CODEX_HOME/generated_images/<thread>
    Q->>D: pages/raw/* + processLineArt → pages/*.png (status done)
  end

  U->>UI: review, approve, redo, edit prompts
  UI->>API: job cover-auto (+thenGenerate)
  Q->>C: coverAutoPrompt (reads sample drawings)
  Q->>X: composeCoverPrompt, interior pages as character refs
  Q->>D: cover/raw-* + processCover(FRONT_ART_INSET) → cover/front-*.jpg

  UI->>API: job listing
  Q->>C: listingPrompt
  Q->>D: listing

  UI->>API: GET /summary (KDP checks, IP scan, pricing)
  UI->>API: POST /export {interior|cover}
  API->>D: exports/interior-*.pdf, exports/cover-*.pdf
```

The steps in prose:

1. **Theme.** In the new-book modal (`NewProjectModal` in `App.tsx`), `POST /api/suggest-book` can propose a theme, title and subtitle (`suggestBookPrompt`). The suggestion is re-checked by `scanText` and retried once if it contains a protected term. Then the UI creates the project and patches `book`.
2. **References (optional).** Uploaded images go into `refs/`. The `generate-refs` job makes 1–5 style references with Codex (`REFERENCE_SHOTS`), and `analyze-refs` has Claude read them and write `book.styleNotes`.
3. **Plan pages.** The `plan-pages` job asks Claude for N new page prompts (in English) that don't repeat the existing pages. It also proposes a `coverPrompt` if the cover has none. With `thenGenerate`, it then calls `enqueuePageGeneration`.
4. **Generate images.** `generate-pages` jobs (one per batch of `batchSize` pages) run Codex or EveryGen. Each result is saved raw, processed into 300 DPI line art, and stored as a new `PageVersion`. The page becomes `done`.
5. **Review.** In the UI the user approves pages (`approved`), switches between versions, rewrites a prompt (`POST .../rewrite`), uploads their own art, or regenerates. Both `done` and `approved` pages go into the PDF. The Review tab (`web/src/views/review.ts`) keeps a per-item content signature, so an item un-checks itself when its content changes.
6. **Cover.** `cover-auto` has Claude look at up to 6 drawings and fill in `cover.prompt`, `backText` and the colors. The colors are then fixed for contrast (`readableOn`, `badgeSafe`). `generate-cover` produces the art, with up to 3 interior drawings as character references, and fits it into the safe area.
7. **Listing.** The `listing` job writes `project.listing`, using the real interior page count and the suggested price.
8. **PDFs.** `POST /export` runs `buildInterior` or `buildCover` synchronously and records an `ExportRecord` with a content signature. When the signature changes, the UI marks the PDF as out of date.

On every write, `mutateProject()` calls `syncProjectCounts()`, so numbers like "50 coloring pages" in the subtitle, back text and listing always match `drawingCount(p)`.

## Page and cover state

`Page.status` (`server/types.ts`):

```mermaid
stateDiagram-v2
  [*] --> draft: planned / added
  draft --> queued: enqueuePageGeneration
  error --> queued
  done --> queued: regenerate
  approved --> queued: regenerate
  queued --> generating: job starts
  generating --> done: image saved
  generating --> error: generation failed / cancelled
  done --> approved: user approves
  approved --> done: un-approve
  done --> draft: user resets (PATCH status draft)
```

`cover.status` uses the same values (`draft` → `queued` → `generating` → `done` / `error`).

## Directory layout

```
.
├── ColorForge.cmd          Windows launcher (install → build → open browser → npm start)
├── package.json            scripts: dev, dev:api, dev:web, build, start, typecheck, smoke
├── tsconfig.json           server + scripts (module nodenext, strict, noEmit)
├── server/                 see the table above
│   ├── fonts/              Poppins-Regular.ttf, Poppins-Bold.ttf, OFL.txt
│   └── i18n/               pt.ts merges pt-core.ts + pt-pipeline.ts
├── web/
│   ├── index.html, vite.config.ts, tsconfig.json, public/favicon.svg
│   └── src/
│       ├── main.tsx, App.tsx, api.ts, appState.ts, i18n.ts, styles.css
│       ├── components/ui.tsx     Icon, Modal, Toast, FilePick, DropZone, StatusChip, useAction…
│       ├── views/                screens and tabs (+ projectState.ts, review.ts)
│       └── i18n/                 pt.ts merges pt-core.ts, pt-project.ts, pt-publish.ts
├── docs/
│   ├── en/, pt/            in-app KDP guide (same slugs in both)
│   └── developer/          this documentation
├── scripts/smoke-pdf.ts
└── data/                   runtime data (gitignored)
```

## `data/` storage layout

`DATA` defaults to `<repo>/data` and can be moved with the **`COLORFORGE_DATA`** environment variable (`server/paths.ts`). It is gitignored and holds the user's real projects: never delete it, and never commit it.

```
data/
├── config.json             AppConfig (server/types.ts): language, imageProvider, codex/claude paths & models,
│                           codexParallel, batchSize, concurrency, timeouts, printCost table, finance,
│                           cached EveryGen account/capabilities
├── jobs.json               last 300 jobs, each with its log (≤ 400 lines)
└── projects/
    └── <project-id>/       id = slug of the name (+ random suffix if taken)
        ├── project.json    the whole Project: book, references, pages, cover, listing, exports, checklist, review
        ├── refs/           ref_<id>.<ext>: uploaded or Codex-generated style references
        ├── pages/
        │   ├── <pageId>-<stamp>.png       processed 300 DPI line art (one file per version)
        │   └── raw/<pageId>-<stamp>.<ext> original image from the generator / upload
        ├── cover/
        │   ├── raw-<stamp>.<ext>          original AI cover art
        │   └── front-<stamp>[-safe].jpg   processed front panel (trim + bleed, 300 DPI)
        └── exports/
            ├── interior-<trim>-<N>p[-bleed].pdf
            └── cover-<trim>-<N>p-spine<W>in.pdf
```

Notes:

- `config.json` is read on every `getConfig()` call and merged over `DEFAULT_CONFIG` (in `store.ts`). The nested `printCost` and `finance` objects are merged too, so old config files pick up new keys.
- `project.json` is written atomically: a temp file, then a rename (`writeJsonAtomic`). Every change goes through `mutateProject(id, fn)`, which chains a promise per project so API requests and jobs never overwrite each other's changes.
- `readProject()` migrates older projects on the fly (age badge, count badge, captions flag and so on).
- Image versions are **never garbage-collected**. Regenerating a page adds a file and deleting a page doesn't remove its images. Codex also keeps its own copy under `CODEX_HOME/generated_images/`.
- Files are served to the UI through `GET /api/projects/:id/file/*`, guarded by `insideProject()`. With `?w=` the route returns a cached WebP thumbnail.

## Key types

All in `server/types.ts` and shared with the UI through `web/src/api.ts`:

- `Project`: `book: BookSettings`, `references: Reference[]`, `pages: Page[]`, `cover: CoverSettings`, `listing: Listing`, `exports: ExportRecord[]`, `checklist`, `review`.
- `Page`: `prompt` (English scene), `caption`, `status`, `image` (active version), `versions: PageVersion[]`, `widthPx`/`heightPx`.
- `PageVersion`: `file`, `raw`, `source` (`codex` | `everygen` | `upload`), `model`, `credits`, `safe` (cover fitted to the safe area).
- `Job`: `kind`, `status`, `projectId`, `pageIds`, `params`, `log`, `result`, `costUsd` (Claude's reported cost), `budgetCredits`.
- `AppConfig`: see `DEFAULT_CONFIG` in `store.ts` for the defaults.
