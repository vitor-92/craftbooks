# Jobs and HTTP API

## The job queue (`server/jobs.ts`)

Anything slow (Claude, Codex, EveryGen) runs as a **job** in an in-process queue. HTTP routes only enqueue the work and return right away. The UI polls `GET /api/jobs` and reloads the project when a job's status or log changes.

### Job kinds

| `JobKind` | Started by | What it does |
|---|---|---|
| `analyze-refs` | References tab → *Analyze style with Claude* | Claude reads `refs/*` → `book.styleNotes` |
| `generate-refs` | References tab → *Generate with Codex* (`count` 1–5) | Codex makes style references from `REFERENCE_SHOTS`, using only user-uploaded refs as input → `references[]` with `generated: 'codex'` |
| `plan-pages` | Pages tab → *Add pages* (`count` 1–80, `hint`, `thenGenerate`) | Claude plans new pages → `pages[]` as `draft`. Sets `cover.prompt` if empty and raises `targetPages` if needed. With `thenGenerate`, it calls `enqueuePageGeneration`. |
| `generate-pages` | Pages tab → *Generate pending* / *Generate selected* (or `plan-pages`) | one **batch** of `pageIds` through Codex (`codexGenerate`) or EveryGen (`everygenGenerate`), each image saved as it finishes |
| `cover-auto` | Cover tab → *Fill cover* (`thenGenerate`) | Claude looks at the drawings and writes the cover prompt, back text and colors. With `thenGenerate`, it enqueues `generate-cover`. |
| `generate-cover` | Cover tab → *Generate cover* | front art through Codex or EveryGen, then `processCover(..., FRONT_ART_INSET)` |
| `listing` | Listing tab → *Create with Claude* / *Rewrite with Claude* | Claude writes `project.listing` using the real page count and suggested price |
| `account` | `POST /api/account/refresh` with EveryGen active | EveryGen account, models and a one-image quote (no generation) → `config.account` / `config.capabilities` |
| `quote` | (not enqueued by any route today) | alias of `account` |

Handlers live in the `HANDLERS` record, keyed by kind, as `(job, log, signal) => Promise<result>`.

### Lifecycle

```mermaid
stateDiagram-v2
  [*] --> queued: enqueue()
  queued --> running: pump() picks it (while a concurrency slot is free)
  queued --> cancelled: cancelJob()
  running --> done: handler resolved
  running --> error: handler threw
  running --> cancelled: cancelJob() → AbortController.abort()
  queued --> error: server restarted
  running --> error: server restarted
```

- **`enqueue(kind, label, extra)`** creates `{ id: job_<hex>, status: 'queued', log: [] }`, persists it, and schedules `pump()`.
- **`pump()`** starts queued jobs in FIFO order while `running < max(1, config.concurrency)` (default **1**: one job at a time across all projects).
- **`run(job)`** sets `running` and `startedAt`, creates an `AbortController` and calls the handler with:
  - `log(s)`: appends `HH:MM:SS  s` (at most 400 lines kept) and calls `persistSoon()`;
  - `signal`: passed down to `runClaude` / `runCodexImage`, which kill their child process on abort.

  When the handler finishes: `done` (or `cancelled` if aborted) with `result`. If it throws: `error` with `error`. In both cases `finishedAt` is set and the job is persisted.
- **`resetPages(job, error)`**: when a `generate-pages` / `generate-cover` job fails or a queued one is cancelled, pages or cover still marked `queued` / `generating` are moved to `error`, so the UI doesn't show them as busy forever.
- **`enqueuePageGeneration(projectId, name, ids)`** marks the pages `queued` and splits them into jobs of `config.batchSize` (default 6), each with `budgetCredits = maxCreditsPerImage × batch` (used by EveryGen only).
- **Inside a `generate-pages` job:** all pages in the batch are set to `generating`. Codex then runs `codexParallel` workers. Each result goes through `onResult` → `savePageImage` (raw + `processLineArt` + a new version, status `done`), or `setPageError`. If **no** image in the batch succeeded, the job ends with an error.
- `job.costUsd` is the Claude cost reported by the CLI. It is shown in the Queue view.

