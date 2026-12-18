# ColorForge: notes for Claude

Local platform (Node + React) that generates coloring books and publishes them on Amazon KDP. See README.md and docs/developer/.

## Project decisions

- **Languages:**
  - **Code, comments, identifiers, docs in the repo: English.** The repo is public.
  - **UI is bilingual (English / Portuguese).** Every user-facing string is English source wrapped in `t()` (`server/i18n.ts`, `web/src/i18n.ts`), with the Portuguese translation keyed by the exact English text in `server/i18n/pt-*.ts` / `web/src/i18n/pt-*.ts`. When you add or change a UI string, update the Portuguese entry too. Server code calls `t()` at use time (the language can change at runtime); never in module-level constants.
  - The language lives in `data/config.json` (`language: 'en' | 'pt'`) and is mirrored in localStorage; job logs and API errors follow it. Text Claude writes *for the user* (explanations, "why", review notes) is requested in `uiLanguageName()`.
  - The in-app KDP guide is `docs/en/*.md` and `docs/pt/*.md`, same file names in both.
- **Sold only on amazon.com (US):** all *book* content (image prompts, captions, extra pages, cover, listing) is **English** and is never wrapped in `t()`. `book.language` is always `'en'`.
- **Default image generator = Codex** (`server/codex.ts`). Runs `codex exec --json --ephemeral -s read-only -c approval_policy="never" -i <refs>` with the full `codex.exe` from the Microsoft Store Codex app, found via `Get-AppxPackage OpenAI.Codex`. `~/.codex/.sandbox-bin/codex.exe` does NOT work: it lacks `codex-code-mode-host.exe`. The PNG lands in `~/.codex/generated_images/<thread_id>/`; the thread_id comes from the `thread.started` event. One page per call, `codexParallel` in parallel (~40–50 s per image, ~1086×1448 px, upscaled to 300 DPI).
  - **Multiple accounts:** `codexAccounts()` uses `~/.codex` first, then the accounts Orca stores in `%APPDATA%/orca/codex-accounts/*/home` (each one is a `CODEX_HOME`, deduplicated by `account_id`). When an account hits "usage limit", it is marked until the "try again at…" time and the image is retried on the next account.
- **EveryGen AI (alternative, `imageProvider: 'everygen'`) only has a remote MCP with OAuth** (`https://everygen-ai.com/api/mcp`, server `everygen`, user scope). No REST/API key. The app server drives EveryGen by spawning `claude -p --output-format stream-json` with `--allowedTools mcp__everygen,Read,Bash(sleep:*)` (see `server/claude.ts`, `server/jobs.ts`).
  - EveryGen flow: `everygen_get_capabilities` → `everygen_prepare_creation` (quote, 10 min) → `everygen_generate_image` → `everygen_get_task` (polling) → URLs.
  - "Approve the quote" happens in the UI. The prompt tells Claude the spend is already approved up to `maxCreditsPerImage`.
- Text-only tasks run with `--strict-mcp-config` (no MCP, faster).
- **Intellectual property:** `server/ip-safety.ts` has `IP_RULES` (injected into every Claude prompt), `IP_IMAGE_EN` (in the image prompt) and the `scanProject` scan (pre-check). Don't use "zentangle" in prompts or metadata (trademark).
- **Drawing counts:** never trust the number the AI wrote. `server/counts.ts` (`syncProjectCounts`, called on every `mutateProject`) rewrites "49 original … scenes", "| 30 Single-Sided Pages" etc. in the subtitle, back cover and listing to `drawingCount(p)` (finished drawings that go into the PDF). Measurements like "8.5 x 11 inch pages" are excluded. The cover has an "N COLORING PAGES" badge in the bottom-right corner (`cover.countBadge`, on by default), and the art prompt asks for that corner to stay clear.
- **Age never in the title:** it goes in the subtitle and the "AGES x-y" cover badge (`book.ageRange`, `cover.ageBadge`; drawn in `buildCover`).
- **Drawing captions are off by default** (`book.extras.captions`); the PDF only prints them when explicitly `true`.
- **Cover:** AI art goes through `processCover(..., FRONT_ART_INSET)`, which fits the art inside the safe area and fills the bleed with a blurred mirror. Never go back to filling the bleed with the full art: KDP trims the title/characters.
- **PDF fonts:** Poppins (OFL) embedded via `@pdf-lib/fontkit` (`server/fonts/`). Don't use `StandardFonts` (the KDP Previewer flags "fonts not embedded").
- **Book idea suggestions** (`suggestBookPrompt`): the chosen style drives the niche (`StylePreset.niche`, `titleKeyword`); no "cute baby animals" by default.
- KDP rules are centralized in `server/kdp.ts` (including `suggestPrice`/`bookSuggestedPrice`). Print costs are editable in `data/config.json`.
- Future categories (activities, journals) are added as new `CategoryDef` entries in `server/categories.ts`, reusing the pipeline.

## Commands

- `npm run dev`: API :5178 + Vite :5177
- `npm run typecheck`: TS for server and web
- `npx tsx scripts/smoke-pdf.ts`: generates test PDFs (point `COLORFORGE_DATA` to a temp folder)

## Care

- `data/` holds the user's real projects (gitignored): never delete it, never commit it, never copy its content into docs.
- Editing `server/*.ts` while `npm run dev` runs restarts the API and kills running/queued jobs: check `GET /api/jobs` first.
- When changing the PDF layout, run the smoke test and render pages to check visually.
