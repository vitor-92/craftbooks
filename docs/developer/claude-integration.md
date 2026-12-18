# Claude Code integration

Every text and vision task goes through the **Claude Code CLI** (`claude`), run headless with the user's own login. That covers suggesting a book, analyzing references, planning pages, rewriting a page, filling the cover, writing the listing and, optionally, driving EveryGen. ColorForge never calls the Anthropic API directly and needs no API key. The bridge is `server/claude.ts`.

## Finding the executable: `resolveClaude()`

- If `config.claudePath` isn't `'claude'`, that path is used. A `.cmd`/`.bat` path runs through a shell.
- Otherwise the server searches `PATH`:
  - Windows: a native `claude.exe` first. Next, if a `claude.cmd` npm shim is found, the real binary next to it (`node_modules/@anthropic-ai/claude-code/bin/claude.exe`), so it can avoid `shell: true`.
  - Elsewhere: `claude`.
- Fallback: `claude` through a shell on Windows.

The result is cached, and `/api/meta` exposes it as `claude: { cmd, shell }` for the Config page.

## Spawning: `runClaude(opts)`

```
claude -p --output-format stream-json --verbose --model <opts.model ?? config.claudeModel>
       [--allowedTools <a,b,c>] [--strict-mcp-config] [--add-dir <dir> ...]
```

| Option | Effect |
|---|---|
| `prompt` | written to **stdin**, then stdin is closed |
| `cwd` | working directory, usually the project folder, so prompts can say "read `refs/x.png`" or "read `pages/y.png`" with relative paths |
| `model` | default `config.claudeModel` (`sonnet`). EveryGen runs use `config.claudeAgentModel`. |
| `allowedTools` | tools pre-approved for this headless run. Text-only tasks pass none, so a tool call can't succeed. |
| `useMcp` | `false` (default) adds **`--strict-mcp-config`**: with no `--mcp-config` given, **no MCP servers load at all**, which makes start-up fast. `true` loads the user's MCP servers (needed for EveryGen). |
| `requireMcp` | name of an MCP server that must be `connected` at init, or the run fails fast |
| `addDirs` | extra readable directories (`--add-dir`) |
| `timeoutMs` | default `config.timeoutMinutes` (20 min). The process is killed on timeout. |
| `signal` | an `AbortSignal` that kills the process (job cancel) |
| `onLog` | receives one-line summaries for the job log |

Environment: the server's own, plus:

- `ENABLE_CLAUDEAI_MCP_SERVERS=false`: the claude.ai connectors aren't needed here and slow down start-up;
- `MCP_TIMEOUT=60000`.

### stream-json events

stdout is JSONL. `handleEvent()` handles:

| Event | Handling |
|---|---|
| `system` / `init` | logs `▶ Claude started (<model>) — MCP name:status…`. With `requireMcp`, a missing server, `needs-auth` or a status other than `connected` sets a fatal error with fix-it instructions and kills the child. |
| `assistant` | `tool_use` blocks are logged as `🔧 <tool> <input>` (with the `mcp__server__` prefix removed). `text` blocks are collected and logged as `💬`. |
| `user` | `tool_result` blocks with `is_error` are logged as `⚠`. |
| `result` | the final answer: `{ text: result, costUsd: total_cost_usd, isError: is_error, durationMs }` |

When the process exits: a fatal error rejects, a `result` resolves, and otherwise the call rejects with the exit code and the end of stderr. `costUsd` is copied onto `job.costUsd` and shown in the queue.

## Getting structured output: `extractJson()`

Every prompt ends with "Reply ONLY with a ```json block". `extractJson<T>(text)`:

1. tries every fenced ```` ```json ```` / ```` ``` ```` block, **last first**;
2. otherwise scans backwards from the last `}` for a balanced `{…}` and parses it;
3. otherwise throws `Claude's reply has no valid JSON: …`.

Callers then validate field by field (`String(x ?? '')`, `.slice(0, 7)` for keywords, `hexOr()` for colors and so on). They never trust the shape of the reply.

## Which tasks use Claude

