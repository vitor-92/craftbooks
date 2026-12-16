# ColorForge

Plataforma local para criar **livros de colorir** (depois: atividades, diários) e vender como paperback na **Amazon KDP (amazon.com)**.

- **Codex** (app OpenAI, assinatura ChatGPT) gera os desenhos e a capa com o `image_gen` embutido, via `codex exec`.
- **Claude Code** (local, com seu login) planeja páginas, analisa imagens de referência e escreve o anúncio.
- **EveryGen AI** (opcional, via MCP + créditos) é um gerador alternativo, selecionável em Config.
- O app monta os **PDFs do miolo e da capa** nas especificações do KDP: margens, lombada, sangria, 300 DPI, área do código de barras.

## Rodar

```bash
npm install
npm run dev          # painel em http://localhost:5177 (API em :5178)
```

Uso diário: dê dois cliques em `ColorForge.cmd` (compila na primeira vez e abre <http://127.0.0.1:5178>).

Primeira vez: deixe o app Codex logado com sua conta ChatGPT e o Claude Code logado. Guia completo: [docs/01-instalacao-e-conexoes.md](docs/01-instalacao-e-conexoes.md).

## Documentação

O passo a passo (instalação → criação do livro → conta KDP/impostos → especificações → publicação → SEO → preços → regras/IA → marketing → checklist) está em [`docs/`](docs/00-comece-aqui.md) e também dentro do app, em **Guia KDP**.

## Estrutura

```
server/            API Express (TypeScript, roda com tsx)
  codex.ts         ponte com `codex exec` (geração de imagens pela assinatura ChatGPT)
  claude.ts        ponte com o CLI `claude -p` (stream-json; MCP everygen opcional)
  prompts.ts       prompts do Claude e dos modelos de imagem
  jobs.ts          fila de tarefas (planejar, gerar, capa, anúncio, conta)
  pdf.ts           PDF do miolo e da capa (pdf-lib)
  images.ts        download e tratamento de line art (sharp)
  kdp.ts           regras KDP: trims, margens, lombada, custo de impressão
  categories.ts    categorias de livro (colorir ativa; outras "em breve")
web/               painel React (Vite)
docs/              guia em Markdown (também servido no app)
scripts/           smoke-pdf.ts: teste de geração de PDFs
data/              (gitignored) projetos, imagens, PDFs, config
```

## Testes rápidos

```bash
npm run typecheck
COLORFORGE_DATA=/tmp/cf npx tsx scripts/smoke-pdf.ts 42   # gera PDFs com desenhos sintéticos e confere dimensões
```
