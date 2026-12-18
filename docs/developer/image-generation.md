# Image generation

ColorForge has two image providers, chosen with `config.imageProvider` (Config page → Image generator):

| Provider | Value | How it's reached | Cost model |
|---|---|---|---|
| **Codex** (default) | `'codex'` | `codex exec` child process (`server/codex.ts`) | included in a ChatGPT subscription, subject to its usage limits |
| **EveryGen AI** | `'everygen'` | `claude -p` driving the EveryGen **MCP** server (`server/claude.ts`, `server/jobs.ts`) | EveryGen credits |

Both providers feed the same post-processing (`server/images.ts`) and the same storage (`PageVersion` in `project.json`).

Image jobs (see [jobs-and-api.md](jobs-and-api.md)):

- `generate-pages`: a batch of pages, through `codexGenerate()` or `everygenGenerate()`;
- `generate-cover`: the front cover art;
- `generate-refs`: 1–5 style reference images (Codex only).

---

## Codex provider

### Finding `codex.exe`: `resolveCodex()`

1. If `config.codexPath` is set and isn't `'auto'`, it is used as is.
2. On Windows, the server runs:
   ```powershell
   (Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation
   ```
   and uses `<InstallLocation>\app\resources\codex.exe`. This is the **full** Codex binary shipped inside the Microsoft Store app.
3. Otherwise it searches `PATH` for `codex.exe` / `codex.cmd` (Windows) or `codex`.

The result is cached for the life of the process.

> **Why the Store app binary?** The image tool needs a helper (`codex-code-mode-host.exe`) that only ships with the full app. The lightweight copy at `%USERPROFILE%\.codex\.sandbox-bin\codex.exe` doesn't have it and **can't generate images**.

`codexStatus()` runs `codex login status` and lists the accounts. `/api/meta` caches the result for 5 minutes, and `POST /api/account/refresh` forces a new check.

### The `exec` call: `runCodexOnce()`

Each image is one process:

```
codex exec --json --skip-git-repo-check --ephemeral -s read-only -c approval_policy="never" \
  -C <projectDir> [-m <config.codexModel>] [-i <ref1> -i <ref2> ...] -
```

| Flag | Purpose |
|---|---|
| `--json` | JSONL events on stdout, parsed line by line |
| `--skip-git-repo-check` | the project folder isn't a git repo |
| `--ephemeral` | don't keep the session |
| `-s read-only` | sandbox: the agent can't write files or run anything harmful |
| `-c approval_policy="never"` | never block waiting for approval (nobody is there to answer) |
| `-C <dir>` | working directory: the project folder |
| `-m` | optional model override (`config.codexModel`, empty means the Codex default) |
| `-i <file>` | reference images attached to the prompt (up to 3) |
| `-` | prompt read from **stdin** |

The environment is the server's own plus `CODEX_HOME=<account home>` (see accounts below).

The prompt on stdin wraps the image prompt:

```
[<imagesNote>]          ← only when -i images are attached
Call your built-in image_gen tool exactly ONCE to create this image. Do not run shell commands,
do not read or write files, do not ask questions.

IMAGE PROMPT:
<prompt> Aspect ratio: portrait 3:4 (taller than wide).

When the image is generated, reply with only: DONE
```

`imagesNote` defaults to "STYLE REFERENCES ONLY … Do not copy their subject or characters". For the cover, when finished drawings exist, the note says they are **character references** and that the cover must be full color, not line art. The aspect ratio comes from `pageAspect(trim)` in `kdp.ts`: the closest of 1:1, 4:5, 3:4, 2:3 and 9:16 to the trim's width/height ratio. `ratioWords()` in `jobs.ts` turns it into words.

### Events and where the PNG lands

The stdout parser looks at:

