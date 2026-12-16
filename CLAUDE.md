# ColorForge: notas para o Claude

Plataforma local (Node + React) para gerar livros de colorir e publicar na Amazon KDP. Veja README.md.

## Decisões do projeto

- **Venda só na amazon.com (EUA):** todo conteúdo *do livro* (prompts, legendas, páginas extras, capa, anúncio) é em **inglês**. A UI do app e os docs ficam em **português**. `book.language` é sempre `'en'`.
- **Gerador de imagens padrão = Codex** (`server/codex.ts`). Roda `codex exec --json --ephemeral -s read-only -c approval_policy="never" -i <refs>` com o `codex.exe` completo do app Codex da Microsoft Store, achado via `Get-AppxPackage OpenAI.Codex`. O `~/.codex/.sandbox-bin/codex.exe` NÃO serve: falta `codex-code-mode-host.exe`. O PNG sai em `~/.codex/generated_images/<thread_id>/`; o thread_id vem do evento `thread.started`. Uma página por chamada, `codexParallel` em paralelo (~40–50 s por imagem, ~1086×1448 px, ampliada para 300 DPI).
- **EveryGen AI (alternativo, `imageProvider: 'everygen'`) só tem MCP remoto com OAuth** (`https://everygen-ai.com/api/mcp`, servidor `everygen`, escopo user). Não há REST/API key. O servidor do app dirige a EveryGen spawnando `claude -p --output-format stream-json` com `--allowedTools mcp__everygen,Read,Bash(sleep:*)` (ver `server/claude.ts`, `server/jobs.ts`).
  - Fluxo EveryGen: `everygen_get_capabilities` → `everygen_prepare_creation` (quote, 10 min) → `everygen_generate_image` → `everygen_get_task` (polling) → URLs.
  - O "aprovar orçamento" acontece na UI. O prompt diz ao Claude que o gasto já foi aprovado até `maxCreditsPerImage`.
- Tarefas só de texto rodam com `--strict-mcp-config` (sem MCP, mais rápido).
- **Propriedade intelectual:** `server/ip-safety.ts` tem `IP_RULES_PT` (injetado em todos os prompts do Claude), `IP_IMAGE_EN` (no prompt de imagem) e a varredura `scanProject` (pré-checagem). Não use "zentangle" em prompts nem metadados (é marca).
- **Idade nunca no título:** vai no subtítulo e no selo "AGES x-y" da capa (`book.ageRange`, `cover.ageBadge`; desenhado em `buildCover`).
- **Capa:** arte de IA passa por `processCover(..., FRONT_ART_INSET)`, que encaixa a arte na área segura e preenche a borda com espelho desfocado. Nunca volte a preencher a borda com a arte inteira: o KDP corta título/personagens.
- **Fontes do PDF:** Poppins (OFL) embutida via `@pdf-lib/fontkit` (`server/fonts/`). Não use `StandardFonts` (o Previewer do KDP acusa "fonts not embedded").
- Regras KDP centralizadas em `server/kdp.ts` (inclui `suggestPrice`/`bookSuggestedPrice`). Custos de impressão editáveis em `data/config.json`.
- Categorias futuras (atividades, diários) entram como novos `CategoryDef` em `server/categories.ts`, reaproveitando o pipeline.

## Comandos

- `npm run dev`: API :5178 + Vite :5177
- `npm run typecheck`: TS do server e do web
- `npx tsx scripts/smoke-pdf.ts`: gera PDFs de teste (use `COLORFORGE_DATA` apontando para uma pasta temporária)

## Cuidados

- `data/` contém projetos reais do usuário: nunca apague.
- Ao mudar o layout do PDF, rode o smoke test e renderize páginas para conferir visualmente.
