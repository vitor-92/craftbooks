# ColorForge

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

*[Leia em português](README.pt-BR.md)*

ColorForge is a local web app that turns a theme into a **print-ready coloring book** for **Amazon KDP (amazon.com)**: it plans the pages, generates the drawings and the cover art with AI, lets you review everything, writes the Amazon listing, and builds the interior and cover PDFs to KDP's specifications.

It runs entirely on your computer (Node + React). It doesn't need an AI API key: it drives the AI tools you're already logged into.

- **Images:** the **Codex** desktop app (OpenAI, with a ChatGPT subscription) draws each page and the cover with its built-in `image_gen` tool, through `codex exec`.
- **Text and vision:** **Claude Code** (the `claude` CLI, with your own login) plans the pages, reads your reference images, fills in the cover, and writes the listing.
- **Optional:** **EveryGen AI**, a credit-based image service reached over MCP, can replace Codex as the image generator.

> Screenshot: *(placeholder: add a screenshot of the project screen here, e.g. `docs/developer/img/screenshot.png`)*

## Features

- **New-book assistant:** Claude suggests a theme, title and subtitle for the chosen audience and style. It avoids themes you already have.
- **Style presets** (Bold & Easy, Kids cartoon, Cozy, Detailed adult, Mandala, Realistic, Anime, Custom). Optional **reference images** can be uploaded or generated, and Claude turns them into style notes.
- **Page planning:** Claude writes one English image prompt per page. You can edit, rewrite or reorder the prompts, or add pages by hand.
- **Image generation:** pages run in parallel in a background queue. If one Codex account hits its usage limit, the next one takes over. The line art is cleaned up and upscaled to 300 DPI.
- **Review:** compare versions, approve pages, and work through a review checklist. A review item becomes unchecked by itself if its content changes later.
- **Cover:** AI art is fitted inside KDP's safe area. The app adds the "AGES x-y" badge, the "N COLORING PAGES" badge, the spine text (80+ pages), back-cover text, sample thumbnails, and a clear barcode area.
- **Listing:** title, subtitle, HTML description, 7 keywords, 3 categories, reading age and a suggested price.
- **KDP checks:** page minimums, spine rules, a check that title + subtitle stay under 200 characters, price minimums, image DPI, and an intellectual-property scan that flags trademarked characters, brands and banned metadata terms.
- **Pricing:** print cost, royalty, a suggested price, and an optional "what reaches your bank account" breakdown (US withholding plus BRL exchange rate).
- **PDFs:** interior (one drawing per right-hand page, blank backs, optional title, copyright, "this book belongs to", color-test and thank-you pages) and a full wrap cover. Fonts are embedded.
- **Bilingual UI:** English and Portuguese (Brazil).

## Requirements

| What | Why |
|---|---|
| **Node.js 22 LTS or newer** (no `engines` field is set; Vite 8 needs at least 20.19) | runs the server, the build and `tsx` |
| **Windows 10/11** | the default image path finds the Codex app through `Get-AppxPackage`. Other OSes can point the Config page at a `codex` binary, but that path is untested. |
| **Codex app from the Microsoft Store**, logged in with a **ChatGPT subscription** | default image generator. The full `codex.exe` inside the app is required. |
| **Claude Code CLI** (`npm i -g @anthropic-ai/claude-code`), logged in | all text and vision tasks |
| *Optional:* an **EveryGen AI** account plus its MCP server added to Claude Code | alternative image generator (uses credits) |
| A **KDP account** | to publish (not needed to use the app) |

## Quick start

```bash
git clone https://github.com/vitor-92/craftbooks.git
cd craftbooks
npm install
npm run dev
```

- UI: <http://localhost:5177> (Vite dev server)
- API: <http://127.0.0.1:5178> (Express; Vite proxies `/api` to it)

**Day-to-day on Windows:** double-click **`ColorForge.cmd`**. It runs `npm install` if `node_modules` is missing, builds the UI if `web/dist` is missing, opens <http://127.0.0.1:5178> and starts the server in production mode (`npm start`). After pulling new code, run `npm run build` once: the script doesn't rebuild a `web/dist` that already exists.

Before the first book, open the app's **Config** page. It shows whether Codex and Claude were found. The in-app guide (**KDP Guide**) explains installation and connections step by step.

