# Comece aqui

O **ColorForge** é uma plataforma local para produzir livros de colorir e vender como **paperback na Amazon (amazon.com)** pelo **KDP (Kindle Direct Publishing)**. Depois virão outras categorias: livros de atividades, diários, planners.

## Como as peças se encaixam

```
Você (painel ColorForge, navegador)
   │
   ▼
Servidor local (Node)  ──►  PDFs KDP (miolo + capa)
   │
   ├─► Claude Code (CLI "claude", seu login Claude)
   │      planeja as páginas, analisa referências, escreve o anúncio
   │
   └─► Codex (app OpenAI, seu login ChatGPT)
          desenha cada página e a capa (ferramenta image_gen / GPT Image)
```

- **Codex** desenha cada página e a capa, usando sua **assinatura ChatGPT**, sem API key e sem créditos extras. As imagens de referência vão anexadas como guia de estilo.
- **Claude** (local) planeja as cenas, extrai o estilo das imagens de referência e escreve o anúncio para a Amazon.
- **EveryGen AI** é um gerador **alternativo** opcional, com vários modelos e créditos, ativável em Config.
- **O app** baixa as imagens e limpa o traço (preto e branco puro, 300 DPI). Também monta o **PDF do miolo** e o **PDF da capa** (com lombada calculada) nas regras do KDP.

## O fluxo de um livro (resumo)

| # | Etapa | Onde | Resultado |
|---|-------|------|-----------|
| 1 | Tema, público, formato, estilo | aba **Livro** | configurações do livro |
| 2 | Imagens de referência | aba **Referências** | notas de estilo usadas em todos os prompts |
| 3 | Planejar e gerar as páginas | aba **Páginas** | 30–50 desenhos aprovados |
| 4 | Arte da capa | aba **Capa** | capa colorida + contracapa |
| 5 | Título, descrição, palavras-chave, preço | aba **Anúncio** | texto pronto para colar no KDP |
| 6 | PDFs + checklist | aba **Exportar** | `interior.pdf` + `cover.pdf` |
| 7 | Publicar | site do KDP | livro à venda em até 72h |

## Ordem de leitura do guia

1. [Instalação e conexões](01-install-and-connections.md): rodar o app e conferir Codex/Claude. Faça **uma vez**.
2. [Criando um livro na plataforma](02-creating-a-book.md)
3. [Conta KDP, impostos e pagamento](03-kdp-account-and-taxes.md): faça **uma vez**, antes do primeiro livro.
4. [Especificações técnicas do KDP](04-kdp-specifications.md)
5. [Publicar no KDP, tela por tela](05-publishing-on-kdp.md)
6. [Anúncio e SEO](06-listing-and-seo.md)
7. [Preços e royalties](07-pricing-and-royalties.md)
8. [Regras, direitos autorais e IA](08-rules-rights-and-ai.md): **leia antes de publicar**.
9. [Pós-lançamento e marketing](09-post-launch-and-marketing.md)
10. [Checklist final](10-checklist.md)

> Todo o conteúdo **do livro** (páginas, capa, anúncio) sai em **inglês**, porque a venda é na amazon.com. O painel e este guia existem em português e inglês (troque em **Config**).