| Event | Use |
|---|---|
| `thread.started` | **`thread_id`**: the key to find the output |
| `item.completed` / `agent_message` | last message, logged with 💬 (hidden in page logs) |
| `item.started` / `command_execution` | logged with 🔧 (it shouldn't happen) |
| `item.completed` / `error` | logged with ⚠ |
| `turn.failed`, `error` | error message, checked for usage limits |

Codex's `image_gen` saves to:

```
<CODEX_HOME>/generated_images/<thread_id>/*.png
```

When the process exits, `newestPng()` picks the newest `.png`/`.jpg`/`.webp` in that folder whose modification time is at most 5 s before the start. It checks the account's home first, then the default home. If a file is found the call succeeds, whatever the exit code. The job then reads the file and copies it into the project: Codex's copy is never deleted.

Codex usually returns about **1086 × 1448 px** for a portrait page. Generation takes roughly **40–50 s per image**.

Timeouts and cancellation: the default timeout is **6 minutes per image**, after which the process is killed. Cancelling the job aborts the `AbortSignal`, which kills the process and rejects with "cancelled".

### Multiple accounts and usage-limit failover

```mermaid
flowchart TD
  A[runCodexImage] --> B["codexAccounts()<br/>default CODEX_HOME first, then Orca homes,<br/>deduplicated by account_id"]
  B --> C{next account<br/>not limited?}
  C -- none left --> F["throw: all N accounts hit the limit,<br/>first one is back at …"]
  C -- yes --> D[runCodexOnce with CODEX_HOME=account home]
  D -- PNG found --> OK[return file]
  D -- "usage limit / rate limit / quota / hit your limit" --> E["limitedUntil[home] = parseRetryAt(msg)<br/>log: account X hit the limit → using Y"]
  E --> C
  D -- other error --> G[throw]
```

- **Account discovery (`codexAccounts()`):** the list starts with the default home (`CODEX_HOME` env var, or `%USERPROFILE%\.codex`). Then, if the **Orca** desktop app is installed, it adds every `%APPDATA%\orca\codex-accounts\<id>\home` that has an `auth.json`. Each home is a separate `CODEX_HOME` with its own ChatGPT login. `readAccount()` decodes `auth.json`: `tokens.account_id`, plus the email (masked as `ab***@…`) and the plan from the `id_token` claims. Accounts are **deduplicated by `account_id`**.
- **Failover (`runCodexImage()`):** accounts are tried in order, skipping any account that is still limited. A limit error is recognized by `isLimitError()`, which matches *usage limit*, *rate limit*, *quota* and *hit your limit*. The account is then marked limited until the time in the message (`parseRetryAt()` parses "try again at Dec 17th, 2026 12:51 AM" and adds 1 minute; without a date it uses 1 hour), and the **same image is retried on the next account**.
- Limits are kept **in memory only**, so a server restart clears them. The Config page shows each account with its plan and "limited until".
- Any other error is thrown right away, without trying other accounts.

### Parallelism

- `codexGenerate()` runs `min(config.codexParallel, 6)` workers (default **3**) that pull pages from the batch. Each finished page is saved as soon as it's ready (`onResult` → `savePageImage`).
- `generate-refs` uses `min(codexParallel, 5)` workers.
- Batches come from `enqueuePageGeneration()`: `batchSize` pages per job (default 6), and the queue runs `concurrency` jobs at a time (default 1). The real number of parallel Codex processes is therefore `concurrency × codexParallel`.
- More parallel images use up a plan's usage limit faster. The Config page hint suggests 2–4.

### References sent to Codex

- **Pages:** the first 3 project references (`refImages()`), whether uploaded or generated.
- **Generate refs:** only **user-uploaded** references (up to 3) guide the style, so earlier generated ones don't converge into copies. Shots rotate through `REFERENCE_SHOTS` (character sheet, full scene, simple page, setting, detailed page), and the numbering continues after the references already generated.
- **Cover:** up to 3 finished drawings (`sampleDrawings()`, approved ones first) as character references. If no drawing is ready, the project references are used instead.

---

## Post-processing

### Interior line art: `processLineArt()`

Called by `savePageImage()` (jobs) and by the manual upload route:

1. `rotate()` (EXIF), `flatten` onto white, `grayscale()`;
2. **resize to fit** the printable box at **300 DPI** (`MIN_DPI`) with Lanczos3, enlarging when needed. The box is `trim − 2 × max(book.safeMargin, 0.375")` on each axis. For 8.5×11 with the default 0.5" margin that is 7.5 × 10 in, i.e. **2250 × 3000 px**, so a ~1086 px Codex image is upscaled about 2×;
3. `linear(1.25, −20)`: pushes light grays to white and darkens the lines;
4. `normalise({ lower: 2, upper: 98 })`;
5. if `book.lineThreshold` is on (the default), `threshold(170)` → pure black and white;
6. PNG, compression 9, density metadata 300.

The original file is kept in `pages/raw/`, and the processed one becomes `pages/<pageId>-<stamp>.png`, a new `PageVersion` that is set as the active `image`.

### Cover art: `processCover()`

The front panel is `trim.w + BLEED` wide and `trim.h + 2 × BLEED` tall, at 300 DPI.

- **AI art** (`generate-cover`, `POST /cover/refit`) is called with `FRONT_ART_INSET`. The **whole** image is scaled to fit inside the inset box (bleed + 0.125" safe area + 0.1" extra on top, right and bottom; 0.25" on the spine side). The leftover band out to the bleed is filled with the art itself, **mirror-extended and blurred** (`extend({extendWith: 'mirror'})`, `blur(45)`, brightness 0.97). Nothing the AI drew (title, characters) can be cut off at trim. The version is marked `safe: true`.
- **User uploads** (`POST /cover/upload`) are cropped to fill the panel (`fit: 'cover'`, `position: 'attention'`), on the assumption that the uploader already respected the safe area.
- **Don't go back to filling the panel with the full art:** KDP's trim cuts off titles and characters at the edges.

`/cover/refit` reprocesses an older version from its raw file. It's useful for covers generated before the safe-area fit existed.

Details on how the PDF uses these images are in [pdf-and-cover.md](pdf-and-cover.md).

---

## EveryGen provider (optional)

EveryGen AI has **no REST API or API key**. It is only available as a **remote MCP server with OAuth**: `https://everygen-ai.com/api/mcp`. ColorForge therefore drives it **through Claude Code**: the server spawns `claude -p`, Claude calls the EveryGen MCP tools, and it reports the resulting URLs back as JSON.

### One-time setup

```bash
claude mcp add --scope user --transport http everygen https://everygen-ai.com/api/mcp
claude            # then type /mcp, pick "everygen", Authenticate (OAuth in the browser)
```

Then pick EveryGen on the Config page. The server name is `config.everygenServer` (default `everygen`).

### How a run works

`runClaude()` is called with:

- `useMcp: true`, so the user's MCP config is loaded (no `--strict-mcp-config`);
- `requireMcp: config.everygenServer`. On the `system/init` event, `claude.ts` checks that server's status. If it is missing, `needs-auth` or anything other than `connected`, the run is killed right away with an actionable message (the `claude mcp add` command, or the `/mcp` → Authenticate steps);
- `allowedTools: ['mcp__everygen', 'Read', 'Bash(sleep:*)']` (`agentTools()`): the EveryGen tools, reading reference files, and `sleep` for polling;
- `model: config.claudeAgentModel` (default `sonnet`).

The prompt (`generatePrompt()` in `prompts.ts`, which starts with `everygenRules()`) tells Claude the flow:

```mermaid
sequenceDiagram
  participant S as ColorForge (jobs.ts)
  participant C as claude -p (agent)
  participant E as EveryGen MCP
  S->>C: generatePrompt(items, budget)
  C->>E: everygen_get_capabilities
  loop each item
    C->>E: everygen_prepare_creation → quote (valid 10 min)
    alt quote ≤ maxCreditsPerImage
      C->>E: everygen_generate_image(quote)
      loop until finished
        C->>E: everygen_get_task
        C->>C: Bash sleep 10
      end
    end
  end
  C-->>S: JSON results (key, status, url, credits, model), referenceAssets, creditsRemaining
  S->>S: download(url) → processLineArt → savePageImage
```

- **Budget approval happens in the UI**, not in Claude. Generating more than 3 pages asks for confirmation and shows `creditsPerImage × N`. Each job gets `budgetCredits = maxCreditsPerImage × batch size`, and the prompt tells Claude the spend is **already approved** up to `maxCreditsPerImage` per image and `budget` in total. Claude must not ask questions and must not go over the budget.
- **References:** the prompt lists each reference with its `everygenAssetId`, if it has one. Claude may import references with `everygen_import_file`, and the returned `referenceAssets` are saved on the `Reference` (`saveRefAssets()`) so later runs don't import them again.
- **Results:** for each `key` (page id, or `cover`), a `done` result with a URL is fetched with `download()` (which refuses files under 1000 bytes) and processed like a Codex image. `creditsRemaining` updates `config.account.credits`.
- **Account check** (`account` job, also reached through `POST /api/account/refresh` when EveryGen is active): `accountPrompt()` calls `everygen_get_account`, `everygen_get_capabilities` and **one** `prepare_creation` quote (no generation), then stores `config.account` and `config.capabilities` (models, `creditsPerImage`). Those capabilities are fed back into later generation prompts as hints.
- `batchSize` matters more here: a whole batch is one Claude session, so bigger batches mean less start-up overhead.
- `job.costUsd` records Claude's own reported cost (`total_cost_usd`). EveryGen credits are recorded per `PageVersion.credits`.

Choosing a model: `config.imageModel` (empty means Claude picks the best for clean black-and-white line art, or for colorful art with typography on the cover).