| Caller | Prompt | Tools | MCP | Model | Writes |
|---|---|---|---|---|---|
| `POST /api/suggest-book` (sync, ≤ 2 attempts, 3 min) | `suggestBookPrompt` | none | strict | `claudeModel` | returned to the UI (nothing saved) |
| `POST .../pages/:pageId/rewrite` (sync, ≤ 2 attempts, 3 min) | `rewritePagePrompt` | none | strict | `claudeModel` | returned to the UI to accept |
| job `analyze-refs` | `analyzeRefsPrompt` | `Read` | strict | `claudeModel` | `book.styleNotes` |
| job `plan-pages` (10 min) | `planPagesPrompt` | none | strict | `claudeModel` | new `pages`, maybe `cover.prompt`, `targetPages` |
| job `cover-auto` | `coverAutoPrompt` | `Read` | strict | `claudeModel` | `cover.prompt`, `backText`, `backColor`, `textColor`, `badgeColor` |
| job `listing` | `listingPrompt` | none | strict | `claudeModel` | `project.listing` |
| job `account` / `quote` | `accountPrompt` | `mcp__everygen`, `Read`, `Bash(sleep:*)` | user MCP + `requireMcp` | `claudeAgentModel` | `config.account`, `config.capabilities` |
| jobs `generate-pages` / `generate-cover` with EveryGen | `generatePrompt` | same | same | `claudeAgentModel` | images (see [image-generation.md](image-generation.md)) |

The two sync routes retry once if the answer contains a protected term (`scanText(...).level === 'error'`). `suggest-book` also adds the rejected idea to the `avoid` list. If the second rewrite is still flagged, it is returned with a `warning`. `suggest-book` also removes any trailing "for Kids Ages 4-8" from the suggested title with a regex, as a backstop for the "age never in the title" rule.

## The prompt catalog (`server/prompts.ts`)

All prompts are English. **Book content** (image prompts, captions, titles, listing, back text) is always English for amazon.com. Fields meant for **the user to read** (`notes`, `why`, `subjects`, `warnings`, EveryGen error reasons) are requested in the UI language through `uiLanguageName()` from `server/i18n.ts` ("English" or "Brazilian Portuguese").

### Image prompts (sent to Codex / EveryGen)

- **`composeImagePrompt(p, page)`**: the final prompt for one interior page, built by joining sentences (`sentences()` removes doubled periods):
  1. `page.prompt` (the scene);
  2. the style preset's `prompt` (`styles.ts`);
  3. `Style reference: <book.styleNotes>`, if any;
  4. `Audience: <AUDIENCE_EN[audience]>`;
  5. `COLORING_BASE`: black-and-white page, crisp outlines on white, no shading, no gray, no color, no hatching, closed shapes, no text, no watermark, no border, centered with margin;
  6. `IP_IMAGE_EN`: everything original, nothing resembling existing characters, brands or people.

  The jobs append `Aspect ratio: …`. `GET .../pages/:pageId/prompt` shows the full prompt in the UI.
- **`composeCoverPrompt(p)`**: `cover.prompt` (or a default built from the theme), with any "no text" phrases removed, plus: vibrant full color, readable at thumbnail size. Then:
  - with finished drawings (`hasInteriorArt`): "same characters as the interior pages, but polished full color";
  - title handling: if `cover.overlayTitle` is on, keep the top third calm and render **no text** (the PDF draws the title). Otherwise render **only** the exact title as typography, with no subtitle or age;
  - keep the **top-right ~18%** clear when the age badge is on, and the **bottom-right ~22%** clear when the count badge is on;
  - `IP_IMAGE_EN`, and a composition rule: title and characters at least 8% from every edge.
- **`referencePrompt(p, i)`**: `composeImagePrompt` with one of the five `REFERENCE_SHOTS`, plus "this image is a style reference for the whole book".

### Claude prompts

| Function | Role given to Claude | Output JSON |
|---|---|---|
| `suggestBookPrompt(input)` | niche expert for amazon.com. The chosen **style defines the niche** (`StylePreset.niche`, `titleKeyword`). Prefers evergreen themes over holidays, avoids the user's existing books and rejected ideas, doesn't default to "cute/baby" | `{ theme, name, subtitle, why }` |
| `analyzeRefsPrompt(p)` | art director. Reads `refs/*` with `Read` and describes the shared style in generic terms, never naming characters | `{ styleNotes, suggestedPreset, subjects[], warnings[] }` (only `styleNotes` is saved) |
| `planPagesPrompt(p, count, hint)` | coloring-book editor. N new pages that don't repeat existing ones, one clear scene each, no colors, no text | `{ pages: [{prompt, caption}], coverPrompt }` |
| `rewritePagePrompt(p, page, change)` | editor. Applies the author's change, or invents a new scene that's different from the other pages | `{ prompt, caption }` |
| `coverAutoPrompt(p, files, coverFile, pageCount)` | cover art director. Reads up to 6 drawings (and the current cover art) and writes the front-art prompt (same characters), back text (≤ 75 words, bullets, **exact** drawing count) and hex colors | `{ prompt, backText, backColor, textColor, badgeColor, notes }` |
| `listingPrompt(p, pageCount, price)` | KDP SEO expert, US English. Title without age; age goes in the subtitle and `readingAge`. Title + subtitle under 200 characters. Only KDP-allowed HTML tags. 7 keywords ≤ 50 characters each. 3 category paths | `{ title, subtitle, description, keywords[7], categories[3], readingAge, price, notes }` |
| `accountPrompt(cfg)` | EveryGen operator. Account, capabilities and one quote, **no generation** | `{ credits, plan, imageModels[], recommendedModel, creditsPerImage, paramHints, importFileHint }` |
| `generatePrompt(cfg, p, items, {budget, kind})` | EveryGen operator. Spend already approved up to the budget | `{ results[], referenceAssets[], creditsRemaining }` |

