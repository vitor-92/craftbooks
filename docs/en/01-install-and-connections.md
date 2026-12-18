# Installation and connections

Do this once per computer.

## 1. Prerequisites

- **Node.js 20+** (tested with Node 26)
- **Codex app (OpenAI)**, signed in with your **ChatGPT** account. This is what **draws** the pages and the cover, using its built-in image tool (GPT Image). It runs on your subscription: no API key and no extra credits.
- **Claude Code CLI**: `npm i -g @anthropic-ai/claude-code`. Run `claude` once and log in. It **plans** the pages, analyzes references and writes the listing.

## 2. Check Codex

ColorForge finds the Codex app's `codex.exe` on its own (installed from the Microsoft Store). To check:

- On the dashboard's home screen, the **Connections** card should show *Images (Codex): Logged in using ChatGPT*.
- The bottom of the sidebar shows **● Codex connected**.

If it says "not logged in", open the Codex app and sign in with your ChatGPT account. Then click **Check Codex**.

> Image generation limits depend on your **ChatGPT plan**. If you hit the limit, the page shows a "usage limit" error; just generate it again later. **Settings › Parallel pages** (default 3) controls how many images are generated at the same time.

## 3. Run ColorForge

In the project folder:

```bash
npm install
npm run dev
```

- Dashboard: <http://localhost:5177>
- Local API: `http://127.0.0.1:5178` (only listens on your own computer)

For day-to-day use, double-click `ColorForge.cmd`. It builds the app the first time and opens <http://127.0.0.1:5178>.

## Where files live

```
data/
  config.json              settings (image generator, models, KDP costs)
  jobs.json                queue history
  projects/<book>/
    project.json           everything about the book
    refs/                  reference images
    pages/                 processed pages (300 DPI, B&W)
    pages/raw/             original generated images
    cover/                 cover art
    exports/               PDFs for KDP
```

Back up the `data/` folder. It is not tracked by git.

## Common problems

| Symptom | Likely cause | Fix |
|---|---|---|
| "Codex not found" | Codex app not installed | install the Codex app (OpenAI) or enter the path to `codex.exe` in **Settings** |
| "Codex didn't generate an image … usage limit" | ChatGPT plan limit | wait and generate again; lower **Parallel pages** |
| "Couldn't run Claude Code" | CLI not installed / not on PATH | `npm i -g @anthropic-ai/claude-code` or enter its path in **Settings** |
| Page has gray/shading | the model ignored "no shading" | **Redo**, or keep "pure black & white" turned on in the Book tab |

---

## Optional: EveryGen AI as an alternative generator

EveryGen gives you access to several image models (GPT Image, Nano Banana, Seedream…) and charges **credits**. It only works through MCP with an OAuth login, and the app uses it through Claude Code. To turn it on:

1. Install the MCP server (one-time setup):
   ```bash
   claude mcp add --scope user --transport http everygen https://everygen-ai.com/api/mcp
   ```
2. Authenticate: run `claude`, type `/mcp`, choose **everygen**, click **Authenticate** and log in in the browser.
3. In the dashboard, go to **Settings › Image generator**, choose **EveryGen AI** and save.
4. Click the **credits** at the bottom of the sidebar to see your balance, the models and the cost per image. This only gets a quote; nothing is generated.

For commercial use with EveryGen, use a paid plan.