### Persistence

- All jobs live in memory (`jobs` array) and are mirrored to **`data/jobs.json`** with `writeJsonAtomic`. Only the **last 300** are kept.
- `persist()` runs on every status change. Log lines are batched through `persistSoon()` (debounced 800 ms).
- `GET /api/jobs` returns the list newest first, optionally filtered by `projectId`.

### Server restarts

There's no job resumption. When the server starts, `loadJobs()` marks every job that was `queued` or `running` as **`error`** with "interrupted (server restarted)". The Codex/Claude child processes from the old server are not tracked anymore.

In development **any edit to a file under `server/`** restarts `tsx watch` and kills running jobs. Before editing server code while generating:

1. check `GET /api/jobs` (or the Queue view) for `running` / `queued` jobs;
2. wait for them to finish, or accept that they'll be lost;
3. after the restart, **requeue** the work from the UI (for example *Generate pending* on the Pages tab).

> Known gap: `loadJobs()` doesn't call `resetPages()`, so pages that were `queued`/`generating` when the server stopped keep that status after the restart. The UI treats such pages as busy. Moving them back to `draft` (`PATCH .../pages/:pageId { status: 'draft' }`), or picking an existing version, frees them.
>
> The same happens when you **cancel a running `generate-pages` job after at least one image in the batch succeeded**. The handler returns normally, so `resetPages()` isn't called, and the pages the workers hadn't reached yet stay `generating`.

---

## HTTP API (`server/index.ts`)

- Base URL: `http://127.0.0.1:5178` (in dev, the UI calls it through the Vite proxy on :5177).
- JSON in and out (`express.json`, 5 MB limit). Uploads are `multipart/form-data` (multer, in memory, 40 MB per file).
- Errors: `{ "error": "<message in the UI language>" }` with the error's `status` (400/404/502) or 500.
- `:id` is a project id (`safeId`: `[a-z0-9][a-z0-9_-]{0,80}`). File paths are confined to the project folder by `insideProject()`.
- No authentication. The server listens on localhost only.
- The typed client for every route is `web/src/api.ts`.

### App and config

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/meta` | Static and app data for the UI: `provider`, Codex status and accounts (cached 5 min), `language` and `languages`, `categories` / `trims` / `styles` (labels translated with `t()`), KDP limits, resolved Claude command, cached EveryGen account and capabilities |
| GET | `/api/config` | Full `AppConfig` (`data/config.json` merged over the defaults) |
| PUT | `/api/config` | Patch the config (`account` / `capabilities` in the body are ignored). Also resets the server's language cache. |
| POST | `/api/account/refresh` | Codex: forces a fresh `codex login status` and returns `{provider:'codex', ok, exe, message, accounts}`. EveryGen: enqueues an `account` job and returns it. |
| POST | `/api/suggest-book` | **Sync** Claude call (≤ 2 attempts). Body `{audience, style, trim, pages, hint?, ageRange?, avoid[]}` → `{theme, name, subtitle, why}`. Avoids existing projects and protected terms. |

### Projects

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/projects` | Project list summaries (id, name, title, theme, audience, style, page/done/approved counts, cover thumbnail URL, exported flag), most recently updated first |
| POST | `/api/projects` | Create `{name, category?, theme?}` → `Project` (folder `refs/`, `pages/raw/`, `cover/`, `exports/`) |
| GET | `/api/projects/:id` | Full `Project` |
| PATCH | `/api/projects/:id` | Partial update: `name`, `book` (deep-merges `extras`; `language` forced to `'en'`; changing the audience updates an age range that was still the default), `cover` (whitelisted fields only), `listing`, `checklist`, `review` (`{item: {sig}}` marks reviewed, a falsy value clears it) |
| DELETE | `/api/projects/:id` | Delete the project folder (irreversible) |
| POST | `/api/projects/:id/duplicate` | New project `{name?, theme?}` with the same book settings, references, cover colors and price, **without pages**. Meant for the next book in a series. |
| POST | `/api/projects/:id/open-folder` | Open the project folder in Explorer / Finder / xdg-open |
| GET | `/api/projects/:id/summary` | KDP pre-check: `pageCount`, `drawings`, `trim`, `spineIn`, cover size, `gutterIn`, current `pdfSig`, `royalty`, `suggested` price, `growth` (price simulation for 20–60 drawings), `issues[]` (error/warn/ok), `ip[]` hits, and `earnings` (current and suggested price after taxes and exchange) |
| GET | `/api/projects/:id/file/*path` | Serve a project file. `?w=<px>` returns a WebP thumbnail (≤ 1200 px, cached as immutable). `?download=1` sends it as an attachment. |

