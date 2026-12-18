# Developer documentation

How ColorForge works inside. Start with the architecture page, then read whichever area you're changing.

| Page | Covers |
|---|---|
| [architecture.md](architecture.md) | Components, processes, end-to-end data flow, directory and `data/` layout |
| [image-generation.md](image-generation.md) | Codex provider (exe discovery, `codex exec` flags, accounts and failover, post-processing) and the EveryGen MCP alternative |
| [claude-integration.md](claude-integration.md) | How the Claude Code CLI is spawned, stream-json, the prompt catalog, JSON extraction, IP safety |
| [pdf-and-cover.md](pdf-and-cover.md) | Interior PDF layout, page-count rules, cover geometry, badges, KDP constants, smoke test |
| [jobs-and-api.md](jobs-and-api.md) | Job queue lifecycle and persistence, full HTTP API reference |
| [pricing-and-money.md](pricing-and-money.md) | Print cost, royalty, suggested price, taxes and exchange rate |
| [i18n.md](i18n.md) | UI translation (server and web), in-app guide languages, adding a language |

The rules for contributors are in [../../CONTRIBUTING.md](../../CONTRIBUTING.md). The in-app user guide is in [`docs/en/`](../en/) and [`docs/pt/`](../pt/).