`everygenRules(cfg)` is the shared preamble for the two EveryGen prompts: the tool names, the fact that nobody can answer questions during the run, that the budget is pre-approved, the 4-step flow, and "return URLs, don't download".

## Intellectual-property safety (`server/ip-safety.ts`)

KDP holds the publisher liable for copyright, trademark and publicity-right infringement, and AI-generated content is no exception. ColorForge prevents problems in three layers:

1. **`IP_RULES`**, injected into **every Claude prompt** that produces book content: only original, generic content. No third-party characters, brands or catchphrases, no "in the style of", fan art or lookalike descriptions. "Public domain" is **not** safe (Pooh, Steamboat Willie Mickey and Peter Rabbit still have active trademarks). Holidays only with generic figures (no Rudolph, Frosty, Grinch or Elf on the Shelf). No real people, sports leagues, car brands or living artists. No product brands in texts or keywords (Crayola, Sharpie, **"Zentangle"**: use "tangle patterns", "Kindle", "Amazon"). Honest metadata (no "best seller", "#1", "free", prices). When in doubt, pick something clearly original.
2. **`IP_IMAGE_EN`**, appended to **every image prompt**: "All characters and designs are 100% original; must not resemble any existing copyrighted or trademarked character, mascot, brand, logo or real person".
3. **The scanner:**
   - `TERMS` is a regex list. Each term matches on word boundaries, and a space in the term also matches a hyphen or no gap. Three kinds:
     - `character` (franchises and characters, e.g. disney, pokemon, bluey, labubu, grinch…) → level **`error`**;
     - `brand` (crayola, zentangle, lego, nfl, ferrari, nike…) → **`error`**;
     - `metadata` (best seller, #1, free, discount, kindle, amazon…) → **`warn`**, checked **only** when `{ metadata: true }` (titles, subtitles, keywords).
   - `scanText(text, where, { metadata, area })` returns `IpHit[]`: `term`, translated `kind` and `where` for display, a stable `area` id (`book`, `theme`, `style`, `listing`, `keywords`, `description`, `cover`, `page`) for filtering in code, and `level`.
   - `scanProject(p)` scans the book title and subtitle, theme, style notes, listing title and subtitle, keywords, description, cover prompt and back text, and every page prompt and caption, without duplicate term/place pairs.
   - It's used in `summary()` (the KDP pre-check shown in the UI), after `plan-pages` / `cover-auto` / `listing` (findings are logged), and in the two sync routes (retry).

The scanner is a list of known risks, not a guarantee. Add new terms to `TERMS` when you hear of KDP takedowns. **Never** use "zentangle" in prompts or metadata.

## Other rules enforced around Claude

- **The age never goes in the title.** It goes in the subtitle, in `listing.readingAge` and in the cover's AGES badge (`book.ageRange`, `cover.ageBadge`). Prompts say this, and `suggest-book` also strips a trailing age with a regex.
- **Counts are never trusted.** Whatever number of drawings Claude writes, `syncProjectCounts()` (in every `mutateProject`) rewrites "N coloring pages / designs / scenes…" in the subtitle, back text, listing subtitle and description to `drawingCount(p)`. The regex skips prices, ranges like 4-8, years and measurements such as `8.5 x 11 inch`.
- **Cover colors are fixed after Claude.** `hexOr()` validates the hex, `readableOn()` forces WCAG 4.5:1 text contrast on `backColor` (falling back to near-black or white), and `badgeSafe()` darkens the badge until white text reaches 3:1.