### References

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/projects/:id/references` | Upload up to 20 images (field `files`) into `refs/` |
| PATCH | `/api/projects/:id/references/:refId` | Set `{note}` (shown to Claude during analysis) |
| DELETE | `/api/projects/:id/references/:refId` | Remove the reference and its file |

### Pages

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/projects/:id/pages` | Add pages by hand: `{pages: [{prompt, caption?}]}` or a single `{prompt, caption?}` → `draft` |
| PATCH | `/api/projects/:id/pages/:pageId` | Edit `prompt` / `caption`; set `status` to `approved`, `done` or `draft` (approved/done need an image); switch the active version with `image: <version file>` |
| POST | `/api/projects/:id/pages/bulk` | `{action, ids}` with `action` = `delete`, `approve`, `unapprove` or `reorder` (`ids` in the new order; pages not listed go at the end) |
| POST | `/api/projects/:id/pages/:pageId/upload` | Upload your own image (field `file`). It's processed like generated art and gets `source: 'upload'` (no credits used). |
| GET | `/api/projects/:id/pages/:pageId/prompt` | The final image prompt (`composeImagePrompt`) for that page |
| POST | `/api/projects/:id/pages/:pageId/rewrite` | **Sync** Claude call. `{change}` (empty = a brand-new scene) → `{prompt, caption, warning?}`. **Not saved**: the UI shows it for the user to accept. |

### Cover

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/projects/:id/cover/upload` | Upload your own front art (field `file`), cropped to fill trim + bleed |
| POST | `/api/projects/:id/cover/refit` | Re-fit an AI version (`{file?}`, default the active one) into the safe area from its raw file. Creates a new `-safe` version. |
| POST | `/api/projects/:id/cover/version` | Make `{file}` the active cover version |
| GET | `/api/projects/:id/cover/prompt` | The final cover image prompt (`composeCoverPrompt`) |

### Export

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/projects/:id/export` | **Sync**. `{kind: 'interior' \| 'cover'}` → `{file, pageCount, warnings}`. Writes the PDF into `exports/` and records an `ExportRecord` with a content signature (the last 20 are kept). |

### Jobs

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/jobs` | All jobs newest first. `?projectId=` filters. |
| POST | `/api/projects/:id/jobs` | Enqueue `{kind, ...}`. Kinds: `cover-auto {thenGenerate}`, `generate-refs {count}`, `analyze-refs`, `plan-pages {count, hint, thenGenerate}`, `listing`, `generate-cover`, `generate-pages {pageIds[]}`. Returns the created jobs (several for a page list larger than `batchSize`). |
| POST | `/api/jobs/:jobId/cancel` | Cancel: a queued job becomes `cancelled`, and a running one is aborted (its child process is killed) |

### In-app guide

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/docs` | `[{slug, title}]` of `docs/<ui-lang>/*.md`, sorted by file name. The title is the first `# heading`. |
| GET | `/api/docs/:slug` | `{slug, html}`: Markdown rendered with `marked`, from the UI language folder, falling back to `docs/en/` |

### Static UI

If `web/dist` exists (after `npm run build`), the server also serves it, and any non-`/api` path falls back to `index.html`. This is how `npm start` / `ColorForge.cmd` work without Vite.