## Making a book in 6 steps

1. **Create:** click *New book*. Pick the audience, style, trim size and number of drawings, then type a theme or let Claude suggest one.
2. **References (optional):** upload or generate a few style references, then click *Analyze style with Claude* so Claude writes the style notes.
3. **Pages:** *Add pages* has Claude plan the scenes (and can generate them right away). Generate, redo, edit or upload images, then approve the ones you like.
4. **Cover:** *Fill cover* has Claude look at your drawings and write the cover prompt, back text and colors. Then generate the cover art. Badges and the spine are added automatically.
5. **Listing:** Claude writes the Amazon title, subtitle, description, keywords, categories and price. Fix anything the KDP and intellectual-property checks flag.
6. **Review and export:** work through the review checklist, export the **interior PDF** and **cover PDF**, and upload them to KDP. The publishing checklist and the in-app guide cover the KDP side.

## Languages

- **App UI:** English or Portuguese (Brazil). Switch with the **EN | PT** toggle at the bottom of the sidebar. The choice is saved in `data/config.json` and also applies to job logs and to the explanations Claude writes for you.
- **Books:** always **English**, because books are sold on amazon.com only. Prompts, captions, extra pages, cover text and listing are never translated.

## Project layout

```
server/                Express API (TypeScript, run with tsx)
  index.ts             HTTP routes
  jobs.ts              background job queue (plan, generate, cover, listing, account)
  codex.ts             Codex CLI bridge: image generation, multiple accounts
  claude.ts            Claude Code CLI bridge (stream-json), JSON extraction
  prompts.ts           every prompt sent to Claude and to the image models
  ip-safety.ts         IP rules for prompts and the trademark/metadata scanner
  images.ts            line-art and cover image processing (sharp)
  pdf.ts               interior and cover PDFs (pdf-lib + embedded Poppins)
  kdp.ts               KDP rules: trims, margins, spine, print cost, pricing
  money.ts             taxes and USD→BRL exchange (earnings breakdown)
  counts.ts            keeps "N drawings" in the texts equal to the real count
  categories.ts        book categories (coloring active; activity and journal planned)
  styles.ts            style presets and the base coloring-page prompt
  store.ts             JSON storage, config, per-project write lock
  i18n.ts, i18n/       server-side UI translations
  fonts/               Poppins (OFL)
web/                   React UI (Vite)
  src/views/           screens and project tabs
  src/i18n.ts, i18n/   UI translations
docs/en/, docs/pt/     in-app KDP guide (same file names in each language)
docs/developer/        developer documentation
scripts/smoke-pdf.ts   PDF smoke test
data/                  (gitignored) your projects, images, PDFs, config, job history
ColorForge.cmd         Windows launcher
```

## Documentation

- **Using the app and publishing on KDP:** the in-app guide, also in [`docs/en/`](docs/en/00-start-here.md) (Portuguese: [`docs/pt/`](docs/pt/00-start-here.md)).
- **How it works (developers):** [`docs/developer/`](docs/developer/README.md)
  - [Architecture](docs/developer/architecture.md)
  - [Image generation (Codex and EveryGen)](docs/developer/image-generation.md)
  - [Claude Code integration and prompts](docs/developer/claude-integration.md)
  - [PDFs and cover](docs/developer/pdf-and-cover.md)
  - [Jobs and HTTP API](docs/developer/jobs-and-api.md)
  - [Pricing and money](docs/developer/pricing-and-money.md)
  - [Internationalization](docs/developer/i18n.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)

## Disclaimer

ColorForge is an independent project. It is **not affiliated with, endorsed by, or sponsored by Amazon, Kindle Direct Publishing, OpenAI, Anthropic or EveryGen AI**. All product names are trademarks of their owners.

You are responsible for what you publish. That includes following the KDP content guidelines, **declaring AI-generated content** when KDP asks, and making sure your books don't infringe anyone's copyright, trademark or likeness rights. The built-in IP checks are a safety net, not legal advice. KDP specs, print costs and royalty rates change: check them against KDP's current help pages before you publish. Using Codex, Claude Code or EveryGen is subject to their own terms and plan limits.

## License

MIT. See [LICENSE](LICENSE).
