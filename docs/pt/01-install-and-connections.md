# Instalação e conexões

Faça isto uma vez por computador.

## 1. Pré-requisitos

- **Node.js 20+** (testado com Node 26)
- **App Codex (OpenAI)**, logado com sua conta **ChatGPT**. É ele que **desenha** as páginas e a capa, usando a ferramenta de imagem embutida (GPT Image). Usa a sua assinatura: sem API key e sem créditos extras.
- **Claude Code CLI**: `npm i -g @anthropic-ai/claude-code`. Rode `claude` uma vez e faça login. Ele **planeja** as páginas, analisa referências e escreve o anúncio.

## 2. Conferir o Codex

O ColorForge acha sozinho o `codex.exe` do app Codex (instalado pela Microsoft Store). Para conferir:

- Na tela inicial do painel, o cartão **Conexões** deve mostrar *Imagens (Codex): Logged in using ChatGPT*.
- No rodapé da barra lateral aparece **● Codex conectado**.

Se aparecer "sem login", abra o app Codex e entre com sua conta ChatGPT. Depois clique em **Verificar Codex**.

> Os limites de geração de imagens dependem do seu **plano ChatGPT**. Se o limite estourar, a página fica com erro "limite de uso" e basta gerar de novo mais tarde. Em **Config › Páginas em paralelo** (padrão 3) você controla quantas imagens são geradas ao mesmo tempo.

## 3. Rodar o ColorForge

Na pasta do projeto:

```bash
npm install
npm run dev
```

- Painel: <http://localhost:5177>
- API local: `http://127.0.0.1:5178` (só escuta no seu PC)

Para uso diário, dê dois cliques em `ColorForge.cmd`. Ele compila na primeira vez e abre <http://127.0.0.1:5178>.

## Onde ficam os arquivos

```
data/
  config.json              configurações (gerador de imagens, modelos, custos KDP)
  jobs.json                histórico da fila
  projects/<livro>/
    project.json           tudo sobre o livro
    refs/                  imagens de referência
    pages/                 páginas processadas (300 DPI, P&B)
    pages/raw/             originais gerados
    cover/                 artes da capa
    exports/               PDFs para o KDP
```

Faça backup da pasta `data/`. Ela não vai para o git.

## Problemas comuns

| Sintoma | Causa provável | Solução |
|---|---|---|
| "Codex não encontrado" | app Codex não instalado | instale o app Codex (OpenAI) ou informe o caminho do `codex.exe` em **Config** |
| "Codex não gerou imagem … limite de uso" | limite do plano ChatGPT | espere e gere de novo; reduza **Páginas em paralelo** |
| "Não consegui executar o Claude Code" | CLI não instalado / fora do PATH | `npm i -g @anthropic-ai/claude-code` ou informe o caminho em **Config** |
| Página com cinza/sombra | o modelo ignorou "sem sombra" | **Refazer**, ou deixe ligado "preto e branco puro" na aba Livro |

---

## Opcional: EveryGen AI como gerador alternativo

A EveryGen dá acesso a vários modelos de imagem (GPT Image, Nano Banana, Seedream…) cobrando **créditos**. Só funciona via MCP com login OAuth, e o app a usa através do Claude Code. Para ativar:

1. Instale o MCP (configuração feita uma vez só):
   ```bash
   claude mcp add --scope user --transport http everygen https://everygen-ai.com/api/mcp
   ```
2. Autentique: rode `claude`, digite `/mcp`, escolha **everygen**, clique em **Authenticate** e faça login no navegador.
3. No painel, em **Config › Gerador de imagens**, escolha **EveryGen AI** e salve.
4. Clique nos **créditos** no rodapé da barra lateral para ver saldo, modelos e custo por imagem. Isso só orça, sem gerar.

Para uso comercial na EveryGen, use um plano pago.
